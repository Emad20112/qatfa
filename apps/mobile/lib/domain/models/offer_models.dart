/// نماذج العروض الخادمية (Offers) — مصدر الحقيقة السعري للعرض.
///
/// لا يحسب أي سعر أو صلاحية هنا؛ كل القيم تأتي من الخادم.
library;

class OfferStoreSummary {
  final String id;
  final String storeName;
  final String? slug;
  final String? stallNumber;
  final String? stallLandmark;
  final String? marketName;
  final bool isVerifiedBadge;
  final double? averageRating;

  const OfferStoreSummary({
    required this.id,
    required this.storeName,
    this.slug,
    this.stallNumber,
    this.stallLandmark,
    this.marketName,
    this.isVerifiedBadge = false,
    this.averageRating,
  });

  factory OfferStoreSummary.fromJson(Map<String, dynamic> json) {
    return OfferStoreSummary(
      id: json['id']?.toString() ?? '',
      storeName: json['storeName']?.toString() ?? 'مقاوتي',
      slug: json['slug']?.toString(),
      stallNumber: json['stallNumber']?.toString(),
      stallLandmark: json['stallLandmark']?.toString(),
      marketName: json['marketName']?.toString(),
      isVerifiedBadge: json['isVerifiedBadge'] as bool? ?? false,
      averageRating: (json['averageRating'] as num?)?.toDouble(),
    );
  }
}

class OfferProductSummary {
  final String? id;
  final String title;
  final String qatType;
  final String? qualityGrade;
  final List<String> images;
  final num? basePrice;
  final String? harvestRegion;
  final String? harvestTime;
  final String? stockStatus;

  const OfferProductSummary({
    this.id,
    required this.title,
    required this.qatType,
    this.qualityGrade,
    this.images = const [],
    this.basePrice,
    this.harvestRegion,
    this.harvestTime,
    this.stockStatus,
  });

  factory OfferProductSummary.fromJson(Map<String, dynamic> json) {
    return OfferProductSummary(
      id: json['id']?.toString(),
      title: json['title']?.toString() ?? 'قطفة',
      qatType: json['qatType']?.toString() ?? '',
      qualityGrade: json['qualityGrade']?.toString(),
      images:
          (json['images'] as List?)?.map((e) => e.toString()).toList() ??
          const [],
      basePrice: json['basePrice'] as num?,
      harvestRegion: json['harvestRegion']?.toString(),
      harvestTime: json['harvestTime']?.toString(),
      stockStatus: json['stockStatus']?.toString(),
    );
  }
}

/// عرض عام معتمد وساري كما يعيده الخادم.
class PublicOffer {
  final String id;
  final String? productId;
  final String offerType; // VIP | STANDARD
  final String offerText;
  final num originalPrice;
  final num offerPrice;
  final String currency;
  final String priceUnit;
  final List<String> images;
  final DateTime? startsAt;
  final DateTime? expiresAt;
  final OfferStoreSummary? store;
  final OfferProductSummary? product;

  const PublicOffer({
    required this.id,
    this.productId,
    required this.offerType,
    required this.offerText,
    required this.originalPrice,
    required this.offerPrice,
    required this.currency,
    required this.priceUnit,
    this.images = const [],
    this.startsAt,
    this.expiresAt,
    this.store,
    this.product,
  });

  bool get isVip => offerType == 'VIP';

  int get discountPercent {
    if (originalPrice <= 0) return 0;
    return (((originalPrice - offerPrice) / originalPrice) * 100).round();
  }

  /// الوقت المتبقي محسوب من ساعة الخادم عند الجلب، ويُعرض للاسترشاد فقط؛
  /// إخفاء العرض عند انتهاء صلاحيته يجري على الخادم أيضاً.
  Duration get remaining {
    if (expiresAt == null) return Duration.zero;
    final diff = expiresAt!.difference(DateTime.now());
    return diff.isNegative ? Duration.zero : diff;
  }

  String get remainingLabel {
    final r = remaining;
    if (expiresAt == null) return '';
    if (r.inHours >= 1) {
      return 'متبقي ${r.inHours} س و${r.inMinutes % 60} د';
    }
    if (r.inMinutes >= 1) return 'متبقي ${r.inMinutes} دقيقة';
    return 'ينتهي خلال لحظات';
  }

  String? get imageUrl {
    if (images.isNotEmpty) return images.first;
    if (product != null && product!.images.isNotEmpty) {
      return product!.images.first;
    }
    return null;
  }

