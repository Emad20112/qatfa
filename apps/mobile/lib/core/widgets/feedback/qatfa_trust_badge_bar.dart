import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

/// شريط ركائز الثقة الثلاثي (Trust Badges Bar)
/// يطابق تماماً فيجما (Node 2:3):
/// 1) مقاوتة موثوقون ميدانياً (أيقونة التوثيق الخضراء)
/// 2) قطاف اليوم فقط (أيقونة السهم الدائري للتجدد)
/// 3) صور حقيقية 100% (أيقونة الكاميرا)
class QatfaTrustBadgeBar extends StatelessWidget {
  const QatfaTrustBadgeBar({super.key});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.s10,
        vertical: 9,
      ),
      decoration: BoxDecoration(
        color: isDark ? colors.surface : const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isDark ? colors.border : const Color(0xFFE2E8F0),
        ),
      ),
      child: Row(
        children: [
          // 1) مقاوتة موثوقون ميدانياً
          Expanded(
            child: _buildBadgeItem(
              icon: Icons.verified_user_rounded,
              label: 'مقاوتة موثوقون ميدانياً',
              isDark: isDark,
            ),
          ),
          _buildDivider(isDark),

          // 2) قطاف اليوم فقط
          Expanded(
            child: _buildBadgeItem(
              icon: Icons.history_toggle_off_rounded,
              label: 'قطاف اليوم فقط',
              isDark: isDark,
            ),
          ),
          _buildDivider(isDark),

          // 3) صور حقيقية 100%
          Expanded(
            child: _buildBadgeItem(
              icon: Icons.camera_alt_rounded,
              label: 'صور حقيقية 100%',
              isDark: isDark,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDivider(bool isDark) {
    return Container(
      width: 1,
      height: 20,
      color: isDark ? const Color(0xFF334155) : const Color(0xFFCBD5E1),
      margin: const EdgeInsets.symmetric(horizontal: 4),
    );
  }

  Widget _buildBadgeItem({
    required IconData icon,
    required String label,
    required bool isDark,
  }) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 15, color: const Color(0xFF009944)),
        const SizedBox(width: 4),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontFamilyFallback: AppTypography.fontFallbacks,
              fontSize: 10,
              fontWeight: FontWeight.w700,
              color: isDark ? Colors.white70 : const Color(0xFF334155),
            ),
          ),
        ),
      ],
    );
  }
}
