import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/theme/app_theme.dart';
import 'package:qatfa/data/services/video_processing_service.dart';
import 'package:qatfa/domain/models/product_video_models.dart';
import 'package:qatfa/ui/features/drop_detail/widgets/product_video_player_widget.dart';
import 'package:qatfa/ui/features/seller/view_models/quick_publish_view_model.dart';
import 'package:qatfa/ui/features/seller/widgets/product_video_picker_card.dart';

class _StubVideoProcessor implements VideoProcessor {
  @override
  Future<void> cancel() async {}

  @override
  Future<void> cleanupTempFiles(Iterable<String?> paths) async {}

  @override
  Future<VideoMetadata> probeVideo(String inputPath) async {
    return const VideoMetadata(
      durationMs: 8000,
      width: 720,
      height: 1280,
      fps: 30,
      videoCodec: 'h264',
      audioCodec: 'aac',
      sizeBytes: 2048000,
      hasAudio: true,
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
    onProgress?.call(1.0);
    return ProcessedVideoResult(
      videoPath: inputPath,
      thumbnailPath: null,
      durationMs: 8000,
      sizeBytes: 2048000,
      width: 720,
      height: 1280,
      wasReencoded: false,
    );
  }
}

void main() {
  testWidgets('ProductVideoPickerCard displays plan limit and pick button', (tester) async {
    final vm = QuickPublishViewModel(videoProcessor: _StubVideoProcessor());
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: Scaffold(
          body: ProductVideoPickerCard(viewModel: vm),
        ),
      ),
    );

    expect(find.byKey(const Key('pick_product_video_button')), findsOneWidget);
    expect(find.textContaining('10'), findsWidgets);
    vm.dispose();
  });

  testWidgets('ProductVideoPlayerWidget shows play button lazily without auto-playing', (tester) async {
    const video = ProductVideoSummary(
      id: 'vid-1',
      url: 'https://media.qatfa.com/products/p1/videos/vid-1.mp4',
      durationMs: 9000,
      sizeBytes: 1500000,
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light,
        home: const Scaffold(
          body: ProductVideoPlayerWidget(video: video),
        ),
      ),
    );

    expect(find.byKey(const Key('product_video_play_button')), findsOneWidget);
  });
}
