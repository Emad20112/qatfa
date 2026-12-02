import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/data/repositories/offers_repository.dart';
import 'package:qatfa/domain/models/offer_models.dart';
import 'package:qatfa/ui/features/offers/constants/offer_constants.dart';
import 'package:qatfa/ui/features/offers/view_models/offers_feed_view_model.dart';
import 'package:qatfa/ui/features/offers/view_models/seller_offers_view_model.dart';

/// مستودع وهمي يحاكي عقد الخادم بلا شبكة، للتحقق من منطق الـ ViewModel.
class _FakeOffersRepository extends OffersRepository {
  _FakeOffersRepository({
    this.publicOffers = const [],
    this.myOffers = const [],
    this.products = const [],
    this.failure,
  });

  final List<PublicOffer> publicOffers;
  final List<SellerOffer> myOffers;
  final List<SellerOfferProduct> products;
  final Object? failure;

  int publicCalls = 0;
  String? lastSubmittedTarget;
  num? lastSubmittedPrice;

  @override
  Future<List<PublicOffer>> fetchPublicOffers({String? type}) async {
    publicCalls++;
    if (failure != null) throw failure!;
    return publicOffers;
  }

  @override
  Future<List<PublicOffer>> fetchVipOffers() async {
    if (failure != null) throw failure!;
    return publicOffers.where((offer) => offer.isVip).toList(growable: false);
  }

  @override
  Future<PublicOffer> fetchOfferDetail(String id) async {
    if (failure != null) throw failure!;
    return publicOffers.firstWhere((offer) => offer.id == id);
  }

  @override
  Future<List<SellerOffer>> fetchMyOffers() async {
    if (failure != null) throw failure!;
    return myOffers;
  }

  @override
  Future<List<SellerOfferProduct>> fetchMyProducts() async {
    if (failure != null) throw failure!;
    return products;
  }

  @override
  Future<SellerOffer> submitOffer({
    required String targetType,
    String? productId,
    Map<String, dynamic>? newProduct,
    required String offerType,
    required String offerText,
    required num offerPrice,
    List<String> images = const [],
  }) async {
    lastSubmittedTarget = targetType;
    lastSubmittedPrice = offerPrice;
    if (failure != null) throw failure!;
    return const SellerOffer(
      id: 'new-offer',
      targetType: 'EXISTING_PRODUCT',
      offerType: 'STANDARD',
      offerText: 'x',
      originalPrice: 5000,
      offerPrice: 4500,
      priceUnit: 'حبة',
      status: 'PENDING',
    );
  }

  @override
  Future<SellerOffer> cancelOffer(String id) async {
    if (failure != null) throw failure!;
    return const SellerOffer(
      id: 'cancelled',
      targetType: 'EXISTING_PRODUCT',
      offerType: 'STANDARD',
      offerText: 'x',
      originalPrice: 5000,
      offerPrice: 4500,
      priceUnit: 'حبة',
      status: 'CANCELLED',
    );
  }
}

PublicOffer _vip(String id) => PublicOffer(
  id: id,
  offerType: OfferConstants.typeVip,
  offerText: 'خصم',
  originalPrice: 5000,
  offerPrice: 100,
  currency: 'YER_OLD',
  priceUnit: 'حبة',
);

PublicOffer _standard(String id) => PublicOffer(
  id: id,
  offerType: OfferConstants.typeStandard,
  offerText: 'عرض',
  originalPrice: 5000,
  offerPrice: 4500,
  currency: 'YER_OLD',
  priceUnit: 'حبة',
);

