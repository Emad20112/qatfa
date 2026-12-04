import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../../core/network/error/network_error_mapper.dart';
import '../../core/network/logging/network_logger.dart';
import '../../core/network/models/app_network_error.dart';
import '../../core/network/models/network_log_entry.dart';
import '../../core/network/retry/retry_policy.dart';
import 'api_endpoints.dart';
import 'network_exceptions.dart';
import 'session/session_manager.dart';
import 'session/token_refresh_coordinator.dart';
import 'session_interceptor.dart';

/// عميل الشبكة المعتمد المبني على Dio.
///
/// يوفر:
/// - تغليفاً موحداً لجميع أفعال HTTP (`get`, `post`, `put`, `patch`, `delete`, `head`).
/// - إعادة محاولة آمنة (`RetryPolicy`) للطلبات غير المعدِّلة (`GET`/`HEAD`) فقط.
/// - تحويل كل الأخطاء عبر `NetworkErrorMapper` إلى `NetworkException` برسالة عربية آمنة.
/// - تسجيلاً منظماً للأخطاء ومدد الطلبات مع تعقيم الأسرار.
/// - إخطار مراقب الاتصال المركزي بنتائج الطلبات عند تسجيله.
class DioClient {
  late final Dio _dio;
  final RetryPolicy _retryPolicy;
  final NetworkLogger _logger;

  /// خطاف اختياري يُستدعى بعد نجاح/فشل الطلب لإبلاغ مراقب الاتصال المركزي
  /// بدون إنشاء اعتماد دائري بين `DioClient` و`NetworkConnectivityManager`.
  static void Function(bool reachable, {bool isServerError, int? latencyMs})?
  onNetworkSignal;

