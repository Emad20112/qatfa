import 'dart:async';

import 'package:flutter/widgets.dart';

import '../../../data/services/dio_client.dart';
import '../logging/network_logger.dart';
import '../models/connectivity_status.dart';
import '../models/network_log_entry.dart';
import 'network_interface_monitor.dart';
import 'server_health_checker.dart';

/// حدث استعادة الاتصال بعد انقطاع فعلي
class ConnectivityRecoveryEvent {
  final DateTime recoveredAt;
  final Duration? outageDuration;
  final ConnectivityStatus previousOutageStatus;

  const ConnectivityRecoveryEvent({
    required this.recoveredAt,
    required this.previousOutageStatus,
    this.outageDuration,
  });
}

/// المدير المركزي الوحيد لمراقبة حالة الاتصال بالإنترنت وصحة خادم قطفة.
///
/// يجمع بين:
/// - مراقبة تغيّر واجهات الشبكة (Wi-Fi / Mobile / None) مع Debouncing.
/// - فحص فعلي للخادم عبر `/system/health` (Single-Flight، دون تكرار مزعج).
/// - التمييز الدقيق بين انقطاع الإنترنت، توقف الخادم، وبطء الاتصال.
/// - احترام دورة حياة التطبيق (Background / Foreground).
class NetworkConnectivityManager extends ChangeNotifier {
  static NetworkConnectivityManager? _instance;

  static NetworkConnectivityManager get instance {
    return _instance ??= NetworkConnectivityManager();
  }

  /// السماح بتعيين نسخة مخصصة في الاختبارات فقط
  @visibleForTesting
  static void setInstanceForTesting(NetworkConnectivityManager? manager) {
    _instance = manager;
  }

  final NetworkInterfaceMonitor _interfaceMonitor;
  final ServerHealthChecker _healthChecker;
  final NetworkLogger _logger;
  final Duration debounceDuration;
  final Duration minCheckInterval;
  final Duration outageRetryInterval;
  final int consecutiveSlowChecksRequired;

  ConnectivitySnapshot _snapshot = const ConnectivitySnapshot();
  ConnectivitySnapshot get snapshot => _snapshot;
  ConnectivityStatus get status => _snapshot.status;
  bool get isOnline => _snapshot.isOnline;
  bool get isOffline => _snapshot.isOffline;
  bool get isServerUnavailable => _snapshot.isServerUnavailable;
  bool get isSlow => _snapshot.isSlow;

  final StreamController<ConnectivitySnapshot> _statusController =
      StreamController<ConnectivitySnapshot>.broadcast();
  Stream<ConnectivitySnapshot> get onStatusChanged => _statusController.stream;

  final StreamController<ConnectivityRecoveryEvent> _recoveryController =
      StreamController<ConnectivityRecoveryEvent>.broadcast();
  Stream<ConnectivityRecoveryEvent> get onRecovered =>
      _recoveryController.stream;

  StreamSubscription<NetworkInterfaceType>? _interfaceSub;
  Timer? _debounceTimer;
  Timer? _recoveryTimer;
  Future<ConnectivitySnapshot>? _inFlightCheck;

  bool _initialized = false;
  bool _disposed = false;
  bool _isAppInForeground = true;
  int _consecutiveSlowCount = 0;

  NetworkConnectivityManager({
    NetworkInterfaceMonitor? interfaceMonitor,
    ServerHealthChecker? healthChecker,
    NetworkLogger? logger,
    this.debounceDuration = const Duration(milliseconds: 500),
    this.minCheckInterval = const Duration(seconds: 5),
    this.outageRetryInterval = const Duration(seconds: 15),
    this.consecutiveSlowChecksRequired = 2,
  }) : _interfaceMonitor =
           interfaceMonitor ?? ConnectivityPlusInterfaceMonitor(),
       _healthChecker = healthChecker ?? ServerHealthChecker(),
       _logger = logger ?? NetworkLogger.instance;

  /// تهيئة المراقب المركزي مرة واحدة على مستوى التطبيق
  Future<void> initialize() async {
    if (_initialized || _disposed) return;
    _initialized = true;

    DioClient.onNetworkSignal = _handleRequestSignal;

    _interfaceSub = _interfaceMonitor.onInterfaceChanged.listen((
      interfaceType,
    ) {
      _onInterfaceChanged(interfaceType);
    });

    await checkNow(force: true);
  }

