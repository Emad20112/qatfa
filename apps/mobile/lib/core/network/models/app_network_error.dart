/// تصنيف أخطاء الشبكة والتطبيق الموحد (10 فئات واضحة)
enum NetworkErrorCategory {
  /// انقطاع الإنترنت أو فشل الاتصال بالشبكة
  network,

  /// انتهاء مهلة الاتصال أو الاستجابة
  timeout,

  /// أخطاء الخادم (5xx)
  server,

  /// انتهاء الجلسة أو عدم صلاحية المصادقة (401)
  authentication,

  /// عدم امتلاك صلاحية تنفيذ العملية (403)
  authorization,

  /// بيانات غير صحيحة أدخلها المستخدم (400 / 422)
  validation,

  /// العنصر المطلوب غير موجود (404)
  notFound,

  /// تجاوز الحد المسموح من الطلبات (429)
  rateLimit,

  /// أخطاء منطق الأعمال (مثل نفاد الكمية أو تعارض 409)
  businessLogic,

  /// طلب ملغى عبر CancelToken
  cancelled,

  /// خطأ غير متوقع أو غير مصنف
  unknown,
}

/// سياق العملية لتخصيص الرسالة العربية المناسبة للمستخدم
enum NetworkOperationContext {
  general,
  auth,
  feed,
  search,
  markets,
  productDetail,
  booking,
  payment,
  profile,
  upload,
}

/// نموذج الخطأ الموحد في التطبيق.
///
/// يضمن عدم تسرب أي تفاصيل تقنية (مثل DioException أو SocketException أو
/// أرقام الحالة أو استعلامات SQL) إلى واجهة المستخدم.
class AppNetworkError implements Exception {
  final NetworkErrorCategory category;
  final String userMessage;
  final int? statusCode;
  final String? technicalDetail;
  final bool isRetryable;
  final int? retryAfterSeconds;
  final String? serverCode;

  const AppNetworkError({
    required this.category,
    required this.userMessage,
    this.statusCode,
    this.technicalDetail,
    this.isRetryable = false,
    this.retryAfterSeconds,
    this.serverCode,
  });

  bool get isOfflineOrUnreachable =>
      category == NetworkErrorCategory.network ||
      category == NetworkErrorCategory.timeout;

  bool get isServerIssue => category == NetworkErrorCategory.server;

  bool get isAuthExpired => category == NetworkErrorCategory.authentication;

  @override
  String toString() => userMessage;
}
