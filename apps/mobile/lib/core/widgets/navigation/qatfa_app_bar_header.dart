import 'package:flutter/material.dart';

import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

/// الترويسة العلوية التراثية المتدرجة بالأخضر القاتمي (Heritage App Bar Header)
/// تطابق الشريط العلوي في الصورة المعتمدة:
/// خلفية أفق مدينة صنعاء التراثية، شعار قطفة الكبير في المنتصف،
/// جرس الإشعارات باليمين مع عداد، ومحدد السوق/المدينة باليسار.
class QatfaAppBarHeader extends StatelessWidget {
  final String locationText;
  final int notificationCount;
  final VoidCallback? onLocationTap;
  final VoidCallback? onNotificationTap;
  final Widget? bottom;
  final double bottomHeight;

  /// ارتفاع الشعار في المنتصف (أكبر وأوضح كما في الصورة)
  final double logoHeight;

  const QatfaAppBarHeader({
    super.key,
    this.locationText = 'صنعاء',
    this.notificationCount = 3,
    this.onLocationTap,
    this.onNotificationTap,
    this.bottom,
    this.bottomHeight = 0,
    this.logoHeight = 62,
  });

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF1B5E20), Color(0xFF2C6D31)],
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
        ),
      ),
      child: Stack(
        children: [
          // أفق المدينة التراثية في الخلفية
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: IgnorePointer(
              child: Opacity(
                opacity: 0.16,
                child: Image.asset(
                  'assets/images/city_skyline.png',
                  height: 96,
                  width: double.infinity,
                  fit: BoxFit.cover,
                  alignment: Alignment.bottomCenter,
                  errorBuilder: (context, error, stackTrace) =>
                      const SizedBox.shrink(),
                ),
              ),
            ),
          ),
          SafeArea(
            bottom: false,
            child: Padding(
              padding: AppSpacing.ph16,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const SizedBox(height: AppSpacing.s2),
                  // تخطيط مستقر: الشعار في المنتصف دائماً، والعناصر الجانبية فوقه
                  SizedBox(
                    height: logoHeight + 6,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        // الوسط: شعار قطفة الكبير
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 92),
                          child: Image.asset(
                            'assets/images/qatfa_logo.png',
                            height: logoHeight,
                            fit: BoxFit.contain,
                            errorBuilder: (context, error, stackTrace) =>
                                _buildFallbackLogo(),
                          ),
                        ),
                        // اليمين: جرس الإشعارات
                        Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: _buildNotificationIcon(),
                        ),
                        // اليسار: محدد المدينة
                        Align(
                          alignment: AlignmentDirectional.centerEnd,
                          child: _buildLocationChip(),
                        ),
                      ],
                    ),
                  ),
                  if (bottom != null) ...[
                    const SizedBox(height: AppSpacing.s8),
                    bottom!,
                  ],
                  const SizedBox(height: AppSpacing.s8),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// شعار بديل متجهي عند غياب أصل الصورة
  Widget _buildFallbackLogo() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.eco_rounded,
              color: Color(0xFF4ADE80),
              size: 30,
            ),
            const SizedBox(width: AppSpacing.s4),
            Text(
              'قطفة',
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontFamilyFallback: AppTypography.fontFallbacks,
                fontSize: 26,
                fontWeight: FontWeight.w900,
                color: Colors.white,
                height: 1.15,
              ),
            ),
          ],
        ),
        Text(
          '— QATFA —',
          style: TextStyle(
            fontFamily: AppTypography.fontFamily,
            fontFamilyFallback: AppTypography.fontFallbacks,
            fontSize: 9,
            letterSpacing: 2,
            fontWeight: FontWeight.bold,
            color: Colors.white.withValues(alpha: 0.92),
          ),
        ),
      ],
    );
  }

  Widget _buildNotificationIcon() {
    return Semantics(
      button: true,
      label: 'الإشعارات',
      child: InkWell(
        onTap: onNotificationTap,
        customBorder: const CircleBorder(),
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.10),
                shape: BoxShape.circle,
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.22),
                ),
              ),
              child: const Icon(
                Icons.notifications_none_rounded,
                color: Colors.white,
                size: 23,
              ),
            ),
            if (notificationCount > 0)
              Positioned(
                top: -2,
                left: -2,
                child: Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF97316),
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: const Color(0xFF1B5E20),
                      width: 2,
                    ),
                  ),
                  constraints: const BoxConstraints(
                    minWidth: 20,
                    minHeight: 20,
                  ),
                  child: Center(
                    child: Text(
                      notificationCount > 9 ? '9+' : '$notificationCount',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 9.5,
                        fontWeight: FontWeight.w800,
                        height: 1,
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildLocationChip() {
    return Semantics(
      button: true,
      label: 'تغيير الموقع الحالي $locationText',
      child: InkWell(
        onTap: onLocationTap,
        borderRadius: AppSpacing.radiusFull,
        child: Container(
          height: 38,
          padding: const EdgeInsetsDirectional.only(
            start: AppSpacing.s4,
            end: AppSpacing.s8,
          ),
          decoration: BoxDecoration(
            color: const Color(0x331B5E20),
            borderRadius: AppSpacing.radiusFull,
            border: Border.all(
              color: Colors.white.withValues(alpha: 0.55),
              width: 1.2,
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 22,
                height: 22,
                decoration: const BoxDecoration(
                  color: Color(0xFF22C55E),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.location_on_rounded,
                  size: 14,
                  color: Colors.white,
                ),
              ),
              const SizedBox(width: AppSpacing.s4),
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 62),
                child: Text(
                  locationText,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontFamilyFallback: AppTypography.fontFallbacks,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
              ),
              const Icon(
                Icons.keyboard_arrow_down_rounded,
                size: 16,
                color: Colors.white,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
