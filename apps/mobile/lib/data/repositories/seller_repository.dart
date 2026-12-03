import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../../domain/models/product_video_models.dart';
import '../../domain/models/seller_models.dart';
import '../models/qatfa_models.dart';
import '../services/auth_session.dart';
import '../services/dio_client.dart';
import '../services/mock_qatfa_data.dart';
import '../services/seller_local_service.dart';
import '../services/video_processing_service.dart';
import 'product_video_repository.dart';

/// مستودع بيانات المقاوتي والنشر السريع (Single Source of Truth)
class SellerRepository {
  final SellerLocalService _service;
  final DioClient _dioClient;
  final ProductVideoRepository _videoRepository;

  SellerRepository({
    SellerLocalService? service,
    DioClient? dioClient,
    ProductVideoRepository? videoRepository,
  }) : _service = service ?? SellerLocalService(),
       _dioClient = dioClient ?? DioClient(),
       _videoRepository =
           videoRepository ?? ProductVideoRepository(dioClient: dioClient);

  Future<VideoPlanPolicy> getSellerVideoPolicy() =>
      _videoRepository.getSellerVideoPolicy();

  Future<SellerPresets> getPresets() => _service.fetchPresets();

  Future<SellerPresets> savePresets(SellerPresets presets) =>
      _service.savePresets(presets);

  Future<SellerPresets> addCustomPresetItem({
    required PresetCategory category,
    required String label,
  }) async {
    final trimmed = label.trim();
    final current = await _service.fetchPresets();
    if (trimmed.isEmpty) return current;

    switch (category) {
      case PresetCategory.qatType:
        final available = List<String>.from(current.availableTypes);
        final selected = List<String>.from(current.selectedTypes);
        if (!available.contains(trimmed)) available.insert(0, trimmed);
        if (!selected.contains(trimmed)) selected.insert(0, trimmed);
        return _service.savePresets(
          current.copyWith(availableTypes: available, selectedTypes: selected),
        );
      case PresetCategory.qualityGrade:
        final available = List<String>.from(current.availableGrades);
        final selected = List<String>.from(current.selectedGrades);
        if (!available.contains(trimmed)) available.insert(0, trimmed);
        if (!selected.contains(trimmed)) selected.insert(0, trimmed);
        return _service.savePresets(
          current.copyWith(
            availableGrades: available,
            selectedGrades: selected,
          ),
        );
      case PresetCategory.saleUnit:
        final available = List<String>.from(current.availableUnits);
        final selected = List<String>.from(current.selectedUnits);
        if (!available.contains(trimmed)) available.insert(0, trimmed);
        if (!selected.contains(trimmed)) selected.insert(0, trimmed);
        return _service.savePresets(
          current.copyWith(availableUnits: available, selectedUnits: selected),
        );
    }
  }

  /// إضافة عدة أنواع/أصناف/وحدات دفعة واحدة من نافذة الإضافة السريعة
  Future<SellerPresets> addCustomPresetItems({
    Iterable<String> qatTypes = const [],
    Iterable<String> qualityGrades = const [],
    Iterable<String> saleUnits = const [],
  }) async {
    final current = await _service.fetchPresets();

    List<String> merged(List<String> source, Iterable<String> incoming) {
      final result = List<String>.from(source);
      for (final raw in incoming) {
        final value = raw.trim();
        if (value.isEmpty) continue;
        if (!result.contains(value)) result.insert(0, value);
      }
      return result;
    }

    final availableTypes = merged(current.availableTypes, qatTypes);
    final availableGrades = merged(current.availableGrades, qualityGrades);
    final availableUnits = merged(current.availableUnits, saleUnits);

    if (availableTypes.isEmpty || availableGrades.isEmpty) {
      return current;
    }

    return _service.savePresets(
      current.copyWith(
        availableTypes: availableTypes,
        selectedTypes: merged(current.selectedTypes, qatTypes),
        availableGrades: availableGrades,
        selectedGrades: merged(current.selectedGrades, qualityGrades),
        availableUnits: availableUnits,
        selectedUnits: availableUnits.isEmpty
            ? current.selectedUnits
            : merged(current.selectedUnits, saleUnits),
      ),
    );
  }

  Future<bool> getMasterStoreOpen() => _service.fetchMasterStoreOpen();

  Future<bool> setMasterStoreOpen(bool isOpen) =>
      _service.setMasterStoreOpen(isOpen);

