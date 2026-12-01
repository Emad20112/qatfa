import 'package:dio/dio.dart';

import '../models/qatfa_models.dart';
import '../services/dio_client.dart';
import '../services/api_endpoints.dart';
import '../services/mock_qatfa_data.dart';

/// واجهة مستودع عروض القطفات (IDropsRepository)
abstract class IDropsRepository {
  Future<List<DropItem>> getDailyDrops({
    String? city,
    String? qatType,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  });

  Future<List<DropItem>> searchDropsByBudget({
    required int budget,
    double tolerance = 0.10,
    String? qatType,
    String? marketId,
    CancelToken? cancelToken,
  });

  Future<DropItem?> getDropById(String id, {CancelToken? cancelToken});
}

/// تنفيذ مستودع عروض القطفات مع التراجع المرن للبيانات المجهزة (Offline Resilience)
class DropsRepositoryImpl implements IDropsRepository {
  final DioClient _client;

  DropsRepositoryImpl({DioClient? client}) : _client = client ?? DioClient();

  @override
  Future<List<DropItem>> getDailyDrops({
    String? city,
    String? qatType,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    try {
      final response = await _client.get(
        ApiEndpoints.feed,
        queryParameters: {
          if (city != null && city != 'الكل') 'city': city,
          if (qatType != null && qatType != 'الكل') 'qatType': qatType,
          'limit': limit,
        },
        cancelToken: cancelToken,
      );

      final dynamic raw = response.data;
      List<dynamic>? items;

      if (raw is Map<String, dynamic>) {
        final inner = raw['data'];
        if (inner is List) {
          items = inner;
        }
      } else if (raw is List) {
        items = raw;
      }

      if (items != null && items.isNotEmpty) {
        return items
            .whereType<Map<String, dynamic>>()
            .map((json) => DropItem.fromJson(json))
            .toList();
      }

      return _filterLocalDrops(city: city, qatType: qatType);
    } catch (_) {
      return _filterLocalDrops(city: city, qatType: qatType);
    }
  }

  @override
  Future<List<DropItem>> searchDropsByBudget({
    required int budget,
    double tolerance = 0.10,
    String? qatType,
    String? marketId,
    CancelToken? cancelToken,
  }) async {
    final minPrice = budget * (1.0 - tolerance);
    final maxPrice = budget * (1.0 + tolerance);

    try {
      final response = await _client.get(
        ApiEndpoints.searchProducts,
        queryParameters: {
          'targetBudget': budget,
          'budgetTolerance': tolerance,
          if (qatType != null && qatType != 'الكل') 'qatType': qatType,
          if (marketId != null) 'marketId': int.tryParse(marketId) ?? marketId,
        },
        cancelToken: cancelToken,
      );

      final dynamic raw = response.data;
      List<dynamic>? items;

      if (raw is Map<String, dynamic>) {
        final inner = raw['data'];
        if (inner is List) {
          items = inner;
        }
      } else if (raw is List) {
        items = raw;
      }

      if (items != null && items.isNotEmpty) {
        return items
            .whereType<Map<String, dynamic>>()
            .map((json) => DropItem.fromJson(json))
            .toList();
      }

      return _searchLocalDrops(
        minPrice: minPrice,
        maxPrice: maxPrice,
        qatType: qatType,
      );
    } catch (_) {
      return _searchLocalDrops(
        minPrice: minPrice,
        maxPrice: maxPrice,
        qatType: qatType,
      );
    }
  }

  @override
  Future<DropItem?> getDropById(String id, {CancelToken? cancelToken}) async {
    try {
      final response = await _client.get(
        '${ApiEndpoints.productDetail}/$id',
        cancelToken: cancelToken,
      );

      final dynamic raw = response.data;
      Map<String, dynamic>? itemData;

      if (raw is Map<String, dynamic>) {
        if (raw['data'] is Map<String, dynamic>) {
          itemData = raw['data'] as Map<String, dynamic>;
        } else if (raw.containsKey('title')) {
          itemData = raw;
        }
      }

      if (itemData != null) {
        return DropItem.fromJson(itemData);
      }

      return MockQatfaData.initialDrops.firstWhere(
        (drop) => drop.id == id,
        orElse: () => MockQatfaData.initialDrops.first,
      );
    } catch (_) {
      return MockQatfaData.initialDrops.firstWhere(
        (drop) => drop.id == id,
        orElse: () => MockQatfaData.initialDrops.first,
      );
    }
  }

  List<DropItem> _filterLocalDrops({String? city, String? qatType}) {
    return MockQatfaData.initialDrops.where((drop) {
      if (city != null && city != 'الكل' && drop.city != city) return false;
      if (qatType != null && qatType != 'الكل' && drop.qatType != qatType) {
        return false;
      }
      return true;
    }).toList();
  }

  List<DropItem> _searchLocalDrops({
    required double minPrice,
    required double maxPrice,
    String? qatType,
  }) {
    return MockQatfaData.initialDrops.where((drop) {
      if (drop.price < minPrice || drop.price > maxPrice) return false;
      if (qatType != null && qatType != 'الكل' && drop.qatType != qatType) {
        return false;
      }
      return true;
    }).toList();
  }
}
