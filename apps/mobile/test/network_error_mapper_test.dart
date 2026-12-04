import 'dart:async';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/network/error/network_error_mapper.dart';
import 'package:qatfa/core/network/logging/network_logger.dart';
import 'package:qatfa/core/network/models/app_network_error.dart';
import 'package:qatfa/core/network/models/network_log_entry.dart';

DioException _dioBadResponse(
  int statusCode, {
  dynamic data,
  Map<String, List<String>>? headers,
}) {
  final req = RequestOptions(path: '/test');
  return DioException(
    requestOptions: req,
    type: DioExceptionType.badResponse,
    response: Response<dynamic>(
      requestOptions: req,
      statusCode: statusCode,
      data: data,
      headers: headers != null ? Headers.fromMap(headers) : Headers(),
    ),
  );
}

void main() {
  group('NetworkErrorMapper - HTTP Status Codes & Exceptions', () {
    test('400 maps to validation with Arabic message', () {
      final err = NetworkErrorMapper.map(_dioBadResponse(400));
      expect(err.category, NetworkErrorCategory.validation);
      expect(err.userMessage, 'يرجى مراجعة البيانات المدخلة');
      expect(err.isRetryable, isFalse);
      expect(err.toString(), isNot(contains('400')));
    });

    test('401 maps to authentication and auth context customizes message', () {
      final generalErr = NetworkErrorMapper.map(_dioBadResponse(401));
      expect(generalErr.category, NetworkErrorCategory.authentication);
      expect(generalErr.userMessage, 'انتهت جلستك، يرجى تسجيل الدخول مجدداً');

      final authErr = NetworkErrorMapper.map(
        _dioBadResponse(401),
        context: NetworkOperationContext.auth,
      );
      expect(authErr.userMessage, 'رمز التحقق غير صحيح أو انتهت صلاحيته');
    });

    test('403 maps to authorization', () {
      final err = NetworkErrorMapper.map(_dioBadResponse(403));
      expect(err.category, NetworkErrorCategory.authorization);
      expect(err.userMessage, 'لا يمكنك تنفيذ هذا الإجراء');
    });

    test('404 maps to notFound', () {
      final err = NetworkErrorMapper.map(_dioBadResponse(404));
      expect(err.category, NetworkErrorCategory.notFound);
      expect(err.userMessage, 'العنصر المطلوب غير متاح');
    });

    test('409 maps to businessLogic and out-of-stock booking context', () {
      final err = NetworkErrorMapper.map(
        _dioBadResponse(409),
        context: NetworkOperationContext.booking,
      );
      expect(err.category, NetworkErrorCategory.businessLogic);
      expect(err.userMessage, 'عذراً، الكمية المطلوبة غير متوفرة');
    });

    test('422 maps to validation or businessLogic when out of stock', () {
      final valErr = NetworkErrorMapper.map(_dioBadResponse(422));
      expect(valErr.category, NetworkErrorCategory.validation);

      final stockErr = NetworkErrorMapper.map(
        _dioBadResponse(
          422,
          data: {'code': 'OUT_OF_STOCK', 'message': 'الكمية غير متوفرة'},
        ),
      );
      expect(stockErr.category, NetworkErrorCategory.businessLogic);
      expect(stockErr.userMessage, 'الكمية غير متوفرة');
    });

    test('429 maps to rateLimit and extracts retry-after header', () {
      final err = NetworkErrorMapper.map(
        _dioBadResponse(
          429,
          headers: {
            'retry-after': ['2'],
          },
        ),
      );
      expect(err.category, NetworkErrorCategory.rateLimit);
      expect(err.retryAfterSeconds, 2);
      expect(err.userMessage, 'يرجى الانتظار قليلاً قبل المحاولة مجدداً');
    });

    for (final code in [500, 502, 503]) {
      test('$code maps to server without leaking status code', () {
        final err = NetworkErrorMapper.map(_dioBadResponse(code));
        expect(err.category, NetworkErrorCategory.server);
        expect(err.isRetryable, isTrue);
        expect(err.userMessage, 'حدثت مشكلة مؤقتة، حاول بعد قليل');
        expect(err.toString(), isNot(contains('$code')));
      });
    }

    test('Timeouts map to timeout category without technical details', () {
      for (final type in [
        DioExceptionType.connectionTimeout,
        DioExceptionType.sendTimeout,
        DioExceptionType.receiveTimeout,
        DioExceptionType.transformTimeout,
      ]) {
        final err = NetworkErrorMapper.map(
          DioException(
            requestOptions: RequestOptions(path: '/x'),
            type: type,
          ),
        );
        expect(err.category, NetworkErrorCategory.timeout);
        expect(err.userMessage, 'استغرق الطلب وقتاً أطول من المعتاد');
        expect(err.isRetryable, isTrue);
      }

      final dartTimeout = NetworkErrorMapper.map(TimeoutException('timed out'));
      expect(dartTimeout.category, NetworkErrorCategory.timeout);
    });

    test('SocketException and connectionError map to network category', () {
      final dioConn = NetworkErrorMapper.map(
        DioException(
          requestOptions: RequestOptions(path: '/x'),
          type: DioExceptionType.connectionError,
          error: const SocketException('Failed host lookup'),
        ),
      );
      expect(dioConn.category, NetworkErrorCategory.network);
      expect(dioConn.userMessage, 'تحقق من اتصالك بالإنترنت وحاول مجدداً');
      expect(dioConn.toString(), isNot(contains('SocketException')));

      final rawSocket = NetworkErrorMapper.map(
        const SocketException('Network unreachable'),
      );
      expect(rawSocket.category, NetworkErrorCategory.network);
    });

    test('FormatException (bad JSON) maps to unknown Arabic fallback', () {
      final err = NetworkErrorMapper.map(const FormatException('Unexpected <'));
      expect(err.category, NetworkErrorCategory.unknown);
      expect(err.userMessage, 'حدث خطأ غير متوقع، يرجى المحاولة مجدداً');
      expect(err.toString(), isNot(contains('FormatException')));
    });

    test('Never leaks SQL, stack traces, or English exception text', () {
      final leaky500 = _dioBadResponse(
        500,
        data: {
          'message': 'خطأ: SELECT * FROM users failed PostgreSQL Exception 500',
        },
      );
      final err = NetworkErrorMapper.map(leaky500);
      expect(err.userMessage, 'حدثت مشكلة مؤقتة، حاول بعد قليل');
      expect(err.userMessage, isNot(contains('SELECT')));
      expect(err.userMessage, isNot(contains('PostgreSQL')));
      expect(err.userMessage, isNot(contains('500')));

      final english400 = _dioBadResponse(
        400,
        data: {'message': 'Invalid UUID syntax in table products'},
      );
      final err400 = NetworkErrorMapper.map(english400);
      expect(err400.userMessage, 'يرجى مراجعة البيانات المدخلة');
    });

    test('Preserves safe Arabic business messages from server', () {
      final safe409 = _dioBadResponse(
        409,
        data: {'message': 'لقد قمت بالإبلاغ عن هذا العنصر مسبقاً'},
      );
      final err = NetworkErrorMapper.map(safe409);
      expect(err.userMessage, 'لقد قمت بالإبلاغ عن هذا العنصر مسبقاً');
    });
  });

  group('NetworkLogger - Redaction & Security', () {
    test('Redacts Bearer tokens, passwords, OTP, and phone numbers', () {
      final logger = NetworkLogger(enableDebugPrint: false);
      logger.log(
        NetworkLogEntry(
          timestamp: DateTime.now(),
          eventType: NetworkLogEventType.requestError,
          method: 'POST',
          path: '/auth/verify-otp?phone=+967777123456',
          note: 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.secret "otp":"123456" "password":"mypassword" +967777123456',
        ),
      );

      final logged = logger.entries.single;
      expect(logged.path, '/auth/verify-otp');
      expect(logged.note, isNot(contains('eyJhbGciOiJIUzI1NiJ9')));
      expect(logged.note, isNot(contains('123456')));
      expect(logged.note, isNot(contains('mypassword')));
      expect(logged.note, isNot(contains('777123456')));
    });
  });
}
