import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'api_endpoints.dart';
import 'network_exceptions.dart';
import 'session/session_manager.dart';
import 'session/token_refresh_coordinator.dart';
import 'session_interceptor.dart';

/// عميل الشبكة المعتمد المبني على Dio
/// يدعم CancelToken لإلغاء الطلبات المتداخلة في البحث الفوري وتوفير باقة النت
class DioClient {
  late final Dio _dio;

  /// يُنشئ عميلاً رئيسياً يُثبّت عليه Interceptor الجلسة (Authorization + تجديد
  /// تلقائي عند 401)، أو عميلاً بعنوان/إضافات مخصصة (مثلاً لطبقة المصادقة).
  DioClient({
    String? baseUrl,
    List<Interceptor>? interceptors,
    bool attachSession = true,
    TokenRefreshCoordinator? refreshCoordinator,
  }) {
    final defaultUrl = (defaultTargetPlatform == TargetPlatform.android && !kIsWeb)
        ? ApiEndpoints.baseUrl
        : ApiEndpoints.desktopBaseUrl;

    _dio = Dio(
      BaseOptions(
        baseUrl: baseUrl ?? defaultUrl,
        connectTimeout: const Duration(seconds: 10),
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
      final coordinator = refreshCoordinator ??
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

  static String _redactLog(Object? value) {
    final text = value?.toString() ?? '';
    return text
        .replaceAllMapped(
          RegExp(
            r'(Bearer)(\s+)[A-Za-z0-9\-_\.]+',
            caseSensitive: false,
          ),
          (m) => '${m.group(1)}${m.group(2)}***',
        )
        .replaceAllMapped(
          RegExp(
            r'("?)(refreshToken|accessToken|token|authorization|cookie)("?\s*[:=]\s*)"[^"]*"',
            caseSensitive: false,
          ),
          (m) => '${m.group(1)}${m.group(2)}${m.group(3)}"***"',
        );
  }

  /// مكشوفة للاختبار فقط: إثبات عدم تسريب الرموز في السجلات.
  @visibleForTesting
  static String redactLogForTests(Object? value) => _redactLog(value);

  Dio get dioInstance => _dio;

  /// تنفيذ طلب GET مع دعم إلغاء الطلب (CancelToken)
  Future<Response<T>> get<T>(
    String path, {
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
  }) async {
    try {
      return await _dio.get<T>(
        path,
        queryParameters: queryParameters,
        cancelToken: cancelToken,
        options: options,
      );
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  /// تنفيذ طلب POST
  Future<Response<T>> post<T>(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    CancelToken? cancelToken,
    Options? options,
  }) async {
    try {
      return await _dio.post<T>(
        path,
        data: data,
        queryParameters: queryParameters,
        cancelToken: cancelToken,
        options: options,
      );
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  /// إنشاء CancelToken جديد للطلبات التفاعلية
  CancelToken createCancelToken() => CancelToken();
}
