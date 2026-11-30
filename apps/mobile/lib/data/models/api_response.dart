/// نموذج استجابة واجهة برمجة التطبيقات الموحد (Standard ApiResponse)
/// متوافق 100% مع عقد خادم NestJS:
/// {
///   "success": true,
///   "statusCode": 200,
///   "message": "...",
///   "data": ...,
///   "meta": ...,
///   "pagination": ...,
///   "error": null
/// }
class ApiResponse<T> {
  final bool success;
  final int statusCode;
  final String message;
  final T? data;
  final Map<String, dynamic>? meta;
  final Map<String, dynamic>? pagination;
  final dynamic error;

  const ApiResponse({
    required this.success,
    required this.statusCode,
    required this.message,
    this.data,
    this.meta,
    this.pagination,
    this.error,
  });

  bool get isSuccess => success && statusCode >= 200 && statusCode < 300;
  bool get hasData => data != null;

  factory ApiResponse.fromJson(
    Map<String, dynamic> json,
    T Function(dynamic rawData) fromJsonT,
  ) {
    final rawData = json['data'];
    return ApiResponse<T>(
      success: json['success'] as bool? ?? true,
      statusCode: (json['statusCode'] as num?)?.toInt() ?? 200,
      message: (json['message'] as String?) ?? '',
      data: rawData != null ? fromJsonT(rawData) : null,
      meta: json['meta'] as Map<String, dynamic>?,
      pagination: json['pagination'] as Map<String, dynamic>?,
      error: json['error'],
    );
  }

  /// استخراج مصفوفة كائنات من حقل `data`
  factory ApiResponse.fromJsonList(
    Map<String, dynamic> json,
    T Function(List<dynamic> rawList) fromJsonListT,
  ) {
    final rawData = json['data'];
    final list = rawData is List ? rawData : const [];
    return ApiResponse<T>(
      success: json['success'] as bool? ?? true,
      statusCode: (json['statusCode'] as num?)?.toInt() ?? 200,
      message: (json['message'] as String?) ?? '',
      data: fromJsonListT(list),
      meta: json['meta'] as Map<String, dynamic>?,
      pagination: json['pagination'] as Map<String, dynamic>?,
      error: json['error'],
    );
  }
}
