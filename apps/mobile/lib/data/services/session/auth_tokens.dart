import 'dart:convert';

/// لقطة جلسة المستخدم: Access قصير العمر + Refresh مرتبط بالجلسة على الخادم.
///
/// تُخزَّن هذه اللقطة في Flutter Secure Storage (Keychain/Keystore) ولا تُكتب
/// أبداً في SharedPreferences ولا في ملفات ولا في السجلات.
class AuthTokens {
  final String accessToken;
  final String? refreshToken;
  final DateTime? accessTokenExpiresAt;
  final String? sessionId;

  const AuthTokens({
    required this.accessToken,
    this.refreshToken,
    this.accessTokenExpiresAt,
    this.sessionId,
  });

  bool get hasRefreshToken =>
      refreshToken != null && refreshToken!.trim().isNotEmpty;

  /// يُعتبر الرمز قارباً على الانتهاء قبل موعده بهامش أمان لتفادي طلب فاشل.
  bool get isExpired {
    final expiresAt = accessTokenExpiresAt;
    if (expiresAt == null) return false;
    return DateTime.now().isAfter(
      expiresAt.subtract(const Duration(seconds: 30)),
    );
  }

  AuthTokens copyWith({
    String? accessToken,
    String? refreshToken,
    bool clearRefreshToken = false,
    DateTime? accessTokenExpiresAt,
    String? sessionId,
  }) {
    return AuthTokens(
      accessToken: accessToken ?? this.accessToken,
      refreshToken: clearRefreshToken
          ? null
          : (refreshToken ?? this.refreshToken),
      accessTokenExpiresAt: accessTokenExpiresAt ?? this.accessTokenExpiresAt,
      sessionId: sessionId ?? this.sessionId,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'accessToken': accessToken,
      'refreshToken': refreshToken,
      'accessTokenExpiresAt': accessTokenExpiresAt?.toUtc().toIso8601String(),
      'sessionId': sessionId,
    };
  }

  factory AuthTokens.fromJson(Map<String, dynamic> json) {
    final rawExpires = json['accessTokenExpiresAt']?.toString();
    return AuthTokens(
      accessToken: json['accessToken']?.toString() ?? '',
      refreshToken: json['refreshToken']?.toString(),
      accessTokenExpiresAt: rawExpires != null
          ? DateTime.tryParse(rawExpires)?.toLocal()
          : null,
      sessionId: json['sessionId']?.toString(),
    );
  }

  String encode() => jsonEncode(toJson());

  static AuthTokens? tryDecode(String? raw) {
    if (raw == null || raw.trim().isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic>) return null;
      final tokens = AuthTokens.fromJson(decoded);
      if (tokens.accessToken.trim().isEmpty) return null;
      return tokens;
    } catch (_) {
      return null;
    }
  }
}
