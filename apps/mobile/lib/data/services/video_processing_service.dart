import 'dart:async';
import 'dart:io';

import 'package:ffmpeg_kit_flutter_new_min_gpl/ffmpeg_kit.dart';
import 'package:ffmpeg_kit_flutter_new_min_gpl/ffmpeg_kit_config.dart';
import 'package:ffmpeg_kit_flutter_new_min_gpl/ffprobe_kit.dart';
import 'package:ffmpeg_kit_flutter_new_min_gpl/return_code.dart';
import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';

class VideoMetadata {
  final int durationMs;
  final int width;
  final int height;
  final double fps;
  final String videoCodec;
  final String audioCodec;
  final int sizeBytes;
  final bool hasAudio;

  const VideoMetadata({
    required this.durationMs,
    required this.width,
    required this.height,
    required this.fps,
    required this.videoCodec,
    required this.audioCodec,
    required this.sizeBytes,
    required this.hasAudio,
  });

  int get maxDimension => width > height ? width : height;

  /// التحقق مما إذا كان الفيديو مستوفياً للمواصفات ولا يحتاج إعادة ترميز مكلفة
  bool isCompliantForDirectUse({
    required int maxDurationSeconds,
    required int maxFileSizeBytes,
    required bool isTrimmed,
    required String filePath,
  }) {
    if (isTrimmed) return false;
    if (!filePath.toLowerCase().endsWith('.mp4')) return false;
    if (durationMs <= 0 || durationMs > maxDurationSeconds * 1000) return false;
    if (sizeBytes <= 0 || sizeBytes > maxFileSizeBytes) return false;
    if (maxDimension > 1280) return false;
    if (fps > 31.0) return false;
    final vCodec = videoCodec.toLowerCase();
    if (vCodec != 'h264' && !vCodec.contains('avc')) return false;
    if (hasAudio) {
      final aCodec = audioCodec.toLowerCase();
      if (aCodec.isNotEmpty && aCodec != 'aac') return false;
    }
    return true;
  }
}

class ProcessedVideoResult {
  final String videoPath;
  final String? thumbnailPath;
  final int durationMs;
  final int sizeBytes;
  final int width;
  final int height;
  final bool wasReencoded;

  const ProcessedVideoResult({
    required this.videoPath,
    required this.thumbnailPath,
    required this.durationMs,
    required this.sizeBytes,
    required this.width,
    required this.height,
    required this.wasReencoded,
  });
}

class VideoProcessingException implements Exception {
  final String message;
  final bool isCancelled;

  const VideoProcessingException(this.message, {this.isCancelled = false});

  @override
  String toString() => message;
}

/// طبقة تجريد مستقلة لمعالجة وضغط الفيديو محلياً عبر FFmpeg
/// بحيث يمكن استبدال الحزمة مستقبلاً دون تعديل منطق المنتجات أو الواجهات.
abstract class VideoProcessor {
  Future<VideoMetadata> probeVideo(String inputPath);

  Future<ProcessedVideoResult> processVideo({
    required String inputPath,
    required int maxDurationSeconds,
    required int maxFileSizeBytes,
    int startMs = 0,
    int? endMs,
    void Function(double progress)? onProgress,
  });

  Future<void> cancel();

  Future<void> cleanupTempFiles(Iterable<String?> paths);
}

class FfmpegVideoProcessingService implements VideoProcessor {
  bool _isBusy = false;
  bool _cancelRequested = false;
  int? _activeSessionId;

  bool get isBusy => _isBusy;

  @override
  Future<VideoMetadata> probeVideo(String inputPath) async {
    final file = File(inputPath);
    if (!await file.exists()) {
      throw const VideoProcessingException('ملف الفيديو غير موجود على الجهاز');
    }
    final sizeBytes = await file.length();

    final infoSession = await FFprobeKit.getMediaInformation(inputPath);
    final info = infoSession.getMediaInformation();
    if (info == null) {
      throw const VideoProcessingException('تعذر قراءة بيانات ملف الفيديو');
    }

    final durationSec = double.tryParse(info.getDuration() ?? '0') ?? 0.0;
    int width = 0;
    int height = 0;
    double fps = 30.0;
    String videoCodec = '';
    String audioCodec = '';
    bool hasAudio = false;

    for (final stream in info.getStreams()) {
      final type = stream.getType();
      if (type == 'video' && videoCodec.isEmpty) {
        videoCodec = stream.getCodec() ?? '';
        width = stream.getWidth() ?? 0;
        height = stream.getHeight() ?? 0;
        final rateStr = stream.getRealFrameRate() ?? stream.getAverageFrameRate();
        if (rateStr != null && rateStr.contains('/')) {
          final parts = rateStr.split('/');
          final num = double.tryParse(parts[0]) ?? 30.0;
          final den = double.tryParse(parts[1]) ?? 1.0;
          if (den > 0) fps = num / den;
        }
      } else if (type == 'audio' && audioCodec.isEmpty) {
        hasAudio = true;
        audioCodec = stream.getCodec() ?? '';
      }
    }

    if (durationSec <= 0 || width <= 0 || height <= 0) {
      throw const VideoProcessingException('ملف الفيديو لا يحتوي على مسار فيديو صالح');
    }

    return VideoMetadata(
      durationMs: (durationSec * 1000).round(),
      width: width,
      height: height,
      fps: fps,
      videoCodec: videoCodec,
      audioCodec: audioCodec,
      sizeBytes: sizeBytes,
      hasAudio: hasAudio,
    );
  }

