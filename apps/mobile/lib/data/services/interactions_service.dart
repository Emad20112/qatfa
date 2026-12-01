import 'package:dio/dio.dart';

import '../../domain/models/interaction_models.dart';
import 'api_endpoints.dart';
import 'auth_session.dart';
import 'dio_client.dart';

/// خدمة مركز تفاعلات البائع (Seller Interactions Service)
class InteractionsService {
  final DioClient _client;

  InteractionsService({DioClient? client}) : _client = client ?? DioClient();

  /// جلب ملخص مؤشرات التفاعل المجمعة للبائع
  Future<SellerInteractionsSummary> fetchSummary() async {
    final token = AuthSession.instance.token;
    if (token == null) {
      return const SellerInteractionsSummary();
    }

    final response = await _client.dioInstance.get(
      ApiEndpoints.sellerInteractionsSummary,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final data =
        response.data['data'] as Map<String, dynamic>? ?? response.data;
    return SellerInteractionsSummary.fromJson(Map<String, dynamic>.from(data));
  }

  /// جلب المنتجات الأكثر مشاهدة
  Future<List<ProductViewStat>> fetchViews({int days = 7}) async {
    final token = AuthSession.instance.token;
    if (token == null) return const [];

    final response = await _client.dioInstance.get(
      ApiEndpoints.sellerInteractionsViews,
      queryParameters: {'days': days},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw
          .map(
            (e) =>
                ProductViewStat.fromJson(Map<String, dynamic>.from(e as Map)),
          )
          .toList();
    }
    return const [];
  }

  /// جلب إحصائيات المفضلة على مستوى المنتجات
  Future<List<Map<String, dynamic>>> fetchFavorites() async {
    final token = AuthSession.instance.token;
    if (token == null) return const [];

    final response = await _client.dioInstance.get(
      ApiEndpoints.sellerInteractionsFavorites,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    return const [];
  }

  /// جلب نقرات وتفاصيل العملاء المحتملين (Leads)
  Future<List<Map<String, dynamic>>> fetchLeads() async {
    final token = AuthSession.instance.token;
    if (token == null) return const [];

    final response = await _client.dioInstance.get(
      ApiEndpoints.sellerInteractionsLeads,
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    return const [];
  }

  /// جلب تقييمات العملاء للمفرش
  Future<List<SellerReviewItem>> fetchReviews({
    String? cursor,
    int limit = 20,
  }) async {
    final token = AuthSession.instance.token;
    if (token == null) return const [];

    final response = await _client.dioInstance.get(
      ApiEndpoints.sellerInteractionsReviews,
      queryParameters: {'cursor': ?cursor, 'limit': limit},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw
          .map(
            (e) =>
                SellerReviewItem.fromJson(Map<String, dynamic>.from(e as Map)),
          )
          .toList();
    }
    return const [];
  }

  /// جلب البلاغات الواردة
  Future<List<SellerReportItem>> fetchReports({
    String? cursor,
    int limit = 20,
  }) async {
    final token = AuthSession.instance.token;
    if (token == null) return const [];

    final response = await _client.dioInstance.get(
      ApiEndpoints.sellerInteractionsReports,
      queryParameters: {'cursor': ?cursor, 'limit': limit},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw
          .map(
            (e) =>
                SellerReportItem.fromJson(Map<String, dynamic>.from(e as Map)),
          )
          .toList();
    }
    return const [];
  }

  /// جلب قائمة المتابعين
  Future<List<SellerFollowerItem>> fetchFollowers({
    String? cursor,
    int limit = 20,
  }) async {
    final token = AuthSession.instance.token;
    if (token == null) return const [];

    final response = await _client.dioInstance.get(
      ApiEndpoints.sellerInteractionsFollowers,
      queryParameters: {'cursor': ?cursor, 'limit': limit},
      options: Options(headers: {'Authorization': 'Bearer $token'}),
    );

    final raw = response.data['data'];
    if (raw is List) {
      return raw
          .map(
            (e) => SellerFollowerItem.fromJson(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList();
    }
    return const [];
  }
}
