import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/data/repositories/auth_repository.dart';
import 'package:qatfa/data/services/auth_session.dart';
import 'package:qatfa/data/services/dio_client.dart';
import 'package:qatfa/ui/features/auth/view_models/auth_view_model.dart';

/// محاكي استجابات Dio لاختبار كافة سيناريوهات الأمان والفشل والنجاح
class MockSecurityHttpAdapter implements HttpClientAdapter {
  ResponseBody Function(RequestOptions options)? handler;

  MockSecurityHttpAdapter({this.handler});

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    if (handler != null) {
      return handler!(options);
    }
    throw DioException(
      requestOptions: options,
      type: DioExceptionType.connectionError,
      error: const SocketException('No Internet Connection'),
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late Dio mockDio;
  late MockSecurityHttpAdapter mockAdapter;
  late DioClient testDioClient;
  late AuthRepository repository;

  setUp(() async {
    await AuthSession.instance.logout();
    mockAdapter = MockSecurityHttpAdapter();
    mockDio = Dio(BaseOptions(baseUrl: 'https://api.qatfa.ye/api/v1'));
    mockDio.httpClientAdapter = mockAdapter;

    // تهيئة عميل Dio مع المحاكي
    testDioClient = DioClient(baseUrl: 'https://api.qatfa.ye/api/v1');
    testDioClient.dioInstance.httpClientAdapter = mockAdapter;

    repository = AuthRepository(dioClient: testDioClient);
  });

  tearDown(() async {
    await AuthSession.instance.logout();
  });

  group('P0-06 Mobile Security Hardening Tests - AuthRepository', () {
    test(
      '1. فشل طلب OTP بسبب انقطاع الإنترنت يرمي NetworkException ولا ينشئ جلسة',
      () async {
        mockAdapter.handler = (options) {
          throw DioException(
            requestOptions: options,
            type: DioExceptionType.connectionError,
            error: const SocketException('Failed to connect to host'),
          );
        };

        expect(
          () => repository.requestOtp(phoneNumber: '+967771234567'),
          throwsA(isA<NetworkException>()),
        );

        expect(repository.isAuthenticated, isFalse);
        expect(repository.token, isNull);
        expect(AuthSession.instance.isAuthenticated, isFalse);
      },
    );

    test('2. انتهاء مهلة الطلب (Timeout) في requestOtp يرمي RequestTimeoutException', () async {
      mockAdapter.handler = (options) {
        throw DioException(
          requestOptions: options,
          type: DioExceptionType.connectionTimeout,
        );
      };

      expect(
        () => repository.requestOtp(phoneNumber: '+967771234567'),
        throwsA(isA<RequestTimeoutException>()),
      );

      expect(repository.isAuthenticated, isFalse);
      expect(AuthSession.instance.isAuthenticated, isFalse);
    });

    test(
      '3. تجاوز معدل الطلبات (HTTP 429) في requestOtp يرمي RateLimitException',
      () async {
        mockAdapter.handler = (options) {
          throw DioException(
            requestOptions: options,
            response: Response(
              requestOptions: options,
              statusCode: 429,
              data: {
                'success': false,
                'message': 'تم تجاوز الحد المسموح به من طلبات رمز التحقق، يرجى المحاولة بعد قليل',
              },
            ),
          );
        };

        expect(
          () => repository.requestOtp(phoneNumber: '+967771234567'),
          throwsA(isA<RateLimitException>()),
        );
      },
    );

    test('4. فشل التحقق بسبب انقطاع الإنترنت يرمي NetworkException ولا ينشئ مستخدماً أو توكن وهمي', () async {
      mockAdapter.handler = (options) {
        throw DioException(
          requestOptions: options,
          type: DioExceptionType.connectionError,
          error: const SocketException('Connection refused'),
        );
      };

      expect(
        () =>
            repository.verifyOtp(phoneNumber: '+967771234567', code: '123456'),
        throwsA(isA<NetworkException>()),
      );

      // التأكيد القاطع: لا جلسة ولا مستخدم ولا توكن
      expect(repository.isAuthenticated, isFalse);
      expect(repository.token, isNull);
      expect(await repository.getCurrentUser(), isNull);
      expect(AuthSession.instance.isAuthenticated, isFalse);
      expect(AuthSession.instance.currentUser, isNull);
      expect(AuthSession.instance.token, isNull);
    });

    test('5. فشل التحقق بسبب رمز غير صحيح (HTTP 401) يرمي InvalidOtpException ولا يسمح بالدخول', () async {
      mockAdapter.handler = (options) {
        throw DioException(
          requestOptions: options,
          response: Response(
            requestOptions: options,
            statusCode: 401,
            data: {
              'success': false,
              'message': 'رمز التحقق غير صحيح، يرجى إعادة المحاولة',
            },
          ),
        );
      };

      expect(
        () =>
            repository.verifyOtp(phoneNumber: '+967771234567', code: '999999'),
        throwsA(isA<InvalidOtpException>()),
      );

      expect(repository.isAuthenticated, isFalse);
      expect(AuthSession.instance.isAuthenticated, isFalse);
    });

    test('6. خطأ الخادم الداخلي (HTTP 500) يرمي ServerException ولا يمنح جلسة وهمية', () async {
      mockAdapter.handler = (options) {
        throw DioException(
          requestOptions: options,
          response: Response(
            requestOptions: options,
            statusCode: 500,
            data: {'success': false, 'message': 'Internal Server Error'},
          ),
        );
      };

      expect(
        () =>
            repository.verifyOtp(phoneNumber: '+967771234567', code: '111111'),
        throwsA(isA<ServerException>()),
      );

      expect(repository.isAuthenticated, isFalse);
      expect(AuthSession.instance.isAuthenticated, isFalse);
    });

    test('7. استجابة خادم غير مكتملة (Empty Token / ID) ترفض الاعتماد وترمي MalformedApiResponseException', () async {
      mockAdapter.handler = (options) {
        return ResponseBody.fromString(
          jsonEncode({
            'success': true,
            'data': {
              'token': '', // توكن فارغ
              'user': {'id': '', 'phoneNumber': '+967771234567'},
            },
          }),
          200,
          headers: {
            Headers.contentTypeHeader: [Headers.jsonContentType],
          },
        );
      };

      expect(
        () =>
            repository.verifyOtp(phoneNumber: '+967771234567', code: '654321'),
        throwsA(isA<MalformedApiResponseException>()),
      );

      expect(repository.isAuthenticated, isFalse);
      expect(AuthSession.instance.isAuthenticated, isFalse);
    });

    test(
      '8. استجابة مصادقة شرعية وصحيحة من الخادم تنشئ الجلسة الحقيقية بنجاح',
      () async {
        mockAdapter.handler = (options) {
          return ResponseBody.fromString(
            jsonEncode({
              'success': true,
              'data': {
                'token': 'genuine_signed_jwt_token_2026',
                'user': {
                  'id': 'usr_genuine_777',
                  'phoneNumber': '+967771234567',
                  'fullName': 'أحمد علي الهمداني',
                  'role': 'CUSTOMER',
                  'isActive': true,
                },
                'isNewUser': false,
              },
            }),
            200,
            headers: {
              Headers.contentTypeHeader: [Headers.jsonContentType],
            },
          );
        };

        final result = await repository.verifyOtp(
          phoneNumber: '+967771234567',
          code: '543210',
        );

        expect(result.token, equals('genuine_signed_jwt_token_2026'));
        expect(result.user.id, equals('usr_genuine_777'));
        expect(result.user.fullName, equals('أحمد علي الهمداني'));

        expect(repository.isAuthenticated, isTrue);
        expect(repository.token, equals('genuine_signed_jwt_token_2026'));
        expect(AuthSession.instance.isAuthenticated, isTrue);
        expect(AuthSession.instance.currentUser?.id, equals('usr_genuine_777'));
      },
    );
  });

  group('P0-06 Mobile ViewModel Security Tests', () {
    test(
      'عند انقطاع الإنترنت: AuthViewModel يتحول لحالة خطأ ولا يصبح مصادقاً',
      () async {
        mockAdapter.handler = (options) {
          throw DioException(
            requestOptions: options,
            type: DioExceptionType.connectionError,
            error: const SocketException('No Internet'),
          );
        };

        final vm = AuthViewModel(authRepository: repository);
        addTearDown(() => vm.dispose());

        final success = await vm.verifyOtp('123456');

        expect(success, isFalse);
        expect(vm.status, equals(AuthStatus.error));
        expect(vm.isAuthenticated, isFalse);
        expect(vm.user, isNull);
        expect(vm.errorMessage, contains('تعذر الاتصال'));
        expect(AuthSession.instance.isAuthenticated, isFalse);
      },
    );

    test('عند انتهاء المهلة: AuthViewModel يرفض الاعتماد ويعرض رسالة انتهاء المهلة', () async {
      mockAdapter.handler = (options) {
        throw DioException(
          requestOptions: options,
          type: DioExceptionType.receiveTimeout,
        );
      };

      final vm = AuthViewModel(authRepository: repository);
      addTearDown(() => vm.dispose());

      final success = await vm.verifyOtp('123456');

      expect(success, isFalse);
      expect(vm.status, equals(AuthStatus.error));
      expect(vm.isAuthenticated, isFalse);
      expect(vm.errorMessage, contains('انتهت مهلة'));
    });
  });

  group('OTP Bypass Development Flow Tests', () {
    test(
      'تسجيل الدخول via AuthViewModel.login يتخطى OTP ويثبت الجلسة مباشرة',
      () async {
        String? requestedPath;
        mockAdapter.handler = (options) {
          requestedPath = options.path;
          return ResponseBody.fromString(
            jsonEncode({
              'success': true,
              'data': {
                'token': 'bypass_access_token_123',
                'refreshToken': 'bypass_refresh_token_123',
                'user': {
                  'id': 'usr_bypass_1',
                  'phoneNumber': '+967771234567',
                  'fullName': 'أحمد الهمداني',
                  'role': 'CUSTOMER',
                  'isActive': true,
                },
                'isNewUser': false,
              },
            }),
            200,
            headers: {
              Headers.contentTypeHeader: [Headers.jsonContentType],
            },
          );
        };

        final vm = AuthViewModel(authRepository: repository);
        addTearDown(() => vm.dispose());

        final success = await vm.login(phone: '771234567');

        expect(success, isTrue);
        expect(requestedPath, equals('/auth/bypass-otp'));
        expect(vm.status, equals(AuthStatus.authenticated));
        expect(vm.isAuthenticated, isTrue);
        expect(vm.user?.id, equals('usr_bypass_1'));
        expect(AuthSession.instance.isAuthenticated, isTrue);
      },
    );

    test(
      'إنشاء حساب via AuthViewModel.register يتخطى OTP ويضيف المستخدم مباشرة',
      () async {
        dynamic sentBody;
        mockAdapter.handler = (options) {
          sentBody = options.data;
          return ResponseBody.fromString(
            jsonEncode({
              'success': true,
              'data': {
                'token': 'bypass_reg_token_456',
                'user': {
                  'id': 'usr_bypass_2',
                  'phoneNumber': '+967778889990',
                  'fullName': 'سالم علي',
                  'role': 'SELLER',
                  'isActive': true,
                },
                'isNewUser': true,
              },
            }),
            200,
            headers: {
              Headers.contentTypeHeader: [Headers.jsonContentType],
            },
          );
        };

        final vm = AuthViewModel(
          authRepository: repository,
          initialRole: 'SELLER',
        );
        addTearDown(() => vm.dispose());

        final success = await vm.register(
          fullName: 'سالم علي',
          phone: '778889990',
        );

        expect(success, isTrue);
        expect(sentBody['mode'], equals('register'));
        expect(sentBody['role'], equals('SELLER'));
        expect(vm.status, equals(AuthStatus.authenticated));
        expect(vm.user?.fullName, equals('سالم علي'));
        expect(AuthSession.instance.isAuthenticated, isTrue);
      },
    );
  });
}
