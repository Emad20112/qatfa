import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../constants/offer_constants.dart';

/// حالة الخطأ الموحدة لأي سطح عروض (شبكة/رفض/انتهاء صلاحية).
///
/// تعرض سبباً قابلاً للفهم وإجراءً واحداً واضحاً بدل رسالة فارغة.
class OfferErrorState extends StatelessWidget {
  final String message;
  final String actionLabel;
  final VoidCallback onRetry;
  final IconData icon;

  const OfferErrorState({
    super.key,
    required this.message,
    required this.onRetry,
    this.actionLabel = OfferConstants.retry,
    this.icon = Icons.cloud_off_rounded,
  });

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Center(
      child: Padding(
        padding: AppSpacing.p24,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 52, color: colors.textMuted),
            const SizedBox(height: AppSpacing.s12),
            Text(
              message,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: colors.textSecondary),
            ),
            const SizedBox(height: AppSpacing.s16),
            OutlinedButton(onPressed: onRetry, child: Text(actionLabel)),
          ],
        ),
      ),
    );
  }
}

/// حالة الفراغ القابلة للسحب لإعادة التحميل.
class OfferEmptyState extends StatelessWidget {
  final String title;
  final String hint;
  final IconData icon;
  final Future<void> Function() onRefresh;

  const OfferEmptyState({
    super.key,
    required this.title,
    required this.hint,
    required this.onRefresh,
    this.icon = Icons.local_offer_outlined,
  });

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return RefreshIndicator(
      onRefresh: onRefresh,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          const SizedBox(height: 120),
          Icon(icon, size: 52, color: colors.textMuted),
          const SizedBox(height: AppSpacing.s12),
          Center(
            child: Text(
              title,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w700,
                color: colors.textSecondary,
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.s6),
          Center(
            child: Text(
              hint,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: colors.textMuted),
            ),
          ),
        ],
      ),
    );
  }
}

/// صندوق تنبيه معلوماتي ثابت (قاعدة العرض لا يظهر قبل الاعتماد).
class OfferNoticeBox extends StatelessWidget {
  final String message;
  final bool warning;

  const OfferNoticeBox({
    super.key,
    required this.message,
    this.warning = false,
  });

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final tone = warning ? colors.statusPending : colors.primary;
    return Container(
      width: double.infinity,
      padding: AppSpacing.p12,
      decoration: BoxDecoration(
        color: warning
            ? colors.statusPending.withValues(alpha: 0.10)
            : colors.surface,
        borderRadius: AppSpacing.radius12,
        border: warning ? null : Border.all(color: colors.border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.info_outline_rounded, size: 16, color: tone),
          const SizedBox(width: AppSpacing.s8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(fontSize: 11.5, color: colors.textSecondary),
            ),
          ),
        ],
      ),
    );
  }
}
