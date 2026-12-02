import 'package:flutter/material.dart';

/// الثوابت غير المتغيّرة لميزة العروض: النصوص، الخيارات، الأنماط اللونية.
///
/// لا تُوضع هنا أي بيانات تأتي من الخادم. كل حالة/سعر/تاريخ يُقرأ من الـ API.
class OfferConstants {
  OfferConstants._();

  // ── أنواع وحالات العرض (تطابق enums الخادم حرفياً) ──
  static const String typeVip = 'VIP';
  static const String typeStandard = 'STANDARD';

  static const String targetExisting = 'EXISTING_PRODUCT';
  static const String targetNew = 'NEW_PRODUCT';

  static const String statusPending = 'PENDING';
  static const String statusApproved = 'APPROVED';
  static const String statusRejected = 'REJECTED';
  static const String statusCancelled = 'CANCELLED';
  static const String statusExpired = 'EXPIRED';

  /// الحدود التي يفرضها الخادم فعلياً — تُستخدم للتحقق المبكر فقط.
  static const int maxOfferTextLength = 500;
  static const int maxProductTitleLength = 120;

  /// تبويبات صفحة العروض العامة.
  static const List<OfferTab> publicTabs = [
    OfferTab(key: 'ALL', label: 'الكل'),
    OfferTab(key: typeVip, label: 'VIP', icon: Icons.workspace_premium_rounded),
    OfferTab(key: typeStandard, label: 'عادي'),
  ];

  // ── نصوص الواجهة الثابتة ──
  static const String offersTitle = 'العروض';
  static const String sellerOffersTitle = 'عروضي';
  static const String createOfferTitle = 'طلب عرض جديد';
  static const String addOffer = 'إضافة عرض';
  static const String vipSectionTitle = 'عروض VIP';
  static const String vipSuggestionsTitle = 'اقتراحات اليوم المميزة';
  static const String seeAllOffers = 'كل العروض';
  static const String notPublishedNotice =
      'لن يظهر العرض للمشترين قبل اعتماد الإدارة. لن يتغير سعر منتجك المنشور.';
  static const String vipDurationNotice =
      'VIP يظهر في صفحة العروض والبانر والاقتراحات بالرئيسية. '
      'مدة العرض 48 ساعة تبدأ من لحظة الاعتماد لا الإرسال.';
  static const String standardPlacementNotice =
      'العرض العادي يظهر في صفحة العروض فقط.';
  static const String newProductPublishNotice =
      'سيُنشر المنتج تلقائياً عند اعتماد العرض، ضمن نفس العملية.';

  static const String emptyOffers = 'لا توجد عروض سارية حالياً';
  static const String emptyVipOffers = 'لا توجد عروض VIP نشطة الآن';
  static const String emptyOffersHint =
      'تُعرض العروض فقط بعد اعتماد الإدارة وبقاء صلاحيتها سارية.';
  static const String emptySellerOffers = 'لا توجد طلبات عروض بعد';
  static const String emptySellerOffersHint =
      'أضف عرضاً على منتج قائم أو لمنتج جديد. لن يظهر للمشترين قبل اعتماد الإدارة.';

  static const String loadError =
      'تعذر تحميل العروض. تحقق من الاتصال وحاول مجدداً.';
  static const String sellerLoadError =
      'تعذر تحميل عروضك. تحقق من الاتصال وحاول مجدداً.';
  static const String expiredOffer =
      'هذا العرض لم يعد متاحاً أو انتهت صلاحيته.';
  static const String submitError =
      'تعذر إرسال الطلب. قد يكون هناك عرض سارٍ على المنتج نفسه أو بيانات غير صالحة.';
  static const String retry = 'إعادة المحاولة';
  static const String refresh = 'تحديث';

  static const String cancelApprovedTitle = 'إيقاف العرض';
  static const String cancelApprovedBody =
      'سيتوقف عرض هذا العرض فوراً ويختفي من واجهات المشترين. هل تريد المتابعة؟';
  static const String cancelPendingBody =
      'سيُلغى طلب العرض المعلق. هل تريد المتابعة؟';
  static const String back = 'تراجع';
  static const String confirm = 'تأكيد';

  static const String detailNote =
      'الشراء بالاستلام المباشر من مفرش المقاوتي. انتهاء العرض محسوب على '
      'الخادم ويختفي تلقائياً عند انتهاء صلاحيته.';

  static const String offerLabel = 'عرض VIP';
  static const String standardLabel = 'عرض عادي';
}

/// وصف تبويب واحد في صفحة العروض.
class OfferTab {
  final String key;
  final String label;
  final IconData? icon;

  const OfferTab({required this.key, required this.label, this.icon});
}

/// ألوان الحالة تُشتق من رمز التصميم المركزي (لا HEX محلي متناثر في الصفحات).
class OfferStatusStyle {
  final Color background;
  final Color foreground;
  final String label;

  const OfferStatusStyle({
    required this.background,
    required this.foreground,
    required this.label,
  });
}
