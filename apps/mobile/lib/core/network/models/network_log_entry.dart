import '../models/app_network_error.dart';

/// نوع الحدث المسجل في مراقب الشبكة الداخلي
enum NetworkLogEventType {
  connectivityChanged,
  healthCheck,
  requestError,
  requestRetry,
  recoveryTriggered,
}

/// سجل تقني منظم لحوادث الاتصال والأخطاء (لا يُعرض للمستخدم ولا يحوي أسراراً)
class NetworkLogEntry {
  final DateTime timestamp;
  final NetworkLogEventType eventType;
  final String? method;
  final String? path;
  final int? statusCode;
  final int? durationMs;
  final int? attempt;
  final NetworkErrorCategory? errorCategory;
  final String? connectivityStatus;
  final String? serverStatus;
  final String? note;

  const NetworkLogEntry({
    required this.timestamp,
    required this.eventType,
    this.method,
    this.path,
    this.statusCode,
    this.durationMs,
    this.attempt,
    this.errorCategory,
    this.connectivityStatus,
    this.serverStatus,
    this.note,
  });

  Map<String, dynamic> toMap() => {
    'timestamp': timestamp.toIso8601String(),
    'eventType': eventType.name,
    if (method != null) 'method': method,
    if (path != null) 'path': path,
    if (statusCode != null) 'statusCode': statusCode,
    if (durationMs != null) 'durationMs': durationMs,
    if (attempt != null) 'attempt': attempt,
    if (errorCategory != null) 'errorCategory': errorCategory!.name,
    if (connectivityStatus != null) 'connectivityStatus': connectivityStatus,
    if (serverStatus != null) 'serverStatus': serverStatus,
    if (note != null) 'note': note,
  };
}
