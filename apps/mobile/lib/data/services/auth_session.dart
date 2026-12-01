import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/auth_models.dart';
import 'session/auth_tokens.dart';
import 'session/session_manager.dart';

/// واجهة توافقية لبقية التطبيق فوق [SessionManager].
///
/// لم يعد يُخزَّن أي رمز في SharedPreferences؛ التخزين الآمن للجلسة مسؤولية
/// [SessionManager]. يبقى SharedPreferences هنا فقط لعَلم إرشادي غير حساس
/// (إتمام الجولة التعريفية) لا علاقة له بالمصادقة.
class AuthSession {
  static final AuthSession instance = AuthSession._internal();
  AuthSession._internal();

  static const String _onboardingSeenKey = 'has_seen_onboarding';

  final SessionManager _sessions = SessionManager.instance;

  // ملاحظة: يُقبل Access Token بلا Refresh Token للتوافق مع مسارات قديمة،
  // لكن جلسات الإنتاج الجديدة تحمل Refresh دائماً (انظر AuthRepository).

  bool get isAuthenticated => _sessions.isAuthenticated;
  bool get isGuest => !isAuthenticated;
  AuthUser? get currentUser => _sessions.currentUser;
  String? get token => _sessions.accessToken;
  String? get refreshToken => _sessions.refreshToken;
  bool get isInitialized => _sessions.isInitialized;

  /// استعادة الجلسة عند إقلاع التطبيق (مرة واحدة، بدون أي طلب شبكة).
  Future<void> init() => _sessions.init();

  /// اعتماد جلسة جديدة بعد نجاح التحقق.
  /// يُعاد Future؛ يُنصح بـ await له، لكنه آمن أيضاً إن لم يُنتظر.
  Future<void> setAuthenticated(
    AuthUser user,
    String accessToken, {
    String? refreshToken,
    int accessTokenExpiresIn = 900,
    String? sessionId,
  }) {
    final tokens = AuthTokens(
      accessToken: accessToken,
      refreshToken: (refreshToken != null && refreshToken.trim().isNotEmpty)
          ? refreshToken
          : null,
      accessTokenExpiresAt: DateTime.now().add(
        Duration(seconds: accessTokenExpiresIn),
      ),
      sessionId: sessionId,
    );

    // جلسة إنتاج كاملة (Access + Refresh) تُخزّن في التخزين الآمن.
    if (tokens.hasRefreshToken) {
      return _sessions.establish(tokens: tokens, user: user);
    }

    // مسار توافقي: Access فقط (بلا Refresh) — يُبقى في الذاكرة للجلسة الحالية
    // ولا يُدّعى أنه جلسة قابلة للاستعادة بعد إعادة التشغيل.
    return _sessions.establishInMemory(tokens: tokens, user: user);
  }

  Future<void> updateUser(AuthUser updatedUser) =>
      _sessions.updateUser(updatedUser);

  /// تسجيل الخروج المحلي: حذف كامل لبيانات الجلسة من التخزين الآمن.
  /// إبطال الجلسة على الخادم يتم في AuthRepository قبل/بعد هذا النداء.
  Future<void> logout() => _sessions.clearSession();
}

/// عَلم غير حساس (إتمام الجولة التعريفية) — ليس جزءاً من بيانات الجلسة.
class OnboardingFlag {
  static Future<bool> hasSeen() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getBool(AuthSession._onboardingSeenKey) ?? false;
    } catch (e) {
      debugPrint('[OnboardingFlag] تعذر قراءة العَلم: ${e.runtimeType}');
      return false;
    }
  }

  static Future<void> markSeen() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(AuthSession._onboardingSeenKey, true);
    } catch (e) {
      debugPrint('[OnboardingFlag] تعذر حفظ العَلم: ${e.runtimeType}');
    }
  }
}
