import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../models/auth_models.dart';
import 'auth_tokens.dart';
import 'secure_session_store.dart';

enum SessionEndReason { loggedOut, revoked, expired }

/// مصدر الحقيقة الوحيد لحالة الجلسة في التطبيق (Singleton).
///
/// مسؤول عن:
/// - تهيئة مركزية واحدة عند الإقلاع (قراءة واحدة فقط من التخزين الآمن).
/// - الاحتفاظ بالرموز في الذاكرة لتجنّب قراءة التخزين عند كل طلب.
/// - إشعار الواجهات والـ Interceptors بتغيير الجلسة أو انتهائها.
/// - حذف البيانات المحلية عند تسجيل الخروج أو إبطال الجلسة فقط، وليس عند
///   انقطاع الشبكة.
class SessionManager {
  SessionManager({SecureSessionStore? store})
    : _store = store ?? SecureSessionStore();

  static final SessionManager instance = SessionManager();

  /// يُعطَّل في بيئة الاختبار لتفادي الاعتماد على قنوات النظام الأصلية.
  @visibleForTesting
  static bool bypassStorageForTests = false;

  final SecureSessionStore _store;

  AuthTokens? _tokens;
  AuthUser? _user;
  bool _initialized = false;

  final StreamController<SessionEndReason> _endController =
      StreamController<SessionEndReason>.broadcast();

  /// بثّ انتهاء الجلسة: تستمع إليه طبقة التنقل لإعادة المستخدم لتسجيل الدخول.
  Stream<SessionEndReason> get onSessionEnd => _endController.stream;

  AuthTokens? get tokens => _tokens;
  AuthUser? get currentUser => _user;
  bool get isInitialized => _initialized;
  bool get isAuthenticated =>
      _user != null && _tokens != null && _tokens!.accessToken.isNotEmpty;

  String? get accessToken => _tokens?.accessToken;
  String? get refreshToken => _tokens?.refreshToken;

  /// التهيئة المركزية: تُستدعى مرة واحدة من main() قبل تشغيل التطبيق.
  /// لا تُجري أي طلب شبكة (مهم للأجهزة الضعيفة والشبكات غير المستقرة).
  Future<void> init() async {
    if (_initialized) return;
    if (bypassStorageForTests) {
      _initialized = true;
      return;
    }
    try {
      final tokensRaw = await _store.readTokens();
      final userRaw = await _store.readUser();
      final tokens = AuthTokens.tryDecode(tokensRaw);
      _user = AuthUser.tryDecodeStored(userRaw);
      // الجلسة تُعتبر صالحة محلياً طالما يوجد Refresh Token أو Access ساري.
      if (tokens != null &&
          _user != null &&
          (tokens.hasRefreshToken || !tokens.isExpired)) {
        _tokens = tokens;
      } else if (tokens != null || userRaw != null) {
        await _store.clear();
      }
    } catch (e) {
      debugPrint('[SessionManager] تعذر استعادة الجلسة: ${e.runtimeType}');
    } finally {
      _initialized = true;
    }
  }

  /// اعتماد جلسة جديدة بعد نجاح OTP.
  Future<void> establish({
    required AuthTokens tokens,
    required AuthUser user,
  }) async {
    if (tokens.accessToken.trim().isEmpty) {
      throw StateError('بيانات جلسة غير مكتملة');
    }
    _tokens = tokens;
    _user = user;
    if (bypassStorageForTests) return;

    final tokensSaved = await _store.writeTokens(tokens.encode());
    final userSaved = await _store.writeUser(user.encodeForStorage());
    if (!tokensSaved || !userSaved) {
      // كنا سنُبدو مسجّلين دون ضمان إعادة الاستعادة لاحقاً؛ نفشل بوضوح.
      await _store.clear();
      _tokens = null;
      _user = null;
      throw StateError('تعذر تخزين الجلسة بشكل آمن');
    }
  }

  /// اعتماد جلسة في الذاكرة فقط (مسار توافقي لا يُخزَّن دائماً).
  Future<void> establishInMemory({
    required AuthTokens tokens,
    required AuthUser user,
  }) async {
    if (tokens.accessToken.trim().isEmpty) {
      throw StateError('بيانات جلسة غير مكتملة');
    }
    _tokens = tokens;
    _user = user;
  }

  /// تحديث الجلسة بعد تدوير الرموز من الـ Interceptor.
  Future<void> updateTokens(AuthTokens tokens) async {
    _tokens = tokens;
    if (bypassStorageForTests) return;
    await _store.writeTokens(tokens.encode());
  }

  /// تحديث بيانات المستخدم (مثلاً بعد تغيير الاسم) دون المساس بالرموز.
  Future<void> updateUser(AuthUser user) async {
    _user = user;
    if (bypassStorageForTests) return;
    await _store.writeUser(user.encodeForStorage());
  }

  /// إنهاء الجلسة محلياً وحذف كل بياناتها الآمنة.
  /// [notify] يحدد ما إذا كان يجب إبلاغ الواجهات (غير مطلوب أثناء تسجيل خروج
  /// صريح لأن الشاشة تعرف مسبقاً).
  Future<void> clearSession({
    SessionEndReason reason = SessionEndReason.loggedOut,
    bool notify = true,
  }) async {
    final hadSession = _tokens != null || _user != null;
    _tokens = null;
    _user = null;
    if (!bypassStorageForTests) {
      await _store.clear();
    }
    if (notify && hadSession && !_endController.isClosed) {
      _endController.add(reason);
    }
  }

  /// إنشاء مدير جلسة بمخزن مخصص (للاختبارات).
  @visibleForTesting
  static SessionManager withStore(SecureSessionStore store) {
    return SessionManager(store: store);
  }

  @visibleForTesting
  void resetForTests() {
    _tokens = null;
    _user = null;
    _initialized = false;
  }
}
