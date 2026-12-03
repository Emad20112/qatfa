import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/network/connectivity/network_connectivity_manager.dart';
import 'package:qatfa/core/network/connectivity/network_interface_monitor.dart';
import 'package:qatfa/core/network/connectivity/server_health_checker.dart';
import 'package:qatfa/core/network/models/connectivity_status.dart';
import 'package:qatfa/core/network/widgets/connectivity_banner_host.dart';
import 'package:qatfa/core/theme/app_theme.dart';

class FakeInterfaceMonitor implements NetworkInterfaceMonitor {
  NetworkInterfaceType currentInterface;
  final StreamController<NetworkInterfaceType> _controller =
      StreamController<NetworkInterfaceType>.broadcast();

  FakeInterfaceMonitor({this.currentInterface = NetworkInterfaceType.wifi});

  void emitChange(NetworkInterfaceType next) {
    currentInterface = next;
    _controller.add(next);
  }

  @override
  Future<NetworkInterfaceType> checkInterface() async => currentInterface;

  @override
  Stream<NetworkInterfaceType> get onInterfaceChanged => _controller.stream;

  @override
  void dispose() {
    _controller.close();
  }
}

class FakeHealthChecker extends ServerHealthChecker {
  HealthCheckOutcome nextOutcome;
  int checkCount = 0;

  FakeHealthChecker({
    this.nextOutcome = const HealthCheckOutcome(
      type: HealthCheckResultType.online,
      latencyMs: 120,
      statusCode: 200,
    ),
  }) : super(healthDio: Dio());

  @override
  Future<HealthCheckOutcome> check({CancelToken? cancelToken}) async {
    checkCount += 1;
    return nextOutcome;
  }
}

