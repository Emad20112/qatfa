import 'dart:io';
import 'package:dio/dio.dart';
import '../models/auth_models.dart';
import '../services/api_endpoints.dart';
import '../services/auth_session.dart';
import '../services/dio_client.dart';

/// استثناءات المصادقة المحددة (Domain Exceptions)
abstract class AuthException implements Exception {
  final String message;
  final int? statusCode;
  const AuthException(this.message, [this.statusCode]);

  @override
  String toString() => message;
}

class NetworkException extends AuthException {
  const NetworkException([
    super.message = 'تعذر الاتصال بالخادم، يرجى التحقق من اتصال الإنترنت',
  ]);
}

class RequestTimeoutException extends AuthException {
  const RequestTimeoutException([
    super.message = 'انتهت مهلة الاتصال بخادم قطفة، يرجى إعادة المحاولة',
  ]);
}

class RateLimitException extends AuthException {
  const RateLimitException([
    String message = 'تم تجاوز الحد المسموح به من المحاولات، يرجى المحاولة لاحقاً',
  ]) : super(message, 429);
}

class InvalidOtpException extends AuthException {
  const InvalidOtpException([
    String message = 'رمز التحقق غير صحيح أو انتهت صلاحيته',
  ]) : super(message, 401);
}

class AuthConflictException extends AuthException {
  const AuthConflictException([
    String message = 'البيانات مسجلة مسبقاً، يرجى التحقق والمحاولة مجدداً',
  ]) : super(message, 409);
}

class AuthValidationException extends AuthException {
  const AuthValidationException([
    String message = 'يرجى التحقق من صحة البيانات المدخلة',
  ]) : super(message, 400);
}

class ServerException extends AuthException {
  const ServerException([
    String message = 'حدث خطأ في الخادم، يرجى المحاولة لاحقاً',
  ]) : super(message, 500);
}

class MalformedApiResponseException extends AuthException {
  const MalformedApiResponseException([
    super.message = 'استجابة غير صالحة من خادم المصادقة',
  ]);
}

abstract class IAuthRepository {
  Future<AuthResult> register({
    required String fullName,
    required String username,
    required String phoneNumber,
    required String password,
    String? role,
  });

  Future<AuthResult> login({
    required String phoneNumber,
    required String password,
  });

  Future<OtpRequestResult> requestOtp({
    required String phoneNumber,
    String? fullName,
    String? role,
  });

  Future<AuthResult> verifyOtp({
    required String phoneNumber,
    required String code,
    String? fullName,
    String? role,
  });

  Future<AuthUser?> getCurrentUser();
  Future<void> logout();
}

class AuthRepository implements IAuthRepository {
  final DioClient _dioClient;
  AuthUser? _currentUser;
  String? _token;

  AuthRepository({DioClient? dioClient})
      : _dioClient = dioClient ?? DioClient();

  Never _handleDioError(DioException e) {
    if (e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.sendTimeout ||
        e.type == DioExceptionType.receiveTimeout) {
      throw const RequestTimeoutException();
    }
    if (e.type == DioExceptionType.connectionError ||
        e.error is SocketException) {
      throw const NetworkException();
    }

    final statusCode = e.response?.statusCode;
    final responseData = e.response?.data;
    String? serverMessage;
    if (responseData is Map<String, dynamic>) {
      final rawMsg = responseData['message'];
      if (rawMsg is List) {
        serverMessage = rawMsg.map((item) => item.toString()).join('، ');
      } else if (rawMsg != null) {
        serverMessage = rawMsg.toString();
      }
    }

    if (statusCode == 429) {
      throw RateLimitException(
        serverMessage ??
            'تم تجاوز الحد المسموح به من الطلبات، يرجى المحاولة بعد قليل',
      );
    }
    if (statusCode == 409) {
      throw AuthConflictException(
        serverMessage ?? 'رقم الهاتف أو اسم المستخدم مسجل مسبقاً',
      );
    }
    if (statusCode == 400) {
      throw AuthValidationException(
        serverMessage ?? 'يرجى التأكد من صحة البيانات المدخلة',
      );
    }
    if (statusCode == 401) {
      throw InvalidOtpException(
        serverMessage ?? 'بيانات الدخول غير صحيحة أو انتهت صلاحية الرمز',
      );
    }
    if (statusCode != null && statusCode >= 500) {
      throw ServerException(
        serverMessage ?? 'حدث خطأ في خادم قطفة، يرجى المحاولة لاحقاً',
      );
    }

    throw InvalidOtpException(
      serverMessage ?? 'فشلت العملية، يرجى التأكد من البيانات والمحاولة مجدداً',
    );
  }

