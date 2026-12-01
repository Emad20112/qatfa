import '../../domain/models/interaction_models.dart';
import '../services/interactions_service.dart';

/// مستودع مركز تفاعلات البائع (Interactions Repository)
class InteractionsRepository {
  final InteractionsService _service;

  InteractionsRepository({InteractionsService? service})
    : _service = service ?? InteractionsService();

  Future<SellerInteractionsSummary> getSummary() => _service.fetchSummary();

  Future<List<ProductViewStat>> getViews({int days = 7}) =>
      _service.fetchViews(days: days);

  Future<List<Map<String, dynamic>>> getFavorites() =>
      _service.fetchFavorites();

  Future<List<Map<String, dynamic>>> getLeads() => _service.fetchLeads();

  Future<List<SellerReviewItem>> getReviews({String? cursor, int limit = 20}) =>
      _service.fetchReviews(cursor: cursor, limit: limit);

  Future<List<SellerReportItem>> getReports({String? cursor, int limit = 20}) =>
      _service.fetchReports(cursor: cursor, limit: limit);

  Future<List<SellerFollowerItem>> getFollowers({
    String? cursor,
    int limit = 20,
  }) => _service.fetchFollowers(cursor: cursor, limit: limit);
}
