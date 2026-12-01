import 'package:flutter/foundation.dart';

import '../../../../data/services/notifications_service.dart';
import '../../../../domain/models/notification_models.dart';

/// ViewModel لإدارة قائمة الإشعارات داخل التطبيق
class NotificationsViewModel extends ChangeNotifier {
  final NotificationsService _service;

  NotificationsViewModel({NotificationsService? service})
    : _service = service ?? NotificationsService();

  List<AppNotificationItem> _notifications = const [];
  List<AppNotificationItem> get notifications => _notifications;

  int _unreadCount = 0;
  int get unreadCount => _unreadCount;

  bool _isLoading = false;
  bool get isLoading => _isLoading;

  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  Future<void> loadNotifications() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _notifications = await _service.fetchNotifications();
      _unreadCount = _notifications.where((n) => !n.isRead).length;
    } catch (e) {
      _errorMessage = 'تعذر تحميل الإشعارات.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> markAsRead(String id) async {
    final idx = _notifications.indexWhere((n) => n.id == id);
    if (idx != -1 && !_notifications[idx].isRead) {
      final list = List<AppNotificationItem>.from(_notifications);
      list[idx] = list[idx].copyWith(isRead: true);
      _notifications = list;
      _unreadCount = _notifications.where((n) => !n.isRead).length;
      notifyListeners();
      await _service.markAsRead(id);
    }
  }

  Future<void> markAllAsRead() async {
    final list = _notifications.map((n) => n.copyWith(isRead: true)).toList();
    _notifications = list;
    _unreadCount = 0;
    notifyListeners();
    await _service.markAllAsRead();
  }
}
