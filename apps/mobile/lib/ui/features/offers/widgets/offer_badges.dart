import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../constants/offer_constants.dart';

/// شارة نوع العرض (VIP / عادي).
///
/// النوع يُفهم من النص والأيقونة معاً، لا من اللون وحده (قاعدة الوصول).
class OfferTypeBadge extends StatelessWidget {
  final bool isVip;
  final bool compact;

  const OfferTypeBadge({super.key, required this.isVip, this.compact = false});

  @override
  Widget build(BuildContext context) {
    final label = isVip
        ? OfferConstants.offerLabel
        : OfferConstants.standardLabel;
    return Semantics(
      label: label,
      excludeSemantics: true,
      child: Container(
        padding: EdgeInsets.symmetric(
          horizontal: compact ? 8 : 10,
          vertical: compact ? 3 : 4,
        ),
        decoration: BoxDecoration(
          gradient: isVip
              ? const LinearGradient(
                  colors: [Color(0xFFD97706), Color(0xFFF59E0B)],
                )
              : null,
          color: isVip ? null : context.colors.surfaceElevated,
          borderRadius: AppSpacing.radiusFull,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              isVip ? Icons.workspace_premium_rounded : Icons.sell_outlined,
              size: compact ? 12 : 14,
              color: isVip ? Colors.white : context.colors.textSecondary,
            ),
            const SizedBox(width: AppSpacing.s4),
            Text(
              label,
              style: TextStyle(
                fontSize: compact ? 10 : 11,
                fontWeight: FontWeight.w800,
                color: isVip ? Colors.white : context.colors.textSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// شارة حالة الطلب (قيد المراجعة/معتمد/مرفوض/ملغي/منتهي).
class OfferStatusBadge extends StatelessWidget {
  final String status;
  final bool compact;

  const OfferStatusBadge({
    super.key,
    required this.status,
    this.compact = false,
  });

  OfferStatusStyle _style(QatfaColors colors) {
    switch (status) {
      case OfferConstants.statusApproved:
        return OfferStatusStyle(
          background: colors.statusConfirmed.withValues(alpha: 0.14),
          foreground: colors.statusConfirmed,
          label: 'معتمد',
        );
      case OfferConstants.statusRejected:
        return OfferStatusStyle(
          background: colors.statusSoldOut.withValues(alpha: 0.14),
          foreground: colors.statusSoldOut,
          label: 'مرفوض',
        );
      case OfferConstants.statusExpired:
        return OfferStatusStyle(
          background: colors.surfaceElevated,
          foreground: colors.textSecondary,
          label: 'منتهي',
        );
      case OfferConstants.statusCancelled:
        return OfferStatusStyle(
          background: colors.surfaceElevated,
          foreground: colors.textSecondary,
          label: 'ملغي',
        );
      default:
        return OfferStatusStyle(
          background: colors.statusPending.withValues(alpha: 0.16),
          foreground: colors.statusPending,
          label: 'قيد المراجعة',
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final style = _style(context.colors);
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : 10,
        vertical: compact ? 3 : 4,
      ),
      decoration: BoxDecoration(
        color: style.background,
        borderRadius: AppSpacing.radiusFull,
      ),
      child: Text(
        style.label,
        style: TextStyle(
          fontSize: compact ? 10.5 : 11,
          fontWeight: FontWeight.w800,
          color: style.foreground,
        ),
      ),
    );
  }
}

/// طابع زمني للعرض. القيمة محسوبة من ساعة الخادم عند الجلب، والعرض
/// للاسترشاد فقط؛ الإخفاء الفعلي يقرره الخادم.
class OfferCountdownChip extends StatelessWidget {
  final String label;
  final bool onDark;

  const OfferCountdownChip({
    super.key,
    required this.label,
    this.onDark = false,
  });

  @override
  Widget build(BuildContext context) {
    if (label.isEmpty) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: onDark
            ? Colors.black.withValues(alpha: 0.55)
            : context.colors.surfaceElevated,
        borderRadius: AppSpacing.radiusFull,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.timer_outlined,
            size: 12,
            color: onDark ? const Color(0xFFF59E0B) : context.colors.agate,
          ),
          const SizedBox(width: AppSpacing.s4),
          Text(
            label,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: onDark ? Colors.white : context.colors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}
