import 'package:flutter/foundation.dart';

import '../../../../data/repositories/offers_repository.dart';
import '../../../../domain/models/offer_models.dart';
import '../constants/offer_constants.dart';

/// حالة سجل عروض البائع.
@immutable
class SellerOffersState {
  final List<SellerOffer> offers;
  final bool isLoading;
  final String? errorMessage;

  const SellerOffersState({
    this.offers = const [],
    this.isLoading = false,
    this.errorMessage,
  });

  bool get isEmpty => !isLoading && errorMessage == null && offers.isEmpty;
}

class SellerOffersViewModel extends ChangeNotifier {
  final OffersRepository repository;

  SellerOffersViewModel({OffersRepository? repository, bool autoLoad = true})
    : repository = repository ?? OffersRepository() {
    if (autoLoad) load();
  }

  SellerOffersState _state = const SellerOffersState();
  SellerOffersState get state => _state;

  Future<void> load() async {
    _state = SellerOffersState(offers: _state.offers, isLoading: true);
    notifyListeners();
    try {
      final offers = await repository.fetchMyOffers();
      _state = SellerOffersState(offers: offers);
    } catch (_) {
      _state = const SellerOffersState(
        errorMessage: OfferConstants.sellerLoadError,
      );
    }
    notifyListeners();
  }

  /// إيقاف/إلغاء عرض ثم إعادة تحميل السجل. يعيد نصاً للخطأ أو null.
  Future<String?> cancelOffer(String id) async {
    try {
      await repository.cancelOffer(id);
      await load();
      return null;
    } catch (_) {
      return 'تعذر إيقاف العرض، حاول مجدداً';
    }
  }
}

/// حالة نموذج إنشاء عرض (منتج قائم أو جديد).
@immutable
class CreateOfferState {
  final bool isNewProduct;
  final String offerType;
  final String? selectedProductId;
  final List<SellerOfferProduct> products;
  final bool isLoadingProducts;
  final bool isSubmitting;
  final String? errorMessage;

  const CreateOfferState({
    this.isNewProduct = false,
    this.offerType = OfferConstants.typeStandard,
    this.selectedProductId,
    this.products = const [],
    this.isLoadingProducts = true,
    this.isSubmitting = false,
    this.errorMessage,
  });

  /// السعر الأساسي المتوقع — للتحقق المبكر فقط؛ الخادم يعيد التحقق دائماً.
  num? get expectedOriginalPrice {
    if (isNewProduct) return null;
    final match = products.where((p) => p.id == selectedProductId);
    return match.isEmpty ? null : match.first.price;
  }

  CreateOfferState copyWith({
    bool? isNewProduct,
    String? offerType,
    String? selectedProductId,
    List<SellerOfferProduct>? products,
    bool? isLoadingProducts,
    bool? isSubmitting,
    Object? errorMessage = _unset,
  }) {
    return CreateOfferState(
      isNewProduct: isNewProduct ?? this.isNewProduct,
      offerType: offerType ?? this.offerType,
      selectedProductId: selectedProductId ?? this.selectedProductId,
      products: products ?? this.products,
      isLoadingProducts: isLoadingProducts ?? this.isLoadingProducts,
      isSubmitting: isSubmitting ?? this.isSubmitting,
      errorMessage: identical(errorMessage, _unset)
          ? this.errorMessage
          : errorMessage as String?,
    );
  }
}

const Object _unset = Object();

class CreateOfferViewModel extends ChangeNotifier {
  final OffersRepository repository;

  CreateOfferViewModel({OffersRepository? repository})
    : repository = repository ?? OffersRepository();

  CreateOfferState _state = const CreateOfferState();
  CreateOfferState get state => _state;

  Future<void> loadProducts() async {
    try {
      final products = await repository.fetchMyProducts();
      _state = _state.copyWith(products: products, isLoadingProducts: false);
    } catch (_) {
      _state = _state.copyWith(isLoadingProducts: false);
    }
    notifyListeners();
  }

  void setNewProduct(bool value) {
    _state = _state.copyWith(isNewProduct: value, errorMessage: null);
    notifyListeners();
  }

  void setOfferType(String value) {
    _state = _state.copyWith(offerType: value);
    notifyListeners();
  }

  void selectProduct(String? productId) {
    _state = _state.copyWith(selectedProductId: productId);
    notifyListeners();
  }

  /// إرسال الطلب. يعيد true عند النجاح، وfalse مع تحديث رسالة الخطأ.
  Future<bool> submit({
    required String offerText,
    required num offerPrice,
    String? newProductTitle,
    String? newProductQatType,
    num? newProductPrice,
  }) async {
    if (!_state.isNewProduct && _state.selectedProductId == null) {
      _state = _state.copyWith(errorMessage: 'اختر منتجاً من منتجاتك أولاً.');
      notifyListeners();
      return false;
    }
    _state = _state.copyWith(isSubmitting: true, errorMessage: null);
    notifyListeners();
    try {
      await repository.submitOffer(
        targetType: _state.isNewProduct
            ? OfferConstants.targetNew
            : OfferConstants.targetExisting,
        productId: _state.isNewProduct ? null : _state.selectedProductId,
        newProduct: _state.isNewProduct
            ? {
                'title': newProductTitle,
                'qatType': newProductQatType,
                'price': newProductPrice,
                'currency': 'YER_OLD',
                'priceUnit': 'حبة',
              }
            : null,
        offerType: _state.offerType,
        offerText: offerText,
        offerPrice: offerPrice,
      );
      _state = _state.copyWith(isSubmitting: false);
      notifyListeners();
      return true;
    } catch (_) {
      _state = _state.copyWith(
        isSubmitting: false,
        errorMessage: OfferConstants.submitError,
      );
      notifyListeners();
      return false;
    }
  }
}
