import 'package:flutter/foundation.dart';

import '../../../../data/repositories/offers_repository.dart';
import '../../../../domain/models/offer_models.dart';

/// حالة أسطح VIP في الرئيسية — تُحمَّل مرة واحدة وتُحدَّث بالسحب.
///
/// فشل التحميل لا يُظهر خطأً في الرئيسية؛ الأسطح تختفي فقط.
@immutable
class VipOffersState {
  final List<PublicOffer> offers;
  final bool isLoading;

  const VipOffersState({this.offers = const [], this.isLoading = false});

  bool get hasOffers => offers.isNotEmpty;
}

class VipOffersViewModel extends ChangeNotifier {
  final OffersRepository repository;

  VipOffersViewModel({OffersRepository? repository})
    : repository = repository ?? OffersRepository();

  VipOffersState _state = const VipOffersState();
  VipOffersState get state => _state;

  Future<void> load() async {
    _state = VipOffersState(offers: _state.offers, isLoading: true);
    notifyListeners();
    try {
      final offers = await repository.fetchVipOffers();
      _state = VipOffersState(offers: offers);
    } catch (_) {
      _state = const VipOffersState();
    }
    notifyListeners();
  }
}
