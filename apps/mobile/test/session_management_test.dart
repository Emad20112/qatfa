import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/data/models/auth_models.dart';
import 'package:qatfa/data/services/dio_client.dart';
import 'package:qatfa/data/services/session/auth_tokens.dart';
import 'package:qatfa/data/services/session/secure_session_store.dart';
import 'package:qatfa/data/services/session/session_manager.dart';
import 'package:qatfa/data/services/session/token_refresh_coordinator.dart';

/// مخزن آمن وهمي في الذاكرة لاختبار منطق الجلسة دون قنوات النظام الأصلية.
class FakeSecureStore extends SecureSessionStore {
  FakeSecureStore({this.failWrites = false}) : super(storage: null);

  final Map<String, String> data = {};
  bool failWrites;

  @override
  Future<String?> readTokens() async => data['tokens'];

  @override
  Future<bool> writeTokens(String encodedTokens) async {
    if (failWrites) return false;
    data['tokens'] = encodedTokens;
    return true;
  }

  @override
  Future<String?> readUser() async => data['user'];

  @override
  Future<bool> writeUser(String encodedUser) async {
    if (failWrites) return false;
    data['user'] = encodedUser;
    return true;
  }

  @override
  Future<void> clear() async {
    data.clear();
  }
}

const testUser = AuthUser(
  id: '11111111-1111-4111-8111-111111111111',
  phoneNumber: '+967771234567',
  fullName: 'مستخدم اختبار',
  role: 'CUSTOMER',
);

AuthTokens tokens({
  String access = 'access-1',
  String? refresh = 'session.refresh-1',
  Duration validFor = const Duration(minutes: 15),
}) {
  return AuthTokens(
    accessToken: access,
    refreshToken: refresh,
    accessTokenExpiresAt: DateTime.now().add(validFor),
    sessionId: 'session-1',
  );
}

