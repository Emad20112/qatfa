import 'package:equatable/equatable.dart';

/// نموذج بيانات الملف التعريفي الكامل للمتجر أو المفرش
class StoreProfile extends Equatable {
  final String id;
  final String slug;
  final String storeName;
  final String? bio;
  final String? coverUrl;
  final String? logoUrl;
  final String? stallNumber;
  final String? stallLandmark;
  final String phoneCall;
  final String? phoneWhatsapp;
  final String governorate;
  final String district;
  final String marketName;
  final int followersCount;
  final double averageRating;
  final int ratingsCount;
  final bool isOpenNow;
  final bool isFollowing;
  final bool isFavorite;

  const StoreProfile({
    required this.id,
    required this.slug,
    required this.storeName,
    this.bio,
    this.coverUrl,
    this.logoUrl,
    this.stallNumber,
    this.stallLandmark,
    required this.phoneCall,
    this.phoneWhatsapp,
    required this.governorate,
    required this.district,
    required this.marketName,
    this.followersCount = 0,
    this.averageRating = 0.0,
    this.ratingsCount = 0,
    this.isOpenNow = true,
    this.isFollowing = false,
    this.isFavorite = false,
  });

  factory StoreProfile.fromJson(Map<String, dynamic> json) {
    return StoreProfile(
      id: json['id']?.toString() ?? '',
      slug: json['slug']?.toString() ?? json['id']?.toString() ?? '',
      storeName: json['storeName']?.toString() ?? 'مفرش غير محدد',
      bio: json['bio']?.toString(),
      coverUrl: json['coverUrl']?.toString() ?? json['bannerUrl']?.toString(),
      logoUrl: json['logoUrl']?.toString() ?? json['avatarUrl']?.toString(),
      stallNumber: json['stallNumber']?.toString(),
      stallLandmark: json['stallLandmark']?.toString(),
      phoneCall:
          json['phoneCall']?.toString() ?? json['phone']?.toString() ?? '',
      phoneWhatsapp: json['phoneWhatsapp']?.toString(),
      governorate: json['governorate']?.toString() ?? 'صنعاء',
      district: json['district']?.toString() ?? '',
      marketName:
          json['marketName']?.toString() ??
          json['market']?['nameAr']?.toString() ??
          'السوق الشعبي',
      followersCount: json['followersCount'] is num
          ? (json['followersCount'] as num).toInt()
          : 0,
      averageRating: json['averageRating'] is num
          ? (json['averageRating'] as num).toDouble()
          : 0.0,
      ratingsCount: json['ratingsCount'] is num
          ? (json['ratingsCount'] as num).toInt()
          : 0,
      isOpenNow: json['isOpenNow'] == true,
      isFollowing: json['isFollowing'] == true,
      isFavorite: json['isFavorite'] == true,
    );
  }

  StoreProfile copyWith({
    String? id,
    String? slug,
    String? storeName,
    String? bio,
    String? coverUrl,
    String? logoUrl,
    String? stallNumber,
    String? stallLandmark,
    String? phoneCall,
    String? phoneWhatsapp,
    String? governorate,
    String? district,
    String? marketName,
    int? followersCount,
    double? averageRating,
    int? ratingsCount,
    bool? isOpenNow,
    bool? isFollowing,
    bool? isFavorite,
  }) {
    return StoreProfile(
      id: id ?? this.id,
      slug: slug ?? this.slug,
      storeName: storeName ?? this.storeName,
      bio: bio ?? this.bio,
      coverUrl: coverUrl ?? this.coverUrl,
      logoUrl: logoUrl ?? this.logoUrl,
      stallNumber: stallNumber ?? this.stallNumber,
      stallLandmark: stallLandmark ?? this.stallLandmark,
      phoneCall: phoneCall ?? this.phoneCall,
      phoneWhatsapp: phoneWhatsapp ?? this.phoneWhatsapp,
      governorate: governorate ?? this.governorate,
      district: district ?? this.district,
      marketName: marketName ?? this.marketName,
      followersCount: followersCount ?? this.followersCount,
      averageRating: averageRating ?? this.averageRating,
      ratingsCount: ratingsCount ?? this.ratingsCount,
      isOpenNow: isOpenNow ?? this.isOpenNow,
      isFollowing: isFollowing ?? this.isFollowing,
      isFavorite: isFavorite ?? this.isFavorite,
    );
  }