  @override
  Future<ProcessedVideoResult> processVideo({
    required String inputPath,
    required int maxDurationSeconds,
    required int maxFileSizeBytes,
    int startMs = 0,
    int? endMs,
    void Function(double progress)? onProgress,
  }) async {
    if (_isBusy) {
      throw const VideoProcessingException(
        'توجد عملية معالجة فيديو جارية حالياً، يرجى الانتظار',
      );
    }

    _isBusy = true;
    _cancelRequested = false;
    final tempCreated = <String>[];

    try {
      final metadata = await probeVideo(inputPath);
      final effectiveEndMs = (endMs != null && endMs > startMs)
          ? endMs.clamp(startMs + 500, metadata.durationMs)
          : metadata.durationMs;
      final maxAllowedMs = maxDurationSeconds * 1000;
      final targetDurationMs = (effectiveEndMs - startMs).clamp(500, maxAllowedMs);
      final isTrimmed =
          startMs > 0 || (effectiveEndMs - startMs) < metadata.durationMs - 250;

      final tempDir = await getTemporaryDirectory();
      final ts = DateTime.now().millisecondsSinceEpoch;
      final thumbPath = '${tempDir.path}/qatfa_thumb_$ts.jpg';
      tempCreated.add(thumbPath);

      await _extractThumbnail(
        inputPath: inputPath,
        outputPath: thumbPath,
        atMs: startMs + (targetDurationMs ~/ 3),
      );

      if (metadata.isCompliantForDirectUse(
        maxDurationSeconds: maxDurationSeconds,
        maxFileSizeBytes: maxFileSizeBytes,
        isTrimmed: isTrimmed,
        filePath: inputPath,
      )) {
        onProgress?.call(1.0);
        return ProcessedVideoResult(
          videoPath: inputPath,
          thumbnailPath: File(thumbPath).existsSync() ? thumbPath : null,
          durationMs: metadata.durationMs,
          sizeBytes: metadata.sizeBytes,
          width: metadata.width,
          height: metadata.height,
          wasReencoded: false,
        );
      }

      final outputPath = '${tempDir.path}/qatfa_vid_$ts.mp4';
      tempCreated.add(outputPath);

      // محاولة الضغط عبر تسريع العتاد أولاً ثم الرجوع إلى libx264 عند عدم التوفر
      final encoders = _preferredEncoders();
      bool encoded = false;
      for (final encoder in encoders) {
        if (_cancelRequested) {
          throw const VideoProcessingException(
            'تم إلغاء معالجة الفيديو',
            isCancelled: true,
          );
        }

        final args = buildFfmpegCommand(
          inputPath: inputPath,
          outputPath: outputPath,
          encoder: encoder,
          startMs: startMs,
          durationMs: targetDurationMs,
          videoBitrateKbps: 1000,
          audioBitrateKbps: 96,
        );

        encoded = await _executeFfmpeg(
          args: args,
          targetDurationMs: targetDurationMs,
          onProgress: onProgress,
        );
        if (encoded) break;
      }

      if (!encoded) {
        if (_cancelRequested) {
          throw const VideoProcessingException(
            'تم إلغاء معالجة الفيديو',
            isCancelled: true,
          );
        }
        throw const VideoProcessingException(
          'تعذر ضغط الفيديو، تأكد من توفر مساحة تخزين كافية على الجهاز',
        );
      }

      var outFile = File(outputPath);
      var outSize = await outFile.length();

      // إذا تجاوز الحجم الحد المسموح بعد الضغط الأول، نعيد الضغط بمعدل بت أقل
      if (outSize > maxFileSizeBytes) {
        final smallerPath = '${tempDir.path}/qatfa_vid_low_$ts.mp4';
        tempCreated.add(smallerPath);
        final lowArgs = buildFfmpegCommand(
          inputPath: inputPath,
          outputPath: smallerPath,
          encoder: 'libx264',
          startMs: startMs,
          durationMs: targetDurationMs,
          videoBitrateKbps: 650,
          audioBitrateKbps: 64,
        );
        final lowOk = await _executeFfmpeg(
          args: lowArgs,
          targetDurationMs: targetDurationMs,
          onProgress: onProgress,
        );
        if (lowOk && await File(smallerPath).exists()) {
          await cleanupTempFiles([outputPath]);
          outFile = File(smallerPath);
          outSize = await outFile.length();
        }
      }

      if (outSize > maxFileSizeBytes) {
        throw VideoProcessingException(
          'حجم الفيديو بعد الضغط (${(outSize / (1024 * 1024)).toStringAsFixed(1)} MB) لا يزال أكبر من الحد المسموح',
        );
      }

      final finalMeta = await probeVideo(outFile.path);
      onProgress?.call(1.0);

      return ProcessedVideoResult(
        videoPath: outFile.path,
        thumbnailPath: File(thumbPath).existsSync() ? thumbPath : null,
        durationMs: finalMeta.durationMs,
        sizeBytes: outSize,
        width: finalMeta.width,
        height: finalMeta.height,
        wasReencoded: true,
      );
    } catch (e) {
      if (e is VideoProcessingException) rethrow;
      throw VideoProcessingException('فشل معالجة الفيديو: $e');
    } finally {
      _activeSessionId = null;
      _isBusy = false;
    }
  }

