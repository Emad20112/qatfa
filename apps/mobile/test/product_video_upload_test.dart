import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/data/services/video_upload_service.dart';
import 'package:qatfa/domain/models/product_video_models.dart';

class _FakeR2Adapter implements HttpClientAdapter {
  int putCalls = 0;
  bool failFirstConnection = false;
  Map<String, dynamic>? lastHeaders;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    putCalls += 1;
    lastHeaders = options.headers;
    if (failFirstConnection && putCalls == 1) {
      throw DioException(
        requestOptions: options,
        type: DioExceptionType.connectionError,
        message: 'Simulated weak connection',
      );
    }
    if (requestStream != null) {
      await requestStream.drain<void>();
    }
    return ResponseBody.fromString('', 200);
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  group('VideoUploadService', () {
    test('streams file via PUT without Authorization header and retries transient errors', () async {
      final tempFile = File(
        '${Directory.systemTemp.path}/qatfa_upload_test_${DateTime.now().millisecondsSinceEpoch}.mp4',
      );
      await tempFile.writeAsBytes([0, 1, 2, 3, 4, 5, 6, 7]);

      final adapter = _FakeR2Adapter()..failFirstConnection = true;
      final dio = Dio()..httpClientAdapter = adapter;
      final service = VideoUploadService(r2Dio: dio);

      try {
        await service.uploadFileToPresignedUrl(
          presignedUrl: 'https://example-r2.invalid/products/p1/videos/v1.mp4',
          filePath: tempFile.path,
          contentType: 'video/mp4',
          maxRetries: 2,
        );

        expect(adapter.putCalls, equals(2));
        expect(adapter.lastHeaders?.containsKey('Authorization'), isFalse);
        expect(adapter.lastHeaders?[Headers.contentTypeHeader], equals('video/mp4'));
      } finally {
        if (await tempFile.exists()) await tempFile.delete();
      }
    });

    test('throws VideoUploadCancelledException when CancelToken is cancelled', () async {
      final tempFile = File(
        '${Directory.systemTemp.path}/qatfa_cancel_test_${DateTime.now().millisecondsSinceEpoch}.mp4',
      );
      await tempFile.writeAsBytes([1, 2, 3]);
      final cancelToken = CancelToken()..cancel('user_cancelled');
      final service = VideoUploadService();

      try {
        await expectLater(
          () => service.uploadFileToPresignedUrl(
            presignedUrl: 'https://example-r2.invalid/v.mp4',
            filePath: tempFile.path,
            contentType: 'video/mp4',
            cancelToken: cancelToken,
          ),
          throwsA(isA<VideoUploadCancelledException>()),
        );
      } finally {
        if (await tempFile.exists()) await tempFile.delete();
      }
    });
  });

  group('ProductVideoModels', () {
    test('parses VideoPlanPolicy and VideoUploadSession cleanly', () {
      final policy = VideoPlanPolicy.fromJson({
        'plan': 'PAID',
        'maxDurationSeconds': 30,
        'maxFileSizeBytes': 8388608,
      });
      expect(policy.isPaid, isTrue);
      expect(policy.maxDurationSeconds, equals(30));

      final session = VideoUploadSession.fromJson({
        'uploadId': 'u-1',
        'uploadUrl': 'https://r2/put',
        'videoKey': 'products/p1/videos/u-1.mp4',
        'plan': 'FREE',
        'maxDurationSeconds': 10,
        'maxFileSizeBytes': 4194304,
        'expiresAt': '2026-12-03T10:00:00Z',
      });
      expect(session.uploadId, equals('u-1'));
      expect(session.maxDurationSeconds, equals(10));
    });
  });
}
