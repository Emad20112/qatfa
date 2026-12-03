import '../../domain/models/product_video_models.dart';

/// نموذج بيانات القطفة اليومية (Daily Drop Item Model)
class DropItem {
  final String id;
  final String title;
  final String qatType; // همداني، شامي، قعطبي، عنسي، أرحبي، رداعي...
  final String qualityGrade; // رووس، عوارض، قطل، جمام، سمين
  final String sellerName;
  final String sellerPhone;
  final bool isVerifiedSeller;
  final double rating;
  final int reviewsCount;
  final int completedSales;
  final String marketName;
  final String city;
  final String stallLocation;
  final int price; // بالريال اليمني
  final int? oldPrice;
  final String unit; // حبة، حزمة، قبضة، كيلو
  final String? imageUrl;
  final List<String> galleryImages;
  final ProductVideoSummary? video;
  final bool isFresh;
  final bool isAvailable;
  final String updatedAtText; // "منذ 8 دقائق"
  final String harvestTimeText; // "اليوم الساعة 4:30 فجراً"
  final String freshnessLevel; // "طري جداً (خضيري)"
  final String leafToStemRatio; // "90% أوراق غضة"
  final String preservationMethod; // "خيش مبلل ومكيف بالكامل"

  const DropItem({
    required this.id,
    required this.title,
    required this.qatType,
    required this.qualityGrade,
    required this.sellerName,
    required this.sellerPhone,
    this.isVerifiedSeller = true,
    this.rating = 4.9,
    this.reviewsCount = 128,
    this.completedSales = 120,
    required this.marketName,
    required this.city,
    required this.stallLocation,
    required this.price,
    this.oldPrice,
    this.unit = 'حبة',
    this.imageUrl,
    this.galleryImages = const [],
    this.video,
    this.isFresh = true,
    this.isAvailable = true,
    required this.updatedAtText,
    this.harvestTimeText = 'اليوم الساعة 4:30 فجراً',
    this.freshnessLevel = 'طري جداً (خضيري)',
    this.leafToStemRatio = '90% أوراق غضة',
    this.preservationMethod = 'خيش مبلل ومكيف بالكامل',
  });

  factory DropItem.fromJson(Map<String, dynamic> json) {
    final store = json['store'] as Map<String, dynamic>?;
    final imagesList =
        (json['images'] as List?)?.map((e) => e.toString()).toList() ??
        const [];
    final primaryImg =
        json['primaryImage']?.toString() ??
        (imagesList.isNotEmpty
            ? imagesList.first
            : json['imageUrl']?.toString());

    return DropItem(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? 'عرض قطفة',
      qatType: json['qatType']?.toString() ?? 'شامي',
      qualityGrade: json['qualityGrade']?.toString() ?? 'رووس',
      sellerName:
          store?['storeName']?.toString() ??
          json['sellerName']?.toString() ??
          'مقاوتي معتمد',
      sellerPhone:
          store?['phoneCall']?.toString() ??
          store?['phoneWhatsapp']?.toString() ??
          json['sellerPhone']?.toString() ??
          '+967770000000',
      isVerifiedSeller:
          store?['isVerifiedBadge'] as bool? ??
          json['isVerifiedSeller'] as bool? ??
          true,
      rating:
          (store?['averageRating'] as num?)?.toDouble() ??
          (json['rating'] as num?)?.toDouble() ??
          5.0,
      reviewsCount:
          (store?['ratingsCount'] as num?)?.toInt() ??
          (json['reviewsCount'] as num?)?.toInt() ??
          10,
      completedSales: (json['completedSales'] as num?)?.toInt() ?? 50,
      marketName:
          store?['marketName']?.toString() ??
          json['marketName']?.toString() ??
          'السوق المركزي',
      city:
          json['harvestRegion']?.toString() ??
          json['city']?.toString() ??
          'صنعاء',
      stallLocation: store?['stallNumber'] != null
          ? 'مفرش رقم ${store!['stallNumber']}'
          : (json['stallLocation']?.toString() ?? 'المفرش المركزي'),
      price: (json['price'] as num?)?.toInt() ?? 0,
      oldPrice: (json['oldPrice'] as num?)?.toInt(),
      unit: json['priceUnit']?.toString() ?? json['unit']?.toString() ?? 'حبة',
      imageUrl: primaryImg,
      galleryImages: imagesList,
      video: json['video'] is Map<String, dynamic>
          ? ProductVideoSummary.fromJson(json['video'] as Map<String, dynamic>)
          : null,
      isFresh: json['isFresh'] as bool? ?? true,
      isAvailable:
          json['stockStatus'] == 'AVAILABLE' || json['isAvailable'] == true,
      updatedAtText:
          json['publishedTimeAgo']?.toString() ??
          json['updatedAtText']?.toString() ??
          'الآن',
      harvestTimeText:
          json['harvestTime']?.toString() ??
          json['harvestTimeText']?.toString() ??
          'اليوم فجراً',
    );
  }
}