void main() {
  group('NetworkConnectivityManager - Lifecycle & State Machine', () {
    test('Starts online when interface and server health are good', () async {
      final iface = FakeInterfaceMonitor(
        currentInterface: NetworkInterfaceType.wifi,
      );
      final health = FakeHealthChecker();
      final manager = NetworkConnectivityManager(
        interfaceMonitor: iface,
        healthChecker: health,
        debounceDuration: const Duration(milliseconds: 20),
        minCheckInterval: Duration.zero,
      );
      addTearDown(manager.dispose);

      await manager.initialize();

      expect(manager.status, ConnectivityStatus.online);
      expect(manager.isOnline, isTrue);
      expect(health.checkCount, 1);
    });

    test('Starts offline when no network interface is available', () async {
      final iface = FakeInterfaceMonitor(
        currentInterface: NetworkInterfaceType.none,
      );
      final health = FakeHealthChecker();
      final manager = NetworkConnectivityManager(
        interfaceMonitor: iface,
        healthChecker: health,
        debounceDuration: const Duration(milliseconds: 20),
        minCheckInterval: Duration.zero,
      );
      addTearDown(manager.dispose);

      await manager.initialize();

      expect(manager.status, ConnectivityStatus.offline);
      expect(manager.isOffline, isTrue);
      expect(health.checkCount, 0);
    });

    test('Detects outage then recovery and emits onRecovered once', () async {
      final iface = FakeInterfaceMonitor(
        currentInterface: NetworkInterfaceType.wifi,
      );
      final health = FakeHealthChecker();
      final manager = NetworkConnectivityManager(
        interfaceMonitor: iface,
        healthChecker: health,
        debounceDuration: const Duration(milliseconds: 20),
        minCheckInterval: Duration.zero,
      );
      addTearDown(manager.dispose);

      final recoveries = <ConnectivityRecoveryEvent>[];
      final sub = manager.onRecovered.listen(recoveries.add);
      addTearDown(sub.cancel);

      await manager.initialize();
      expect(manager.status, ConnectivityStatus.online);

      // انقطاع الإنترنت
      iface.emitChange(NetworkInterfaceType.none);
      await Future<void>.delayed(const Duration(milliseconds: 120));
      expect(manager.status, ConnectivityStatus.offline);
      expect(recoveries, isEmpty);

      // عودة الواجهة والاتصال الفعلي
      iface.emitChange(NetworkInterfaceType.wifi);
      await Future<void>.delayed(const Duration(milliseconds: 120));
      expect(manager.status, ConnectivityStatus.online);
      expect(recoveries.length, 1);
    });

    test(
      'Switching Wi-Fi to Mobile Data without outage does NOT emit recovery',
      () async {
        final iface = FakeInterfaceMonitor(
          currentInterface: NetworkInterfaceType.wifi,
        );
        final health = FakeHealthChecker();
        final manager = NetworkConnectivityManager(
          interfaceMonitor: iface,
          healthChecker: health,
          debounceDuration: const Duration(milliseconds: 20),
          minCheckInterval: Duration.zero,
        );
        addTearDown(manager.dispose);

        final recoveries = <ConnectivityRecoveryEvent>[];
        final sub = manager.onRecovered.listen(recoveries.add);
        addTearDown(sub.cancel);

        await manager.initialize();
        iface.emitChange(NetworkInterfaceType.mobile);
        await Future<void>.delayed(const Duration(milliseconds: 50));

        expect(manager.status, ConnectivityStatus.online);
        expect(manager.snapshot.interfaceType, NetworkInterfaceType.mobile);
        expect(recoveries, isEmpty);
      },
    );

    test(
      'Distinguishes internet available with Qatfa server unavailable',
      () async {
        final iface = FakeInterfaceMonitor(
          currentInterface: NetworkInterfaceType.wifi,
        );
        final health = FakeHealthChecker(
          nextOutcome: const HealthCheckOutcome(
            type: HealthCheckResultType.serverUnavailable,
            statusCode: 503,
          ),
        );
        final manager = NetworkConnectivityManager(
          interfaceMonitor: iface,
          healthChecker: health,
          debounceDuration: const Duration(milliseconds: 20),
          minCheckInterval: Duration.zero,
        );
        addTearDown(manager.dispose);

        await manager.initialize();

        expect(manager.status, ConnectivityStatus.serverUnavailable);
        expect(manager.isServerUnavailable, isTrue);
        expect(manager.isOffline, isFalse);
      },
    );

    test(
      'Slow connection requires consecutive slow checks before warning',
      () async {
        final iface = FakeInterfaceMonitor(
          currentInterface: NetworkInterfaceType.wifi,
        );
        final health = FakeHealthChecker(
          nextOutcome: const HealthCheckOutcome(
            type: HealthCheckResultType.serverSlow,
            latencyMs: 3200,
            statusCode: 200,
          ),
        );
        final manager = NetworkConnectivityManager(
          interfaceMonitor: iface,
          healthChecker: health,
          debounceDuration: const Duration(milliseconds: 20),
          minCheckInterval: Duration.zero,
          consecutiveSlowChecksRequired: 2,
        );
        addTearDown(manager.dispose);

        await manager.initialize();
        expect(manager.status, ConnectivityStatus.online);

        await manager.checkNow(force: true);
        expect(manager.status, ConnectivityStatus.serverSlow);
      },
    );

    test('Debounces rapid flapping interface changes', () async {
      final iface = FakeInterfaceMonitor(
        currentInterface: NetworkInterfaceType.wifi,
      );
      final health = FakeHealthChecker();
      final manager = NetworkConnectivityManager(
        interfaceMonitor: iface,
        healthChecker: health,
        debounceDuration: const Duration(milliseconds: 60),
        minCheckInterval: Duration.zero,
      );
      addTearDown(manager.dispose);

      await manager.initialize();
      final initialChecks = health.checkCount;

      iface.emitChange(NetworkInterfaceType.none);
      iface.emitChange(NetworkInterfaceType.wifi);
      iface.emitChange(NetworkInterfaceType.mobile);
      await Future<void>.delayed(const Duration(milliseconds: 100));

      // يجب أن يتم فحص واحد فقط بعد استقرار التذبذب
      expect(health.checkCount, initialChecks + 1);
      expect(manager.status, ConnectivityStatus.online);
    });

    test('App lifecycle pause stops timer and resume triggers check', () async {
      final iface = FakeInterfaceMonitor(
        currentInterface: NetworkInterfaceType.none,
      );
      final health = FakeHealthChecker();
      final manager = NetworkConnectivityManager(
        interfaceMonitor: iface,
        healthChecker: health,
        debounceDuration: const Duration(milliseconds: 20),
        minCheckInterval: Duration.zero,
      );
      addTearDown(manager.dispose);

      await manager.initialize();
      expect(manager.status, ConnectivityStatus.offline);

      manager.onAppLifecycleChanged(AppLifecycleState.paused);
      iface.currentInterface = NetworkInterfaceType.wifi;
      manager.onAppLifecycleChanged(AppLifecycleState.resumed);
      await Future<void>.delayed(const Duration(milliseconds: 30));

      expect(manager.status, ConnectivityStatus.online);
    });
  });

  group('ConnectivityBannerHost - Arabic UX & Deduplication', () {
    testWidgets('Displays Arabic offline and back-online banners cleanly', (
      tester,
    ) async {
      final iface = FakeInterfaceMonitor(
        currentInterface: NetworkInterfaceType.wifi,
      );
      final health = FakeHealthChecker();
      final manager = NetworkConnectivityManager(
        interfaceMonitor: iface,
        healthChecker: health,
        debounceDuration: const Duration(milliseconds: 10),
        minCheckInterval: Duration.zero,
      );
      addTearDown(manager.dispose);
      await manager.initialize();

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Directionality(
            textDirection: TextDirection.rtl,
            child: ConnectivityBannerHost(
              manager: manager,
              child: const Scaffold(body: Text('المحتوى الرئيسي')),
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('انقطع اتصال الإنترنت'), findsNothing);
      expect(find.text('عاد الاتصال بالإنترنت'), findsNothing);

      // انقطاع الإنترنت
      iface.emitChange(NetworkInterfaceType.none);
      await tester.pump(const Duration(milliseconds: 40));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('انقطع اتصال الإنترنت'), findsOneWidget);

      // عودة الإنترنت
      iface.emitChange(NetworkInterfaceType.wifi);
      await tester.pump(const Duration(milliseconds: 40));
      await tester.pump(const Duration(milliseconds: 300));

      expect(find.text('انقطع اتصال الإنترنت'), findsNothing);
      expect(find.text('عاد الاتصال بالإنترنت'), findsOneWidget);

      // اختفاء رسالة العودة تلقائياً بعد انتهاء المؤقت وانتهاء حركة الإخفاء
      await tester.pump(const Duration(seconds: 5));
      await tester.pump(const Duration(milliseconds: 350));
      expect(find.text('عاد الاتصال بالإنترنت'), findsNothing);
    });
  });
}
