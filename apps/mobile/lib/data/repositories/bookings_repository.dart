import '../../domain/models/booking_models.dart';
import '../../domain/models/booking_request_models.dart';
import '../services/bookings_service.dart';

/// مستودع الحجوزات والمتابعات وطلبات الحجز (Bookings & Booking Requests Repository)
class BookingsRepository {
  final BookingsService _service;

  BookingsRepository({BookingsService? service})
    : _service = service ?? BookingsService();

  // طلبات الحجز الجديدة (Booking Requests)
  Future<BookingRequest> createBookingRequest({
    required String productId,
    String? note,
    String contactPref = 'APP',
  }) => _service.createBookingRequest(
    productId: productId,
    note: note,
    contactPref: contactPref,
  );

  Future<List<BookingRequest>> getMyBookingRequests({
    String? cursor,
    int limit = 20,
  }) => _service.fetchMyBookingRequests(cursor: cursor, limit: limit);

  Future<BookingRequest> withdrawBookingRequest(String requestId) =>
      _service.withdrawBookingRequest(requestId);

  Future<List<BookingRequest>> getSellerInbox({
    String? status,
    String? cursor,
    int limit = 20,
  }) => _service.fetchSellerInbox(status: status, cursor: cursor, limit: limit);

  Future<BookingRequest> markAsSeen(String requestId) =>
      _service.markAsSeen(requestId);

  // دوال التوافق
  Future<List<BookingItem>> getBookings() => _service.fetchBookings();

  Future<void> cancelBooking(String bookingId) =>
      _service.cancelBooking(bookingId);

  Future<BookingItem?> submitRating({
    required String bookingId,
    required int stars,
    String? note,
  }) => _service.rateBooking(id: bookingId, stars: stars, note: note);
}
