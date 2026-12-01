import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';

import 'api_endpoints.dart';
import 'dio_client.dart';

/// خدمة تتبع مشاهدات القطفات والنقر (Product View & Lead Tracking)
/// مصممة بآلية Fire-and-forget وتخفيف أعباء الشبكة عبر كاش داخلي يمنع التكرار خلال 6 ساعات (5.4)
class ViewTrackingService {
  static final ViewTrackingService instance = ViewTrackingService._();
  ViewTrackingService._();

  static bool enabled = true;

  final DioClient _client = DioClient();
  final Map<String, DateTime> _recentViews = {};

  bool get _isTestEnvironment {
    try {
      return Platform.environment.containsKey('FLUTTER_TEST');
    } catch (_) {
      return false;
    }
  }

  /// تسجيل مشاهدة القطفة في الخلفية دون تعطيل واجهة المستخدم
  void trackProductView(String productId) {
    if (!enabled || _isTestEnvironment || productId.isEmpty) return;

    final last = _recentViews[productId];
    final now = DateTime.now();
    if (last != null && now.difference(last) < const Duration(hours: 6)) {
      return;
    }
    _recentViews[productId] = now;

    // إرسال في الخلفية Unawaited
    unawaited(_sendView(productId));
  }

  Future<void> _sendView(String productId) async {
    try {
      await _client.dioInstance.post(ApiEndpoints.trackProductView(productId));
    } catch (e) {
      // التتبع غير حرج، لا يتم تصعيد الخطأ للمستخدم
      if (kDebugMode) {
        debugPrint('[ViewTracking] View track ignored: $e');
      }
    }
  }

  /// تسجيل نقرة تواصل (واتساب أو اتصال) لتوثيق التحويل الميداني
  void trackLead({
    required String storeId,
    String? productId,
    required String channel, // 'WHATSAPP' | 'CALL'
  }) {
    if (!enabled || _isTestEnvironment || storeId.isEmpty) return;
    unawaited(
      _sendLead(storeId: storeId, productId: productId, channel: channel),
    );
  }

  Future<void> _sendLead({
    required String storeId,
    String? productId,
    required String channel,
  }) async {
    try {
      await _client.dioInstance.post(
        ApiEndpoints.trackLead,
        data: {'storeId': storeId, 'productId': ?productId, 'channel': channel},
      );
    } catch (_) {
      // غير حرج
    }
  }
}
