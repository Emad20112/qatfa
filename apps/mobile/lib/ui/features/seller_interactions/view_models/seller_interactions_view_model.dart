import 'package:flutter/foundation.dart';

import '../../../../data/repositories/bookings_repository.dart';
import '../../../../data/repositories/interactions_repository.dart';
import '../../../../domain/models/booking_request_models.dart';
import '../../../../domain/models/interaction_models.dart';

/// ViewModel لمركز تفاعلات البائع والمقاوتي
class SellerInteractionsViewModel extends ChangeNotifier {
  final InteractionsRepository _interactionsRepository;
  final BookingsRepository _bookingsRepository;

  SellerInteractionsViewModel({
    InteractionsRepository? interactionsRepository,
    BookingsRepository? bookingsRepository,
  }) : _interactionsRepository =
           interactionsRepository ?? InteractionsRepository(),
       _bookingsRepository = bookingsRepository ?? BookingsRepository();

  SellerInteractionsSummary _summary = const SellerInteractionsSummary();
  SellerInteractionsSummary get summary => _summary;

  List<BookingRequest> _inboxRequests = const [];
  List<BookingRequest> get inboxRequests => _inboxRequests;

  List<ProductViewStat> _views = const [];
  List<ProductViewStat> get views => _views;

  List<SellerReviewItem> _reviews = const [];
  List<SellerReviewItem> get reviews => _reviews;

  List<SellerReportItem> _reports = const [];
  List<SellerReportItem> get reports => _reports;

  List<SellerFollowerItem> _followers = const [];
  List<SellerFollowerItem> get followers => _followers;

  int _selectedTabIndex = 0;
  int get selectedTabIndex => _selectedTabIndex;

  bool _isLoading = false;
  bool get isLoading => _isLoading;

  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  void setTab(int index) {
    if (_selectedTabIndex == index) return;
    _selectedTabIndex = index;
    notifyListeners();
  }

  /// تحميل جميع مؤشرات وتفاصيل التفاعلات
  Future<void> loadInteractions() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final summaryFuture = _interactionsRepository.getSummary().catchError(
        (_) => const SellerInteractionsSummary(),
      );
      final inboxFuture = _bookingsRepository.getSellerInbox().catchError(
        (_) => <BookingRequest>[],
      );
      final viewsFuture = _interactionsRepository.getViews().catchError(
        (_) => <ProductViewStat>[],
      );
      final reviewsFuture = _interactionsRepository.getReviews().catchError(
        (_) => <SellerReviewItem>[],
      );
      final reportsFuture = _interactionsRepository.getReports().catchError(
        (_) => <SellerReportItem>[],
      );
      final followersFuture = _interactionsRepository.getFollowers().catchError(
        (_) => <SellerFollowerItem>[],
      );

      final results = await Future.wait([
        summaryFuture,
        inboxFuture,
        viewsFuture,
        reviewsFuture,
        reportsFuture,
        followersFuture,
      ]);

      _summary = results[0] as SellerInteractionsSummary;
      _inboxRequests = results[1] as List<BookingRequest>;
      _views = results[2] as List<ProductViewStat>;
      _reviews = results[3] as List<SellerReviewItem>;
      _reports = results[4] as List<SellerReportItem>;
      _followers = results[5] as List<SellerFollowerItem>;
    } catch (e) {
      _errorMessage = 'تعذر تحميل بيانات مركز التفاعلات، يرجى المحاولة لاحقاً.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  /// تعليم طلب حجز وارد كـ «شوهد» (SEEN)
  Future<void> markSeen(String requestId) async {
    try {
      final updated = await _bookingsRepository.markAsSeen(requestId);
      final idx = _inboxRequests.indexWhere((r) => r.id == requestId);
      if (idx != -1) {
        final list = List<BookingRequest>.from(_inboxRequests);
        list[idx] = updated;
        _inboxRequests = list;
        notifyListeners();
      }
    } catch (_) {
      // تفادي إرباك البائع
    }
  }
}
