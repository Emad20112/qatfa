import 'package:equatable/equatable.dart';

/// خيارات قناة التواصل المفضلة لطلب الحجز
enum BookingContactPref {
  app('APP', 'داخل التطبيق'),
  whatsapp('WHATSAPP', 'واتساب'),
  sms('SMS', 'رسائل نصية');

  final String code;
  final String label;
  const BookingContactPref(this.code, this.label);

  static BookingContactPref fromCode(String? code) {
    switch (code) {
      case 'WHATSAPP':
        return BookingContactPref.whatsapp;
      case 'SMS':
        return BookingContactPref.sms;
      case 'APP':
      default:
        return BookingContactPref.app;
    }
  }
}

/// حالات طلب الحجز الحقيقية وفق قواعد النظام (D3)
/// SENT -> SEEN -> EXPIRED / WITHDRAWN
enum BookingRequestStatus {
  sent('SENT', 'أُرسل', 'بانتظار اطلاع البائع'),
  seen('SEEN', 'شوهد', 'اطلع البائع على الطلب'),
  expired('EXPIRED', 'انتهت الصلاحية', 'انتهت مدة الطلب (14 يوماً)'),
  withdrawn('WITHDRAWN', 'مسحوب', 'تم سحب الطلب من قبلك');

  final String code;
  final String label;
  final String description;
  const BookingRequestStatus(this.code, this.label, this.description);

  static BookingRequestStatus fromCode(String? code) {
    switch (code) {
      case 'SEEN':
        return BookingRequestStatus.seen;
      case 'EXPIRED':
        return BookingRequestStatus.expired;
      case 'WITHDRAWN':
        return BookingRequestStatus.withdrawn;
      case 'SENT':
      default:
        return BookingRequestStatus.sent;
    }
  }

  bool get isActionable =>
      this == BookingRequestStatus.sent || this == BookingRequestStatus.seen;
}

/// نموذج طلب الحجز الموثق الخالي تماماً من الكمية (D1)
class BookingRequest extends Equatable {
  final String id;
  final String referenceCode;
  final String buyerId;
  final String? buyerName;
  final String? buyerPhone;
  final String storeId;
  final String? storeName;
  final String? productId;
  final String productTitle;
  final String qatType;
  final String qualityGrade;
  final String priceUnit;
  final double agreedPrice;
  final String? note;
  final BookingContactPref contactPref;
  final BookingRequestStatus status;
  final DateTime? seenAt;
  final DateTime expiresAt;
  final DateTime createdAt;
  final DateTime? updatedAt;

  const BookingRequest({
    required this.id,
    required this.referenceCode,
    required this.buyerId,
    this.buyerName,
    this.buyerPhone,
    required this.storeId,
    this.storeName,
    this.productId,
    required this.productTitle,
    required this.qatType,
    required this.qualityGrade,
    required this.priceUnit,
    required this.agreedPrice,
    this.note,
    this.contactPref = BookingContactPref.app,
    this.status = BookingRequestStatus.sent,
    this.seenAt,
    required this.expiresAt,
    required this.createdAt,
    this.updatedAt,
  });

  factory BookingRequest.fromJson(Map<String, dynamic> json) {
    DateTime parseDate(dynamic val, DateTime fallback) {
      if (val == null) return fallback;
      return DateTime.tryParse(val.toString()) ?? fallback;
    }

    DateTime now = DateTime.now();

    return BookingRequest(
      id: json['id']?.toString() ?? '',
      referenceCode: json['referenceCode']?.toString() ?? 'QTF-XXXXXX',
      buyerId:
          json['buyerId']?.toString() ?? json['buyer']?['id']?.toString() ?? '',
      buyerName:
          json['buyerName']?.toString() ??
          json['buyer']?['fullName']?.toString(),
      buyerPhone:
          json['buyerPhone']?.toString() ??
          json['buyer']?['phoneNumber']?.toString(),
      storeId:
          json['storeId']?.toString() ?? json['store']?['id']?.toString() ?? '',
      storeName:
          json['storeName']?.toString() ??
          json['store']?['storeName']?.toString(),
      productId: json['productId']?.toString(),
      productTitle: json['productTitle']?.toString() ?? 'قطفة معروضة',
      qatType: json['qatType']?.toString() ?? '',
      qualityGrade: json['qualityGrade']?.toString() ?? 'سوبر',
      priceUnit: json['priceUnit']?.toString() ?? 'حبة',
      agreedPrice: json['agreedPrice'] is num
          ? (json['agreedPrice'] as num).toDouble()
          : 0.0,
      note: json['note']?.toString(),
      contactPref: BookingContactPref.fromCode(json['contactPref']?.toString()),
      status: BookingRequestStatus.fromCode(json['status']?.toString()),
      seenAt: json['seenAt'] != null
          ? DateTime.tryParse(json['seenAt'].toString())
          : null,
      expiresAt: parseDate(
        json['expiresAt'],
        now.add(const Duration(days: 14)),
      ),
      createdAt: parseDate(json['createdAt'], now),
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'].toString())
          : null,
    );
  }

  BookingRequest copyWith({
    String? id,
    String? referenceCode,
    String? buyerId,
    String? buyerName,
    String? buyerPhone,
    String? storeId,
    String? storeName,
    String? productId,
    String? productTitle,
    String? qatType,
    String? qualityGrade,
    String? priceUnit,
    double? agreedPrice,
    String? note,
    BookingContactPref? contactPref,
    BookingRequestStatus? status,
    DateTime? seenAt,
    DateTime? expiresAt,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return BookingRequest(
      id: id ?? this.id,
      referenceCode: referenceCode ?? this.referenceCode,
      buyerId: buyerId ?? this.buyerId,
      buyerName: buyerName ?? this.buyerName,
      buyerPhone: buyerPhone ?? this.buyerPhone,
      storeId: storeId ?? this.storeId,
      storeName: storeName ?? this.storeName,
      productId: productId ?? this.productId,
      productTitle: productTitle ?? this.productTitle,
      qatType: qatType ?? this.qatType,
      qualityGrade: qualityGrade ?? this.qualityGrade,
      priceUnit: priceUnit ?? this.priceUnit,
      agreedPrice: agreedPrice ?? this.agreedPrice,
      note: note ?? this.note,
      contactPref: contactPref ?? this.contactPref,
      status: status ?? this.status,
      seenAt: seenAt ?? this.seenAt,
      expiresAt: expiresAt ?? this.expiresAt,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'referenceCode': referenceCode,
      'buyerId': buyerId,
      'buyerName': buyerName,
      'buyerPhone': buyerPhone,
      'storeId': storeId,
      'storeName': storeName,
      'productId': productId,
      'productTitle': productTitle,
      'qatType': qatType,
      'qualityGrade': qualityGrade,
      'priceUnit': priceUnit,
      'agreedPrice': agreedPrice,
      'note': note,
      'contactPref': contactPref.code,
      'status': status.code,
      'seenAt': seenAt?.toIso8601String(),
      'expiresAt': expiresAt.toIso8601String(),
      'createdAt': createdAt.toIso8601String(),
      'updatedAt': updatedAt?.toIso8601String(),
    };
  }

  @override
  List<Object?> get props => [
    id,
    referenceCode,
    buyerId,
    buyerName,
    buyerPhone,
    storeId,
    storeName,
    productId,
    productTitle,
    qatType,
    qualityGrade,
    priceUnit,
    agreedPrice,
    note,
    contactPref,
    status,
    seenAt,
    expiresAt,
    createdAt,
    updatedAt,
  ];
}