  @override
  Future<void> cancel() async {
    _cancelRequested = true;
    final id = _activeSessionId;
    if (id != null) {
      await FFmpegKit.cancel(id);
    }
  }

  @override
  Future<void> cleanupTempFiles(Iterable<String?> paths) async {
    for (final p in paths) {
      if (p == null || p.isEmpty) continue;
      try {
        final f = File(p);
        if (await f.exists()) {
          await f.delete();
        }
      } catch (_) {}
    }
  }

  List<String> _preferredEncoders() {
    if (!kIsWeb && Platform.isAndroid) {
      return const ['h264_mediacodec', 'libx264'];
    }
    if (!kIsWeb && Platform.isIOS) {
      return const ['h264_videotoolbox', 'libx264'];
    }
    return const ['libx264'];
  }

  Future<bool> _executeFfmpeg({
    required String args,
    required int targetDurationMs,
    void Function(double progress)? onProgress,
  }) async {
    final completer = Completer<bool>();
    FFmpegKitConfig.enableStatisticsCallback((statistics) {
      if (onProgress != null && targetDurationMs > 0) {
        final ratio = (statistics.getTime() / targetDurationMs).clamp(0.0, 0.98);
        onProgress(ratio);
      }
    });

    final session = await FFmpegKit.executeAsync(
      args,
      (completedSession) async {
        final rc = await completedSession.getReturnCode();
        if (!completer.isCompleted) {
          completer.complete(ReturnCode.isSuccess(rc));
        }
      },
    );
    _activeSessionId = session.getSessionId();
    return completer.future;
  }

  Future<void> _extractThumbnail({
    required String inputPath,
    required String outputPath,
    required int atMs,
  }) async {
    final sec = (atMs / 1000.0).toStringAsFixed(2);
    final cmd =
        '-y -ss $sec -i "$inputPath" -vframes 1 -vf "scale=640:-2" -q:v 4 "$outputPath"';
    await FFmpegKit.execute(cmd);
  }

  /// بناء أمر FFmpeg قياسي قابل للاختبار:
  /// MP4 + H.264 + AAC + yuv420p + max 30fps + max 1280px + faststart
  @visibleForTesting
  static String buildFfmpegCommand({
    required String inputPath,
    required String outputPath,
    required String encoder,
    required int startMs,
    required int durationMs,
    int videoBitrateKbps = 1000,
    int audioBitrateKbps = 96,
  }) {
    final startSec = (startMs / 1000.0).toStringAsFixed(2);
    final durationSec = (durationMs / 1000.0).toStringAsFixed(2);
    final presetFlag = encoder == 'libx264' ? '-preset veryfast ' : '';
    return '-y -ss $startSec -t $durationSec -i "$inputPath" '
        '-vf "scale=\'if(gt(iw,ih),min(1280,iw),-2)\':\'if(gt(iw,ih),-2,min(1280,ih))\',fps=30,format=yuv420p" '
        '-c:v $encoder $presetFlag-b:v ${videoBitrateKbps}k -maxrate ${videoBitrateKbps + 200}k -bufsize ${videoBitrateKbps * 2}k '
        '-c:a aac -b:a ${audioBitrateKbps}k -ac 2 '
        '-movflags +faststart "$outputPath"';
  }
}
