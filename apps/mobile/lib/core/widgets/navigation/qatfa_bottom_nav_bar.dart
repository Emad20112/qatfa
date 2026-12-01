import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_typography.dart';

/// شريط التنقل السفلي المعتمد في فيجما (Qatfa Bottom Navigation Bar)
/// يطابق تماماً فيجما (Node 2:3):
/// شريط أبيض بحواف علوية مقوسة وظل ناعم، زر إضافة برتقالي مرتفع في المنتصف ("اعرض قطفتك")،
/// و4 تبويبات (الرئيسية، الأسواق، حجوزاتي، حسابي).
class QatfaBottomNavBar extends StatelessWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;
  final VoidCallback onPostDropTap;
  final String? thirdTabLabel;
  final IconData? thirdTabIcon;
  final IconData? thirdTabActiveIcon;

  static const double barHeight = 64;

  const QatfaBottomNavBar({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.onPostDropTap,
    this.thirdTabLabel,
    this.thirdTabIcon,
    this.thirdTabActiveIcon,
  });

  static double totalExtent(BuildContext context) {
    final safeBottom = MediaQuery.paddingOf(context).bottom;
    return barHeight + (safeBottom > 0 ? safeBottom : 12);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(22)),
        border: Border(
          top: BorderSide(
            color: isDark ? colors.border : const Color(0xFFE2E8F0),
            width: 1,
          ),
        ),
        boxShadow: [
          BoxShadow(
            color: isDark ? const Color(0x66000000) : const Color(0x0F0F172A),
            offset: const Offset(0, -4),
            blurRadius: 18,
            spreadRadius: 0,
          ),
        ],
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: barHeight,
          child: Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.center,
            children: [
              // صف عناصر التنقل الأربعة
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Row(
                  children: [
                    // 1) الرئيسية
                    Expanded(
                      child: _buildNavItem(
                        index: 0,
                        label: 'الرئيسية',
                        icon: Icons.home_outlined,
                        activeIcon: Icons.home_rounded,
                        colors: colors,
                      ),
                    ),

                    // 2) الأسواق
                    Expanded(
                      child: _buildNavItem(
                        index: 1,
                        label: 'الأسواق',
                        icon: Icons.storefront_outlined,
                        activeIcon: Icons.storefront_rounded,
                        colors: colors,
                      ),
                    ),

                    // فراغ مخصص للزر المركزي العائم
                    const SizedBox(width: 76),

                    // 3) حجوزاتي أو تفاعلات البائع
                    Expanded(
                      child: _buildNavItem(
                        index: 2,
                        label: thirdTabLabel ?? 'حجوزاتي',
                        icon: thirdTabIcon ?? Icons.shopping_bag_outlined,
                        activeIcon:
                            thirdTabActiveIcon ?? Icons.shopping_bag_rounded,
                        colors: colors,
                      ),
                    ),

                    // 4) حسابي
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

              // الزر المركزي العائم البرتقالي: "اعرض قطفتك"
              Positioned(
                top: -18,
                child: _CenterPostButton(onTap: onPostDropTap, colors: colors),
              ),
            ],
          ),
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
    final activeColor = const Color(0xFF0B4D36);
    final inactiveColor = const Color(0xFF64748B);
    final color = isActive ? activeColor : inactiveColor;

    return Semantics(
      button: true,
      selected: isActive,
      label: label,
      child: InkWell(
        onTap: () => onTap(index),
        borderRadius: BorderRadius.circular(12),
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
                fontSize: 11,
                fontWeight: isActive ? FontWeight.w800 : FontWeight.w600,
                color: color,
              ),
            ),
            const SizedBox(height: 2),
            // خط التبويب النشط الصغير أسفل الرئيسية
            AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              curve: Curves.easeOut,
              width: isActive ? 18 : 0,
              height: 2.5,
              decoration: BoxDecoration(
                color: activeColor,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// الزر الدائري البرتقالي المرتفع في منتصف شريط التنقل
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
              width: 58,
              height: 58,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: const LinearGradient(
                  colors: [Color(0xFFEA580C), Color(0xFFF97316)],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
                border: Border.all(color: colors.surface, width: 3.5),
                boxShadow: [
                  BoxShadow(
                    color: const Color(0xFFEA580C).withValues(alpha: 0.38),
                    offset: const Offset(0, 6),
                    blurRadius: 14,
                    spreadRadius: -1,
                  ),
                ],
              ),
              child: const Icon(
                Icons.add_rounded,
                color: Colors.white,
                size: 32,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              'اعرض قطفتك',
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontFamilyFallback: AppTypography.fontFallbacks,
                fontSize: 10,
                fontWeight: FontWeight.w800,
                color: const Color(0xFFEA580C),
                height: 1.2,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
