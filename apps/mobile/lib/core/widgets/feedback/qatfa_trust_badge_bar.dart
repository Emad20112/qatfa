import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

/// شريط ركائز الثقة الثلاثي (Trust Badges Bar)
/// يطابق الشريط الموجود أسفل البانر في الصورة 4 والصورة 5
class QatfaTrustBadgeBar extends StatelessWidget {
  const QatfaTrustBadgeBar({super.key});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.s8,
        vertical: AppSpacing.s10,
      ),
      decoration: BoxDecoration(
        color: isDark ? colors.surface : const Color(0xFFF2F8F2),
        borderRadius: AppSpacing.radius16,
        border: Border.all(
          color: isDark ? colors.border : const Color(0xFFDCEBDA),
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: _buildItem(
              icon: Icons.verified_user_rounded,
              label: 'موثقون',
              colors: colors,
            ),
          ),
          _divider(colors),
          Expanded(
            child: _buildItem(
              icon: Icons.access_time_filled_rounded,
              label: 'قطفات اليوم',
              colors: colors,
            ),
          ),
          _divider(colors),
          Expanded(
            child: _buildItem(
              icon: Icons.camera_alt_rounded,
              label: 'صور حقيقية',
              colors: colors,
            ),
          ),
        ],
      ),
    );
  }

  Widget _divider(QatfaColors colors) {
    return Container(
      width: 1,
      height: 22,
      color: colors.border,
      margin: const EdgeInsets.symmetric(horizontal: AppSpacing.s4),
    );
  }

  Widget _buildItem({
    required IconData icon,
    required String label,
    required QatfaColors colors,
  }) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Container(
          width: 22,
          height: 22,
          decoration: BoxDecoration(
            color: colors.primary,
            borderRadius: AppSpacing.radius8,
          ),
          child: Icon(icon, size: 13, color: Colors.white),
        ),
        const SizedBox(width: AppSpacing.s4),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textScaler: TextScaler.noScaling,
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontFamilyFallback: AppTypography.fontFallbacks,
              fontSize: 9.5,
              fontWeight: FontWeight.w800,
              color: colors.textPrimary,
            ),
          ),
        ),
      ],
    );
  }
}
