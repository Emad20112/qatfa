import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../error/network_error_mapper.dart';
import '../models/app_network_error.dart';

/// حالة تحميل موحدة
class QatfaLoadingView extends StatelessWidget {
  final String? message;

  const QatfaLoadingView({super.key, this.message});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Center(
      child: Padding(
        padding: AppSpacing.p24,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircularProgressIndicator(color: colors.primary),
            if (message != null && message!.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.s12),
              Text(
                message!,
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 13, color: colors.textSecondary),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// حالة فراغ موحدة قابلة لإعادة التحديث
class QatfaEmptyView extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;

  const QatfaEmptyView({
    super.key,
    required this.title,
    required this.subtitle,
    this.icon = Icons.inbox_outlined,
    this.actionLabel,
    this.onAction,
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
            Icon(icon, size: 54, color: colors.textMuted),
            const SizedBox(height: AppSpacing.s12),
            Text(
              title,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: colors.textPrimary,
              ),
            ),
            const SizedBox(height: AppSpacing.s6),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: colors.textSecondary),
            ),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: AppSpacing.s16),
              OutlinedButton.icon(
                onPressed: onAction,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: Text(actionLabel!),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// حالة خطأ موحدة تميز بين انقطاع الإنترنت ومشكلة الخادم وخطأ البيانات.
class QatfaErrorView extends StatelessWidget {
  final String message;
  final NetworkErrorCategory? category;
  final VoidCallback? onRetry;
  final String retryLabel;

  const QatfaErrorView({
    super.key,
    required this.message,
    this.category,
    this.onRetry,
    this.retryLabel = 'إعادة المحاولة',
  });

  factory QatfaErrorView.fromError(
    Object error, {
    Key? key,
    VoidCallback? onRetry,
    NetworkOperationContext context = NetworkOperationContext.general,
  }) {
    final mapped = NetworkErrorMapper.map(error, context: context);
    return QatfaErrorView(
      key: key,
      message: mapped.userMessage,
      category: mapped.category,
      onRetry: onRetry,
    );
  }

  IconData _resolveIcon() {
    switch (category) {
      case NetworkErrorCategory.network:
        return Icons.wifi_off_rounded;
      case NetworkErrorCategory.timeout:
        return Icons.hourglass_empty_rounded;
      case NetworkErrorCategory.server:
        return Icons.cloud_off_rounded;
      case NetworkErrorCategory.authentication:
        return Icons.lock_outline_rounded;
      case NetworkErrorCategory.notFound:
        return Icons.search_off_rounded;
      default:
        return Icons.error_outline_rounded;
    }
  }

  String _resolveTitle() {
    switch (category) {
      case NetworkErrorCategory.network:
        return 'لا يوجد اتصال بالإنترنت';
      case NetworkErrorCategory.timeout:
        return 'تأخرت استجابة الخادم';
      case NetworkErrorCategory.server:
        return 'الخدمة غير متاحة مؤقتاً';
      case NetworkErrorCategory.authentication:
        return 'يلزم تسجيل الدخول';
      case NetworkErrorCategory.notFound:
        return 'غير متاح';
      default:
        return 'تعذر إتمام العملية';
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Center(
      child: Padding(
        padding: AppSpacing.p24,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(_resolveIcon(), size: 54, color: colors.textMuted),
            const SizedBox(height: AppSpacing.s12),
            Text(
              _resolveTitle(),
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: colors.textPrimary,
              ),
            ),
            const SizedBox(height: AppSpacing.s6),
            Text(
              message,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 13, color: colors.textSecondary),
            ),
            if (onRetry != null) ...[
              const SizedBox(height: AppSpacing.s16),
              FilledButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: Text(retryLabel),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// حالة عدم الاتصال عند عدم وجود بيانات مخزنة مسبقاً
class QatfaOfflineView extends StatelessWidget {
  final VoidCallback? onRetry;
  final String message;

  const QatfaOfflineView({
    super.key,
    this.onRetry,
    this.message = 'تحقق من اتصالك بالإنترنت وحاول مجدداً',
  });

  @override
  Widget build(BuildContext context) {
    return QatfaErrorView(
      message: message,
      category: NetworkErrorCategory.network,
      onRetry: onRetry,
    );
  }
}

/// شريط خطأ مضمّن يظهر أعلى البيانات المحفوظة عند فشل التحديث دون مسحها.
class QatfaInlineErrorBanner extends StatelessWidget {
  final String message;
  final VoidCallback? onRetry;

  const QatfaInlineErrorBanner({
    super.key,
    required this.message,
    this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final colors = context.colors;
    return Container(
      margin: const EdgeInsets.symmetric(
        horizontal: AppSpacing.s16,
        vertical: AppSpacing.s8,
      ),
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.s12,
        vertical: AppSpacing.s8,
      ),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF2B2310) : AppColors.statusWarningLight,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: AppColors.statusWarning.withValues(alpha: 0.35),
        ),
      ),
      child: Row(
        children: [
          const Icon(
            Icons.info_outline_rounded,
            color: AppColors.statusWarning,
            size: 18,
          ),
          const SizedBox(width: AppSpacing.s8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(fontSize: 12, color: colors.textPrimary),
            ),
          ),
          if (onRetry != null)
            TextButton(
              onPressed: onRetry,
              style: TextButton.styleFrom(
                minimumSize: const Size(44, 32),
                padding: const EdgeInsets.symmetric(horizontal: 8),
              ),
              child: const Text(
                'تحديث',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
              ),
            ),
        ],
      ),
    );
  }
}