/// نموذج بيانات السوق الشعبي (Market Summary Model)
class MarketItem {
  final String id;
  final String name;
  final String city;
  final String address;
  final double rating;
  final int reviewsCount;
  final int activeSellersCount;
  final String workingHours;
  final String? imageUrl;
  final double latitude;
  final double longitude;
  final List<List<double>>? boundaryPolygon;
  final bool isActive;

  const MarketItem({
    required this.id,
    required this.name,
    required this.city,
    required this.address,
    required this.rating,
    required this.reviewsCount,
    required this.activeSellersCount,
    required this.workingHours,
    this.imageUrl,
    required this.latitude,
    required this.longitude,
    this.boundaryPolygon,
    this.isActive = true,
  });

  factory MarketItem.fromJson(Map<String, dynamic> json) {
    return MarketItem(
      id: json['id']?.toString() ?? '',
      name: json['nameAr']?.toString() ?? json['name']?.toString() ?? 'سوق قات',
      city:
          json['city']?.toString() ??
          json['governorate']?.toString() ??
          'صنعاء',
      address:
          json['address']?.toString() ?? json['district']?.toString() ?? '',
      rating: (json['rating'] as num?)?.toDouble() ?? 4.8,
      reviewsCount: (json['reviewsCount'] as num?)?.toInt() ?? 50,
      activeSellersCount:
          (json['activeSellersCount'] as num?)?.toInt() ??
          (json['storesCount'] as num?)?.toInt() ??
          10,
      workingHours:
          json['workingHours']?.toString() ?? 'يومياً 1:00 م - 7:00 م',
      imageUrl: json['imageUrl']?.toString(),
      latitude:
          (json['centerLatitude'] as num?)?.toDouble() ??
          (json['latitude'] as num?)?.toDouble() ??
          15.3694,
      longitude:
          (json['centerLongitude'] as num?)?.toDouble() ??
          (json['longitude'] as num?)?.toDouble() ??
          44.1910,
      isActive: json['isActive'] as bool? ?? true,
    );
  }
}

/// نموذج بيانات مفرش المقاوتي داخل السوق (Market Stall Pin Model)
class StallItem {
  final String id;
  final String sellerName;
  final String stallNumber;
  final String marketId;
  final String marketName;
  final String city;
  final String dropTitle;
  final int price;
  final String unit;
  final String phoneNumber;
  final bool isVerified;
  final bool isAvailable; // متوفر الآن (أخضر) أو نفد (رمادي)
  final double latitudeOffset; // إزاحة نسبية داخل خريطة السوق
  final double longitudeOffset;
  final double? latitude;
  final double? longitude;
  final String stallLandmark;
  final bool isOpenNow;
  final String? dropImageUrl;

  const StallItem({
    required this.id,
    required this.sellerName,
    required this.stallNumber,
    required this.marketId,
    required this.marketName,
    required this.city,
    required this.dropTitle,
    required this.price,
    this.unit = 'حبة',
    required this.phoneNumber,
    this.isVerified = true,
    this.isAvailable = true,
    required this.latitudeOffset,
    required this.longitudeOffset,
    this.latitude,
    this.longitude,
    this.stallLandmark = 'داخل نطاق السوق',
    this.isOpenNow = true,
    this.dropImageUrl,
  });

  factory StallItem.fromJson(Map<String, dynamic> json) {
    return StallItem(
      id: json['id']?.toString() ?? '',
      sellerName:
          json['storeName']?.toString() ??
          json['sellerName']?.toString() ??
          'مقاوتي',
      stallNumber: json['stallNumber']?.toString() ?? 'مفرش',
      marketId: json['marketId']?.toString() ?? '',
      marketName: json['marketName']?.toString() ?? '',
      city: json['city']?.toString() ?? 'صنعاء',
      dropTitle:
          json['dropTitle']?.toString() ??
          json['bio']?.toString() ??
          'عروض متوفرة',
      price: (json['price'] as num?)?.toInt() ?? 0,
      unit: json['unit']?.toString() ?? 'حبة',
      phoneNumber:
          json['phoneCall']?.toString() ??
          json['phoneNumber']?.toString() ??
          '',
      isVerified:
          json['isVerifiedBadge'] as bool? ??
          json['isVerified'] as bool? ??
          true,
      isAvailable:
          json['isOpenNow'] as bool? ?? json['isAvailable'] as bool? ?? true,
      latitudeOffset: (json['latitudeOffset'] as num?)?.toDouble() ?? 0.0,
      longitudeOffset: (json['longitudeOffset'] as num?)?.toDouble() ?? 0.0,
      dropImageUrl:
          json['logoUrl']?.toString() ?? json['dropImageUrl']?.toString(),
    );
  }
}
