import 'package:flutter/foundation.dart';

import '../../../../data/repositories/bookings_repository.dart';
import '../../../../domain/models/booking_request_models.dart';

/// ViewModel لنافذة تقديم طلب الحجز السريعة (Booking Request Sheet)
class BookingRequestSheetViewModel extends ChangeNotifier {
  final BookingsRepository _repository;

  BookingRequestSheetViewModel({BookingsRepository? repository})
    : _repository = repository ?? BookingsRepository();

  bool _isSubmitting = false;
  bool get isSubmitting => _isSubmitting;

  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  BookingRequest? _createdRequest;
  BookingRequest? get createdRequest => _createdRequest;

  BookingContactPref _selectedContactPref = BookingContactPref.app;
  BookingContactPref get selectedContactPref => _selectedContactPref;

  String _note = '';
  String get note => _note;

  void setContactPref(BookingContactPref pref) {
    _selectedContactPref = pref;
    notifyListeners();
  }

  void setNote(String value) {
    _note = value;
  }

  /// إرسال طلب الحجز الموثق إلى البائع
  Future<bool> submitBookingRequest({required String productId}) async {
    if (_isSubmitting) return false;

    _isSubmitting = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _createdRequest = await _repository.createBookingRequest(
        productId: productId,
        note: _note.trim().isNotEmpty ? _note.trim() : null,
        contactPref: _selectedContactPref.code,
      );
      _isSubmitting = false;
      notifyListeners();
      return true;
    } catch (e) {
      _errorMessage = 'تعذر إرسال طلب الحجز، قد تكون القطفة غير متاحة حالياً أو انتهت الكمية المعروضة.';
      _isSubmitting = false;
      notifyListeners();
      return false;
    }
  }
}
