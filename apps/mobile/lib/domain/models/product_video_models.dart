class ProductVideoSummary {
  final String id;
  final String url;
  final String? thumbnailUrl;
  final int durationMs;
  final int sizeBytes;
  final String mimeType;
  final int? width;
  final int? height;

  const ProductVideoSummary({
    required this.id,
    required this.url,
    this.thumbnailUrl,
    required this.durationMs,
    required this.sizeBytes,
    this.mimeType = 'video/mp4',
    this.width,
    this.height,
  });

  factory ProductVideoSummary.fromJson(Map<String, dynamic> json) {
    return ProductVideoSummary(
      id: json['id']?.toString() ?? '',
      url: json['url']?.toString() ?? '',
      thumbnailUrl: json['thumbnailUrl']?.toString(),
      durationMs: (json['durationMs'] as num?)?.toInt() ?? 0,
      sizeBytes: (json['sizeBytes'] as num?)?.toInt() ?? 0,
      mimeType: json['mimeType']?.toString() ?? 'video/mp4',
      width: (json['width'] as num?)?.toInt(),
      height: (json['height'] as num?)?.toInt(),
    );
  }
}

class VideoPlanPolicy {
  final String plan;
  final int maxDurationSeconds;
  final int maxFileSizeBytes;

  const VideoPlanPolicy({
    required this.plan,
    required this.maxDurationSeconds,
    required this.maxFileSizeBytes,
  });

  static const VideoPlanPolicy freeFallback = VideoPlanPolicy(
    plan: 'FREE',
    maxDurationSeconds: 10,
    maxFileSizeBytes: 4 * 1024 * 1024,
  );

  bool get isPaid => plan == 'PAID';

  double get maxFileSizeMb => maxFileSizeBytes / (1024 * 1024);

  factory VideoPlanPolicy.fromJson(Map<String, dynamic> json) {
    return VideoPlanPolicy(
      plan: json['plan']?.toString() == 'PAID' ? 'PAID' : 'FREE',
      maxDurationSeconds: (json['maxDurationSeconds'] as num?)?.toInt() ?? 10,
      maxFileSizeBytes:
          (json['maxFileSizeBytes'] as num?)?.toInt() ?? (4 * 1024 * 1024),
    );
  }
}

class VideoUploadSession {
  final String uploadId;
  final String uploadUrl;
  final String? thumbnailUploadUrl;
  final String videoKey;
  final String? thumbnailKey;
  final String plan;
  final int maxDurationSeconds;
  final int maxFileSizeBytes;
  final DateTime expiresAt;

  const VideoUploadSession({
    required this.uploadId,
    required this.uploadUrl,
    this.thumbnailUploadUrl,
    required this.videoKey,
    this.thumbnailKey,
    required this.plan,
    required this.maxDurationSeconds,
    required this.maxFileSizeBytes,
    required this.expiresAt,
  });

  factory VideoUploadSession.fromJson(Map<String, dynamic> json) {
    return VideoUploadSession(
      uploadId: json['uploadId']?.toString() ?? '',
      uploadUrl: json['uploadUrl']?.toString() ?? '',
      thumbnailUploadUrl: json['thumbnailUploadUrl']?.toString(),
      videoKey: json['videoKey']?.toString() ?? '',
      thumbnailKey: json['thumbnailKey']?.toString(),
      plan: json['plan']?.toString() == 'PAID' ? 'PAID' : 'FREE',
      maxDurationSeconds: (json['maxDurationSeconds'] as num?)?.toInt() ?? 10,
      maxFileSizeBytes:
          (json['maxFileSizeBytes'] as num?)?.toInt() ?? (4 * 1024 * 1024),
      expiresAt: DateTime.tryParse(json['expiresAt']?.toString() ?? '') ??
          DateTime.now().add(const Duration(minutes: 5)),
    );
  }
}
