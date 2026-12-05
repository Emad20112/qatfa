import 'package:dio/dio.dart';

import '../../core/network/error/network_error_mapper.dart';
import '../../core/network/models/app_network_error.dart';
import '../models/auth_models.dart';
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
  final int? retryAfterSeconds;
  const RateLimitException([
    String message =
        'تم تجاوز الحد المسموح به من المحاولات، يرجى المحاولة لاحقاً',
    this.retryAfterSeconds,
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
    this.code,
  ]) : super(message, 409);

  /// رمز الخطأ من الخادم (مثلاً `GO_TO_LOGIN` عندما يكون رقم الهاتف مسجلاً مسبقاً).
  final String? code;

  /// الرقم يملك حساباً بالفعل — يجب توجيه المستخدم لتسجيل الدخول بدلاً من التسجيل.
  bool get isAccountExists => code == 'GO_TO_LOGIN';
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
  Future<OtpRequestResult> requestOtp({
    required String phoneNumber,
    String? fullName,
    String? role,
    String? mode,
  });

  Future<AuthResult> verifyOtp({
    required String phoneNumber,
    required String code,
    String? fullName,
    String? role,
  });

  Future<AuthResult> bypassOtpAuth({
    required String phoneNumber,
    String? fullName,
    String? role,
    String? mode,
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
    final mapped = NetworkErrorMapper.map(
      e,
      context: NetworkOperationContext.auth,
    );
    switch (mapped.category) {
      case NetworkErrorCategory.timeout:
        throw RequestTimeoutException(mapped.userMessage);
      case NetworkErrorCategory.network:
        throw NetworkException(mapped.userMessage);
      case NetworkErrorCategory.rateLimit:
        throw RateLimitException(mapped.userMessage, mapped.retryAfterSeconds);
      case NetworkErrorCategory.businessLogic:
        throw AuthConflictException(mapped.userMessage, mapped.serverCode);
      case NetworkErrorCategory.validation:
        throw AuthValidationException(mapped.userMessage);
      case NetworkErrorCategory.authentication:
      case NetworkErrorCategory.authorization:
      case NetworkErrorCategory.notFound:
        throw InvalidOtpException(mapped.userMessage);
      case NetworkErrorCategory.server:
        throw ServerException(mapped.userMessage);
      case NetworkErrorCategory.cancelled:
      case NetworkErrorCategory.unknown:
        throw InvalidOtpException(mapped.userMessage);
    }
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
  Future<OtpRequestResult> requestOtp({
    required String phoneNumber,
    String? fullName,
    String? role,
    String? mode,
  }) async {
    try {
      final response = await _dioClient.dioInstance.post(
        '/auth/request-otp',
        data: {
          'phoneNumber': phoneNumber,
          if (fullName != null && fullName.trim().isNotEmpty)
            'fullName': fullName.trim(),
          'role': ?role,
          // mode=register يعلن نية إنشاء حساب جديد فيُرفض الرقم المسجّل مسبقاً.
          if (mode != null && mode.isNotEmpty) 'mode': mode,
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
      return await _establishSessionFromPayload(data);
    } on DioException catch (e) {
      _handleDioError(e);
    }
  }

  @override
  Future<AuthResult> bypassOtpAuth({
    required String phoneNumber,
    String? fullName,
    String? role,
    String? mode,
  }) async {
    try {
      final response = await _dioClient.dioInstance.post(
        '/auth/bypass-otp',
        data: {
          'phoneNumber': phoneNumber,
          if (fullName != null && fullName.trim().isNotEmpty)
            'fullName': fullName.trim(),
          'role': ?role,
          if (mode != null && mode.isNotEmpty) 'mode': mode,
        },
      );

      final data = response.data['data'] as Map<String, dynamic>?;
      return await _establishSessionFromPayload(data);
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
