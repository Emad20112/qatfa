import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

/// شريط التنقل السفلي العائم المقوس (Floating Rounded Bottom Navigation Bar)
/// يطابق تمامًا شريط التنقل في الصورة المعتمدة:
/// pill أبيض مقوس مرتفع عن أسفل الشاشة بظل ناعم، وزر دائري برتقالي
/// مدمج في منتصفه مع تسمية "اعرض قطفتك" وأيقونة إضافة.
class QatfaBottomNavBar extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;
  final VoidCallback onPostDropTap;

  /// ارتفاع الشريط العائم نفسه (بدون هامش الارتفاع السفلي)
  static const double barHeight = 68;

  /// المسافة بين الشريط وأسفل الشاشة الآمن (شريط مرتفع قليلًا)
  static const double floatingGap = 10;

  const QatfaBottomNavBar({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.onPostDropTap,
  });

  /// المساحة الكلية التي يشغلها الشريط العائم + هامشه،
  /// تُستخدم لحجز مساحة سفلية في محتوى الشاشات حتى لا يُغطى آخر عنصر.
  static double totalExtent(BuildContext context) {
    final safeBottom = MediaQuery.paddingOf(context).bottom;
    return barHeight + floatingGap + (safeBottom > 0 ? safeBottom : 8);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    const radius = barHeight / 2;

    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppSpacing.s16,
        AppSpacing.s8,
        AppSpacing.s16,
        floatingGap + MediaQuery.paddingOf(context).bottom,
      ),
      child: SizedBox(
        height: barHeight,
        child: Stack(
          clipBehavior: Clip.none,
          alignment: Alignment.center,
          children: [
            // جسم الشريط الأبيض المقوس (Pill)
            Container(
              height: barHeight,
              decoration: BoxDecoration(
                color: colors.surface,
                borderRadius: BorderRadius.circular(radius),
                border: Border.all(
                  color: isDark
                      ? colors.border
                      : colors.border.withValues(alpha: 0.55),
                ),
                boxShadow: [
                  BoxShadow(
                    color: isDark
                        ? const Color(0x66000000)
                        : const Color(0x1F0F172A),
                    offset: const Offset(0, 10),
                    blurRadius: 24,
                    spreadRadius: -6,
                  ),
                ],
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(radius),
                child: Row(
                  children: [
                    Expanded(
                      child: _buildNavItem(
                        index: 0,
                        label: 'الرئيسية',
                        icon: Icons.home_outlined,
                        activeIcon: Icons.home_rounded,
                        colors: colors,
                      ),
                    ),
                    Expanded(
                      child: _buildNavItem(
                        index: 1,
                        label: 'الأسواق',
                        icon: Icons.storefront_outlined,
                        activeIcon: Icons.storefront_rounded,
                        colors: colors,
                      ),
                    ),
                    // فراغ الزر المركزي العائم
                    const SizedBox(width: 78),
                    Expanded(
                      child: _buildNavItem(
                        index: 2,
                        label: 'حجوزاتي',
                        icon: Icons.assignment_outlined,
                        activeIcon: Icons.assignment_rounded,
                        colors: colors,
                      ),
                    ),
                    Expanded(
                      child: _buildNavItem(
                        index: 3,
                        label: 'حسابي',
                        icon: Icons.person_outline_rounded,
                        activeIcon: Icons.person_rounded,
                        colors: colors,
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // الزر المركزي العائم: اعرض قطفتك
            Positioned(
              top: -10,
              child: _CenterPostButton(
                onTap: onPostDropTap,
                colors: colors,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildNavItem({
    required int index,
    required String label,
    required IconData icon,
    required IconData activeIcon,
    required QatfaColors colors,
  }) {
    final isActive = currentIndex == index;
    final color = isActive ? colors.primary : colors.textMuted;

    return InkWell(
      onTap: () => onTap(index),
      // منطقة لمس مريحة (>= 48dp)
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(isActive ? activeIcon : icon, color: color, size: 24),
          const SizedBox(height: 3),
          Text(
            label,
            maxLines: 1,
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontFamilyFallback: AppTypography.fontFallbacks,
              fontSize: 11.5,
              fontWeight: isActive ? FontWeight.w700 : FontWeight.w600,
              color: color,
            ),
          ),
          const SizedBox(height: 3),
          // مؤشر التبويب النشط كخط أخضر صغير أسفل التسمية
          AnimatedContainer(
            duration: const Duration(milliseconds: 200),
            curve: Curves.easeOut,
            width: isActive ? 22 : 0,
            height: 3,
            decoration: BoxDecoration(
              color: colors.primary,
              borderRadius: BorderRadius.circular(3),
            ),
          ),
        ],
      ),
    );
  }
}

/// الزر الدائري البرتقالي العائم في منتصف شريط التنقل
class _CenterPostButton extends StatelessWidget {
  final VoidCallback onTap;
  final QatfaColors colors;

  const _CenterPostButton({required this.onTap, required this.colors});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: 'اعرض قطفتك',
      child: GestureDetector(
        onTap: onTap,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 62,
              height: 62,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LinearGradient(
                  colors: [colors.agate, const Color(0xFFFF7A00)],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
                border: Border.all(color: colors.surface, width: 4),
                boxShadow: [
                  BoxShadow(
                    color: colors.agate.withValues(alpha: 0.38),
                    offset: const Offset(0, 8),
                    blurRadius: 18,
                    spreadRadius: -2,
                  ),
                ],
              ),
              child: const Icon(
                Icons.add_rounded,
                color: Colors.white,
                size: 34,
              ),
            ),
            const SizedBox(height: 2),
            Container(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.s8,
                vertical: 2,
              ),
              decoration: BoxDecoration(
                color: colors.agate,
                borderRadius: AppSpacing.radiusFull,
              ),
              child: Text(
                'اعرض قطفتك',
                style: TextStyle(
                  fontFamily: AppTypography.fontFamily,
                  fontFamilyFallback: AppTypography.fontFallbacks,
                  fontSize: 9.5,
                  fontWeight: FontWeight.w700,
                  color: Colors.white,
                  height: 1.4,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
