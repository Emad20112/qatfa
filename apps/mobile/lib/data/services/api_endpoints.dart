import 'package:flutter/foundation.dart';

/// الثوابت وعناوين الـ API الخاصة بمنصة قطفة
/// يدعم تحديد عنوان الخادم عند البناء عبر --dart-define=API_BASE_URL=https://qatfa-black.vercel.app/api/v1
class ApiEndpoints {
  ApiEndpoints._();

  /// قراءة العنوان من متغيرات البناء (Compile-Time Environment)
  static const String _envBaseUrl = String.fromEnvironment('API_BASE_URL');

  /// العنوان الإنتاجي الرسمي المؤمّن بتشفير HTTPS
  static const String productionBaseUrl =
      'https://qatfa-black.vercel.app/api/v1';

  /// عنوان محاكي أندرويد الافتراضي لبيئة التطوير
  static const String devAndroidBaseUrl = 'http://10.0.2.2:3000/api/v1';

  /// عنوان الحاسوب الشخصي / سطح المكتب لبيئة التطوير
  static const String devDesktopBaseUrl = 'http://localhost:3000/api/v1';

  /// عنوان الخادم الفعلي المعتمد وفق البيئة والمنصة
  static String get baseUrl {
    if (_envBaseUrl.isNotEmpty) {
      _validateUrlForEnvironment(_envBaseUrl);
      return _envBaseUrl;
    }

    if (kReleaseMode) {
      return productionBaseUrl;
    }

    return devAndroidBaseUrl;
  }

  /// عنوان الخادم لتطبيقات سطح المكتب والمتصفح
  static String get desktopBaseUrl {
    if (_envBaseUrl.isNotEmpty) {
      _validateUrlForEnvironment(_envBaseUrl);
      return _envBaseUrl;
    }

    if (kReleaseMode) {
      return productionBaseUrl;
    }

    return devDesktopBaseUrl;
  }

  /// التحقق من أمان العنوان في بيئة الإنتاج لمنع تسريب روابط HTTP غير مشفرة
  static void _validateUrlForEnvironment(String url) {
    if (kReleaseMode) {
      final isSecure = url.startsWith('https://');
      final isLocalhost = url.contains('localhost') ||
          url.contains('127.0.0.1') ||
          url.contains('10.0.2.2');
      if (!isSecure || isLocalhost) {
        throw StateError(
          'Security Violation: Production Release builds MUST use HTTPS and cannot connect to local hosts ($url)',
        );
      }
    }
  }

  // نقاط نهاية عروض القطفات (Daily Drops & Products)
  static const String dailyDrops = '/products/daily-drops';
  static const String feed = '/products/feed';
  static const String searchProducts = '/products/search';
  static const String productDetail = '/products';

  // نقاط نهاية الأسواق والمفارش (Markets & Stalls)
  static const String markets = '/stores/markets';
  static const String stalls = '/stores';
  static const String storeDetail = '/stores';
  static const String toggleStoreStatus = '/stores/my-store/toggle-status';
  static const String sellerPresets = '/stores/presets';

  // التوثيق وإدارة الجلسات (المصادقة عبر OTP فقط)
  static const String authRequestOtp = '/auth/request-otp';
  static const String authVerifyOtp = '/auth/verify-otp';
  static const String authOtpRequest = '/auth/otp/request';
  static const String authOtpVerify = '/auth/otp/verify';
  static const String authRefresh = '/auth/refresh';
  static const String authLogout = '/auth/logout';
  static const String authLogoutAll = '/auth/logout-all';
  static const String authSessions = '/auth/sessions';
  static const String authMe = '/auth/me';

  // النظام والإصدارات والصحة
  static const String systemAppVersion = '/system/app-version';
  static const String systemHealth = '/system/health';
  static const String systemReadiness = '/system/readiness';

  // البلاغات والتقييمات
  static const String feedbackReports = '/feedback/reports';
  static const String feedbackReviews = '/feedback/reviews';

  // التخزين السحابي
  static const String storagePresign = '/storage/presign-upload';
}
