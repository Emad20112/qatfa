import 'package:dio/dio.dart';

import 'session/session_manager.dart';
import 'session/token_refresh_coordinator.dart';

/// إضافة المصادقة إلى كل الطلبات:
/// - onRequest: يحقن `Authorization: Bearer <access>` عند الحاجة فقط.
/// - onError: عند 401 يجدد الجلسة مرة واحدة (Single-Flight) ويعيد الطلب مرة
///   واحدة فقط. 403 لا يُعامل كـ 401 (ممنوع ≠ منتهي الصلاحية).
///
/// ملاحظات أمان:
/// - لا يلمس مسار `/auth/refresh` أو `/auth/logout` لتجنّب الحلقات.
/// - لا يعيد الطلبات غير القابلة للتكرار عند الشك في أنها نُفذت مرتين:
///   autoRetryForUnsafeMethods يتحكم بذلك (افتراضياً POST لا يُعاد تلقائياً
///   إلا بعلامة صريحة من طبقة الأعمال).
class SessionInterceptor extends Interceptor {
  SessionInterceptor({
    required SessionManager sessions,
    required TokenRefreshCoordinator coordinator,
    required this.dio,
    // ignore: prefer_initializing_formals
  }) : _sessions = sessions,
       // ignore: prefer_initializing_formals
       _coordinator = coordinator;

  static const String retriedFlag = 'x-qatfa-retried';
  static const String retryAllowedFlag = 'x-qatfa-retry-safe';

  final SessionManager _sessions;
  final TokenRefreshCoordinator _coordinator;
  final Dio dio;

  /// عندما false: الطلبات غير الآمنة (POST/PATCH/PUT/DELETE) لا تُعاد تلقائياً،
  /// بل يُلقى الخطأ ليعيد المستخدم المحاولة يدوياً، منعاً لتنفيذ العملية مرتين.
  static const bool autoRetryForUnsafeMethods = false;

  bool _isAuthEndpoint(String? path) {
    if (path == null) return false;
    return path.contains('/auth/refresh') ||
        path.contains('/auth/logout') ||
        path.contains('/auth/login') ||
        path.contains('/auth/register') ||
        path.contains('/auth/verify-otp') ||
        path.contains('/auth/request-otp') ||
        path.contains('/auth/bypass-otp') ||
        path.endsWith('/auth/otp/verify') ||
        path.endsWith('/auth/otp/request');
  }

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    if (!_isAuthEndpoint(options.path)) {
      final accessToken = _sessions.accessToken;
      if (accessToken != null && accessToken.isNotEmpty) {
        options.headers['Authorization'] = 'Bearer $accessToken';
      }
    }
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final status = err.response?.statusCode;
    final options = err.requestOptions;

    // 403 (ممنوع) مختلف عن 401 (غير مصادق): لا تجديد ولا إعادة محاولة.
    if (status != 401) {
      handler.next(err);
      return;
    }

    if (_isAuthEndpoint(options.path) ||
        options.headers[retriedFlag] == true ||
        _sessions.refreshToken == null) {
      handler.next(err);
      return;
    }

    final outcome = await _coordinator.refresh();
    if (!outcome.success) {
      // الفشل النهائي => الجلسة حُذفت. المؤقت => تبقى الرموز كما هي.
      handler.next(err);
      return;
    }

    final method = options.method.toUpperCase();
    final isSafe = method == 'GET' || method == 'HEAD' || method == 'OPTIONS';
    final retryExplicitlyAllowed = options.headers[retryAllowedFlag] == true;
    if (!isSafe && !autoRetryForUnsafeMethods && !retryExplicitlyAllowed) {
      // لا نعيد تنفيذ طلب غير آمن قد يكون وصل للخادم.
      handler.next(err);
      return;
    }

    try {
      final newAccess = _sessions.accessToken;
      final retryOptions = options.copyWith(
        headers: {
          ...options.headers,
          if (newAccess != null) 'Authorization': 'Bearer $newAccess',
          retriedFlag: true,
        },
      );
      // إعادة التنفيذ بنفس العميل (للحفاظ على baseUrl وعلى سلوك الشبكة)
      final response = await dio.fetch<dynamic>(retryOptions);
      handler.resolve(response);
    } on DioException catch (retryError) {
      handler.next(retryError);
    } catch (_) {
      handler.next(err);
    }
  }
}

/// تعقيم السجلات: يمنع ظهور الترويسات أو الأجسام الحساسة في LogInterceptor.
class RedactingLogInterceptor extends Interceptor {
  RedactingLogInterceptor({void Function(Object?)? logPrint})
    : _log = logPrint ?? ((_) {});

  final void Function(Object?)? _log;

  void _write(Object? value) {
    _log?.call(value);
  }

  static const _sensitiveKeys = {
    'authorization',
    'cookie',
    'set-cookie',
    'refreshtoken',
    'accesstoken',
    'token',
    'code',
    'password',
  };

  Object? redact(Object? value) {
    if (value is Map) {
      return value.map((key, val) {
        final normalized = key.toString().toLowerCase();
        if (_sensitiveKeys.contains(normalized)) return MapEntry(key, '***');
        return MapEntry(key, redact(val));
      });
    }
    if (value is List) return value.map(redact).toList();
    return value;
  }

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    _write(
      '[Dio] ${options.method} ${options.uri.path} headers=${redact(options.headers)}',
    );
    handler.next(options);
  }
}