  Future<AuthResult> _establishSessionFromPayload(
    Map<String, dynamic>? data,
  ) async {
    if (data == null) {
      throw const MalformedApiResponseException();
    }

    final result = AuthResult.fromJson(data);
    if (result.token.trim().isEmpty || result.user.id.trim().isEmpty) {
      throw const MalformedApiResponseException('بيانات الجلسة غير مكتملة');
    }

    _token = result.token;
    _currentUser = result.user;

    await AuthSession.instance.setAuthenticated(
      result.user,
      result.token,
      refreshToken: result.refreshToken,
      accessTokenExpiresIn: result.accessTokenExpiresIn ?? 900,
      sessionId: result.sessionId,
    );

    return result;
  }

  @override
  Future<AuthResult> register({
    required String fullName,
    required String username,
    required String phoneNumber,
    required String password,
    String? role,
  }) async {
    try {
      final response = await _dioClient.dioInstance.post(
        ApiEndpoints.authRegister,
        data: {
          'fullName': fullName.trim(),
          'username': username.trim(),
          'phoneNumber': phoneNumber,
          'password': password,
          'role': ?role,
        },
      );
      final data = response.data['data'] as Map<String, dynamic>?;
      return _establishSessionFromPayload(data);
    } on DioException catch (e) {
      _handleDioError(e);
    }
  }

  @override
  Future<AuthResult> login({
    required String phoneNumber,
    required String password,
  }) async {
    try {
      final response = await _dioClient.dioInstance.post(
        ApiEndpoints.authLogin,
        data: {
          'phoneNumber': phoneNumber,
          'password': password,
        },
      );
      final data = response.data['data'] as Map<String, dynamic>?;
      return _establishSessionFromPayload(data);
    } on DioException catch (e) {
      _handleDioError(e);
    }
  }

  @override
  Future<OtpRequestResult> requestOtp({
    required String phoneNumber,
    String? fullName,
    String? role,
  }) async {
    try {
      final response = await _dioClient.dioInstance.post(
        '/auth/request-otp',
        data: {
          'phoneNumber': phoneNumber,
          if (fullName != null && fullName.trim().isNotEmpty)
            'fullName': fullName.trim(),
          'role': ?role,
        },
      );

      final data = response.data['data'] as Map<String, dynamic>?;
      if (data == null) {
        throw const MalformedApiResponseException();
      }
      return OtpRequestResult.fromJson(data);
    } on DioException catch (e) {
      _handleDioError(e);
    }
  }

  @override
  Future<AuthResult> verifyOtp({
    required String phoneNumber,
    required String code,
    String? fullName,
    String? role,
  }) async {
    try {
      final response = await _dioClient.dioInstance.post(
        '/auth/verify-otp',
        data: {
          'phoneNumber': phoneNumber,
          'code': code.trim(),
          if (fullName != null && fullName.trim().isNotEmpty)
            'fullName': fullName.trim(),
          'role': ?role,
        },
      );

      final data = response.data['data'] as Map<String, dynamic>?;
      return _establishSessionFromPayload(data);
    } on DioException catch (e) {
      _handleDioError(e);
    }
  }

  @override
  Future<AuthUser?> getCurrentUser() async {
    return _currentUser ?? AuthSession.instance.currentUser;
  }

  @override
  Future<void> logout() async {
    final refreshToken = AuthSession.instance.refreshToken;
    if (refreshToken != null && refreshToken.isNotEmpty) {
      try {
        final logoutClient = DioClient(attachSession: false);
        await logoutClient.dioInstance.post<dynamic>(
          '/auth/logout',
          data: {'refreshToken': refreshToken},
          options: Options(validateStatus: (_) => true),
        );
      } catch (_) {
        // الحد الأقصى: حذف محلي فوري؛ الإبطال البعيد غير مؤكد.
      }
    }
    _token = null;
    _currentUser = null;
    await AuthSession.instance.logout();
  }

  String? get token => _token;
  bool get isAuthenticated => _token != null && _currentUser != null;
}
