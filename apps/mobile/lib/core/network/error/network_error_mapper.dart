import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';

import '../../../data/services/network_exceptions.dart';
import '../models/app_network_error.dart';

/// محول الأخطاء المركزي (Error Mapper).
///
/// يحول أي استثناء تقني أو خطأ HTTP إلى [AppNetworkError] برسالة عربية واضحة
/// ومفهومة للمستخدم، مع حظر تسريب أي تفاصيل داخلية.
class NetworkErrorMapper {
  NetworkErrorMapper._();

  static final RegExp _arabicRegex = RegExp(r'[\u0600-\u06FF]');
  static final RegExp _forbiddenTechnicalRegex = RegExp(
    r'(exception|socket|dio|stack|trace|sql|select\s+|insert\s+|update\s+|delete\s+|drop\s+|table\s+|postgres|typeorm|redis|jwt|bearer|token|http://|https://|errno|os error|xmlhttprequest|format|typeerror|null check|undefined|internal server|bad gateway|service unavailable|gateway timeout|\b[45]\d{2}\b)',
    caseSensitive: false,
  );

  /// تحويل أي خطأ إلى [AppNetworkError] مناسب للسياق.
  static AppNetworkError map(
    Object error, {
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    if (error is AppNetworkError) {
      return error;
    }

    if (error is NetworkException) {
      return error.toAppError();
    }

    if (error is DioException) {
      return _mapDioException(error, context: context);
    }

    if (error is SocketException) {
      return AppNetworkError(
        category: NetworkErrorCategory.network,
        userMessage: _defaultMessage(NetworkErrorCategory.network, context),
        statusCode: 0,
        technicalDetail: 'SocketException',
        isRetryable: true,
      );
    }

    if (error is TimeoutException) {
      return AppNetworkError(
        category: NetworkErrorCategory.timeout,
        userMessage: _defaultMessage(NetworkErrorCategory.timeout, context),
        statusCode: 408,
        technicalDetail: 'TimeoutException',
        isRetryable: true,
      );
    }

    if (error is FormatException) {
      return AppNetworkError(
        category: NetworkErrorCategory.unknown,
        userMessage: _defaultMessage(NetworkErrorCategory.unknown, context),
        technicalDetail: 'FormatException',
        isRetryable: false,
      );
    }

    return AppNetworkError(
      category: NetworkErrorCategory.unknown,
      userMessage: _defaultMessage(NetworkErrorCategory.unknown, context),
      technicalDetail: error.runtimeType.toString(),
      isRetryable: false,
    );
  }

  /// إرجاع رسالة عربية آمنة مباشرة لأي خطأ.
  static String toUserMessage(
    Object error, {
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    return map(error, context: context).userMessage;
  }

  static AppNetworkError _mapDioException(
    DioException e, {
    required NetworkOperationContext context,
  }) {
    switch (e.type) {
      case DioExceptionType.cancel:
        return const AppNetworkError(
          category: NetworkErrorCategory.cancelled,
          userMessage: 'تم إلغاء الطلب',
          statusCode: -1,
          technicalDetail: 'DioCancel',
          isRetryable: false,
        );

      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.transformTimeout:
        return AppNetworkError(
          category: NetworkErrorCategory.timeout,
          userMessage: _defaultMessage(NetworkErrorCategory.timeout, context),
          statusCode: 408,
          technicalDetail: e.type.name,
          isRetryable: true,
        );

      case DioExceptionType.connectionError:
      case DioExceptionType.badCertificate:
        return AppNetworkError(
          category: NetworkErrorCategory.network,
          userMessage: _defaultMessage(NetworkErrorCategory.network, context),
          statusCode: 0,
          technicalDetail: e.type.name,
          isRetryable: true,
        );

      case DioExceptionType.badResponse:
        return _mapHttpStatus(
          statusCode: e.response?.statusCode,
          data: e.response?.data,
          headers: e.response?.headers,
          context: context,
        );

      case DioExceptionType.unknown:
        if (e.response != null) {
          return _mapHttpStatus(
            statusCode: e.response?.statusCode,
            data: e.response?.data,
            headers: e.response?.headers,
            context: context,
          );
        }
        final inner = e.error;
        if (inner is SocketException) {
          return AppNetworkError(
            category: NetworkErrorCategory.network,
            userMessage: _defaultMessage(NetworkErrorCategory.network, context),
            statusCode: 0,
            technicalDetail: 'UnknownSocketException',
            isRetryable: true,
          );
        }
        if (inner is FormatException) {
          return AppNetworkError(
            category: NetworkErrorCategory.unknown,
            userMessage: _defaultMessage(NetworkErrorCategory.unknown, context),
            technicalDetail: 'UnknownFormatException',
            isRetryable: false,
          );
        }
        return AppNetworkError(
          category: NetworkErrorCategory.unknown,
          userMessage: _defaultMessage(NetworkErrorCategory.unknown, context),
          technicalDetail: 'DioUnknown',
          isRetryable: false,
        );
    }
  }

  static AppNetworkError _mapHttpStatus({
    required int? statusCode,
    required dynamic data,
    Headers? headers,
    required NetworkOperationContext context,
  }) {
    final safeServerMsg = _extractSafeArabicMessage(data);
    final serverCode = _extractServerCode(data);
    final retryAfter = _extractRetryAfter(headers, data);

    if (statusCode == null) {
      return AppNetworkError(
        category: NetworkErrorCategory.unknown,
        userMessage: _defaultMessage(NetworkErrorCategory.unknown, context),
        technicalDetail: 'NullStatusCode',
      );
    }

    if (statusCode == 400 || statusCode == 422) {
      final isBusinessOutOfStock = _looksLikeOutOfStock(
        safeServerMsg,
        serverCode,
      );
      final category = isBusinessOutOfStock
          ? NetworkErrorCategory.businessLogic
          : NetworkErrorCategory.validation;
      return AppNetworkError(
        category: category,
        userMessage: safeServerMsg ?? _defaultMessage(category, context),
        statusCode: statusCode,
        serverCode: serverCode,
        isRetryable: false,
      );
    }

    if (statusCode == 401) {
      return AppNetworkError(
        category: NetworkErrorCategory.authentication,
        userMessage:
            safeServerMsg ??
            _defaultMessage(NetworkErrorCategory.authentication, context),
        statusCode: statusCode,
        serverCode: serverCode,
        isRetryable: false,
      );
    }

    if (statusCode == 403) {
      return AppNetworkError(
        category: NetworkErrorCategory.authorization,
        userMessage:
            safeServerMsg ??
            _defaultMessage(NetworkErrorCategory.authorization, context),
        statusCode: statusCode,
        serverCode: serverCode,
        isRetryable: false,
      );
    }

    if (statusCode == 404) {
      return AppNetworkError(
        category: NetworkErrorCategory.notFound,
        userMessage:
            safeServerMsg ??
            _defaultMessage(NetworkErrorCategory.notFound, context),
        statusCode: statusCode,
        serverCode: serverCode,
        isRetryable: false,
      );
    }

    if (statusCode == 409) {
      return AppNetworkError(
        category: NetworkErrorCategory.businessLogic,
        userMessage:
            safeServerMsg ??
            _defaultMessage(NetworkErrorCategory.businessLogic, context),
        statusCode: statusCode,
        serverCode: serverCode,
        isRetryable: false,
      );
    }

    if (statusCode == 429) {
      return AppNetworkError(
        category: NetworkErrorCategory.rateLimit,
        userMessage: _defaultMessage(NetworkErrorCategory.rateLimit, context),
        statusCode: statusCode,
        retryAfterSeconds: retryAfter,
        serverCode: serverCode,
        isRetryable: true,
      );
    }

    if (statusCode >= 500) {
      return AppNetworkError(
        category: NetworkErrorCategory.server,
        userMessage: _defaultMessage(NetworkErrorCategory.server, context),
        statusCode: statusCode,
        serverCode: serverCode,
        isRetryable: true,
      );
    }

    return AppNetworkError(
      category: NetworkErrorCategory.unknown,
      userMessage: _defaultMessage(NetworkErrorCategory.unknown, context),
      statusCode: statusCode,
      serverCode: serverCode,
      isRetryable: false,
    );
  }

  /// استخراج رسالة خادم عربية فقط إذا كانت آمنة وخالية من أي تفاصيل تقنية.
  static String? _extractSafeArabicMessage(dynamic data) {
    if (data is! Map) return null;

    dynamic rawMsg = data['message'];
    if ((rawMsg == null || rawMsg.toString().trim().isEmpty) &&
        data['error'] is Map) {
      rawMsg = (data['error'] as Map)['message'];
    }

    String? candidate;
    if (rawMsg is List && rawMsg.isNotEmpty) {
      candidate = rawMsg.map((e) => e.toString().trim()).join('، ');
    } else if (rawMsg != null) {
      candidate = rawMsg.toString().trim();
    }

    if (candidate == null || candidate.isEmpty || candidate.length > 180) {
      return null;
    }

    if (!_arabicRegex.hasMatch(candidate)) {
      return null;
    }

    if (_forbiddenTechnicalRegex.hasMatch(candidate)) {
      return null;
    }

    return candidate;
  }

  static String? _extractServerCode(dynamic data) {
    if (data is! Map) return null;
    final code =
        data['code'] ??
        (data['error'] is Map ? (data['error'] as Map)['code'] : null);
    return code?.toString();
  }

  static int? _extractRetryAfter(Headers? headers, dynamic data) {
    final headerVal = headers?.value('retry-after');
    if (headerVal != null) {
      final parsed = int.tryParse(headerVal.trim());
      if (parsed != null && parsed > 0) return parsed;
    }
    if (data is Map && data['retryAfterSeconds'] is num) {
      return (data['retryAfterSeconds'] as num).toInt();
    }
    return null;
  }

  static bool _looksLikeOutOfStock(String? msg, String? code) {
    final upperCode = code?.toUpperCase() ?? '';
    if (upperCode.contains('STOCK') || upperCode.contains('QUANTITY')) {
      return true;
    }
    if (msg == null) return false;
    return msg.contains('نفد') ||
        msg.contains('الكمية') ||
        msg.contains('غير متوفر');
  }

  static String _defaultMessage(
    NetworkErrorCategory category,
    NetworkOperationContext context,
  ) {
    switch (category) {
      case NetworkErrorCategory.network:
        if (context == NetworkOperationContext.payment) {
          return 'انقطع الاتصال أثناء التحقق من العملية، يرجى التحقق من حالة الطلب قبل إعادة المحاولة';
        }
        if (context == NetworkOperationContext.auth) {
          return 'تعذر الاتصال بالخادم، تحقق من اتصالك بالإنترنت وحاول مجدداً';
        }
        return 'تحقق من اتصالك بالإنترنت وحاول مجدداً';

      case NetworkErrorCategory.timeout:
        if (context == NetworkOperationContext.payment) {
          return 'استغرقت العملية وقتاً أطول من المعتاد، يرجى التحقق من حالة الطلب قبل المحاولة مجدداً';
        }
        if (context == NetworkOperationContext.upload) {
          return 'استغرق رفع الملف وقتاً أطول من المعتاد، تحقق من سرعة الاتصال وحاول مجدداً';
        }
        if (context == NetworkOperationContext.auth) {
          return 'انتهت مهلة الاتصال بالخادم، يرجى إعادة المحاولة';
        }
        return 'استغرق الطلب وقتاً أطول من المعتاد';

      case NetworkErrorCategory.server:
        return 'حدثت مشكلة مؤقتة، حاول بعد قليل';

      case NetworkErrorCategory.authentication:
        if (context == NetworkOperationContext.auth) {
          return 'رمز التحقق غير صحيح أو انتهت صلاحيته';
        }
        return 'انتهت جلستك، يرجى تسجيل الدخول مجدداً';

      case NetworkErrorCategory.authorization:
        return 'لا يمكنك تنفيذ هذا الإجراء';

      case NetworkErrorCategory.validation:
        return 'يرجى مراجعة البيانات المدخلة';

      case NetworkErrorCategory.notFound:
        return 'العنصر المطلوب غير متاح';

      case NetworkErrorCategory.rateLimit:
        return 'يرجى الانتظار قليلاً قبل المحاولة مجدداً';

      case NetworkErrorCategory.businessLogic:
        if (context == NetworkOperationContext.booking ||
            context == NetworkOperationContext.productDetail) {
          return 'عذراً، الكمية المطلوبة غير متوفرة';
        }
        return 'تعذر إتمام الطلب بسبب تعارض في البيانات الحالية';

      case NetworkErrorCategory.cancelled:
        return 'تم إلغاء الطلب';

      case NetworkErrorCategory.unknown:
        return 'حدث خطأ غير متوقع، يرجى المحاولة مجدداً';
    }
  }
}
