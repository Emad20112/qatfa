import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../error/network_error_mapper.dart';
import '../models/app_network_error.dart';

/// نظام موحد لعرض رسائل النجاح والأخطاء والتنبيهات في واجهة قطفة.
///
/// يمنع تكدس الرسائل عبر إخفاء التنبيه السابق قبل عرض الجديد، ويضمن خلو
/// رسائل الأخطاء من أي تفاصيل تقنية.
class QatfaFeedbackToast {
  QatfaFeedbackToast._();

  static void showError(
    BuildContext context,
    Object error, {
    NetworkOperationContext operationContext = NetworkOperationContext.general,
  }) {
    final msg = error is String
        ? error
        : NetworkErrorMapper.toUserMessage(error, context: operationContext);
    _show(
      context,
      message: msg,
      backgroundColor: AppColors.statusDanger,
      icon: Icons.error_outline_rounded,
    );
  }

  static void showSuccess(BuildContext context, String message) {
    _show(
      context,
      message: message,
      backgroundColor: AppColors.statusSuccess,
      icon: Icons.check_circle_outline_rounded,
    );
  }

  static void showInfo(BuildContext context, String message) {
    _show(
      context,
      message: message,
      backgroundColor: AppColors.statusInfo,
      icon: Icons.info_outline_rounded,
    );
  }

  static void _show(
    BuildContext context, {
    required String message,
    required Color backgroundColor,
    required IconData icon,
  }) {
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (messenger == null) return;

    messenger
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          behavior: SnackBarBehavior.floating,
          backgroundColor: backgroundColor,
          duration: const Duration(seconds: 3),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          content: Row(
            children: [
              Icon(icon, color: Colors.white, size: 18),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  message,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            ],
          ),
        ),
      );
  }
}
