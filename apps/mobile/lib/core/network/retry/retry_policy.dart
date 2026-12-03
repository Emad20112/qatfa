import 'dart:async';
import 'dart:math';

import 'package:dio/dio.dart';

import '../error/network_error_mapper.dart';
import '../logging/network_logger.dart';
import '../models/app_network_error.dart';
import '../models/network_log_entry.dart';

/// سياسة إعادة المحاولة الآمنة للطلبات الشبكية.
///
/// القاعدة الأمنية الحاكمة:
/// - الطلبات الآمنة (`GET`, `HEAD`, `OPTIONS`) يُعاد تنفيذها تلقائياً عند
///   انقطاع الشبكة أو المهلة أو أخطاء الخادم المؤقتة (502/503/504/500).
/// - الطلبات المعدِّلة (`POST`, `PUT`, `PATCH`, `DELETE`) لا تُعاد تلقائياً
///   مطلقاً إلا إذا وُجد `Idempotency-Key` صريح أو أُذن لها صراحةً، منعاً لتكرار
///   الحجوزات أو الطلبات أو عمليات الدفع.
class RetryPolicy {
  final int maxAttempts;
  final Duration baseDelay;
  final Duration maxDelay;
  final NetworkLogger _logger;

  RetryPolicy({
    this.maxAttempts = 3,
    this.baseDelay = const Duration(milliseconds: 400),
    this.maxDelay = const Duration(seconds: 4),
    NetworkLogger? logger,
  }) : _logger = logger ?? NetworkLogger.instance;

  static final RetryPolicy standard = RetryPolicy();

  /// التحقق مما إذا كان نوع الطلب آمناً لإعادة المحاولة التلقائية.
  static bool isMethodSafeToAutoRetry(
    String method, {
    bool hasIdempotencyKey = false,
    bool explicitlySafe = false,
  }) {
    final upper = method.toUpperCase();
    if (upper == 'GET' || upper == 'HEAD' || upper == 'OPTIONS') {
      return true;
    }
    return hasIdempotencyKey || explicitlySafe;
  }

  /// التحقق مما إذا كان الخطأ مؤقتاً ويستحق إعادة المحاولة.
  static bool isTransientError(AppNetworkError error) {
    switch (error.category) {
      case NetworkErrorCategory.network:
      case NetworkErrorCategory.timeout:
      case NetworkErrorCategory.server:
        return true;
      case NetworkErrorCategory.rateLimit:
        return (error.retryAfterSeconds ?? 5) <= 3;
      case NetworkErrorCategory.authentication:
      case NetworkErrorCategory.authorization:
      case NetworkErrorCategory.validation:
      case NetworkErrorCategory.notFound:
      case NetworkErrorCategory.businessLogic:
      case NetworkErrorCategory.cancelled:
      case NetworkErrorCategory.unknown:
        return false;
    }
  }

  /// حساب مدة الانتظار باستخدام Exponential Backoff مع Jitter خفيف.
  Duration computeDelay(int attemptIndex, {int? retryAfterSeconds}) {
    if (retryAfterSeconds != null && retryAfterSeconds > 0) {
      final serverWait = Duration(seconds: retryAfterSeconds);
      return serverWait > maxDelay ? maxDelay : serverWait;
    }
    final expMs = baseDelay.inMilliseconds * pow(2, attemptIndex).toInt();
    final cappedMs = min(expMs, maxDelay.inMilliseconds);
    final jitterMs = (cappedMs * 0.15).round();
    return Duration(milliseconds: cappedMs + jitterMs);
  }

  /// تنفيذ عملية مع تطبيق سياسة إعادة المحاولة الآمنة.
  Future<T> execute<T>({
    required String method,
    required String path,
    required Future<T> Function(int attempt) action,
    CancelToken? cancelToken,
    bool allowRetry = true,
    bool hasIdempotencyKey = false,
    bool explicitlySafe = false,
    NetworkOperationContext context = NetworkOperationContext.general,
    Future<void> Function(Duration)? sleeper,
  }) async {
    final canRetryMethod =
        allowRetry &&
        isMethodSafeToAutoRetry(
          method,
          hasIdempotencyKey: hasIdempotencyKey,
          explicitlySafe: explicitlySafe,
        );
    final effectiveMaxAttempts = canRetryMethod ? maxAttempts : 1;
    final sleep = sleeper ?? ((Duration d) => Future<void>.delayed(d));

    int attempt = 0;
    while (true) {
      attempt += 1;
      if (cancelToken?.isCancelled ?? false) {
        throw const AppNetworkError(
          category: NetworkErrorCategory.cancelled,
          userMessage: 'تم إلغاء الطلب',
          statusCode: -1,
          technicalDetail: 'CancelTokenCancelled',
        );
      }

      try {
        return await action(attempt);
      } catch (err) {
        final mapped = NetworkErrorMapper.map(err, context: context);
        final shouldRetry =
            attempt < effectiveMaxAttempts &&
            !(cancelToken?.isCancelled ?? false) &&
            isTransientError(mapped);

        if (!shouldRetry) {
          rethrow;
        }

        final delay = computeDelay(
          attempt - 1,
          retryAfterSeconds: mapped.retryAfterSeconds,
        );
        _logger.log(
          NetworkLogEntry(
            timestamp: DateTime.now(),
            eventType: NetworkLogEventType.requestRetry,
            method: method.toUpperCase(),
            path: path,
            statusCode: mapped.statusCode,
            attempt: attempt,
            errorCategory: mapped.category,
            note: 'Retrying after ${delay.inMilliseconds}ms',
          ),
        );
        await sleep(delay);
      }
    }
  }
}

/// حارس لمنع تكرار الطلبات المتزامنة لنفس العملية (Single-Flight / Deduplication).
class InFlightOperationGuard {
  final Map<String, Future<dynamic>> _inFlight = {};

  bool isRunning(String key) => _inFlight.containsKey(key);

  Future<T> run<T>(String key, Future<T> Function() action) {
    final existing = _inFlight[key];
    if (existing != null) {
      return existing.then((value) => value as T);
    }

    final future = action().whenComplete(() {
      _inFlight.remove(key);
    });
    _inFlight[key] = future;
    return future;
  }
}