  void _onInterfaceChanged(NetworkInterfaceType newInterface) {
    if (_disposed) return;
    final previousInterface = _snapshot.interfaceType;

    // إذا تغيرت الواجهة فقط (مثلاً Wi-Fi -> Mobile)، نحدّث الواجهة ونفحص فعلياً
    _updateSnapshot(_snapshot.copyWith(interfaceType: newInterface));

    _debounceTimer?.cancel();
    _debounceTimer = Timer(debounceDuration, () {
      if (_disposed) return;
      if (newInterface == NetworkInterfaceType.none) {
        _transitionToOffline(interfaceType: newInterface);
      } else if (previousInterface != newInterface ||
          _snapshot.isOffline ||
          _snapshot.isServerUnavailable) {
        // مجرد عودة واجهة الشبكة لا يعني توفر الإنترنت: نتحقق فعلياً
        checkNow(force: true);
      }
    });
  }

  void _handleRequestSignal(
    bool reachable, {
    bool isServerError = false,
    int? latencyMs,
  }) {
    if (_disposed || !_initialized) return;

    if (!reachable && _snapshot.isOnline) {
      // طلب API فشل بسبب انقطاع الشبكة أثناء الاستخدام
      checkNow(force: true);
      return;
    }

    if (reachable &&
        isServerError &&
        _snapshot.status != ConnectivityStatus.serverUnavailable) {
      // الخادم أعاد 5xx
      checkNow(force: true);
      return;
    }

    if (reachable &&
        !isServerError &&
        (_snapshot.isOffline || _snapshot.isServerUnavailable)) {
      // نجح طلب API فعلي أثناء حالة انقطاع سابقة => استعادة فورية
      _handleHealthOutcome(
        HealthCheckOutcome(
          type: HealthCheckResultType.online,
          latencyMs: latencyMs,
        ),
        _snapshot.interfaceType,
      );
    }
  }

  /// إجراء فحص فعلي للاتصال والخادم مع حماية Single-Flight ومنع التكرار المفرط.
  Future<ConnectivitySnapshot> checkNow({bool force = false}) {
    if (_disposed) return Future.value(_snapshot);

    final existing = _inFlightCheck;
    if (existing != null) return existing;

    final lastCheck = _snapshot.lastCheckedAt;
    if (!force &&
        lastCheck != null &&
        DateTime.now().difference(lastCheck) < minCheckInterval &&
        _snapshot.status != ConnectivityStatus.initializing) {
      return Future.value(_snapshot);
    }

    final future = _performCheck().whenComplete(() {
      _inFlightCheck = null;
    });
    _inFlightCheck = future;
    return future;
  }

  Future<ConnectivitySnapshot> _performCheck() async {
    final interfaceType = await _interfaceMonitor.checkInterface();
    if (_disposed) return _snapshot;

    if (interfaceType == NetworkInterfaceType.none) {
      _transitionToOffline(interfaceType: interfaceType);
      return _snapshot;
    }

    final wasOutage = _snapshot.hadConfirmedOutage;
    _updateSnapshot(
      _snapshot.copyWith(
        status: wasOutage
            ? ConnectivityStatus.recovering
            : (_snapshot.status == ConnectivityStatus.initializing
                  ? ConnectivityStatus.checking
                  : _snapshot.status),
        interfaceType: interfaceType,
      ),
    );

    final outcome = await _healthChecker.check();
    if (_disposed) return _snapshot;

    _handleHealthOutcome(outcome, interfaceType);
    return _snapshot;
  }