  factory PublicOffer.fromJson(Map<String, dynamic> json) {
    final storeJson = json['store'];
    final productJson = json['product'];
    return PublicOffer(
      id: json['id']?.toString() ?? '',
      productId: json['productId']?.toString(),
      offerType: json['offerType']?.toString() ?? 'STANDARD',
      offerText: json['offerText']?.toString() ?? '',
      originalPrice: (json['originalPrice'] as num?) ?? 0,
      offerPrice: (json['offerPrice'] as num?) ?? 0,
      currency: json['currency']?.toString() ?? 'YER_OLD',
      priceUnit: json['priceUnit']?.toString() ?? 'حبة',
      images:
          (json['images'] as List?)?.map((e) => e.toString()).toList() ??
          const [],
      startsAt: _parseDate(json['startsAt']),
      expiresAt: _parseDate(json['expiresAt']),
      store: storeJson is Map
          ? OfferStoreSummary.fromJson(Map<String, dynamic>.from(storeJson))
          : null,
      product: productJson is Map
          ? OfferProductSummary.fromJson(Map<String, dynamic>.from(productJson))
          : null,
    );
  }
}

/// طلب عرض كما يراه البائع.
class SellerOffer {
  final String id;
  final String targetType; // EXISTING_PRODUCT | NEW_PRODUCT
  final String? productId;
  final String? createdProductId;
  final String offerType;
  final String offerText;
  final num originalPrice;
  final num offerPrice;
  final String priceUnit;
  final List<String> images;
  final String status;
  final String? adminNotes;
  final DateTime? startsAt;
  final DateTime? expiresAt;
  final DateTime? submittedAt;
  final String? productTitle;

  const SellerOffer({
    required this.id,
    required this.targetType,
    this.productId,
    this.createdProductId,
    required this.offerType,
    required this.offerText,
    required this.originalPrice,
    required this.offerPrice,
    required this.priceUnit,
    this.images = const [],
    required this.status,
    this.adminNotes,
    this.startsAt,
    this.expiresAt,
    this.submittedAt,
    this.productTitle,
  });

  bool get isVip => offerType == 'VIP';
  bool get isPending => status == 'PENDING';
  bool get isApproved => status == 'APPROVED';
  bool get isRejected => status == 'REJECTED';
  bool get isCancellable => status == 'PENDING' || status == 'APPROVED';

  String get statusLabel {
    switch (status) {
      case 'PENDING':
        return 'قيد المراجعة';
      case 'APPROVED':
        return isVip ? 'معتمد • VIP' : 'معتمد';
      case 'REJECTED':
        return 'مرفوض';
      case 'CANCELLED':
        return 'ملغي';
      case 'EXPIRED':
        return 'منتهي';
      default:
        return status;
    }
  }

  factory SellerOffer.fromJson(Map<String, dynamic> json) {
    final newProduct = json['newProduct'];
    return SellerOffer(
      id: json['id']?.toString() ?? '',
      targetType: json['targetType']?.toString() ?? 'EXISTING_PRODUCT',
      productId: json['productId']?.toString(),
      createdProductId: json['createdProductId']?.toString(),
      offerType: json['offerType']?.toString() ?? 'STANDARD',
      offerText: json['offerText']?.toString() ?? '',
      originalPrice: (json['originalPrice'] as num?) ?? 0,
      offerPrice: (json['offerPrice'] as num?) ?? 0,
      priceUnit: json['priceUnit']?.toString() ?? '',
      images:
          (json['images'] as List?)?.map((e) => e.toString()).toList() ??
          const [],
      status: json['status']?.toString() ?? 'PENDING',
      adminNotes: json['adminNotes']?.toString(),
      startsAt: _parseDate(json['startsAt']),
      expiresAt: _parseDate(json['expiresAt']),
      submittedAt: _parseDate(json['submittedAt']),
      productTitle:
          json['productTitle']?.toString() ??
          (newProduct is Map ? newProduct['title']?.toString() : null),
    );
  }
}

/// منتج البائع المتاح للاختيار في نموذج «عرض على منتج قائم».
class SellerOfferProduct {
  final String id;
  final String title;
  final String qatType;
  final String qualityGrade;
  final num price;
  final String currency;
  final String priceUnit;
  final String? blockedByOfferStatus;

  const SellerOfferProduct({
    required this.id,
    required this.title,
    required this.qatType,
    required this.qualityGrade,
    required this.price,
    required this.currency,
    required this.priceUnit,
    this.blockedByOfferStatus,
  });

  bool get isBlocked => blockedByOfferStatus != null;

  factory SellerOfferProduct.fromJson(Map<String, dynamic> json) {
    return SellerOfferProduct(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      qatType: json['qatType']?.toString() ?? '',
      qualityGrade: json['qualityGrade']?.toString() ?? '',
      price: (json['price'] as num?) ?? 0,
      currency: json['currency']?.toString() ?? 'YER_OLD',
      priceUnit: json['priceUnit']?.toString() ?? 'حبة',
      blockedByOfferStatus: json['blockedByOfferStatus']?.toString(),
    );
  }
}

DateTime? _parseDate(dynamic value) {
  final raw = value?.toString();
  if (raw == null || raw.isEmpty) return null;
  return DateTime.tryParse(raw)?.toLocal();
}
