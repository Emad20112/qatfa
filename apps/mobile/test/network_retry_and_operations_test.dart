import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/network/connectivity/network_connectivity_manager.dart';
import 'package:qatfa/core/network/connectivity/network_interface_monitor.dart';
import 'package:qatfa/core/network/connectivity/server_health_checker.dart';
import 'package:qatfa/core/network/models/app_network_error.dart';
import 'package:qatfa/core/network/models/connectivity_status.dart';
import 'package:qatfa/core/network/retry/retry_policy.dart';
import 'package:qatfa/data/models/qatfa_models.dart';
import 'package:qatfa/data/repositories/drops_repository_impl.dart';
import 'package:qatfa/data/services/network_exceptions.dart';
import 'package:qatfa/logic/blocs/drops_feed_bloc.dart';

class _TestInterfaceMonitor implements NetworkInterfaceMonitor {
  NetworkInterfaceType type;
  final StreamController<NetworkInterfaceType> _controller =
      StreamController<NetworkInterfaceType>.broadcast();

  _TestInterfaceMonitor(this.type);

  void emit(NetworkInterfaceType next) {
    type = next;
    _controller.add(next);
  }

  @override
  Future<NetworkInterfaceType> checkInterface() async => type;

  @override
  Stream<NetworkInterfaceType> get onInterfaceChanged => _controller.stream;

  @override
  void dispose() => _controller.close();
}

class _TestHealthChecker extends ServerHealthChecker {
  HealthCheckOutcome outcome;
  _TestHealthChecker(this.outcome) : super(healthDio: Dio());

  @override
  Future<HealthCheckOutcome> check({CancelToken? cancelToken}) async => outcome;
}

class _FlakyDropsRepository implements IDropsRepository {
  bool shouldFail = true;
  int callCount = 0;

  @override
  Future<List<DropItem>> getDailyDrops({
    String? city,
    String? qatType,
    int page = 1,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    callCount += 1;
    if (shouldFail) {
      throw const NetworkException(
        message: 'تحقق من اتصالك بالإنترنت وحاول مجدداً',
        category: NetworkErrorCategory.network,
        statusCode: 0,
        isRetryable: true,
      );
    }
    return const [
      DropItem(
        id: 'd1',
        title: 'أرحبي فاخر',
        sellerName: 'مفرش تجريبي',
        qatType: 'أرحبي',
        qualityGrade: 'فاخر',
        marketName: 'سوق الملح',
        stallLocation: 'مفرش 1',
        city: 'صنعاء',
        price: 15000,
        updatedAtText: 'الآن',
        imageUrl: '',
        isFresh: true,
        rating: 4.8,
        reviewsCount: 12,
        sellerPhone: '+967777111222',
      ),
    ];
  }

  @override
  Future<DropItem?> getDropById(String id, {CancelToken? cancelToken}) async =>
      null;

  @override
  Future<List<DropItem>> searchDropsByBudget({
    required int budget,
    double tolerance = 0.10,
    String? qatType,
    String? marketId,
    CancelToken? cancelToken,
  }) async => const [];
}

void main() {
  group('RetryPolicy - Safe vs Unsafe Operations', () {
    test('GET retries transient failures and succeeds', () async {
      final policy = RetryPolicy(
        maxAttempts: 3,
        baseDelay: const Duration(milliseconds: 1),
      );
      int attempts = 0;

      final result = await policy.execute<String>(
        method: 'GET',
        path: '/products/feed',
        sleeper: (_) async {},
        action: (_) async {
          attempts += 1;
          if (attempts < 3) {
            throw DioException(
              requestOptions: RequestOptions(path: '/products/feed'),
              type: DioExceptionType.connectionTimeout,
            );
          }
          return 'ok';
        },
      );

      expect(result, 'ok');
      expect(attempts, 3);
    });

    test(
      'POST (booking/payment) NEVER auto-retries without Idempotency-Key',
      () async {
        final policy = RetryPolicy(
          maxAttempts: 3,
          baseDelay: const Duration(milliseconds: 1),
        );
        int attempts = 0;

        await expectLater(
          () => policy.execute<String>(
            method: 'POST',
            path: '/bookings/requests',
            sleeper: (_) async {},
            action: (_) async {
              attempts += 1;
              throw DioException(
                requestOptions: RequestOptions(path: '/bookings/requests'),
                type: DioExceptionType.connectionError,
              );
            },
          ),
          throwsA(isA<DioException>()),
        );

        expect(attempts, 1);
      },
    );

    test('POST WITH Idempotency-Key can safely retry', () async {
      final policy = RetryPolicy(
        maxAttempts: 3,
        baseDelay: const Duration(milliseconds: 1),
      );
      int attempts = 0;

      final result = await policy.execute<String>(
        method: 'POST',
        path: '/bookings/requests',
        hasIdempotencyKey: true,
        sleeper: (_) async {},
        action: (_) async {
          attempts += 1;
          if (attempts == 1) {
            throw DioException(
              requestOptions: RequestOptions(path: '/bookings/requests'),
              type: DioExceptionType.connectionTimeout,
            );
          }
          return 'created';
        },
      );

      expect(result, 'created');
      expect(attempts, 2);
    });

    test(
      'InFlightOperationGuard prevents duplicate concurrent calls',
      () async {
        final guard = InFlightOperationGuard();
        int executions = 0;

        Future<String> op() => guard.run('create-booking-1', () async {
          executions += 1;
          await Future<void>.delayed(const Duration(milliseconds: 20));
          return 'done';
        });

        final results = await Future.wait([op(), op(), op()]);
        expect(results, ['done', 'done', 'done']);
        expect(executions, 1);
      },
    );
  });

  group('DropsFeedBloc - Failure & Auto Recovery', () {
    test('Emits Arabic error on failure then auto-reloads on connectivity recovery', () async {
      final iface = _TestInterfaceMonitor(NetworkInterfaceType.wifi);
      final health = _TestHealthChecker(
        const HealthCheckOutcome(
          type: HealthCheckResultType.online,
          latencyMs: 50,
          statusCode: 200,
        ),
      );
      final manager = NetworkConnectivityManager(
        interfaceMonitor: iface,
        healthChecker: health,
        debounceDuration: const Duration(milliseconds: 10),
        minCheckInterval: Duration.zero,
      );
      addTearDown(manager.dispose);
      await manager.initialize();

      final repo = _FlakyDropsRepository();
      final bloc = DropsFeedBloc(
        repository: repo,
        connectivityManager: manager,
      );
      addTearDown(bloc.close);

      bloc.add(const LoadDropsFeed());
      await Future<void>.delayed(const Duration(milliseconds: 30));

      expect(bloc.state, isA<DropsFeedError>());
      final errState = bloc.state as DropsFeedError;
      expect(errState.message, 'تحقق من اتصالك بالإنترنت وحاول مجدداً');

      // محاكاة انقطاع ثم عودة الاتصال
      iface.emit(NetworkInterfaceType.none);
      await Future<void>.delayed(const Duration(milliseconds: 30));
      expect(manager.status, ConnectivityStatus.offline);

      repo.shouldFail = false;
      iface.emit(NetworkInterfaceType.wifi);
      await Future<void>.delayed(const Duration(milliseconds: 50));

      expect(bloc.state, isA<DropsFeedLoaded>());
      expect((bloc.state as DropsFeedLoaded).drops.length, 1);
    });
  });
}
