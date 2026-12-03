import 'dart:io';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:video_player/video_player.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/chips/qatfa_status_badge.dart';
import '../view_models/quick_publish_view_model.dart';

/// بطاقة اختيار وقص ومعاينة ورفع فيديو القطفة القصير
class ProductVideoPickerCard extends StatelessWidget {
  final QuickPublishViewModel viewModel;
  final VoidCallback? onRetryPublish;

  const ProductVideoPickerCard({
    super.key,
    required this.viewModel,
    this.onRetryPublish,
  });

  Future<void> _pickVideo(BuildContext context) async {
    final picker = ImagePicker();
    final picked = await picker.pickVideo(source: ImageSource.gallery);
    if (picked == null || !context.mounted) return;

    final metadata = await viewModel.probePickedVideo(picked.path);
    if (metadata == null || !context.mounted) return;

    final maxMs = viewModel.videoPolicy.maxDurationSeconds * 1000;
    if (metadata.durationMs > maxMs) {
      final range = await showModalBottomSheet<(int, int)>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Theme.of(context).colorScheme.surface,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
        ),
        builder: (ctx) => _VideoTrimSheet(
          videoPath: picked.path,
          totalDurationMs: metadata.durationMs,
          maxDurationSeconds: viewModel.videoPolicy.maxDurationSeconds,
        ),
      );
      if (range == null || !context.mounted) return;
      await viewModel.processSelectedVideo(
        inputPath: picked.path,
        startMs: range.$1,
        endMs: range.$2,
      );
      return;
    }

    await viewModel.processSelectedVideo(inputPath: picked.path);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final policy = viewModel.videoPolicy;
    final processed = viewModel.processedVideo;

    return Container(
      padding: AppSpacing.p16,
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: AppSpacing.radius16,
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.videocam_rounded, size: 18, color: colors.primary),
              const SizedBox(width: AppSpacing.s6),
              Expanded(
                child: Text(
                  'فيديو قصير للقطفة (اختياري)',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: colors.textPrimary,
                  ),
                ),
              ),
              QatfaStatusBadge(
                label: 'حتى ${policy.maxDurationSeconds}ث • ${policy.maxFileSizeMb.toStringAsFixed(0)}MB',
                statusType: processed != null
                    ? QatfaStatusType.fresh
                    : QatfaStatusType.active,
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.s10),
          if (viewModel.isProcessingVideo) ...[
            LinearProgressIndicator(
              value: viewModel.videoProcessingProgress > 0
                  ? viewModel.videoProcessingProgress
                  : null,
              color: colors.primary,
            ),
            const SizedBox(height: AppSpacing.s8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'جاري ضغط وتجهيز الفيديو (${(viewModel.videoProcessingProgress * 100).round()}%)',
                  style: TextStyle(fontSize: 12, color: colors.textSecondary),
                ),
                TextButton(
                  onPressed: viewModel.cancelVideoWork,
                  child: const Text('إلغاء'),
                ),
              ],
            ),
          ] else if (viewModel.isUploadingVideo) ...[
            LinearProgressIndicator(
              value: viewModel.videoUploadProgress > 0
                  ? viewModel.videoUploadProgress
                  : null,
              color: colors.primary,
            ),
            const SizedBox(height: AppSpacing.s8),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'جاري رفع الفيديو (${(viewModel.videoUploadProgress * 100).round()}%)',
                  style: TextStyle(fontSize: 12, color: colors.textSecondary),
                ),
                TextButton(
                  onPressed: viewModel.cancelVideoWork,
                  child: const Text('إلغاء الرفع'),
                ),
              ],
            ),
          ] else if (processed != null) ...[
            Container(
              padding: AppSpacing.p12,
              decoration: BoxDecoration(
                color: colors.surfaceElevated,
                borderRadius: AppSpacing.radius12,
                border: Border.all(color: colors.border),
              ),
              child: Row(
                children: [
                  ClipRRect(
                    borderRadius: AppSpacing.radius8,
                    child: processed.thumbnailPath != null &&
                            File(processed.thumbnailPath!).existsSync()
                        ? Image.file(
                            File(processed.thumbnailPath!),
                            width: 64,
                            height: 64,
                            fit: BoxFit.cover,
                          )
                        : Container(
                            width: 64,
                            height: 64,
                            color: Colors.black12,
                            child: Icon(Icons.play_circle_fill, color: colors.primary),
                          ),
                  ),
                  const SizedBox(width: AppSpacing.s12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'فيديو جاهز للرفع',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.bold,
                            color: colors.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'المدة: ${(processed.durationMs / 1000).toStringAsFixed(1)}ث • الحجم: ${(processed.sizeBytes / (1024 * 1024)).toStringAsFixed(2)} MB',
                          style: TextStyle(fontSize: 12, color: colors.textSecondary),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'تغيير الفيديو',
                    icon: Icon(Icons.swap_horiz_rounded, color: colors.primary),
                    onPressed: () => _pickVideo(context),
                  ),
                  IconButton(
                    tooltip: 'حذف الفيديو',
                    icon: const Icon(Icons.delete_outline_rounded, color: Colors.redAccent),
                    onPressed: viewModel.clearVideo,
                  ),
                ],
              ),
            ),
          ] else ...[
            OutlinedButton.icon(
              key: const Key('pick_product_video_button'),
              onPressed: () => _pickVideo(context),
              icon: const Icon(Icons.video_library_rounded),
              label: Text(
                'إضافة فيديو قصير (حد خطتك: ${policy.maxDurationSeconds} ثانية)',
              ),
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(double.infinity, 46),
                shape: RoundedRectangleBorder(borderRadius: AppSpacing.radius12),
              ),
            ),
          ],
          if (viewModel.videoError != null) ...[
            const SizedBox(height: AppSpacing.s8),
            Container(
              padding: AppSpacing.p12,
              decoration: BoxDecoration(
                color: Colors.red.withValues(alpha: 0.08),
                borderRadius: AppSpacing.radius8,
              ),
              child: Row(
                children: [
                  const Icon(Icons.error_outline, color: Colors.red, size: 18),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      viewModel.videoError!,
                      style: const TextStyle(fontSize: 12, color: Colors.red),
                    ),
                  ),
                  if (onRetryPublish != null && processed != null)
                    TextButton(
                      onPressed: onRetryPublish,
                      child: const Text('إعادة المحاولة'),
                    ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _VideoTrimSheet extends StatefulWidget {
  final String videoPath;
  final int totalDurationMs;
  final int maxDurationSeconds;

  const _VideoTrimSheet({
    required this.videoPath,
    required this.totalDurationMs,
    required this.maxDurationSeconds,
  });

  @override
  State<_VideoTrimSheet> createState() => _VideoTrimSheetState();
}

class _VideoTrimSheetState extends State<_VideoTrimSheet> {
  late final VideoPlayerController _controller;
  bool _initialized = false;
  double _startMs = 0;

  int get _windowMs => widget.maxDurationSeconds * 1000;
  int get _maxStartMs => (widget.totalDurationMs - _windowMs).clamp(0, widget.totalDurationMs);
  int get _endMs => (_startMs.round() + _windowMs).clamp(0, widget.totalDurationMs);

  @override
  void initState() {
    super.initState();
    _controller = VideoPlayerController.file(File(widget.videoPath))
      ..initialize().then((_) {
        if (!mounted) return;
        setState(() => _initialized = true);
      });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return SafeArea(
      child: Padding(
        padding: AppSpacing.p16,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'قص الفيديو إلى ${widget.maxDurationSeconds} ثوانٍ',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: colors.textPrimary,
              ),
            ),
            const SizedBox(height: AppSpacing.s12),
            SizedBox(
              height: 200,
              child: ClipRRect(
                borderRadius: AppSpacing.radius12,
                child: _initialized
                    ? ColoredBox(
                        color: Colors.black,
                        child: Center(
                          child: AspectRatio(
                            aspectRatio: _controller.value.aspectRatio,
                            child: VideoPlayer(_controller),
                          ),
                        ),
                      )
                    : const Center(child: CircularProgressIndicator()),
              ),
            ),
            const SizedBox(height: AppSpacing.s12),
            Text(
              'المقطع المحدد: ${(_startMs / 1000).toStringAsFixed(1)}ث — ${(_endMs / 1000).toStringAsFixed(1)}ث',
              style: TextStyle(fontSize: 13, color: colors.textSecondary),
              textAlign: TextAlign.center,
            ),
            Slider(
              value: _startMs.clamp(0, _maxStartMs.toDouble()),
              min: 0,
              max: _maxStartMs > 0 ? _maxStartMs.toDouble() : 1,
              onChanged: (val) {
                setState(() => _startMs = val);
                if (_initialized) {
                  _controller.seekTo(Duration(milliseconds: val.round()));
                }
              },
            ),
            const SizedBox(height: AppSpacing.s8),
            ElevatedButton(
              onPressed: () {
                Navigator.of(context).pop((_startMs.round(), _endMs));
              },
              child: const Text('اعتماد المقطع وضغطه'),
            ),
          ],
        ),
      ),
    );
  }
}
