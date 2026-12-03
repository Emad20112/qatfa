import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../../../../data/repositories/seller_repository.dart';
import '../../../../data/services/video_processing_service.dart';
import '../../../../domain/models/product_video_models.dart';
import '../../../../domain/models/seller_models.dart';

/// ViewModel تدفق النشر السريع للمقاوتي والتحكم المزدوج بالتوفر
class QuickPublishViewModel extends ChangeNotifier {
  final SellerRepository _repository;
  final VideoProcessor _videoProcessor;

  QuickPublishViewModel({
    SellerRepository? repository,
    VideoProcessor? videoProcessor,
  }) : _repository = repository ?? SellerRepository(),
       _videoProcessor = videoProcessor ?? FfmpegVideoProcessingService();

  SellerPresets? _presets;
  SellerPresets? get presets => _presets;

  bool _isLoading = false;
  bool get isLoading => _isLoading;

  bool _isPublishing = false;
  bool get isPublishing => _isPublishing;

  bool _isCapturingCamera = false;
  bool get isCapturingCamera => _isCapturingCamera;

  bool _isStoreOpen = true;
  bool get isStoreOpen => _isStoreOpen;

  bool _isExpressMode = false;
  bool get isExpressMode => _isExpressMode;

  bool _hasUsedDailyExpressAd = false;
  bool get hasUsedDailyExpressAd => _hasUsedDailyExpressAd;

  String _selectedType = '';
  String get selectedType => _selectedType;

  String _selectedGrade = '';
  String get selectedGrade => _selectedGrade;

  String _selectedUnit = '';
  String get selectedUnit => _selectedUnit;

  bool _isDropAvailable = true;
  bool get isDropAvailable => _isDropAvailable;

  String _priceInput = '';
  String get priceInput => _priceInput;

  String _expressDescription = '';
  String get expressDescription => _expressDescription;

  CapturedMediaInfo? _capturedMedia;
  CapturedMediaInfo? get capturedMedia => _capturedMedia;

  List<SellerDropItem> _drops = const [];
  List<SellerDropItem> get drops => _drops;

  SellerDropItem? _lastPublishedDrop;
  SellerDropItem? get lastPublishedDrop => _lastPublishedDrop;

  String? _errorMessage;
  String? get errorMessage => _errorMessage;

  VideoPlanPolicy _videoPolicy = VideoPlanPolicy.freeFallback;
  VideoPlanPolicy get videoPolicy => _videoPolicy;

  ProcessedVideoResult? _processedVideo;
  ProcessedVideoResult? get processedVideo => _processedVideo;

  bool _isProcessingVideo = false;
  bool get isProcessingVideo => _isProcessingVideo;

  bool _isUploadingVideo = false;
  bool get isUploadingVideo => _isUploadingVideo;

  double _videoProcessingProgress = 0.0;
  double get videoProcessingProgress => _videoProcessingProgress;

  double _videoUploadProgress = 0.0;
  double get videoUploadProgress => _videoUploadProgress;

  String? _videoError;
  String? get videoError => _videoError;

  CancelToken? _videoCancelToken;

