import 'package:dio/dio.dart';

import '../../domain/models/notification_models.dart';
import 'api_endpoints.dart';
import 'auth_session.dart';
import 'dio_client.dart';

/// خدمة الإشعارات داخل التطبيق (In-App Notifications Service)
class NotificationsService {
  final DioClient _client;

  NotificationsService({DioClient? client}) : _client = client ?? DioClient();

  /// جلب قائمة الإشعارات
  Future<List<AppNotificationItem>> fetchNotifications({
    String? cursor,
    int limit = 20,
  }) async {
    final token = AuthSession.instance.token;
    if (token == null) {
      return const [];
    }

    final response = await _client.dioInstance.get(
      ApiEndpoints.notifications,
      queryParameters: {'cursor': ?cursor, 'limit': limit},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw
          .map(
            (e) => AppNotificationItem.fromJson(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList();
    }
    return const [];
  }

  /// تعليم إشعار كمقروء
  Future<bool> markAsRead(String notificationId) async {
    final token = AuthSession.instance.token;
    if (token == null) return false;

    final response = await _client.dioInstance.patch(
      ApiEndpoints.markNotificationRead(notificationId),
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    return response.statusCode == 200;
  }

  /// تعليم جميع الإشعارات كمقروءة
  Future<bool> markAllAsRead() async {
    final token = AuthSession.instance.token;
    if (token == null) return false;

    final response = await _client.dioInstance.post(
      ApiEndpoints.markAllNotificationsRead,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    return response.statusCode == 200;
  }

  /// جلب عدد الإشعارات غير المقروءة
  Future<int> getUnreadCount() async {
    final token = AuthSession.instance.token;
    if (token == null) return 0;

    try {
      final response = await _client.dioInstance.get(
        ApiEndpoints.notificationsUnreadCount,
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );

      final count = response.data['count'] ?? response.data['unreadCount'];
      return count is num ? count.toInt() : 0;
    } catch (_) {
      return 0;
    }
  }
}