  @override
  List<Object?> get props => [
    id,
    slug,
    storeName,
    bio,
    coverUrl,
    logoUrl,
    stallNumber,
    stallLandmark,
    phoneCall,
    phoneWhatsapp,
    governorate,
    district,
    marketName,
    followersCount,
    averageRating,
    ratingsCount,
    isOpenNow,
    isFollowing,
    isFavorite,
  ];
}

/// بطاقة منتج المتجر في شبكة العرض
class StoreProductItem extends Equatable {
  final String id;
  final String storeId;
  final String title;
  final String qatType;
  final String qualityGrade;
  final double price;
  final String currency;
  final String priceUnit;
  final String stockStatus;
  final String? harvestRegion;
  final String? harvestTime;
  final List<String> images;
  final String? blurHash;
  final String? dropDate;
  final bool isActive;
  final bool isFavorite;

  const StoreProductItem({
    required this.id,
    required this.storeId,
    required this.title,
    required this.qatType,
    required this.qualityGrade,
    required this.price,
    this.currency = 'YER',
    required this.priceUnit,
    this.stockStatus = 'AVAILABLE',
    this.harvestRegion,
    this.harvestTime,
    this.images = const [],
    this.blurHash,
    this.dropDate,
    this.isActive = true,
    this.isFavorite = false,
  });

  factory StoreProductItem.fromJson(Map<String, dynamic> json) {
    List<String> parseImages(dynamic raw) {
      if (raw is List) {
        return raw.map((e) => e.toString()).toList();
      }
      if (raw is String && raw.isNotEmpty) {
        return [raw];
      }
      return const [];
    }

    return StoreProductItem(
      id: json['id']?.toString() ?? '',
      storeId: json['storeId']?.toString() ?? '',
      title: json['title']?.toString() ?? 'قطفة معروضة',
      qatType: json['qatType']?.toString() ?? '',
      qualityGrade: json['qualityGrade']?.toString() ?? 'سوبر',
      price: json['price'] is num ? (json['price'] as num).toDouble() : 0.0,
      currency: json['currency']?.toString() ?? 'YER',
      priceUnit: json['priceUnit']?.toString() ?? 'حبة',
      stockStatus: json['stockStatus']?.toString() ?? 'AVAILABLE',
      harvestRegion: json['harvestRegion']?.toString(),
      harvestTime: json['harvestTime']?.toString(),
      images: parseImages(json['images']),
      blurHash: json['blurHash']?.toString(),
      dropDate: json['dropDate']?.toString(),
      isActive: json['isActive'] != false,
      isFavorite: json['isFavorite'] == true,
    );
  }

  StoreProductItem copyWith({
    String? id,
    String? storeId,
    String? title,
    String? qatType,
    String? qualityGrade,
    double? price,
    String? currency,
    String? priceUnit,
    String? stockStatus,
    String? harvestRegion,
    String? harvestTime,
    List<String>? images,
    String? blurHash,
    String? dropDate,
    bool? isActive,
    bool? isFavorite,
  }) {
    return StoreProductItem(
      id: id ?? this.id,
      storeId: storeId ?? this.storeId,
      title: title ?? this.title,
      qatType: qatType ?? this.qatType,
      qualityGrade: qualityGrade ?? this.qualityGrade,
      price: price ?? this.price,
      currency: currency ?? this.currency,
      priceUnit: priceUnit ?? this.priceUnit,
      stockStatus: stockStatus ?? this.stockStatus,
      harvestRegion: harvestRegion ?? this.harvestRegion,
      harvestTime: harvestTime ?? this.harvestTime,
      images: images ?? this.images,
      blurHash: blurHash ?? this.blurHash,
      dropDate: dropDate ?? this.dropDate,
      isActive: isActive ?? this.isActive,
      isFavorite: isFavorite ?? this.isFavorite,
    );
  }

  @override
  List<Object?> get props => [
    id,
    storeId,
    title,
    qatType,
    qualityGrade,
    price,
    currency,
    priceUnit,
    stockStatus,
    harvestRegion,
    harvestTime,
    images,
    blurHash,
    dropDate,
    isActive,
    isFavorite,
  ];
}
