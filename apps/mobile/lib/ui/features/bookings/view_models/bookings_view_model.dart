import 'package:flutter/foundation.dart';

import '../../../../core/widgets/chips/qatfa_status_badge.dart';
import '../../../../data/repositories/bookings_repository.dart';
import '../../../../domain/models/booking_models.dart';
import '../../../../domain/models/booking_request_models.dart';

/// ViewModel شاشة الحجوزات والمتابعات للمشتري
class BookingsViewModel extends ChangeNotifier {
  final BookingsRepository _repository;

  BookingsViewModel({BookingsRepository? repository})
    : _repository = repository ?? BookingsRepository();

  List<BookingItem> _allBookings = const [];
  List<BookingItem> get allBookings => _allBookings;

  List<BookingRequest> _bookingRequests = const [];
  List<BookingRequest> get bookingRequests => _bookingRequests;

  BookingFilterStatus _selectedFilter = BookingFilterStatus.all;
  BookingFilterStatus get selectedFilter => _selectedFilter;

  bool _isLoading = false;
  bool get isLoading => _isLoading;

  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  int get totalCount => _allBookings.length;

  int get pendingCount =>
      _allBookings.where((b) => b.statusType == QatfaStatusType.pending).length;

  int get confirmedCount => _allBookings
      .where((b) => b.statusType == QatfaStatusType.confirmed)
      .length;

  int get completedCount => _allBookings
      .where((b) => b.statusType == QatfaStatusType.completed)
      .length;

  int get activeValueYer => _allBookings
      .where(
        (b) =>
            b.statusType == QatfaStatusType.pending ||
            b.statusType == QatfaStatusType.confirmed,
      )
      .fold<int>(0, (sum, item) => sum + item.priceYer);

  @Deprecated('Use activeValueYer instead')
  int get totalValueYer => activeValueYer;

  List<BookingItem> get filteredBookings {
    switch (_selectedFilter) {
      case BookingFilterStatus.all:
        return _allBookings;
      case BookingFilterStatus.pending:
        return _allBookings
            .where((b) => b.statusType == QatfaStatusType.pending)
            .toList();
      case BookingFilterStatus.confirmed:
        return _allBookings
            .where((b) => b.statusType == QatfaStatusType.confirmed)
            .toList();
      case BookingFilterStatus.completed:
        return _allBookings
            .where((b) => b.statusType == QatfaStatusType.completed)
            .toList();
    }
  }

  /// تحميل طلبات الحجز الموثقة مع دعم القائمة الحالية
  Future<void> loadBookings() async {
    _isLoading = true;
    _errorMessage = null;

    try {
      // 1. تحميل الحجوزات السابقة فوراً لضمان سرعة الاستجابة
      _allBookings = await _repository.getBookings();
      _isLoading = false;
      notifyListeners();

      // 2. محاولة جلب طلبات الحجز الموثقة الحية من السيرفر
      final requests = await _repository.getMyBookingRequests().catchError(
        (_) => <BookingRequest>[],
      );
      if (requests.isNotEmpty) {
        _bookingRequests = requests;
        _allBookings = requests.map((r) {
          final isPending = r.status == BookingRequestStatus.sent;
          final isConfirmed = r.status == BookingRequestStatus.seen;

          final statusType = isPending
              ? QatfaStatusType.pending
              : (isConfirmed
                    ? QatfaStatusType.confirmed
                    : QatfaStatusType.completed);

          return BookingItem(
            id: r.id,
            title: r.productTitle,
            sellerName: r.storeName ?? 'المفرش المعتمد',
            marketName: 'سوق معتمد',
            stallNumber: r.referenceCode,
            priceYer: r.agreedPrice.toInt(),
            quantity: '${r.qatType} (${r.qualityGrade})',
            dateText:
                '${r.createdAt.year}/${r.createdAt.month}/${r.createdAt.day}',
            expectedTimeText: r.status.description,
            statusType: statusType,
            statusLabel: r.status.label,
            phoneNumber: r.buyerPhone ?? '',
          );
        }).toList();
      }
    } catch (e) {
      _errorMessage = 'تعذر تحميل الحجوزات، يرجى السحب للأسفل للتحديث.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  void setFilter(BookingFilterStatus filter) {
    if (_selectedFilter == filter) return;
    _selectedFilter = filter;
    notifyListeners();
  }

  /// سحب طلب الحجز (WITHDRAWN)
  Future<void> withdrawBookingRequest(String requestId) async {
    try {
      await _repository.withdrawBookingRequest(requestId);
      await loadBookings();
    } catch (_) {
      // تفادي التوقف
    }
  }

  Future<void> cancelBooking(String bookingId) async {
    await _repository.cancelBooking(bookingId);
    _allBookings = await _repository.getBookings();
    notifyListeners();
  }

  Future<void> submitRating({
    required String bookingId,
    required int stars,
    String? note,
  }) async {
    await _repository.submitRating(
      bookingId: bookingId,
      stars: stars,
      note: note,
    );
    _allBookings = await _repository.getBookings();
    notifyListeners();
  }
}
