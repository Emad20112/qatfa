import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../../../data/services/api_endpoints.dart';

enum HealthCheckResultType { online, serverSlow, serverUnavailable, offline }

class HealthCheckOutcome {
  final HealthCheckResultType type;
  final int? latencyMs;
  final int? statusCode;

  const HealthCheckOutcome({
    required this.type,
    this.latencyMs,
    this.statusCode,
  });
}

/// فاحص صحة خادم قطفة والاتصال الفعلي بالإنترنت.
///
/// يعتمد على نقطة `/system/health` الخاصة بخادم قطفة كمصدر أساسي للحقيقة،
/// ولا يلجأ لفحص DNS عام إلا عند تعذر الوصول للخادم للتمييز الدقيق بين
/// انقطاع الإنترنت على الجهاز وبين توقف الخادم.
class ServerHealthChecker {
  final Dio _healthDio;
  final Duration slowThreshold;
  final Future<bool> Function()? _internetProbe;

  ServerHealthChecker({
    Dio? healthDio,
    this.slowThreshold = const Duration(milliseconds: 2500),
    Future<bool> Function()? internetReachabilityProbe,
  }) : _internetProbe = internetReachabilityProbe,
       _healthDio =
           healthDio ??
           Dio(
             BaseOptions(
               baseUrl:
                   (defaultTargetPlatform == TargetPlatform.android && !kIsWeb)
                   ? ApiEndpoints.baseUrl
                   : ApiEndpoints.desktopBaseUrl,
               connectTimeout: const Duration(seconds: 5),
               receiveTimeout: const Duration(seconds: 5),
               sendTimeout: const Duration(seconds: 5),
               headers: const {'Accept': 'application/json'},
             ),
           );

  Future<HealthCheckOutcome> check({CancelToken? cancelToken}) async {
    final sw = Stopwatch()..start();
    try {
      final response = await _healthDio.get<dynamic>(
        ApiEndpoints.systemHealth,
        cancelToken: cancelToken,
        options: Options(validateStatus: (_) => true),
      );
      sw.stop();

      final status = response.statusCode ?? 0;
      final latency = sw.elapsedMilliseconds;

      if (status >= 200 && status < 400) {
        if (latency >= slowThreshold.inMilliseconds) {
          return HealthCheckOutcome(
            type: HealthCheckResultType.serverSlow,
            latencyMs: latency,
            statusCode: status,
          );
        }
        return HealthCheckOutcome(
          type: HealthCheckResultType.online,
          latencyMs: latency,
          statusCode: status,
        );
      }

      if (status >= 500) {
        // الخادم ردّ برمز خطأ => الإنترنت يعمل لكن الخادم غير جاهز
        return HealthCheckOutcome(
          type: HealthCheckResultType.serverUnavailable,
          latencyMs: latency,
          statusCode: status,
        );
      }

      // أي استجابة HTTP أخرى من الخادم تعني أن الإنترنت والخادم متاحان
      return HealthCheckOutcome(
        type: HealthCheckResultType.online,
        latencyMs: latency,
        statusCode: status,
      );
    } on DioException catch (e) {
      sw.stop();
      if (e.type == DioExceptionType.badResponse) {
        final status = e.response?.statusCode ?? 503;
        return HealthCheckOutcome(
          type: status >= 500
              ? HealthCheckResultType.serverUnavailable
              : HealthCheckResultType.online,
          latencyMs: sw.elapsedMilliseconds,
          statusCode: status,
        );
      }

      // تعذر الوصول لخادم قطفة: نتحقق هل الإنترنت متاح أصلاً أم مقطوع
      final hasInternet = await _hasGeneralInternet();
      return HealthCheckOutcome(
        type: hasInternet
            ? HealthCheckResultType.serverUnavailable
            : HealthCheckResultType.offline,
        latencyMs: sw.elapsedMilliseconds,
      );
    } catch (_) {
      sw.stop();
      final hasInternet = await _hasGeneralInternet();
      return HealthCheckOutcome(
        type: hasInternet
            ? HealthCheckResultType.serverUnavailable
            : HealthCheckResultType.offline,
        latencyMs: sw.elapsedMilliseconds,
      );
    }
  }

  Future<bool> _hasGeneralInternet() async {
    if (_internetProbe != null) {
      try {
        return await _internetProbe();
      } catch (_) {
        return false;
      }
    }

    if (kIsWeb) {
      return false;
    }

    try {
      final result = await InternetAddress.lookup('one.one.one.one')
          .timeout(const Duration(seconds: 3));
      return result.isNotEmpty && result.first.rawAddress.isNotEmpty;
    } catch (_) {
      return false;
    }
  }

  void dispose() {
    _healthDio.close(force: true);
  }
}
