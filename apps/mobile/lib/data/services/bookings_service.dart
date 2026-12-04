import 'package:dio/dio.dart';

import '../../core/network/models/app_network_error.dart';
import '../../core/widgets/chips/qatfa_status_badge.dart';
import '../../domain/models/booking_models.dart';
import '../../domain/models/booking_request_models.dart';
import 'api_endpoints.dart';
import 'auth_session.dart';
import 'dio_client.dart';

/// خدمة إدارة طلبات وسجلات الحجوزات (Booking Requests & Orders Service)
class BookingsService {
  final DioClient _client;

  BookingsService({DioClient? client}) : _client = client ?? DioClient();

  // بيانات تمثيلية لحالات الاختبار والبيئة المعزولة
  final List<BookingItem> _items = [
    const BookingItem(
      id: 'bk-101',
      title: 'أرحبي قاعي سوبر',
      sellerName: 'الحاج يحيى الصياح',
      marketName: 'سوق الملح - صنعاء',
      stallNumber: 'مفرش 14',
      priceYer: 15000,
      quantity: '1 حزمة (كيلو)',
      dateText: '24 / 11 / 2026',
      expectedTimeText: 'الوقت المطلوب: من 9 صباحاً',
      statusType: QatfaStatusType.pending,
      statusLabel: 'قيد التأكيد',
      phoneNumber: '+967777111222',
    ),
    const BookingItem(
      id: 'bk-102',
      title: 'همداني فاخر',
      sellerName: 'أبو محمد السالمي',
      marketName: 'سوق علي محسن - صنعاء',
      stallNumber: 'مفرش 8',
      priceYer: 14000,
      quantity: '1 حزمة (كيلو)',
      dateText: '23 / 11 / 2026',
      expectedTimeText: 'الاستلام المتوقع: اليوم بعد الظهر',
      statusType: QatfaStatusType.confirmed,
      statusLabel: 'مؤكد',
      phoneNumber: '+967777333444',
    ),
    const BookingItem(
      id: 'bk-103',
      title: 'شامي غيلاني',
      sellerName: 'مقاوتة السوق',
      marketName: 'سوق شميلة - صنعاء',
      stallNumber: 'مفرش 22',
      priceYer: 13000,
      quantity: '1 حزمة (كيلو)',
      dateText: '22 / 11 / 2026',
      expectedTimeText: 'تم الاستلام في 22 / 11 / 2026',
      statusType: QatfaStatusType.completed,
      statusLabel: 'مكتمل',
      phoneNumber: '+967733555666',
    ),
  ];

  // ==========================================
  // طلبات الحجز الجديدة (HTTP API - Phase 4/6/7)
  // بدون كمية (D1) وبتتبع الحالات الحقيقية (D3)
  // ==========================================

  /// إرسال طلب حجز جديد لقطفة معروضة (بلا كمية إطلاقاً)
  Future<BookingRequest> createBookingRequest({
    required String productId,
    String? note,
    String contactPref = 'APP',
  }) async {
    final token = AuthSession.instance.token;
    final response = await _client.post<dynamic>(
      ApiEndpoints.bookingRequests,
      data: {
        'productId': productId,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
        'contactPref': contactPref,
      },
      options: Options(
        headers: token != null ? {'Authorization': 'Bearer $token'} : null,
      ),
      context: NetworkOperationContext.booking,
    );

    final data =
        response.data['data'] as Map<String, dynamic>? ?? response.data;
    return BookingRequest.fromJson(Map<String, dynamic>.from(data));
  }

  /// جلب طلبات الحجز الخاصة بالمشتري الحالي
  Future<List<BookingRequest>> fetchMyBookingRequests({
    String? cursor,
    int limit = 20,
  }) async {
    final token = AuthSession.instance.token;
    if (token == null) {
      return const [];
    }

    final response = await _client.get<dynamic>(
      ApiEndpoints.myBookingRequests,
      queryParameters: {'cursor': ?cursor, 'limit': limit},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
      context: NetworkOperationContext.booking,
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw
          .map(
            (item) =>
                BookingRequest.fromJson(Map<String, dynamic>.from(item as Map)),
          )
          .toList();
    }
    return const [];
  }

  /// عدد طلبات الحجز النشطة للمشتري
  Future<int> fetchActiveBookingsCount() async {
    try {
      final list = await fetchMyBookingRequests(limit: 50);
      return list.where((r) => r.status.isActionable).length;
    } catch (_) {
      return 0;
    }
  }

  /// سحب طلب الحجز من قبل المشتري (WITHDRAWN)
  Future<BookingRequest> withdrawBookingRequest(String requestId) async {
    final token = AuthSession.instance.token;
    final response = await _client.dioInstance.patch(
      ApiEndpoints.withdrawBookingRequest(requestId),
      options: Options(
        headers: token != null ? {'Authorization': 'Bearer $token'} : null,
      ),
    );

    final data =
        response.data['data'] as Map<String, dynamic>? ?? response.data;
    return BookingRequest.fromJson(Map<String, dynamic>.from(data));
  }

  /// جلب صندوق طلبات الحجز الواردة للبائع (Seller Inbox)
  Future<List<BookingRequest>> fetchSellerInbox({
    String? status,
    String? cursor,
    int limit = 20,
  }) async {
    final token = AuthSession.instance.token;
    if (token == null) {
      return const [];
    }
    final response = await _client.dioInstance.get(
      ApiEndpoints.sellerBookingInbox,
      queryParameters: {
        if (status != null && status.isNotEmpty) 'status': status,
        'cursor': ?cursor,
        'limit': limit,
      },
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw
          .map(
            (item) =>
                BookingRequest.fromJson(Map<String, dynamic>.from(item as Map)),
          )
          .toList();
    }
    return const [];
  }

  /// تعليم طلب الحجز كـ «شوهد» (SEEN) من قبل البائع
  Future<BookingRequest> markAsSeen(String requestId) async {
    final token = AuthSession.instance.token;
    final response = await _client.dioInstance.patch(
      ApiEndpoints.markBookingRequestSeen(requestId),
      options: Options(
        headers: token != null ? {'Authorization': 'Bearer $token'} : null,
      ),
    );

    final data =
        response.data['data'] as Map<String, dynamic>? ?? response.data;
    return BookingRequest.fromJson(Map<String, dynamic>.from(data));
  }

  // ==========================================
  // دوال التوافق القديمة (Backward Compatibility)
  // ==========================================

  Future<List<BookingItem>> fetchBookings() async {
    return List<BookingItem>.unmodifiable(_items);
  }

  Future<void> cancelBooking(String id) async {
    _items.removeWhere((item) => item.id == id);
  }

  Future<BookingItem?> rateBooking({
    required String id,
    required int stars,
    String? note,
  }) async {
    final index = _items.indexWhere((item) => item.id == id);
    if (index == -1) return null;
    final updated = _items[index].copyWith(
      userRating: stars,
      userReviewNote: note,
    );
    _items[index] = updated;
    return updated;
  }
}
