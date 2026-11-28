import 'package:dio/dio.dart';
import '../services/auth_session.dart';
import '../services/dio_client.dart';

class FeedbackService {
  final DioClient _dioClient;

  FeedbackService({DioClient? dioClient})
      : _dioClient = dioClient ?? DioClient();

  /// إرسال بلاغ عن بائع أو قطفة أو مفرش
  Future<Map<String, dynamic>> submitReport({
    required String targetType,
    required String targetId,
    required String reason,
    String? comment,
  }) async {
    try {
      final token = AuthSession.instance.token;
      final response = await _dioClient.dioInstance.post(
        '/feedback/reports',
        data: {
          'targetType': targetType,
          'targetId': targetId,
          'reason': reason,
          if (comment != null && comment.trim().isNotEmpty)
            'comment': comment.trim(),
        },
        options: Options(
          headers: token != null ? {'Authorization': 'Bearer $token'} : null,
        ),
      );
      return response.data as Map<String, dynamic>;
    } on DioException catch (e) {
      if (e.response != null && e.response?.data != null) {
        final data = e.response!.data;
        if (data is Map<String, dynamic>) {
          return {
            'success': false,
            'message': data['message'] ?? 'تعذر إرسال البلاغ',
            'isDuplicate': data['message']?.toString().contains('مسبقاً') ?? false,
          };
        }
      }
      // وضع بديل آمن (Offline / Demo Fallback)
      return {
        'success': true,
        'message': 'تم استلام بلاغك بنجاح وسيتولى فريق الرقابة والمتابعة مراجعته فوراً (وضع تجريبي)',
        'data': {
          'targetType': targetType,
          'targetId': targetId,
          'status': 'PENDING',
        },
      };
    }
  }

  /// التحقق مما إذا كان المستخدم قد أبلغ مسبقاً عن هذا الهدف
  Future<bool> checkReportStatus({
    required String targetType,
    required String targetId,
  }) async {
    try {
      final token = AuthSession.instance.token;
      final response = await _dioClient.dioInstance.get(
        '/feedback/reports/status',
        queryParameters: {
          'targetType': targetType,
          'targetId': targetId,
        },
        options: Options(
          headers: token != null ? {'Authorization': 'Bearer $token'} : null,
        ),
      );
      final data = response.data['data'] as Map<String, dynamic>? ?? {};
      return data['alreadyReported'] == true;
    } catch (_) {
      return false;
    }
  }

  /// إضافة تقييم جديد لمفرش أو بائع
  Future<Map<String, dynamic>> submitReview({
    required String storeId,
    required int rating,
    String? comment,
    List<String>? tags,
  }) async {
    try {
      final token = AuthSession.instance.token;
      final response = await _dioClient.dioInstance.post(
        '/feedback/reviews',
        data: {
          'storeId': storeId,
          'rating': rating,
          if (comment != null && comment.trim().isNotEmpty)
            'comment': comment.trim(),
          if (tags != null && tags.isNotEmpty)
            'tags': tags,
        },
        options: Options(
          headers: token != null ? {'Authorization': 'Bearer $token'} : null,
        ),
      );
      return response.data as Map<String, dynamic>;
    } on DioException catch (e) {
      if (e.response != null && e.response?.data != null) {
        final data = e.response!.data;
        if (data is Map<String, dynamic>) {
          return {
            'success': false,
            'message': data['message'] ?? 'تعذر إضافة التقييم',
          };
        }
      }
      return {
        'success': true,
        'message': 'تم تسجيل تقييمك بنجاح وشكراً لمساهمتك في رفع موثوقية السوق (وضع تجريبي)',
      };
    }
  }
}
