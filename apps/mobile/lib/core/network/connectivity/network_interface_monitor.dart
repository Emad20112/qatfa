import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';

import '../models/connectivity_status.dart';

/// واجهة تجريدية لمراقبة تغيرات واجهة الشبكة (Wi-Fi / Mobile / None)
abstract class NetworkInterfaceMonitor {
  Future<NetworkInterfaceType> checkInterface();
  Stream<NetworkInterfaceType> get onInterfaceChanged;
  void dispose();
}

/// التنفيذ الفعلي باستخدام `connectivity_plus`
class ConnectivityPlusInterfaceMonitor implements NetworkInterfaceMonitor {
  final Connectivity _connectivity;
  final StreamController<NetworkInterfaceType> _controller =
      StreamController<NetworkInterfaceType>.broadcast();
  StreamSubscription<List<ConnectivityResult>>? _sub;

  ConnectivityPlusInterfaceMonitor({Connectivity? connectivity})
    : _connectivity = connectivity ?? Connectivity() {
    _sub = _connectivity.onConnectivityChanged.listen((results) {
      if (!_controller.isClosed) {
        _controller.add(_mapResults(results));
      }
    });
  }

  @override
  Future<NetworkInterfaceType> checkInterface() async {
    final results = await _connectivity.checkConnectivity();
    return _mapResults(results);
  }

  @override
  Stream<NetworkInterfaceType> get onInterfaceChanged => _controller.stream;

  static NetworkInterfaceType _mapResults(List<ConnectivityResult> results) {
    if (results.isEmpty || results.contains(ConnectivityResult.none)) {
      if (results.length <= 1) {
        return NetworkInterfaceType.none;
      }
    }
    if (results.contains(ConnectivityResult.wifi)) {
      return NetworkInterfaceType.wifi;
    }
    if (results.contains(ConnectivityResult.mobile)) {
      return NetworkInterfaceType.mobile;
    }
    if (results.contains(ConnectivityResult.ethernet)) {
      return NetworkInterfaceType.ethernet;
    }
    if (results.contains(ConnectivityResult.vpn) ||
        results.contains(ConnectivityResult.other)) {
      return NetworkInterfaceType.other;
    }
    return NetworkInterfaceType.none;
  }

  @override
  void dispose() {
    _sub?.cancel();
    _controller.close();
  }
}
