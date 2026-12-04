import 'package:dio/dio.dart';

import '../../core/network/error/network_error_mapper.dart';
import '../../core/network/models/app_network_error.dart';

/// استثناءات الشبكة والاتصال الموحدة.
///
/// يحافظ على التوافق مع الاستدعاءات الحالية ويربطها مباشرة بـ [AppNetworkError]
/// و[NetworkErrorMapper] لضمان عدم تسريب أي تفاصيل تقنية للمستخدم.
class NetworkException implements Exception {
  final String message;
  final int? statusCode;
  final dynamic originalError;
  final NetworkErrorCategory category;
  final bool isRetryable;

  const NetworkException({
    required this.message,
    this.statusCode,
    this.originalError,
    this.category = NetworkErrorCategory.unknown,
    this.isRetryable = false,
  });

  factory NetworkException.fromDioError(
    DioException dioError, {
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    final mapped = NetworkErrorMapper.map(dioError, context: context);
    return NetworkException.fromAppError(mapped);
  }

  factory NetworkException.fromAppError(AppNetworkError error) {
    return NetworkException(
      message: error.userMessage,
      statusCode: error.statusCode,
      category: error.category,
      isRetryable: error.isRetryable,
    );
  }

  factory NetworkException.fromError(
    Object error, {
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    if (error is NetworkException) return error;
    final mapped = NetworkErrorMapper.map(error, context: context);
    return NetworkException.fromAppError(mapped);
  }

  AppNetworkError toAppError() => AppNetworkError(
    category: category,
    userMessage: message,
    statusCode: statusCode,
    isRetryable: isRetryable,
  );

  @override
  String toString() => message;
}
