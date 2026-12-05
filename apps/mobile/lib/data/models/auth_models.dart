import 'dart:convert';

import 'package:equatable/equatable.dart';

/// بيانات المستخدم المصادق في منصة قطفة
class AuthUser extends Equatable {
  final String id;
  final String phoneNumber;
  final String fullName;
  final String role;
  final bool isActive;
  final String? storeId;
  final String? storeName;
  final String? marketName;
  final String? stallLocation;
  final String? governorate;
  final String? district;

  const AuthUser({
    required this.id,
    required this.phoneNumber,
    required this.fullName,
    this.role = 'CUSTOMER',
    this.isActive = true,
    this.storeId,
    this.storeName,
    this.marketName,
    this.stallLocation,
    this.governorate,
    this.district,
  });

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: json['id']?.toString() ?? '',
      phoneNumber: json['phoneNumber']?.toString() ?? '',
      fullName: json['fullName']?.toString() ?? 'مستخدم قطفة',
      role: json['role']?.toString() ?? 'CUSTOMER',
      isActive: json['isActive'] ?? true,
      storeId: json['storeId']?.toString() ?? json['store']?['id']?.toString(),
      storeName:
          json['storeName']?.toString() ??
          json['store']?['storeName']?.toString(),
      marketName:
          json['marketName']?.toString() ??
          json['store']?['market']?['nameAr']?.toString(),
      stallLocation:
          json['stallLocation']?.toString() ??
          json['store']?['stallLandmark']?.toString() ??
          json['store']?['stallNumber']?.toString(),
      governorate: json['governorate']?.toString(),
      district: json['district']?.toString(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'phoneNumber': phoneNumber,
      'fullName': fullName,
      'role': role,
      'isActive': isActive,
      'storeId': storeId,
      'storeName': storeName,
      'marketName': marketName,
      'stallLocation': stallLocation,
      'governorate': governorate,
      'district': district,
    };
  }

  AuthUser copyWith({
    String? id,
    String? phoneNumber,
    String? fullName,
    String? role,
    bool? isActive,
    String? storeId,
    String? storeName,
    String? marketName,
    String? stallLocation,
    String? governorate,
    String? district,
  }) {
    return AuthUser(
      id: id ?? this.id,
      phoneNumber: phoneNumber ?? this.phoneNumber,
      fullName: fullName ?? this.fullName,
      role: role ?? this.role,
      isActive: isActive ?? this.isActive,
      storeId: storeId ?? this.storeId,
      storeName: storeName ?? this.storeName,
      marketName: marketName ?? this.marketName,
      stallLocation: stallLocation ?? this.stallLocation,
      governorate: governorate ?? this.governorate,
      district: district ?? this.district,
    );
  }

  bool get isSeller => role == 'SELLER' || role == 'VENDOR';
  bool get isAdmin => role == 'ADMIN' || role == 'MODERATOR';

  /// تسلسل آمن للتخزين الدائم (لا يحتوي أي أسرار، فقط بيانات عرض).
  String encodeForStorage() => jsonEncode(toJson());

  /// استعادة من التخزين المحلي؛ تعيد null عند تلف البيانات بدلاً من جلسة وهمية.
  static AuthUser? tryDecodeStored(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic>) return null;
      final user = AuthUser.fromJson(decoded);
      if (user.id.trim().isEmpty || user.phoneNumber.trim().isEmpty) {
        return null;
      }
      return user;
    } catch (_) {
      return null;
    }
  }

  @override
  List<Object?> get props => [
    id,
    phoneNumber,
    fullName,
    role,
    isActive,
    storeId,
    storeName,
    marketName,
    stallLocation,
    governorate,
    district,
  ];
}

/// نتيجة طلب رمز التحقق OTP
class OtpRequestResult {
  final int retryAfterSeconds;
  final String? demoOtp;

  /// هل الخادم يعرض رمز التحقق في الاستجابة؟ (بيئة تطوير/اختبار فقط)
  final bool devOtpEnabled;
  final String message;

  const OtpRequestResult({
    required this.retryAfterSeconds,
    this.demoOtp,
    this.devOtpEnabled = false,
    this.message = 'تم إرسال رمز التحقق بنجاح',
  });

  factory OtpRequestResult.fromJson(Map<String, dynamic> json) {
    final demo = (json['devOtp'] ?? json['demoOtp'])?.toString();
    return OtpRequestResult(
      retryAfterSeconds: json['retryAfterSeconds'] ?? 60,
      demoOtp: demo,
      devOtpEnabled:
          json['devOtpEnabled'] == true || (demo != null && demo.isNotEmpty),
      message: json['message']?.toString() ?? 'تم إرسال رمز التحقق بنجاح',
    );
  }
}

/// نتيجة التحقق وتسجيل الدخول الناجح
class AuthResult {
  final String token;
  final AuthUser user;
  final bool isNewUser;
  final String? refreshToken;
  final int? accessTokenExpiresIn;
  final String? sessionId;
  final String tokenType;

  const AuthResult({
    required this.token,
    required this.user,
    this.isNewUser = false,
    this.refreshToken,
    this.accessTokenExpiresIn,
    this.sessionId,
    this.tokenType = 'Bearer',
  });

  /// يدعم الاسمين `token` و`accessToken` في نفس العقد للتوافق بين المنصات.
  factory AuthResult.fromJson(Map<String, dynamic> json) {
    final session = json['session'];
    return AuthResult(
      token: (json['accessToken'] ?? json['token'])?.toString() ?? '',
      user: AuthUser.fromJson(json['user'] as Map<String, dynamic>? ?? {}),
      isNewUser: json['isNewUser'] ?? false,
      refreshToken: json['refreshToken']?.toString(),
      accessTokenExpiresIn: (json['accessTokenExpiresIn'] as num?)?.toInt(),
      sessionId: session is Map<String, dynamic>
          ? session['id']?.toString()
          : null,
      tokenType: json['tokenType']?.toString() ?? 'Bearer',
    );
  }

  bool get hasRefreshToken =>
      refreshToken != null && refreshToken!.trim().isNotEmpty;
}
