import 'package:flutter/foundation.dart';

/// الثوابت وعناوين الـ API الخاصة بمنصة قطفة
/// يستخدم خادم Vercel افتراضياً في جميع أوضاع البناء. يمكن اختيار خادم آخر
/// صراحةً عبر --dart-define=API_BASE_URL=... أثناء التطوير.
class ApiEndpoints {
  ApiEndpoints._();

  /// قراءة العنوان من متغيرات البناء (Compile-Time Environment)
  static const String _envBaseUrl = String.fromEnvironment('API_BASE_URL');

  /// العنوان الإنتاجي الرسمي المؤمّن بتشفير HTTPS
  static const String productionBaseUrl =
      'https://qatfa-black.vercel.app/api/v1';

  /// عنوان محاكي أندرويد للاستخدام المحلي الصريح فقط عبر API_BASE_URL
  static const String devAndroidBaseUrl = 'http://10.0.2.2:3000/api/v1';

  /// عنوان الحاسوب الشخصي / سطح المكتب للاستخدام المحلي الصريح فقط
  static const String devDesktopBaseUrl = 'http://localhost:3000/api/v1';

  /// عنوان الخادم الافتراضي؛ لا يتغير إلى عنوان محلي في وضع Debug.
  static String get baseUrl {
    if (_envBaseUrl.isNotEmpty) {
      _validateUrlForEnvironment(_envBaseUrl);
      return _envBaseUrl;
    }

    return productionBaseUrl;
  }

  /// عنوان الخادم لتطبيقات سطح المكتب والمتصفح؛ الإنتاج هو الافتراضي أيضاً.
  static String get desktopBaseUrl {
    if (_envBaseUrl.isNotEmpty) {
      _validateUrlForEnvironment(_envBaseUrl);
      return _envBaseUrl;
    }

    return productionBaseUrl;
  }

  /// التحقق من أمان العنوان في بيئة الإنتاج لمنع تسريب روابط HTTP غير مشفرة
  static void _validateUrlForEnvironment(String url) {
    if (kReleaseMode) {
      final isSecure = url.startsWith('https://');
      final isLocalhost =
          url.contains('localhost') ||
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
  static const String authBypassOtp = '/auth/bypass-otp';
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

  // المتابعة والمفضلة (Follow & Favorites)
  static String storeFollow(String storeId) => '/stores/$storeId/follow';
  static const String myFollowing = '/me/following';
  static String toggleFavorite(String targetType, String targetId) =>
      '/favorites/$targetType/$targetId';
  static const String myFavorites = '/me/favorites';
  static String storeProducts(String idOrSlug) => '/stores/$idOrSlug/products';

  // طلبات الحجز (Booking Requests)
  static const String bookingRequests = '/bookings/requests';
  static const String myBookingRequests = '/bookings/requests/me';
  static const String sellerBookingInbox = '/bookings/requests/inbox';
  static String withdrawBookingRequest(String id) =>
      '/bookings/requests/$id/withdraw';
  static String markBookingRequestSeen(String id) =>
      '/bookings/requests/$id/seen';

  // تتبع المشاهدات والتواصل
  static String trackProductView(String productId) =>
      '/products/$productId/view';
  static const String trackLead = '/leads';

  // مركز تفاعلات البائع (Seller Interactions Center)
  static const String sellerInteractionsSummary =
      '/seller/interactions/summary';
  static const String sellerInteractionsViews = '/seller/interactions/views';
  static const String sellerInteractionsFavorites =
      '/seller/interactions/favorites';
  static const String sellerInteractionsLeads = '/seller/interactions/leads';
  static const String sellerInteractionsReviews =
      '/seller/interactions/reviews';
  static const String sellerInteractionsReports =
      '/seller/interactions/reports';
  static const String sellerInteractionsFollowers =
      '/seller/interactions/followers';

  // الإشعارات داخل التطبيق (In-App Notifications)
  static const String notifications = '/notifications';
  static String markNotificationRead(String id) => '/notifications/$id/read';
  static const String markAllNotificationsRead = '/notifications/read-all';
  static const String notificationsUnreadCount = '/notifications/unread-count';

  // المتجر والخرائط (Store & Maps)
  // ملاحظة: sellerPresets وtoggleStoreStatus معرّفان أعلاه بالقيمة المطابقة
  // للخادم الفعلي (`/stores/my-store/toggle-status`)؛ لا نكرّرهما هنا.
  static const String saveMyLocation = '/stores/me/location';
  static String marketMap(String marketId) => '/geo/markets/$marketId/map';

  // العروض (Offers) — عام وبائع
  static const String publicOffers = '/offers';
  static const String publicVipOffers = '/offers/vip';
  static String publicOfferDetail(String id) => '/offers/$id';
  static const String sellerOffers = '/seller/offers';
  static const String sellerOfferProducts = '/seller/offers/products';
  static String cancelSellerOffer(String id) => '/seller/offers/$id';

  // التخزين السحابي
  static const String storagePresign = '/storage/presign-upload';

  // فيديوهات المنتجات (Product Videos)
  static const String sellerVideoPolicy = '/products/video/policy';
  static String productVideoUploadSession(String productId) =>
      '/products/$productId/video/upload-session';
  static String productVideoComplete(String productId) =>
      '/products/$productId/video/complete';
  static String productVideo(String productId) => '/products/$productId/video';
}
