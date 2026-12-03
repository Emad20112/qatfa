import 'dart:io';

import 'package:dio/dio.dart';

class VideoUploadCancelledException implements Exception {
  const VideoUploadCancelledException();
  @override
  String toString() => 'تم إلغاء رفع الفيديو';
}

/// خدمة الرفع المباشر إلى Cloudflare R2 عبر Presigned PUT URL
/// تستخدم Stream من القرص لتفادي تحميل الفيديو كاملاً إلى RAM، ولا ترسل أي Authorization Header.
class VideoUploadService {
  final Dio _r2Dio;

  VideoUploadService({Dio? r2Dio})
    : _r2Dio = r2Dio ??
          Dio(
            BaseOptions(
              connectTimeout: const Duration(seconds: 20),
              sendTimeout: const Duration(minutes: 3),
              receiveTimeout: const Duration(seconds: 30),
            ),
          );

  Future<void> uploadFileToPresignedUrl({
    required String presignedUrl,
    required String filePath,
    required String contentType,
    CancelToken? cancelToken,
    void Function(int sent, int total)? onProgress,
    int maxRetries = 2,
  }) async {
    final file = File(filePath);
    if (!await file.exists()) {
      throw const FileSystemException('ملف الرفع غير موجود');
    }
    final length = await file.length();

    int attempt = 0;
    while (true) {
      if (cancelToken?.isCancelled ?? false) {
        throw const VideoUploadCancelledException();
      }

      try {
        await _r2Dio.put<void>(
          presignedUrl,
          data: file.openRead(),
          cancelToken: cancelToken,
          options: Options(
            headers: {
              Headers.contentTypeHeader: contentType,
              Headers.contentLengthHeader: length,
              'Cache-Control': 'public, max-age=31536000, immutable',
            },
          ),
          onSendProgress: onProgress,
        );
        return;
      } on DioException catch (e) {
        if (CancelToken.isCancel(e) || (cancelToken?.isCancelled ?? false)) {
          throw const VideoUploadCancelledException();
        }
        final isTransient = e.type == DioExceptionType.connectionTimeout ||
            e.type == DioExceptionType.sendTimeout ||
            e.type == DioExceptionType.receiveTimeout ||
            e.type == DioExceptionType.connectionError;
        if (!isTransient || attempt >= maxRetries) {
          rethrow;
        }
        attempt += 1;
        await Future<void>.delayed(Duration(milliseconds: 600 * attempt));
      }
    }
  }
}
