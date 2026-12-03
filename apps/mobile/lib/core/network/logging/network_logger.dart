import 'dart:collection';

import 'package:flutter/foundation.dart';

import '../models/network_log_entry.dart';

/// مسجل أحداث الشبكة والأخطاء الداخلي.
///
/// يسجل انقطاع/عودة الاتصال، أخطاء الطلبات، ومحاولات إعادة التنفيذ
/// مع إخفاء جميع البيانات الحساسة (Tokens, OTP, Passwords, Phones).
class NetworkLogger {
  NetworkLogger({this.maxEntries = 100, this.enableDebugPrint = kDebugMode});

  static final NetworkLogger instance = NetworkLogger();

  final int maxEntries;
  final bool enableDebugPrint;
  final ListQueue<NetworkLogEntry> _entries = ListQueue<NetworkLogEntry>();

  List<NetworkLogEntry> get entries => List.unmodifiable(_entries);

  void log(NetworkLogEntry entry) {
    final sanitized = NetworkLogEntry(
      timestamp: entry.timestamp,
      eventType: entry.eventType,
      method: entry.method,
      path: entry.path != null ? sanitizePath(entry.path!) : null,
      statusCode: entry.statusCode,
      durationMs: entry.durationMs,
      attempt: entry.attempt,
      errorCategory: entry.errorCategory,
      connectivityStatus: entry.connectivityStatus,
      serverStatus: entry.serverStatus,
      note: entry.note != null ? redact(entry.note!) : null,
    );

    if (_entries.length >= maxEntries) {
      _entries.removeFirst();
    }
    _entries.addLast(sanitized);

    if (enableDebugPrint) {
      debugPrint('[NetworkLogger] ${sanitized.toMap()}');
    }
  }

  void clear() => _entries.clear();

  /// إزالة المعاملات الحساسة من المسار مع الاحتفاظ بالمسار الأساسي فقط.
  static String sanitizePath(String rawPath) {
    final uri = Uri.tryParse(rawPath);
    if (uri == null) return rawPath.split('?').first;
    return uri.path.isNotEmpty ? uri.path : rawPath.split('?').first;
  }

  /// تعقيم النصوص من أي أسرار أو رموز مصادقة أو أرقام هواتف.
  static String redact(String input) {
    return input
        .replaceAllMapped(
          RegExp(r'(Bearer)(\s+)[A-Za-z0-9\-_\.]+', caseSensitive: false),
          (m) => '${m.group(1)}${m.group(2)}***',
        )
        .replaceAllMapped(
          RegExp(
            r'("?)(refreshToken|accessToken|token|authorization|cookie|password|otp|code|phone|phoneNumber)("?\s*[:=]\s*)"[^"]*"',
            caseSensitive: false,
          ),
          (m) => '${m.group(1)}${m.group(2)}${m.group(3)}"***"',
        )
        .replaceAll(RegExp(r'\+967\d{7,9}'), '+967***');
  }
}
