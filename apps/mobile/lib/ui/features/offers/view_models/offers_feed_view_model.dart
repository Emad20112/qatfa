import 'package:flutter/foundation.dart';

import '../../../../data/repositories/offers_repository.dart';
import '../../../../domain/models/offer_models.dart';
import '../constants/offer_constants.dart';

/// حالة صفحة العروض العامة (ثابتة منذ آخر استجابة من الخادم).
@immutable
class OffersFeedState {
  final List<PublicOffer> offers;
  final bool isLoading;
  final String selectedTab;
  final String? errorMessage;

  const OffersFeedState({
    this.offers = const [],
    this.isLoading = false,
    this.selectedTab = 'ALL',
    this.errorMessage,
  });

  /// الفلترة حسب التبويب تتم على نتيجة الخادم فقط؛ لا تُغيّر الأهلية.
  List<PublicOffer> get visibleOffers {
    switch (selectedTab) {
      case OfferConstants.typeVip:
        return offers.where((offer) => offer.isVip).toList(growable: false);
      case OfferConstants.typeStandard:
        return offers.where((offer) => !offer.isVip).toList(growable: false);
      default:
        return offers;
    }
  }

  bool get isEmpty =>
      !isLoading && errorMessage == null && visibleOffers.isEmpty;

  OffersFeedState copyWith({
    List<PublicOffer>? offers,
    bool? isLoading,
    String? selectedTab,
    Object? errorMessage = _unset,
  }) {
    return OffersFeedState(
      offers: offers ?? this.offers,
      isLoading: isLoading ?? this.isLoading,
      selectedTab: selectedTab ?? this.selectedTab,
      errorMessage: identical(errorMessage, _unset)
          ? this.errorMessage
          : errorMessage as String?,
    );
  }
}

const Object _unset = Object();

/// إدارة حالة صفحة العروض: الجلب، التبويب، وإعادة المحاولة.
class OffersFeedViewModel extends ChangeNotifier {
  final OffersRepository repository;

  OffersFeedViewModel({OffersRepository? repository, bool autoLoad = true})
    : repository = repository ?? OffersRepository() {
    if (autoLoad) load();
  }

  OffersFeedState _state = const OffersFeedState();
  OffersFeedState get state => _state;

  Future<void> load() async {
    _state = _state.copyWith(isLoading: true, errorMessage: null);
    notifyListeners();
    try {
      final offers = await repository.fetchPublicOffers();
      _state = _state.copyWith(offers: offers, isLoading: false);
    } catch (_) {
      _state = _state.copyWith(
        isLoading: false,
        errorMessage: OfferConstants.loadError,
      );
    }
    notifyListeners();
  }

  void selectTab(String tab) {
    if (_state.selectedTab == tab) return;
    _state = _state.copyWith(selectedTab: tab);
    notifyListeners();
  }
}

/// حالة تفاصيل عرض واحد.
@immutable
class OfferDetailState {
  final PublicOffer? offer;
  final bool isLoading;
  final String? errorMessage;

  const OfferDetailState({
    this.offer,
    this.isLoading = false,
    this.errorMessage,
  });
}

class OfferDetailViewModel extends ChangeNotifier {
  final OffersRepository repository;
  final String offerId;

  OfferDetailViewModel({
    required this.offerId,
    OffersRepository? repository,
    PublicOffer? initialOffer,
  }) : repository = repository ?? OffersRepository(),
       _state = OfferDetailState(
         offer: initialOffer,
         isLoading: initialOffer == null,
       );

  OfferDetailState _state;
  OfferDetailState get state => _state;

  Future<void> load() async {
    _state = OfferDetailState(offer: _state.offer, isLoading: true);
    notifyListeners();
    try {
      final offer = await repository.fetchOfferDetail(offerId);
      _state = OfferDetailState(offer: offer);
    } catch (_) {
      _state = const OfferDetailState(
        errorMessage: OfferConstants.expiredOffer,
      );
    }
    notifyListeners();
  }
}