  DioClient({
    String? baseUrl,
    List<Interceptor>? interceptors,
    bool attachSession = true,
    TokenRefreshCoordinator? refreshCoordinator,
    RetryPolicy? retryPolicy,
    NetworkLogger? logger,
  }) : _retryPolicy = retryPolicy ?? RetryPolicy(),
       _logger = logger ?? NetworkLogger.instance {
    final defaultUrl =
        (defaultTargetPlatform == TargetPlatform.android && !kIsWeb)
        ? ApiEndpoints.baseUrl
        : ApiEndpoints.desktopBaseUrl;

    _dio = Dio(
      BaseOptions(
        baseUrl: baseUrl ?? defaultUrl,
        connectTimeout: const Duration(seconds: 10),
        sendTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 15),
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Accept-Encoding': 'gzip, deflate, br',
        },
      ),
    );

    if (interceptors != null) {
      _dio.interceptors.addAll(interceptors);
    }

    // مبادئ أمان: لا نطبع الترويسات/الرموز في السجلات إطلاقاً
    if (kDebugMode) {
      _dio.interceptors.add(
        LogInterceptor(
          requestHeader: false,
          requestBody: false,
          responseHeader: false,
          responseBody: false,
          logPrint: (obj) => debugPrint('[DioClient] ${_redactLog(obj)}'),
        ),
      );
    }

    if (attachSession) {
      final session = SessionManager.instance;
      final coordinator =
          refreshCoordinator ??
          TokenRefreshCoordinator(
            sessionManager: session,
            refreshDio: Dio(
              BaseOptions(
                baseUrl: baseUrl ?? defaultUrl,
                connectTimeout: const Duration(seconds: 10),
                receiveTimeout: const Duration(seconds: 15),
                headers: {'Content-Type': 'application/json'},
              ),
            ),
          );
      _dio.interceptors.add(
        SessionInterceptor(
          sessions: session,
          coordinator: coordinator,
          dio: _dio,
        ),
      );
    }
  }

  static String _redactLog(Object? value) =>
      NetworkLogger.redact(value?.toString() ?? '');

  /// مكشوفة للاختبار فقط: إثبات عدم تسريب الرموز في السجلات.
  @visibleForTesting
  static String redactLogForTests(Object? value) => _redactLog(value);

  Dio get dioInstance => _dio;

  /// تنفيذ طلب موحد مع Retry آمن، Logging، وError Mapping.
  Future<Response<T>> request<T>(
    String path, {
    required String method,
    dynamic data,
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
    ProgressCallback? onSendProgress,
    ProgressCallback? onReceiveProgress,
    bool enableRetry = true,
    bool explicitlySafeToRetry = false,
    NetworkOperationContext context = NetworkOperationContext.general,
  }) async {
    final upperMethod = method.toUpperCase();
    final hasIdempotencyKey =
        options?.headers?.keys.any(
          (k) => k.toLowerCase() == 'idempotency-key',
        ) ??
        false;
    final sw = Stopwatch()..start();

    try {
      final response = await _retryPolicy.execute<Response<T>>(
        method: upperMethod,
        path: path,
        cancelToken: cancelToken,
        allowRetry: enableRetry,
        hasIdempotencyKey: hasIdempotencyKey,
        explicitlySafe: explicitlySafeToRetry,
        context: context,
        action: (_) async {
          final mergedOptions = (options ?? Options()).copyWith(
            method: upperMethod,
          );
          return _dio.request<T>(
            path,
            data: data,
            queryParameters: queryParameters,
            cancelToken: cancelToken,
            options: mergedOptions,
            onSendProgress: onSendProgress,
            onReceiveProgress: onReceiveProgress,
          );
        },
      );
      sw.stop();
      onNetworkSignal?.call(
        true,
        isServerError: false,
        latencyMs: sw.elapsedMilliseconds,
      );
      return response;
    } on DioException catch (e) {
      sw.stop();
      final mapped = NetworkErrorMapper.map(e, context: context);
      _logError(
        method: upperMethod,
        path: path,
        durationMs: sw.elapsedMilliseconds,
        mapped: mapped,
      );
      _emitSignalForError(mapped);
      throw NetworkException.fromAppError(mapped);
    } on AppNetworkError catch (e) {
      sw.stop();
      _logError(
        method: upperMethod,
        path: path,
        durationMs: sw.elapsedMilliseconds,
        mapped: e,
      );
      _emitSignalForError(e);
      throw NetworkException.fromAppError(e);
    }
  }

  void _logError({
    required String method,
    required String path,
    required int durationMs,
    required AppNetworkError mapped,
  }) {
    if (mapped.category == NetworkErrorCategory.cancelled) return;
    _logger.log(
      NetworkLogEntry(
        timestamp: DateTime.now(),
        eventType: NetworkLogEventType.requestError,
        method: method,
        path: path,
        statusCode: mapped.statusCode,
        durationMs: durationMs,
        errorCategory: mapped.category,
      ),
    );
  }

  void _emitSignalForError(AppNetworkError mapped) {
    if (mapped.category == NetworkErrorCategory.network) {
      onNetworkSignal?.call(false, isServerError: false);
    } else if (mapped.category == NetworkErrorCategory.server) {
      onNetworkSignal?.call(true, isServerError: true);
    }
  }

  /// تنفيذ طلب GET مع دعم إلغاء الطلب (CancelToken) وإعادة المحاولة الآمنة
  Future<Response<T>> get<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    return request<T>(
      path,
      method: 'GET',
      queryParameters: queryParameters,
      cancelToken: cancelToken,
      options: options,
      context: context,
    );
  }

  /// تنفيذ طلب POST (لا يُعاد تلقائياً إلا بوجود Idempotency-Key)
  Future<Response<T>> post<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    return request<T>(
      path,
      method: 'POST',
      data: data,
      queryParameters: queryParameters,
      cancelToken: cancelToken,
      options: options,
      context: context,
    );
  }

  /// تنفيذ طلب PUT
  Future<Response<T>> put<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    return request<T>(
      path,
      method: 'PUT',
      data: data,
      queryParameters: queryParameters,
      cancelToken: cancelToken,
      options: options,
      context: context,
    );
  }

  /// تنفيذ طلب PATCH
  Future<Response<T>> patch<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    return request<T>(
      path,
      method: 'PATCH',
      data: data,
      queryParameters: queryParameters,
      cancelToken: cancelToken,
      options: options,
      context: context,
    );
  }

  /// تنفيذ طلب DELETE
  Future<Response<T>> delete<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    return request<T>(
      path,
      method: 'DELETE',
      data: data,
      queryParameters: queryParameters,
      cancelToken: cancelToken,
      options: options,
      context: context,
    );
  }

  /// تنفيذ طلب HEAD
  Future<Response<T>> head<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    return request<T>(
      path,
      method: 'HEAD',
      queryParameters: queryParameters,
      cancelToken: cancelToken,
      options: options,
      context: context,
    );
  }

  /// إنشاء CancelToken جديد للطلبات التفاعلية
  CancelToken createCancelToken() => CancelToken();
}
