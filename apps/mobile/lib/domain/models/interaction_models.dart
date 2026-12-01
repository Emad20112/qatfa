import 'package:equatable/equatable.dart';

/// ملخص مؤشرات مركز تفاعلات البائع المجمعة
class SellerInteractionsSummary extends Equatable {
  final int followers;
  final int newFollowers7d;
  final int productViews7d;
  final int favorites;
  final int reviews;
  final double avgRating;
  final int reportsOpen;
  final int requestsNew;

  const SellerInteractionsSummary({
    this.followers = 0,
    this.newFollowers7d = 0,
    this.productViews7d = 0,
    this.favorites = 0,
    this.reviews = 0,
    this.avgRating = 0.0,
    this.reportsOpen = 0,
    this.requestsNew = 0,
  });

  factory SellerInteractionsSummary.fromJson(Map<String, dynamic> json) {
    int toInt(dynamic val) =>
        val is num ? val.toInt() : int.tryParse(val?.toString() ?? '0') ?? 0;
    double toDouble(dynamic val) => val is num
        ? val.toDouble()
        : double.tryParse(val?.toString() ?? '0.0') ?? 0.0;

    return SellerInteractionsSummary(
      followers: toInt(json['followers']),
      newFollowers7d: toInt(json['newFollowers7d']),
      productViews7d: toInt(json['productViews7d']),
      favorites: toInt(json['favorites']),
      reviews: toInt(json['reviews']),
      avgRating: toDouble(json['avgRating']),
      reportsOpen: toInt(json['reportsOpen']),
      requestsNew: toInt(json['requestsNew']),
    );
  }

  @override
  List<Object?> get props => [
    followers,
    newFollowers7d,
    productViews7d,
    favorites,
    reviews,
    avgRating,
    reportsOpen,
    requestsNew,
  ];
}

/// إحصائية مشاهدات قطفة/منتج محدد
class ProductViewStat extends Equatable {
  final String productId;
  final String productTitle;
  final String? qatType;
  final int viewsCount;

  const ProductViewStat({
    required this.productId,
    required this.productTitle,
    this.qatType,
    this.viewsCount = 0,
  });

  factory ProductViewStat.fromJson(Map<String, dynamic> json) {
    return ProductViewStat(
      productId: json['productId']?.toString() ?? json['id']?.toString() ?? '',
      productTitle:
          json['productTitle']?.toString() ??
          json['title']?.toString() ??
          'قطفة',
      qatType: json['qatType']?.toString(),
      viewsCount: json['views'] is num ? (json['views'] as num).toInt() : 0,
    );
  }

  @override
  List<Object?> get props => [productId, productTitle, qatType, viewsCount];
}

/// عنصر تقييم البائع
class SellerReviewItem extends Equatable {
  final String id;
  final String reviewerName;
  final int rating;
  final String? comment;
  final List<String> tags;
  final DateTime createdAt;

  const SellerReviewItem({
    required this.id,
    required this.reviewerName,
    required this.rating,
    this.comment,
    this.tags = const [],
    required this.createdAt,
  });

  factory SellerReviewItem.fromJson(Map<String, dynamic> json) {
    List<String> parseTags(dynamic raw) {
      if (raw is List) return raw.map((e) => e.toString()).toList();
      return const [];
    }

    return SellerReviewItem(
      id: json['id']?.toString() ?? '',
      reviewerName:
          json['reviewerName']?.toString() ??
          json['user']?['fullName']?.toString() ??
          'مشتري معتمد',
      rating: json['rating'] is num ? (json['rating'] as num).toInt() : 5,
      comment: json['comment']?.toString(),
      tags: parseTags(json['tags']),
      createdAt:
          DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
    );
  }

  @override
  List<Object?> get props => [
    id,
    reviewerName,
    rating,
    comment,
    tags,
    createdAt,
  ];
}

/// عنصر بلاغ وارد على منتجات أو مفرش البائع
class SellerReportItem extends Equatable {
  final String id;
  final String targetType;
  final String targetId;
  final String reason;
  final String? comment;
  final String status;
  final DateTime createdAt;

  const SellerReportItem({
    required this.id,
    required this.targetType,
    required this.targetId,
    required this.reason,
    this.comment,
    this.status = 'PENDING',
    required this.createdAt,
  });

  factory SellerReportItem.fromJson(Map<String, dynamic> json) {
    return SellerReportItem(
      id: json['id']?.toString() ?? '',
      targetType: json['targetType']?.toString() ?? 'STORE',
      targetId: json['targetId']?.toString() ?? '',
      reason: json['reason']?.toString() ?? 'بلاغ وارد',
      comment: json['comment']?.toString(),
      status: json['status']?.toString() ?? 'PENDING',
      createdAt:
          DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
    );
  }

  @override
  List<Object?> get props => [
    id,
    targetType,
    targetId,
    reason,
    comment,
    status,
    createdAt,
  ];
}

/// عنصر متابع للمتجر
class SellerFollowerItem extends Equatable {
  final String id;
  final String followerName;
  final DateTime createdAt;

  const SellerFollowerItem({
    required this.id,
    required this.followerName,
    required this.createdAt,
  });

  factory SellerFollowerItem.fromJson(Map<String, dynamic> json) {
    return SellerFollowerItem(
      id: json['id']?.toString() ?? '',
      followerName:
          json['followerName']?.toString() ??
          json['user']?['fullName']?.toString() ??
          'متابع',
      createdAt:
          DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
    );
  }

  @override
  List<Object?> get props => [id, followerName, createdAt];
}
