import '../../domain/models/store_profile_models.dart';
import '../services/stores_service.dart';

/// مستودع المتاجر والمفارش والمتابعة والمفضلة
class StoresRepository {
  final StoresService _service;

  StoresRepository({StoresService? service})
    : _service = service ?? StoresService();

  Future<StoreProfile> getStoreProfile(String storeIdOrSlug) =>
      _service.fetchStoreProfile(storeIdOrSlug);

  Future<Map<String, dynamic>> toggleFollow(String storeId) =>
      _service.toggleFollow(storeId);

  Future<Map<String, dynamic>> getFollowing({String? cursor, int limit = 20}) =>
      _service.fetchFollowing(cursor: cursor, limit: limit);

  Future<Map<String, dynamic>> toggleFavorite({
    required String targetType,
    required String targetId,
  }) => _service.toggleFavorite(targetType: targetType, targetId: targetId);

  Future<Map<String, dynamic>> getFavorites({
    String? targetType,
    String? cursor,
    int limit = 20,
  }) => _service.fetchFavorites(
    targetType: targetType,
    cursor: cursor,
    limit: limit,
  );

  Future<Map<String, dynamic>> getStoreProducts(
    String storeIdOrSlug, {
    String? cursor,
    int limit = 20,
    bool includeInactive = false,
  }) => _service.fetchStoreProducts(
    storeIdOrSlug,
    cursor: cursor,
    limit: limit,
    includeInactive: includeInactive,
  );
}
