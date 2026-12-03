import 'package:dio/dio.dart';

import '../../core/network/error/network_error_mapper.dart';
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
      final response = await _dioClient.post<dynamic>(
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
    } catch (e) {
      final msg = NetworkErrorMapper.toUserMessage(e);
      return {
        'success': false,
        'message': msg,
        'isDuplicate': msg.contains('مسبقاً'),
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
      final response = await _dioClient.get<dynamic>(
        '/feedback/reports/status',
        queryParameters: {'targetType': targetType, 'targetId': targetId},
        options: Options(
          headers: token != null ? {'Authorization': 'Bearer $token'} : null,
        ),
      );
      final data = response.data['data'] as Map<String, dynamic>? ?? {};
      return data['hasReported'] == true || data['alreadyReported'] == true;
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
      final response = await _dioClient.post<dynamic>(
        '/feedback/reviews',
        data: {
          'storeId': storeId,
          'rating': rating,
          if (comment != null && comment.trim().isNotEmpty)
            'comment': comment.trim(),
          if (tags != null && tags.isNotEmpty) 'tags': tags,
        },
        options: Options(
          headers: token != null ? {'Authorization': 'Bearer $token'} : null,
        ),
      );
      return response.data as Map<String, dynamic>;
    } catch (e) {
      return {'success': false, 'message': NetworkErrorMapper.toUserMessage(e)};
    }
  }
}