void main() {
  group('PublicOffer model', () {
    test('يحسب نسبة الخصم والوقت المتبقي من حقول الخادم فقط', () {
      final offer = _vip('o1');
      expect(offer.isVip, isTrue);
      expect(offer.discountPercent, 98);
      expect(offer.remaining, Duration.zero);
      expect(offer.remainingLabel, isEmpty);
    });

    test('يفك ترميز استجابة الخادم كاملة مع علاقات المتجر والمنتج', () {
      final offer = PublicOffer.fromJson({
        'id': 'o1',
        'productId': 'p1',
        'offerType': 'VIP',
        'offerText': 'خصم اليوم',
        'originalPrice': 5000,
        'offerPrice': 4000,
        'currency': 'YER_OLD',
        'priceUnit': 'حبة',
        'images': <String>[],
        'startsAt': '2026-12-02T10:00:00.000Z',
        'expiresAt': '2026-12-04T10:00:00.000Z',
        'store': {'id': 's1', 'storeName': 'مفرش الأمانة'},
        'product': {
          'id': 'p1',
          'title': 'همداني',
          'qatType': 'همداني',
          'basePrice': 5000,
        },
      });
      expect(offer.isVip, isTrue);
      expect(offer.store?.storeName, 'مفرش الأمانة');
      expect(offer.product?.basePrice, 5000);
      expect(offer.discountPercent, 20);
    });
  });

  group('OffersFeedViewModel', () {
    test('يفلتر VIP والعادي من نتيجة الخادم فقط', () async {
      final repo = _FakeOffersRepository(
        publicOffers: [_vip('a'), _standard('b'), _vip('c')],
      );
      final vm = OffersFeedViewModel(repository: repo);
      await pumpEventQueue();

      expect(vm.state.offers.length, 3);
      vm.selectTab(OfferConstants.typeVip);
      expect(vm.state.visibleOffers.map((o) => o.id), ['a', 'c']);
      vm.selectTab(OfferConstants.typeStandard);
      expect(vm.state.visibleOffers.map((o) => o.id), ['b']);
      vm.dispose();
    });

    test('يعرض رسالة خطأ قابلة لإعادة المحاولة عند فشل الشبكة', () async {
      final repo = _FakeOffersRepository(failure: Exception('offline'));
      final vm = OffersFeedViewModel(repository: repo);
      await pumpEventQueue();

      expect(vm.state.isLoading, isFalse);
      expect(vm.state.errorMessage, OfferConstants.loadError);
      expect(vm.state.isEmpty, isFalse);
      vm.dispose();
    });
  });

  group('CreateOfferViewModel', () {
    test('يمنع الإرسال بلا منتج محدد ولا يستدعي المستودع', () async {
      final repo = _FakeOffersRepository();
      final vm = CreateOfferViewModel(repository: repo);

      final ok = await vm.submit(offerText: 'نص', offerPrice: 100);

      expect(ok, isFalse);
      expect(vm.state.errorMessage, isNotNull);
      expect(repo.lastSubmittedTarget, isNull);
      vm.dispose();
    });

    test('يرسل العرض كطلب معلق بلا أي علم نشر من العميل', () async {
      final repo = _FakeOffersRepository(
        products: const [
          SellerOfferProduct(
            id: 'p1',
            title: 'همداني',
            qatType: 'همداني',
            qualityGrade: 'رووس',
            price: 5000,
            currency: 'YER_OLD',
            priceUnit: 'حبة',
          ),
        ],
      );
      final vm = CreateOfferViewModel(repository: repo);
      await vm.loadProducts();
      vm.selectProduct('p1');

      final ok = await vm.submit(offerText: 'خصم', offerPrice: 4000);

      expect(ok, isTrue);
      expect(repo.lastSubmittedTarget, OfferConstants.targetExisting);
      expect(repo.lastSubmittedPrice, 4000);
      vm.dispose();
    });
  });

  group('SellerOffersViewModel', () {
    test('يعرض سبب الرفض كما أعاده الخادم', () async {
      final repo = _FakeOffersRepository(
        myOffers: const [
          SellerOffer(
            id: 'r1',
            targetType: 'EXISTING_PRODUCT',
            offerType: 'VIP',
            offerText: 'x',
            originalPrice: 5000,
            offerPrice: 100,
            priceUnit: 'حبة',
            status: 'REJECTED',
            adminNotes: 'الصورة غير واضحة',
          ),
        ],
      );
      final vm = SellerOffersViewModel(repository: repo);
      await pumpEventQueue();

      expect(vm.state.offers.single.statusLabel, 'مرفوض');
      expect(vm.state.offers.single.adminNotes, 'الصورة غير واضحة');
      vm.dispose();
    });
  });
}