/// محول Dio وهمي يعيد استجابات محددة دون شبكة.
class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);

  final Future<ResponseBody> Function(RequestOptions options) handler;
  int calls = 0;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    calls++;
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody jsonBody(int status, Map<String, dynamic> payload) {
  return ResponseBody.fromString(
    jsonEncode(payload),
    status,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}

void main() {
  group('AuthTokens', () {
    test('يرمّز ويفكّ الترميز دون فقدان الحقول', () {
      final original = tokens();
      final decoded = AuthTokens.tryDecode(original.encode());
      expect(decoded, isNotNull);
      expect(decoded!.accessToken, original.accessToken);
      expect(decoded.refreshToken, original.refreshToken);
      expect(decoded.hasRefreshToken, isTrue);
    });

    test('يعيد null للبيانات التالفة ولا ينشئ جلسة وهمية', () {
      expect(AuthTokens.tryDecode('{not-json'), isNull);
      expect(AuthTokens.tryDecode(null), isNull);
      expect(AuthTokens.tryDecode(jsonEncode({'accessToken': ''})), isNull);
    });

    test('isExpired يعتبر الرمز منتهياً قبل موعده بهامش الأمان', () {
      expect(
        AuthTokens(
          accessToken: 'a',
          accessTokenExpiresAt: DateTime.now(),
        ).isExpired,
        isTrue,
      );
      expect(
        AuthTokens(
          accessToken: 'a',
          accessTokenExpiresAt: DateTime.now().add(const Duration(minutes: 5)),
        ).isExpired,
        isFalse,
      );
    });
  });

  group('SessionManager', () {
    test('M-01 يحفظ الجلسة ويستعيدها بعد إعادة التشغيل', () async {
      final store = FakeSecureStore();
      final first = SessionManager.withStore(store);
      await first.init();
      await first.establish(tokens: tokens(), user: testUser);
      expect(first.isAuthenticated, isTrue);

      // محاكاة إعادة تشغيل التطبيق بمدير جديد على نفس التخزين
      final restarted = SessionManager.withStore(store);
      await restarted.init();
      expect(restarted.isAuthenticated, isTrue);
      expect(restarted.currentUser?.phoneNumber, testUser.phoneNumber);
      expect(restarted.refreshToken, 'session.refresh-1');
    });

    test('M-02 لا يحتفظ بجلسة عند تلف التخزين', () async {
      final store = FakeSecureStore();
      store.data['tokens'] = '{broken';
      store.data['user'] = testUser.encodeForStorage();
      final manager = SessionManager.withStore(store);
      await manager.init();
      expect(manager.isAuthenticated, isFalse);
      expect(store.data.isEmpty, isTrue);
    });

    test('M-03 فشل كتابة التخزين لا يترك جلسة "شبه مسجلة"', () async {
      final store = FakeSecureStore(failWrites: true);
      final manager = SessionManager.withStore(store);
      await manager.init();
      await expectLater(
        manager.establish(tokens: tokens(), user: testUser),
        throwsA(isA<StateError>()),
      );
      expect(manager.isAuthenticated, isFalse);
    });

    test('M-04 تسجيل الخروج يحذف كل بيانات الجلسة', () async {
      final store = FakeSecureStore();
      final manager = SessionManager.withStore(store);
      await manager.init();
      await manager.establish(tokens: tokens(), user: testUser);
      await manager.clearSession();
      expect(manager.isAuthenticated, isFalse);
      expect(store.data.isEmpty, isTrue);
    });

    test('M-05 updateTokens يحفظ الرموز المدوّرة', () async {
      final store = FakeSecureStore();
      final manager = SessionManager.withStore(store);
      await manager.init();
      await manager.establish(tokens: tokens(), user: testUser);

      await manager.updateTokens(
        tokens(access: 'access-2', refresh: 'session.refresh-2'),
      );
      final restarted = SessionManager.withStore(store);
      await restarted.init();
      expect(restarted.accessToken, 'access-2');
      expect(restarted.refreshToken, 'session.refresh-2');
    });
  });

  group('TokenRefreshCoordinator', () {
    late FakeSecureStore store;
    late SessionManager manager;

    setUp(() async {
      store = FakeSecureStore();
      manager = SessionManager.withStore(store);
      await manager.init();
      await manager.establish(tokens: tokens(), user: testUser);
    });

    test('M-06 تدوير ناجح يحدّث الرموز في الذاكرة والتخزين', () async {
      final adapter = FakeAdapter(
        (_) async => jsonBody(200, {
          'data': {
            'accessToken': 'access-2',
            'token': 'access-2',
            'refreshToken': 'session.refresh-2',
            'accessTokenExpiresIn': 900,
            'session': {'id': 'session-1', 'platform': 'mobile'},
          },
        }),
      );
      final dio = Dio(BaseOptions(baseUrl: 'http://test'))
        ..httpClientAdapter = adapter;
      final coordinator = TokenRefreshCoordinator(
        sessionManager: manager,
        refreshDio: dio,
      );

      final outcome = await coordinator.refresh();
      expect(outcome.success, isTrue);
      expect(manager.accessToken, 'access-2');
      expect(manager.refreshToken, 'session.refresh-2');
      expect(store.data['tokens'], contains('access-2'));
    });

    test('M-07 منع تعدد عمليات التجديد (Single-Flight)', () async {
      var completions = 0;
      final adapter = FakeAdapter((_) async {
        completions++;
        await Future<void>.delayed(const Duration(milliseconds: 30));
        return jsonBody(200, {
          'data': {
            'accessToken': 'access-2',
            'refreshToken': 'session.refresh-2',
            'accessTokenExpiresIn': 900,
          },
        });
      });
      final dio = Dio(BaseOptions(baseUrl: 'http://test'))
        ..httpClientAdapter = adapter;
      final coordinator = TokenRefreshCoordinator(
        sessionManager: manager,
        refreshDio: dio,
      );

      final results = await Future.wait(
        List.generate(6, (_) => coordinator.refresh()),
      );
      expect(results.every((r) => r.success), isTrue);
      expect(completions, 1, reason: 'يجب أن يُنفَّذ طلب RefrEsh واحد فقط');
      expect(adapter.calls, 1);
    });

    test('M-08 انقطاع الشبكة لا يحذف الجلسة (فشل مؤقت)', () async {
      final adapter = FakeAdapter((options) async {
        throw DioException(
          requestOptions: options,
          type: DioExceptionType.connectionError,
        );
      });
      final dio = Dio(BaseOptions(baseUrl: 'http://test'))
        ..httpClientAdapter = adapter;
      final coordinator = TokenRefreshCoordinator(
        sessionManager: manager,
        refreshDio: dio,
      );

      final outcome = await coordinator.refresh();
      expect(outcome.success, isFalse);
      expect(outcome.terminal, isFalse);
      expect(manager.isAuthenticated, isTrue);
      expect(store.data['tokens'], isNotNull);
    });

    test('M-09 401 من خادم التجديد يُنهي الجلسة ويحذفها محلياً', () async {
      final adapter = FakeAdapter(
        (_) async =>
            jsonBody(401, {'success': false, 'code': 'SESSION_REVOKED'}),
      );
      final dio = Dio(BaseOptions(baseUrl: 'http://test'))
        ..httpClientAdapter = adapter;
      var terminalNotified = false;
      final coordinator = TokenRefreshCoordinator(
        sessionManager: manager,
        refreshDio: dio,
        onTerminalFailure: () async => terminalNotified = true,
      );

      final outcome = await coordinator.refresh();
      expect(outcome.success, isFalse);
      expect(outcome.terminal, isTrue);
      expect(terminalNotified, isTrue);
      expect(manager.isAuthenticated, isFalse);
      expect(store.data.isEmpty, isTrue);
    });

    test('M-10 خطأ 500 من الخادم فشل مؤقت ولا يحذف الجلسة', () async {
      final adapter = FakeAdapter(
        (_) async => jsonBody(503, {'success': false}),
      );
      final dio = Dio(BaseOptions(baseUrl: 'http://test'))
        ..httpClientAdapter = adapter;
      final coordinator = TokenRefreshCoordinator(
        sessionManager: manager,
        refreshDio: dio,
      );

      final outcome = await coordinator.refresh();
      expect(outcome.success, isFalse);
      expect(outcome.terminal, isFalse);
      expect(manager.isAuthenticated, isTrue);
    });
  });

  group('AuthResult contract', () {
    test('M-11 يقرأ العقد الموحّد (accessToken + refreshToken + session)', () {
      final result = AuthResult.fromJson({
        'accessToken': 'jwt-abc',
        'tokenType': 'Bearer',
        'accessTokenExpiresIn': 900,
        'refreshToken': 'uuid.secret',
        'session': {'id': 's-1', 'platform': 'mobile'},
        'user': {'id': 'u-1', 'phoneNumber': '+967770000000'},
        'isNewUser': false,
      });
      expect(result.token, 'jwt-abc');
      expect(result.refreshToken, 'uuid.secret');
      expect(result.sessionId, 's-1');
      expect(result.accessTokenExpiresIn, 900);
      expect(result.hasRefreshToken, isTrue);
    });

    test('M-12 يدعم الاسم القديم token للتوافق', () {
      final result = AuthResult.fromJson({
        'token': 'legacy-jwt',
        'user': {'id': 'u-1', 'phoneNumber': '+967770000000'},
      });
      expect(result.token, 'legacy-jwt');
      expect(result.hasRefreshToken, isFalse);
    });
  });

  group('Log redaction', () {
    test('M-13 لا يظهر أي رمز في سجل DioClient', () {
      // نختبر دالة التعتيم الحقيقية المستخدمة في DioClient.
      final raw =
          'Update Request Headers: Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.secret';
      final redacted = DioClient.redactLogForTests(raw);
      expect(redacted, isNot(contains('eyJhbGciOiJIUzI1NiJ9')));
      expect(redacted, contains('Bearer ***'));

      final body =
          '{"refreshToken":"uuid.super-secret","accessToken":"jwt.abc.def"}';
      final bodyRedacted = DioClient.redactLogForTests(body);
      expect(bodyRedacted, isNot(contains('uuid.super-secret')));
      expect(bodyRedacted, isNot(contains('jwt.abc.def')));
    });
  });
}