  Future<void> initialize() async {
    _isLoading = true;
    notifyListeners();
    try {
      _presets = await _repository.getPresets();
      _isStoreOpen = await _repository.getMasterStoreOpen();
      _hasUsedDailyExpressAd = await _repository.hasUsedDailyExpressAd();
      _drops = await _repository.getSellerDrops();
      _videoPolicy = await _repository.getSellerVideoPolicy();

      if (_presets != null) {
        if (_selectedType.isEmpty && _presets!.selectedTypes.isNotEmpty) {
          _selectedType = _presets!.selectedTypes.first;
        }
        if (_selectedGrade.isEmpty && _presets!.selectedGrades.isNotEmpty) {
          _selectedGrade = _presets!.selectedGrades.first;
        }
        if (_selectedUnit.isEmpty && _presets!.selectedUnits.isNotEmpty) {
          _selectedUnit = _presets!.selectedUnits.first;
        }
      }
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> reloadPresets() async {
    _presets = await _repository.getPresets();
    if (_presets != null) {
      if (!_presets!.selectedTypes.contains(_selectedType) &&
          _presets!.selectedTypes.isNotEmpty) {
        _selectedType = _presets!.selectedTypes.first;
      }
      if (!_presets!.selectedGrades.contains(_selectedGrade) &&
          _presets!.selectedGrades.isNotEmpty) {
        _selectedGrade = _presets!.selectedGrades.first;
      }
      if (!_presets!.selectedUnits.contains(_selectedUnit) &&
          _presets!.selectedUnits.isNotEmpty) {
        _selectedUnit = _presets!.selectedUnits.first;
      }
    }
    notifyListeners();
  }

  void selectType(String type) {
    _selectedType = type;
    _errorMessage = null;
    notifyListeners();
  }

  void selectGrade(String grade) {
    _selectedGrade = grade;
    _errorMessage = null;
    notifyListeners();
  }

  void selectUnit(String unit) {
    _selectedUnit = unit;
    _errorMessage = null;
    notifyListeners();
  }

  void setDropAvailable(bool available) {
    _isDropAvailable = available;
    notifyListeners();
  }

  void setExpressMode(bool express) {
    _isExpressMode = express;
    _errorMessage = null;
    notifyListeners();
  }

  void updateExpressDescription(String value) {
    _expressDescription = value;
    _errorMessage = null;
    notifyListeners();
  }

  void setPrice(String value) {
    final digitsOnly = value.replaceAll(RegExp(r'[^0-9]'), '');
    if (digitsOnly.length <= 7) {
      _priceInput = digitsOnly;
      _errorMessage = null;
      notifyListeners();
    }
  }

  void appendDigit(String digit) {
    if (_priceInput.length >= 7) return;
    if (_priceInput == '0') {
      _priceInput = digit;
    } else {
      _priceInput = '$_priceInput$digit';
    }
    _errorMessage = null;
    notifyListeners();
  }

  void backspacePrice() {
    if (_priceInput.isEmpty) return;
    _priceInput = _priceInput.substring(0, _priceInput.length - 1);
    notifyListeners();
  }

  void clearPrice() {
    _priceInput = '';
    notifyListeners();
  }

  Future<void> captureLivePhoto() async {
    _isCapturingCamera = true;
    _errorMessage = null;
    notifyListeners();
    try {
      _capturedMedia = await _repository.captureLiveWebpPhoto(
        hintLabel: _selectedType.isNotEmpty ? _selectedType : 'qat',
      );
    } finally {
      _isCapturingCamera = false;
      notifyListeners();
    }
  }

  void clearCapturedPhoto() {
    _capturedMedia = null;
    notifyListeners();
  }

  Future<VideoMetadata?> probePickedVideo(String path) async {
    _videoError = null;
    notifyListeners();
    try {
      return await _videoProcessor.probeVideo(path);
    } catch (e) {
      _videoError = e.toString();
      notifyListeners();
      return null;
    }
  }

  Future<bool> processSelectedVideo({
    required String inputPath,
    int startMs = 0,
    int? endMs,
  }) async {
    _videoError = null;
    _isProcessingVideo = true;
    _videoProcessingProgress = 0.0;
    notifyListeners();
    try {
      final previous = _processedVideo;
      final result = await _videoProcessor.processVideo(
        inputPath: inputPath,
        maxDurationSeconds: _videoPolicy.maxDurationSeconds,
        maxFileSizeBytes: _videoPolicy.maxFileSizeBytes,
        startMs: startMs,
        endMs: endMs,
        onProgress: (p) {
          _videoProcessingProgress = p;
          notifyListeners();
        },
      );
      if (previous != null) {
        await _videoProcessor.cleanupTempFiles([
          if (previous.wasReencoded) previous.videoPath else null,
          previous.thumbnailPath,
        ]);
      }
      _processedVideo = result;
      return true;
    } catch (e) {
      _videoError = e.toString();
      return false;
    } finally {
      _isProcessingVideo = false;
      notifyListeners();
    }
  }

  Future<void> cancelVideoWork() async {
    if (_isProcessingVideo) {
      await _videoProcessor.cancel();
    }
    _videoCancelToken?.cancel('user_cancelled');
  }

  Future<void> clearVideo() async {
    final current = _processedVideo;
    _processedVideo = null;
    _videoError = null;
    _videoProcessingProgress = 0.0;
    _videoUploadProgress = 0.0;
    notifyListeners();
    if (current != null) {
      await _videoProcessor.cleanupTempFiles([
        if (current.wasReencoded) current.videoPath else null,
        current.thumbnailPath,
      ]);
    }
  }

  Future<void> addCustomPresetFromQuickSheet({
    required PresetCategory category,
    required String label,
  }) async {
    final trimmed = label.trim();
    if (trimmed.isEmpty) return;
    switch (category) {
      case PresetCategory.qatType:
        await addCustomPresetItems(qatTypes: [trimmed]);
        break;
      case PresetCategory.qualityGrade:
        await addCustomPresetItems(qualityGrades: [trimmed]);
        break;
      case PresetCategory.saleUnit:
        await addCustomPresetItems(saleUnits: [trimmed]);
        break;
    }
  }

  /// إضافة عدة عناصر (نوع / صنف / وحدة) دفعة واحدة من النافذة الأنيقة
  Future<void> addCustomPresetItems({
    Iterable<String> qatTypes = const [],
    Iterable<String> qualityGrades = const [],
    Iterable<String> saleUnits = const [],
  }) async {
    _presets = await _repository.addCustomPresetItems(
      qatTypes: qatTypes,
      qualityGrades: qualityGrades,
      saleUnits: saleUnits,
    );
    if (qatTypes.isNotEmpty) _selectedType = qatTypes.first.trim();
    if (qualityGrades.isNotEmpty) _selectedGrade = qualityGrades.first.trim();
    if (saleUnits.isNotEmpty) _selectedUnit = saleUnits.first.trim();
    notifyListeners();
  }

  Future<void> toggleMasterStoreOpen() async {
    _isStoreOpen = await _repository.setMasterStoreOpen(!_isStoreOpen);
    notifyListeners();
  }

  Future<SellerDropItem?> toggleProductAvailability(String dropId) async {
    final updated = await _repository.toggleProductAvailability(dropId);
    _drops = await _repository.getSellerDrops();
    notifyListeners();
    return updated;
  }

  Future<bool> publishDrop() async {
    _errorMessage = null;

    if (_isExpressMode && _hasUsedDailyExpressAd) {
      _errorMessage =
          'لقد استهلكت إعلانك السريع لليوم. أكمل إعداد متجرك للنشر غير المحدود';
      notifyListeners();
      return false;
    }

    if (_capturedMedia == null) {
      _errorMessage = 'يرجى التقاط صورة حية للقطفة بالكاميرا أولاً';
      notifyListeners();
      return false;
    }

    final parsedPrice = int.tryParse(_priceInput) ?? 0;
    if (parsedPrice <= 0) {
      _errorMessage = 'يرجى إدخال السعر بالريال اليمني';
      notifyListeners();
      return false;
    }

    if (_isExpressMode && _expressDescription.trim().isEmpty) {
      _errorMessage = 'يرجى كتابة تفاصيل العرض السريع';
      notifyListeners();
      return false;
    }

    _isPublishing = true;
    _isUploadingVideo = _processedVideo != null;
    _videoUploadProgress = 0.0;
    _videoError = null;
    _videoCancelToken = _processedVideo != null ? CancelToken() : null;
    notifyListeners();
    try {
      final drop = await _repository.publishQuickDrop(
        qatType: _isExpressMode ? 'إعلان سريع' : _selectedType,
        qualityGrade: _isExpressMode ? 'مباشر' : _selectedGrade,
        unit: _isExpressMode ? 'حبة' : _selectedUnit,
        priceYer: parsedPrice,
        isAvailable: _isDropAvailable,
        media: _capturedMedia!,
        isExpressAd: _isExpressMode,
        customDescription: _isExpressMode ? _expressDescription.trim() : null,
        processedVideo: _processedVideo,
        videoCancelToken: _videoCancelToken,
        onVideoUploadProgress: (p) {
          _videoUploadProgress = p;
          notifyListeners();
        },
      );
      _lastPublishedDrop = drop;
      _hasUsedDailyExpressAd = await _repository.hasUsedDailyExpressAd();
      _drops = await _repository.getSellerDrops();
      _priceInput = '';
      _expressDescription = '';
      _capturedMedia = null;
      await clearVideo();
      return true;
    } catch (e) {
      _videoError = e.toString();
      _errorMessage = 'تعذر رفع الفيديو، يمكنك إعادة المحاولة أو إلغاء الفيديو';
      return false;
    } finally {
      _isPublishing = false;
      _isUploadingVideo = false;
      _videoCancelToken = null;
      notifyListeners();
    }
  }
}
