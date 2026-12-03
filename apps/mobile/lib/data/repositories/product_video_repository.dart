import 'dart:io';

import 'package:dio/dio.dart';

import '../../domain/models/product_video_models.dart';
import '../services/api_endpoints.dart';
import '../services/dio_client.dart';
import '../services/video_upload_service.dart';

class ProductVideoRepository {
  final DioClient _dioClient;
  final VideoUploadService _uploadService;

  ProductVideoRepository({
    DioClient? dioClient,
    VideoUploadService? uploadService,
  }) : _dioClient = dioClient ?? DioClient(),
       _uploadService = uploadService ?? VideoUploadService();

  Future<VideoPlanPolicy> getSellerVideoPolicy() async {
    if (Platform.environment.containsKey('FLUTTER_TEST')) {
      return VideoPlanPolicy.freeFallback;
    }
    try {
      final response = await _dioClient.get<Map<String, dynamic>>(
        ApiEndpoints.sellerVideoPolicy,
      );
      final data = _unwrapData(response.data);
      if (data is Map<String, dynamic>) {
        return VideoPlanPolicy.fromJson(data);
      }
    } catch (_) {}
    return VideoPlanPolicy.freeFallback;
  }

  Future<ProductVideoSummary> uploadProductVideo({
    required String productId,
    required String videoPath,
    String? thumbnailPath,
    CancelToken? cancelToken,
    void Function(double progress)? onProgress,
  }) async {
    onProgress?.call(0.02);

    // 1. طلب جلسة رفع من NestJS (تُحدد الخطة والحدود من الخادم فقط)
    final sessionResp = await _dioClient.post<Map<String, dynamic>>(
      ApiEndpoints.productVideoUploadSession(productId),
      data: {'includeThumbnail': thumbnailPath != null},
      cancelToken: cancelToken,
    );
    final sessionMap = _unwrapData(sessionResp.data) as Map<String, dynamic>;
    final session = VideoUploadSession.fromJson(sessionMap);

    // 2. رفع الفيديو مباشرة إلى Cloudflare R2 (90% من التقدم)
    await _uploadService.uploadFileToPresignedUrl(
      presignedUrl: session.uploadUrl,
      filePath: videoPath,
      contentType: 'video/mp4',
      cancelToken: cancelToken,
      onProgress: (sent, total) {
        if (total > 0) {
          onProgress?.call(0.05 + (sent / total) * 0.85);
        }
      },
    );

    // 3. رفع الصورة المصغرة مباشرة إلى R2 (لا يُفشل الفيديو إذا تعثر رفع المصغرة)
    bool hasThumbnail = false;
    if (thumbnailPath != null && session.thumbnailUploadUrl != null) {
      try {
        await _uploadService.uploadFileToPresignedUrl(
          presignedUrl: session.thumbnailUploadUrl!,
          filePath: thumbnailPath,
          contentType: 'image/jpeg',
          cancelToken: cancelToken,
          maxRetries: 1,
        );
        hasThumbnail = true;
      } catch (e) {
        if (e is VideoUploadCancelledException) rethrow;
      }
    }

    onProgress?.call(0.95);

    // 4. تأكيد الرفع والتحقق الأمني في NestJS
    final completeResp = await _dioClient.post<Map<String, dynamic>>(
      ApiEndpoints.productVideoComplete(productId),
      data: {
        'uploadId': session.uploadId,
        'hasThumbnail': hasThumbnail,
      },
      cancelToken: cancelToken,
    );

    onProgress?.call(1.0);
    final completeMap = _unwrapData(completeResp.data) as Map<String, dynamic>;
    return ProductVideoSummary.fromJson(completeMap);
  }

  Future<bool> deleteProductVideo(String productId) async {
    final resp = await _dioClient.dioInstance.delete<Map<String, dynamic>>(
      ApiEndpoints.productVideo(productId),
    );
    final data = _unwrapData(resp.data);
    if (data is Map<String, dynamic>) {
      return data['deleted'] == true;
    }
    return false;
  }

  dynamic _unwrapData(Map<String, dynamic>? body) {
    if (body == null) return null;
    return body.containsKey('data') ? body['data'] : body;
  }
}