  void _handleHealthOutcome(
    HealthCheckOutcome outcome,
    NetworkInterfaceType interfaceType,
  ) {
    final now = DateTime.now();
    final previousStatus = _snapshot.status;
    final wasOutage = _snapshot.hadConfirmedOutage;
    final offlineAt = _snapshot.lastOfflineAt;

    switch (outcome.type) {
      case HealthCheckResultType.online:
        _consecutiveSlowCount = 0;
        _stopRecoveryTimer();
        _updateSnapshot(
          ConnectivitySnapshot(
            status: ConnectivityStatus.online,
            interfaceType: interfaceType,
            latencyMs: outcome.latencyMs,
            lastCheckedAt: now,
            lastOfflineAt: null,
            hadConfirmedOutage: false,
          ),
        );
        if (wasOutage && !_recoveryController.isClosed) {
          _logEvent(
            NetworkLogEventType.recoveryTriggered,
            status: ConnectivityStatus.online,
            note: 'Connection restored',
          );
          _recoveryController.add(
            ConnectivityRecoveryEvent(
              recoveredAt: now,
              previousOutageStatus: previousStatus,
              outageDuration: offlineAt != null
                  ? now.difference(offlineAt)
                  : null,
            ),
          );
        }
        break;

      case HealthCheckResultType.serverSlow:
        _consecutiveSlowCount += 1;
        _stopRecoveryTimer();
        final shouldWarnSlow =
            _consecutiveSlowCount >= consecutiveSlowChecksRequired ||
            previousStatus == ConnectivityStatus.serverSlow;
        _updateSnapshot(
          ConnectivitySnapshot(
            status: shouldWarnSlow
                ? ConnectivityStatus.serverSlow
                : ConnectivityStatus.online,
            interfaceType: interfaceType,
            latencyMs: outcome.latencyMs,
            lastCheckedAt: now,
            lastOfflineAt: null,
            hadConfirmedOutage: false,
          ),
        );
        if (wasOutage && !_recoveryController.isClosed) {
          _recoveryController.add(
            ConnectivityRecoveryEvent(
              recoveredAt: now,
              previousOutageStatus: previousStatus,
              outageDuration: offlineAt != null
                  ? now.difference(offlineAt)
                  : null,
            ),
          );
        }
        break;

      case HealthCheckResultType.serverUnavailable:
        _consecutiveSlowCount = 0;
        _updateSnapshot(
          ConnectivitySnapshot(
            status: ConnectivityStatus.serverUnavailable,
            interfaceType: interfaceType,
            latencyMs: outcome.latencyMs,
            lastCheckedAt: now,
            lastOfflineAt: offlineAt ?? now,
            hadConfirmedOutage: true,
          ),
        );
        _startRecoveryTimer();
        break;

      case HealthCheckResultType.offline:
        _transitionToOffline(interfaceType: interfaceType, checkedAt: now);
        break;
    }
  }

  void _transitionToOffline({
    required NetworkInterfaceType interfaceType,
    DateTime? checkedAt,
  }) {
    _consecutiveSlowCount = 0;
    final now = checkedAt ?? DateTime.now();
    _updateSnapshot(
      ConnectivitySnapshot(
        status: ConnectivityStatus.offline,
        interfaceType: interfaceType,
        lastCheckedAt: now,
        lastOfflineAt: _snapshot.lastOfflineAt ?? now,
        hadConfirmedOutage: true,
      ),
    );
    _startRecoveryTimer();
  }

  void _startRecoveryTimer() {
    if (!_isAppInForeground || _disposed) return;
    if (_recoveryTimer?.isActive ?? false) return;
    _recoveryTimer = Timer.periodic(outageRetryInterval, (_) {
      if (!_disposed && _isAppInForeground) {
        checkNow(force: true);
      }
    });
  }

  void _stopRecoveryTimer() {
    _recoveryTimer?.cancel();
    _recoveryTimer = null;
  }

  void _updateSnapshot(ConnectivitySnapshot next) {
    final changed =
        next.status != _snapshot.status ||
        next.interfaceType != _snapshot.interfaceType;
    final statusChanged = next.status != _snapshot.status;
    _snapshot = next;

    if (statusChanged) {
      _logEvent(
        NetworkLogEventType.connectivityChanged,
        status: next.status,
        note:
            'interface=${next.interfaceType.name}, latencyMs=${next.latencyMs}',
      );
    }

    if (changed) {
      if (!_statusController.isClosed) {
        _statusController.add(_snapshot);
      }
      notifyListeners();
    }
  }

  void _logEvent(
    NetworkLogEventType type, {
    required ConnectivityStatus status,
    String? note,
  }) {
    _logger.log(
      NetworkLogEntry(
        timestamp: DateTime.now(),
        eventType: type,
        connectivityStatus: status.name,
        serverStatus: status == ConnectivityStatus.serverUnavailable
            ? 'unavailable'
            : (status == ConnectivityStatus.serverSlow ? 'slow' : 'ok'),
        note: note,
      ),
    );
  }

  /// إبلاغ المراقب بتغير دورة حياة التطبيق (خلفية / مقدمة)
  void onAppLifecycleChanged(AppLifecycleState state) {
    if (_disposed) return;
    if (state == AppLifecycleState.resumed) {
      _isAppInForeground = true;
      if (_snapshot.isOffline || _snapshot.isServerUnavailable) {
        checkNow(force: true);
        _startRecoveryTimer();
      } else {
        checkNow(force: false);
      }
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.hidden ||
        state == AppLifecycleState.detached) {
      _isAppInForeground = false;
      _stopRecoveryTimer();
    }
  }

  @override
  void dispose() {
    if (_disposed) return;
    _disposed = true;
    if (identical(_instance, this)) {
      DioClient.onNetworkSignal = null;
    }
    _debounceTimer?.cancel();
    _stopRecoveryTimer();
    _interfaceSub?.cancel();
    _interfaceMonitor.dispose();
    _healthChecker.dispose();
    _statusController.close();
    _recoveryController.close();
    super.dispose();
  }
}
