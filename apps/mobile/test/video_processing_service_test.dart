import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/data/services/video_processing_service.dart';

void main() {
  group('VideoMetadata.isCompliantForDirectUse', () {
    test('returns true for compliant 720p H.264 MP4 within plan limits', () {
      const meta = VideoMetadata(
        durationMs: 9500,
        width: 720,
        height: 1280,
        fps: 30.0,
        videoCodec: 'h264',
        audioCodec: 'aac',
        sizeBytes: 3 * 1024 * 1024,
        hasAudio: true,
      );

      expect(
        meta.isCompliantForDirectUse(
          maxDurationSeconds: 10,
          maxFileSizeBytes: 4 * 1024 * 1024,
          isTrimmed: false,
          filePath: '/tmp/clip.mp4',
        ),
        isTrue,
      );
    });

    test('returns false when duration, size, resolution, or trim requires processing', () {
      const meta = VideoMetadata(
        durationMs: 11000,
        width: 1080,
        height: 1920,
        fps: 60.0,
        videoCodec: 'hevc',
        audioCodec: 'aac',
        sizeBytes: 5 * 1024 * 1024,
        hasAudio: true,
      );

      expect(
        meta.isCompliantForDirectUse(
          maxDurationSeconds: 10,
          maxFileSizeBytes: 4 * 1024 * 1024,
          isTrimmed: false,
          filePath: '/tmp/clip.mp4',
        ),
        isFalse,
      );
    });
  });

  group('FfmpegVideoProcessingService.buildFfmpegCommand', () {
    test('includes faststart, yuv420p, fps=30, 1280px max, H.264 and AAC', () {
      final cmd = FfmpegVideoProcessingService.buildFfmpegCommand(
        inputPath: '/in/raw.mov',
        outputPath: '/out/final.mp4',
        encoder: 'libx264',
        startMs: 1500,
        durationMs: 10000,
      );

      expect(cmd, contains('-ss 1.50'));
      expect(cmd, contains('-t 10.00'));
      expect(cmd, contains('fps=30'));
      expect(cmd, contains('format=yuv420p'));
      expect(cmd, contains('min(1280,iw)'));
      expect(cmd, contains('-c:v libx264'));
      expect(cmd, contains('-c:a aac'));
      expect(cmd, contains('-movflags +faststart'));
    });
  });

  group('FfmpegVideoProcessingService temp cleanup', () {
    test('deletes temporary files safely', () async {
      final service = FfmpegVideoProcessingService();
      final tempFile = File('${Directory.systemTemp.path}/qatfa_test_tmp_${DateTime.now().millisecondsSinceEpoch}.mp4');
      await tempFile.writeAsBytes([1, 2, 3]);
      expect(await tempFile.exists(), isTrue);

      await service.cleanupTempFiles([tempFile.path, null, '/nonexistent/path.mp4']);
      expect(await tempFile.exists(), isFalse);
    });
  });
}
