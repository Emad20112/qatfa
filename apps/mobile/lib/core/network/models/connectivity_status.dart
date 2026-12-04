/// حالات الاتصال المركزية على مستوى التطبيق
enum ConnectivityStatus {
  /// جاري التهيئة الأولية قبل إتمام أول فحص
  initializing,

  /// جاري التحقق الفعلي من الاتصال والخادم
  checking,

  /// الإنترنت متاح وخادم قطفة يعمل بصورة طبيعية
  online,

  /// لا يوجد اتصال فعلي بالإنترنت
  offline,

  /// الإنترنت متاح لكن خادم قطفة غير متاح حالياً
  serverUnavailable,

  /// الخادم يستجيب ببطء شديد (اتصال ضعيف)
  serverSlow,

  /// جاري استعادة الاتصال والبيانات بعد انقطاع
  recovering,
}

/// نوع واجهة الشبكة الحالية للجهاز
enum NetworkInterfaceType { wifi, mobile, ethernet, other, none, unknown }

/// لقطة الحالة الحالية للاتصال (Immutable Snapshot)
class ConnectivitySnapshot {
  final ConnectivityStatus status;
  final NetworkInterfaceType interfaceType;
  final int? latencyMs;
  final DateTime? lastCheckedAt;
  final DateTime? lastOfflineAt;
  final bool hadConfirmedOutage;

  const ConnectivitySnapshot({
    this.status = ConnectivityStatus.initializing,
    this.interfaceType = NetworkInterfaceType.unknown,
    this.latencyMs,
    this.lastCheckedAt,
    this.lastOfflineAt,
    this.hadConfirmedOutage = false,
  });

  bool get isOnline =>
      status == ConnectivityStatus.online ||
      status == ConnectivityStatus.serverSlow;

  bool get isOffline => status == ConnectivityStatus.offline;

  bool get isServerUnavailable =>
      status == ConnectivityStatus.serverUnavailable;

  bool get isSlow => status == ConnectivityStatus.serverSlow;

  bool get isRecovering => status == ConnectivityStatus.recovering;

  bool get canAttemptRequests =>
      status != ConnectivityStatus.offline &&
      status != ConnectivityStatus.serverUnavailable;

  ConnectivitySnapshot copyWith({
    ConnectivityStatus? status,
    NetworkInterfaceType? interfaceType,
    int? latencyMs,
    DateTime? lastCheckedAt,
    DateTime? lastOfflineAt,
    bool? hadConfirmedOutage,
  }) {
    return ConnectivitySnapshot(
      status: status ?? this.status,
      interfaceType: interfaceType ?? this.interfaceType,
      latencyMs: latencyMs ?? this.latencyMs,
      lastCheckedAt: lastCheckedAt ?? this.lastCheckedAt,
      lastOfflineAt: lastOfflineAt ?? this.lastOfflineAt,
      hadConfirmedOutage: hadConfirmedOutage ?? this.hadConfirmedOutage,
    );
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is ConnectivitySnapshot &&
        other.status == status &&
        other.interfaceType == interfaceType &&
        other.latencyMs == latencyMs &&
        other.hadConfirmedOutage == hadConfirmedOutage;
  }

  @override
  int get hashCode =>
      Object.hash(status, interfaceType, latencyMs, hadConfirmedOutage);
}
