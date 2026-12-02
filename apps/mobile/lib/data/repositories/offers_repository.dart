import 'package:dio/dio.dart';

import '../../domain/models/offer_models.dart';
import '../services/api_endpoints.dart';
import '../services/auth_session.dart';
import '../services/dio_client.dart';
import '../services/network_exceptions.dart';

/// مستودع العروض الخادمية (Offers Repository).
///
/// كل قواعد الأهلية والسعر والتواريخ في الخادم؛ هذا المستودع نقل وتمثيل فقط.
class OffersRepository {
  final DioClient _client;

  OffersRepository({DioClient? client}) : _client = client ?? DioClient();

  Options? _authOptions() {
    final token = AuthSession.instance.token;
    return token != null
        ? Options(headers: {'Authorization': 'Bearer $token'})
        : null;
  }

  /// قائمة العروض المعتمدة والسارية (VIP + عادي) بترتيب الخادم.
  Future<List<PublicOffer>> fetchPublicOffers({String? type}) async {
    try {
      final response = await _client.dioInstance.get(
        ApiEndpoints.publicOffers,
        queryParameters: {if (type != null && type.isNotEmpty) 'type': type},
      );
      return _parseList(response.data);
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  /// عناصر VIP النشطة فقط لأسطح الرئيسية.
  Future<List<PublicOffer>> fetchVipOffers() async {
    try {
      final response = await _client.dioInstance.get(
        ApiEndpoints.publicVipOffers,
      );
      return _parseList(response.data);
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  Future<PublicOffer> fetchOfferDetail(String id) async {
    try {
      final response = await _client.dioInstance.get(
        ApiEndpoints.publicOfferDetail(id),
      );
      final data = response.data['data'] ?? response.data;
      return PublicOffer.fromJson(Map<String, dynamic>.from(data as Map));
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  Future<List<SellerOffer>> fetchMyOffers() async {
    final token = AuthSession.instance.token;
    if (token == null) return const [];
    try {
      final response = await _client.dioInstance.get(
        ApiEndpoints.sellerOffers,
        options: _authOptions(),
      );
      return _parseList(response.data, (json) => SellerOffer.fromJson(json));
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  Future<List<SellerOfferProduct>> fetchMyProducts() async {
    final token = AuthSession.instance.token;
    if (token == null) return const [];
    try {
      final response = await _client.dioInstance.get(
        ApiEndpoints.sellerOfferProducts,
        options: _authOptions(),
      );
      return _parseList(
        response.data,
        (json) => SellerOfferProduct.fromJson(json),
      );
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  Future<SellerOffer> submitOffer({
    required String targetType,
    String? productId,
    Map<String, dynamic>? newProduct,
    required String offerType,
    required String offerText,
    required num offerPrice,
    List<String> images = const [],
  }) async {
    try {
      final response = await _client.dioInstance.post(
        ApiEndpoints.sellerOffers,
        data: {
          'targetType': targetType,
          'productId': ?productId,
          'newProduct': ?newProduct,
          'offerType': offerType,
          'offerText': offerText,
          'offerPrice': offerPrice,
          if (images.isNotEmpty) 'images': images,
        },
        options: _authOptions(),
      );
      final data = response.data['data'] ?? response.data;
      return SellerOffer.fromJson(Map<String, dynamic>.from(data as Map));
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  Future<SellerOffer> cancelOffer(String id) async {
    try {
      final response = await _client.dioInstance.delete(
        ApiEndpoints.cancelSellerOffer(id),
        options: _authOptions(),
      );
      final data = response.data['data'] ?? response.data;
      return SellerOffer.fromJson(Map<String, dynamic>.from(data as Map));
    } on DioException catch (e) {
      throw NetworkException.fromDioError(e);
    }
  }

  List<T> _parseList<T>(
    dynamic payload, [
    T Function(Map<String, dynamic>)? map,
  ]) {
    final raw = payload is Map ? payload['data'] : payload;
    if (raw is! List) return <T>[];
    final mapper =
        map ?? (Map<String, dynamic> json) => PublicOffer.fromJson(json) as T;
    return raw
        .whereType<Map>()
        .map((item) => mapper(Map<String, dynamic>.from(item)))
        .toList();
  }
}
