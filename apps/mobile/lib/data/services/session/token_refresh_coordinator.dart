import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../../models/auth_models.dart';
import 'auth_tokens.dart';
import 'session_manager.dart';

/// تشخيص أخطاء الشبكة بدون الاعتماد على `dart:io` (متاح على الويب أيضاً):
/// Dio يضع خطأ SocketException في `DioException.error` ويضبط `type` إلى
/// connectionError. نتحقق بالنوع الاسمي للنص لتجنّب الاستيراد غير المتوافق.
bool _isNetworkFailure(DioException e) {
  return e.type == DioExceptionType.connectionError ||
      e.type == DioExceptionType.connectionTimeout ||
      e.type == DioExceptionType.sendTimeout ||
      e.type == DioExceptionType.receiveTimeout;
}

/// نتيجة محاولة تجديد الجلسة.
class RefreshOutcome {
  final bool success;

  /// فشل نهائي: الجلسة أُبطلت/انتهت، ويجب حذفها محلياً وإعادة المستخدم للدخول.
  final bool terminal;

  const RefreshOutcome.success() : success = true, terminal = false;

  const RefreshOutcome.transientFailure() : success = false, terminal = false;

  const RefreshOutcome.terminalFailure() : success = false, terminal = true;
}

/// تنسيق عمليات تجديد الجلسة:
/// - Single-Flight: كل الطلبات المتزامنة تنتظر مستقبلاً واحداً فقط.
/// - لا حلقات: لا يبدأ تجديد أثناء تجديد جارٍ.
/// - تصنيف الأخطاء: انقطاع الشبكة/5xx لا يحذف الجلسة، أما 401/4xx فيحذفها.
class TokenRefreshCoordinator {
  TokenRefreshCoordinator({
    required SessionManager sessionManager,
    required this.refreshDio,
    this.onTerminalFailure,
  }) : _sessions = sessionManager;

  final SessionManager _sessions;
  final Dio refreshDio;

  /// يُستدعى عند الفشل النهائي (بعد حذف الجلسة) لإعلام طبقة التنقل.
  final Future<void> Function()? onTerminalFailure;

  Future<RefreshOutcome>? _inFlight;

  @visibleForTesting
  bool get isRefreshing => _inFlight != null;

  Future<RefreshOutcome> refresh() {
    final existing = _inFlight;
    if (existing != null) return existing;

    final task = _performRefresh().whenComplete(() {
      _inFlight = null;
    });
    _inFlight = task;
    return task;
  }

  Future<RefreshOutcome> _performRefresh() async {
    final refreshToken = _sessions.refreshToken;
    final currentUser = _sessions.currentUser;
    if (refreshToken == null ||
        refreshToken.trim().isEmpty ||
        currentUser == null) {
      await _sessions.clearSession(
        reason: SessionEndReason.expired,
        notify: false,
      );
      await onTerminalFailure?.call();
      return const RefreshOutcome.terminalFailure();
    }

    try {
      final response = await refreshDio.post<dynamic>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
        options: Options(
          // تسجيل الدخول/التجديد لا يُرسل Authorization قديماً
          headers: {'Authorization': null},
          validateStatus: (_) => true,
        ),
      );

      final status = response.statusCode ?? 0;
      final payload = response.data;
      final data = payload is Map<String, dynamic> ? payload['data'] : null;

      if (status == 200 && data is Map<String, dynamic>) {
        final parsed = AuthResult.fromJson(data);
        final accessToken = parsed.token;
        if (accessToken.trim().isEmpty || !parsed.hasRefreshToken) {
          return await _terminal();
        }
        final expiresIn = parsed.accessTokenExpiresIn ?? 900;
        await _sessions.updateTokens(
          AuthTokens(
            accessToken: accessToken,
            refreshToken: parsed.refreshToken,
            accessTokenExpiresAt: DateTime.now().add(
              Duration(seconds: expiresIn),
            ),
            sessionId: parsed.sessionId ?? _sessions.tokens?.sessionId,
          ),
        );
        return const RefreshOutcome.success();
      }

      // 4xx = الجلسة مرفوضة/مبطلة/منتهية = إنهاء نهائي.
      // 5xx = الخادم غير متاح مؤقتاً = لا نحذف الجلسة.
      if (status >= 400 && status < 500) {
        return await _terminal();
      }
      return const RefreshOutcome.transientFailure();
    } on DioException catch (e) {
      if (_isNetworkFailure(e)) {
        // انقطاع الإنترنت/مهلة: نحتفظ بالجلسة ونسمح بإعادة المحاولة لاحقاً.
        return const RefreshOutcome.transientFailure();
      }
      return const RefreshOutcome.transientFailure();
    } catch (e) {
      debugPrint('[TokenRefreshCoordinator] خطأ غير متوقع: ${e.runtimeType}');
      return const RefreshOutcome.transientFailure();
    }
  }

  Future<RefreshOutcome> _terminal() async {
    await _sessions.clearSession(
      reason: SessionEndReason.revoked,
      notify: false,
    );
    await onTerminalFailure?.call();
    return const RefreshOutcome.terminalFailure();
  }
}