  Future<bool> hasUsedDailyExpressAd() => _service.hasUsedDailyExpressAd();

  Future<List<SellerDropItem>> getSellerDrops() => _service.fetchSellerDrops();

  Future<CapturedMediaInfo> captureLiveWebpPhoto({String? hintLabel}) =>
      _service.captureAndCompressWebP(hintLabel: hintLabel);

  Future<SellerDropItem> publishQuickDrop({
    required String qatType,
    required String qualityGrade,
    required String unit,
    required int priceYer,
    required bool isAvailable,
    required CapturedMediaInfo media,
    bool isExpressAd = false,
    String? customDescription,
    ProcessedVideoResult? processedVideo,
    CancelToken? videoCancelToken,
    void Function(double progress)? onVideoUploadProgress,
  }) async {
    final now = DateTime.now();
    final drop = SellerDropItem(
      id: 'drop-${now.millisecondsSinceEpoch}',
      qatType: qatType,
      qualityGrade: qualityGrade,
      unit: unit,
      priceYer: priceYer,
      isAvailable: isAvailable,
      isExpressAd: isExpressAd,
      customDescription: customDescription,
      media: media,
      publishedAt: now,
    );

    // 1. حفظ في سجل عروض المقاوتي المحلي
    final saved = await _service.publishDrop(drop);

    // 2. مزامنة القطفة ونشرها فورياً في الواجهة الرئيسية للمشترين
    final currentUser = AuthSession.instance.currentUser;
    final homeDropItem = DropItem(
      id: drop.id,
      title: (customDescription != null && customDescription.trim().isNotEmpty)
          ? customDescription.trim()
          : '$qatType ($qualityGrade) - قطفة الصباح الطازجة',
      qatType: qatType,
      qualityGrade: qualityGrade,
      sellerName:
          currentUser?.storeName ??
          (currentUser?.fullName.isNotEmpty == true
              ? currentUser!.fullName
              : 'مقاوتي معتمد'),
      sellerPhone: currentUser?.phoneNumber ?? '+967777111222',
      isVerifiedSeller: true,
      rating: 5.0,
      reviewsCount: 1,
      completedSales: 0,
      marketName: currentUser?.marketName ?? 'سوق مذبح المركزي',
      city: currentUser?.governorate ?? 'صنعاء',
      stallLocation: currentUser?.stallLocation ?? 'مفرش رقم 12 بالسوق',
      price: priceYer,
      unit: unit,
      imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=600&q=80',
      galleryImages: const [],
      isFresh: true,
      isAvailable: isAvailable,
      updatedAtText: 'الآن',
      harvestTimeText: 'اليوم فجراً',
    );

    // إدراج القطفة في بداية عروض الواجهة الرئيسية
    MockQatfaData.initialDrops.insert(0, homeDropItem);

    // 3. إرسال القطفة والصورة لقاعدة بيانات الخادم وربطها بالبائع
    if (!kIsWeb && !Platform.environment.containsKey('FLUTTER_TEST')) {
      try {
        final response = await _dioClient.dioInstance.post<Map<String, dynamic>>(
          '/products',
          data: {
            'title': homeDropItem.title,
            'qatType': qatType,
            'qualityGrade': qualityGrade,
            'price': priceYer,
            'priceUnit': unit,
            'images': [media.fileName],
            'harvestRegion': homeDropItem.city,
            'harvestTime': homeDropItem.harvestTimeText,
          },
        );
        final body = response.data;
        final createdData = body != null && body['data'] is Map<String, dynamic>
            ? body['data'] as Map<String, dynamic>
            : body;
        final createdProductId = createdData?['id']?.toString();

        if (processedVideo != null &&
            createdProductId != null &&
            createdProductId.isNotEmpty) {
          await _videoRepository.uploadProductVideo(
            productId: createdProductId,
            videoPath: processedVideo.videoPath,
            thumbnailPath: processedVideo.thumbnailPath,
            cancelToken: videoCancelToken,
            onProgress: onVideoUploadProgress,
          );
        }
      } catch (e) {
        if (processedVideo != null) {
          rethrow;
        }
        // وضع بديل مرن في حالة انقطاع الاتصال للصور فقط
      }
    }

    return saved;
  }

  Future<SellerDropItem?> toggleProductAvailability(String dropId) =>
      _service.toggleProductAvailability(dropId);
}
