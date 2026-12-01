import 'package:flutter/foundation.dart';

import '../../../../data/repositories/stores_repository.dart';
import '../../../../domain/models/store_profile_models.dart';

/// ViewModel للملف التعريفي للمتجر/المفرش وعرض منتجاته ومتابعته
class StoreProfileViewModel extends ChangeNotifier {
  final StoresRepository _repository;

  StoreProfileViewModel({StoresRepository? repository})
    : _repository = repository ?? StoresRepository();

  StoreProfile? _profile;
  StoreProfile? get profile => _profile;

  List<StoreProductItem> _products = const [];
  List<StoreProductItem> get products => _products;

  bool _isLoading = false;
  bool get isLoading => _isLoading;

  bool _isLoadingMore = false;
  bool get isLoadingMore => _isLoadingMore;

  bool _isFollowLoading = false;
  bool get isFollowLoading => _isFollowLoading;

  bool _isFavoriteLoading = false;
  bool get isFavoriteLoading => _isFavoriteLoading;

  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  String? _nextCursor;
  bool _hasMore = false;
  bool get hasMore => _hasMore;

  String? _currentIdentifier;

  @visibleForTesting
  void setProfileForTesting(
    StoreProfile profile, [
    List<StoreProductItem> products = const [],
  ]) {
    _profile = profile;
    _products = products;
    _isLoading = false;
    notifyListeners();
  }

  /// تحميل بيانات المتجر ومنتجاته
  Future<void> loadProfile(String storeIdOrSlug) async {
    _currentIdentifier = storeIdOrSlug;
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _profile = await _repository.getStoreProfile(storeIdOrSlug);
      final productsRes = await _repository.getStoreProducts(
        storeIdOrSlug,
        limit: 20,
      );

      final data = productsRes['data'];
      if (data is List) {
        _products = data
            .map(
              (item) => StoreProductItem.fromJson(
                Map<String, dynamic>.from(item as Map),
              ),
            )
            .toList();
      } else {
        _products = const [];
      }

      final pagination = productsRes['pagination'] as Map<String, dynamic>?;
      _nextCursor = pagination?['nextCursor']?.toString();
      _hasMore = pagination?['hasMore'] == true;
    } catch (e) {
      _errorMessage = 'تعذر تحميل بيانات المتجر، يرجى المحاولة مجدداً.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  /// تحميل المزيد من المنتجات بالترقيم المؤشري Cursor
  Future<void> loadMoreProducts() async {
    if (_isLoadingMore ||
        !_hasMore ||
        _currentIdentifier == null ||
        _nextCursor == null) {
      return;
    }

    _isLoadingMore = true;
    notifyListeners();

    try {
      final res = await _repository.getStoreProducts(
        _currentIdentifier!,
        cursor: _nextCursor,
        limit: 20,
      );

      final data = res['data'];
      if (data is List) {
        final newItems = data
            .map(
              (item) => StoreProductItem.fromJson(
                Map<String, dynamic>.from(item as Map),
              ),
            )
            .toList();
        _products = [..._products, ...newItems];
      }

      final pagination = res['pagination'] as Map<String, dynamic>?;
      _nextCursor = pagination?['nextCursor']?.toString();
      _hasMore = pagination?['hasMore'] == true;
    } catch (_) {
      // تفادي إزعاج المستخدم عند فشل تحميل الصفحة التالية
    } finally {
      _isLoadingMore = false;
      notifyListeners();
    }
  }

  /// تبديل حالة المتابعة (Toggle Follow)
  Future<void> toggleFollow() async {
    if (_profile == null || _isFollowLoading) return;

    _isFollowLoading = true;
    final currentStatus = _profile!.isFollowing;
    final currentCount = _profile!.followersCount;

    // تحديث متفائل (Optimistic Update)
    _profile = _profile!.copyWith(
      isFollowing: !currentStatus,
      followersCount: !currentStatus
          ? currentCount + 1
          : (currentCount > 0 ? currentCount - 1 : 0),
    );
    notifyListeners();

    try {
      final res = await _repository.toggleFollow(_profile!.id);
      final isFollowing = res['isFollowing'] == true;
      final followersCount = res['followersCount'] is num
          ? (res['followersCount'] as num).toInt()
          : _profile!.followersCount;

      _profile = _profile!.copyWith(
        isFollowing: isFollowing,
        followersCount: followersCount,
      );
    } catch (_) {
      // استرجاع الحالة عند الفشل
      _profile = _profile!.copyWith(
        isFollowing: currentStatus,
        followersCount: currentCount,
      );
    } finally {
      _isFollowLoading = false;
      notifyListeners();
    }
  }

  /// تبديل حالة المفضلة للمتجر (Toggle Favorite)
  Future<void> toggleFavorite() async {
    if (_profile == null || _isFavoriteLoading) return;

    _isFavoriteLoading = true;
    final currentFav = _profile!.isFavorite;

    // تحديث متفائل
    _profile = _profile!.copyWith(isFavorite: !currentFav);
    notifyListeners();

    try {
      final res = await _repository.toggleFavorite(
        targetType: 'STORE',
        targetId: _profile!.id,
      );
      _profile = _profile!.copyWith(isFavorite: res['isFavorite'] == true);
    } catch (_) {
      _profile = _profile!.copyWith(isFavorite: currentFav);
    } finally {
      _isFavoriteLoading = false;
      notifyListeners();
    }
  }
}
