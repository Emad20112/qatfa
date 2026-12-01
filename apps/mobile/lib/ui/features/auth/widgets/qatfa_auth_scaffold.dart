import 'package:flutter/material.dart';

import '../../../../core/responsive/text_scaler_boundary.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';

/// الهيكل البصري الموحّد لشاشتي تسجيل الدخول وإنشاء الحساب وفق تصميم فيجما
class QatfaAuthScaffold extends StatelessWidget {
  final String title;
  final String subtitle;
  final Widget? headerOverlapWidget;
  final Widget cardContent;
  final Widget footer;
  final VoidCallback? onBack;

  const QatfaAuthScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    this.headerOverlapWidget,
    required this.cardContent,
    required this.footer,
    this.onBack,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final scaffoldBg = isDark
        ? AppColors.darkScaffold
        : const Color(0xFFF3F6F4);
    final cardBg = isDark ? AppColors.darkSurface : Colors.white;
    final cardBorder = isDark ? AppColors.darkBorder : const Color(0xFFE5ECE7);
    final hasOverlap = headerOverlapWidget != null;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: scaffoldBg,
        body: TextScalerBoundary(
          child: LayoutBuilder(
            builder: (context, constraints) {
              return Stack(
                children: [
                  // زخرفة الأوراق الخضراء وأفق المدينة الخفيف في أسفل الشاشة
                  Positioned(
                    left: 0,
                    right: 0,
                    bottom: 0,
                    height: 150,
                    child: IgnorePointer(
                      child: CustomPaint(
                        painter: _BottomAuthDecorPainter(isDark: isDark),
                      ),
                    ),
                  ),
                  SingleChildScrollView(
                    physics: const ClampingScrollPhysics(),
                    child: ConstrainedBox(
                      constraints: BoxConstraints(
                        minHeight: constraints.maxHeight,
                      ),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Column(
                            children: [
                              // 1. الهيدر الأخضر التراثي مع الشعار والعنوان ومحدد النوع المتداخل
                              Stack(
                                clipBehavior: Clip.none,
                                alignment: Alignment.bottomCenter,
                                children: [
                                  _AuthHeroHeader(
                                    title: title,
                                    subtitle: subtitle,
                                    extraBottomSpace: hasOverlap ? 38.0 : 24.0,
                                    onBack: onBack,
                                  ),
                                  if (hasOverlap)
                                    Positioned(
                                      bottom: -24,
                                      left: 24,
                                      right: 24,
                                      child: Center(
                                        child: ConstrainedBox(
                                          constraints: const BoxConstraints(
                                            maxWidth: 380,
                                          ),
                                          child: headerOverlapWidget!,
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                              SizedBox(height: hasOverlap ? 42.0 : 24.0),

                              // 2. بطاقة النموذج البيضاء
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: AppSpacing.s20,
                                ),
                                child: Center(
                                  child: ConstrainedBox(
                                    constraints: const BoxConstraints(
                                      maxWidth: 440,
                                    ),
                                    child: Container(
                                      width: double.infinity,
                                      padding: const EdgeInsets.fromLTRB(
                                        AppSpacing.s20,
                                        AppSpacing.s20,
                                        AppSpacing.s20,
                                        AppSpacing.s20,
                                      ),
                                      decoration: BoxDecoration(
                                        color: cardBg,
                                        borderRadius: BorderRadius.circular(20),
                                        border: Border.all(
                                          color: cardBorder,
                                          width: 1,
                                        ),
                                        boxShadow: [
                                          BoxShadow(
                                            color: isDark
                                                ? Colors.black.withValues(
                                                    alpha: 0.25,
                                                  )
                                                : const Color(0x0E0A3B1E),
                                            blurRadius: 22,
                                            offset: const Offset(0, 8),
                                          ),
                                        ],
                                      ),
                                      child: cardContent,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),

                          // 3. تذييل التنقل بين تسجيل الدخول وإنشاء الحساب
                          Padding(
                            padding: const EdgeInsets.fromLTRB(
                              AppSpacing.s24,
                              AppSpacing.s20,
                              AppSpacing.s24,
                              AppSpacing.s28,
                            ),
                            child: SafeArea(
                              top: false,
                              child: ConstrainedBox(
                                constraints: const BoxConstraints(
                                  maxWidth: 440,
                                ),
                                child: footer,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

/// الهيدر الأخضر العلوي المطابق لتصميم فيجما
class _AuthHeroHeader extends StatelessWidget {
  final String title;
  final String subtitle;
  final double extraBottomSpace;
  final VoidCallback? onBack;

  const _AuthHeroHeader({
    required this.title,
    required this.subtitle,
    required this.extraBottomSpace,
    this.onBack,
  });

  @override
  Widget build(BuildContext context) {
    final canPop = Navigator.of(context).canPop();

    return Container(
      width: double.infinity,
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF0A4A23), Color(0xFF0E5A2B), Color(0xFF146833)],
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
        ),
      ),
      child: Stack(
        children: [
          // أفق صنعاء التراثي الشفاف في خلفية الهيدر
          Positioned.fill(
            child: IgnorePointer(
              child: CustomPaint(painter: _HeaderSkylineAndLeavesPainter()),
            ),
          ),
          SafeArea(
            bottom: false,
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                AppSpacing.s20,
                AppSpacing.s10,
                AppSpacing.s20,
                extraBottomSpace,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  SizedBox(
                    height: 62,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        Image.asset(
                          'assets/images/qatfa_logo.png',
                          height: 58,
                          fit: BoxFit.contain,
                          errorBuilder: (context, error, stackTrace) =>
                              _buildFallbackLogo(),
                        ),
                        if (canPop || onBack != null)
                          Align(
                            alignment: AlignmentDirectional.centerStart,
                            child: Semantics(
                              button: true,
                              label: 'رجوع',
                              child: InkWell(
                                onTap:
                                    onBack ??
                                    () => Navigator.of(context).maybePop(),
                                borderRadius: BorderRadius.circular(999),
                                child: Container(
                                  width: 36,
                                  height: 36,
                                  decoration: BoxDecoration(
                                    color: Colors.white.withValues(alpha: 0.14),
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: Colors.white.withValues(
                                        alpha: 0.24,
                                      ),
                                    ),
                                  ),
                                  child: const Icon(
                                    Icons.arrow_back_ios_new_rounded,
                                    color: Colors.white,
                                    size: 16,
                                  ),
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.s12),
                  Text(
                    title,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontFamilyFallback: AppTypography.fontFallbacks,
                      fontSize: 21,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                      height: 1.3,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.s6),
                  Text(
                    subtitle,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontFamilyFallback: AppTypography.fontFallbacks,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w500,
                      color: Colors.white.withValues(alpha: 0.88),
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFallbackLogo() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.eco_rounded, color: Color(0xFF4ADE80), size: 28),
            const SizedBox(width: 4),
            Text(
              'قطفة',
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontFamilyFallback: AppTypography.fontFallbacks,
                fontSize: 26,
                fontWeight: FontWeight.w900,
                color: Colors.white,
                height: 1.1,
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
}

/// أداة تبديل نوع الحساب (مشتري / بائع) المتداخلة مع الهيدر لشاشة إنشاء الحساب
class QatfaAuthRoleToggle extends StatelessWidget {
  final bool isSeller;
  final ValueChanged<String> onRoleChanged;

  const QatfaAuthRoleToggle({
    super.key,
    required this.isSeller,
    required this.onRoleChanged,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final containerBg = isDark ? AppColors.darkSurfaceElevated : Colors.white;
    final borderCol = isDark ? AppColors.darkBorder : const Color(0xFFE3EAE5);

    return Container(
      height: 48,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: containerBg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: borderCol),
        boxShadow: [
          BoxShadow(
            color: isDark
                ? Colors.black.withValues(alpha: 0.25)
                : const Color(0x160A3B1E),
            blurRadius: 14,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        children: [
          Expanded(
            child: _RolePillItem(
              key: const Key('role_option_customer'),
              label: 'مشتري',
              icon: Icons.shopping_cart_outlined,
              isSelected: !isSeller,
              onTap: () => onRoleChanged('CUSTOMER'),
            ),
          ),
          const SizedBox(width: 4),
          Expanded(
            child: _RolePillItem(
              key: const Key('role_option_seller'),
              label: 'بائع',
              icon: Icons.storefront_outlined,
              isSelected: isSeller,
              onTap: () => onRoleChanged('SELLER'),
            ),
          ),
        ],
      ),
    );
  }
}

class _RolePillItem extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool isSelected;
  final VoidCallback onTap;

  const _RolePillItem({
    super.key,
    required this.label,
    required this.icon,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final activeBg = const Color(0xFF0D4E26);
    final inactiveText = isDark
        ? AppColors.darkTextSecondary
        : const Color(0xFF334155);

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOutCubic,
          height: double.infinity,
          decoration: BoxDecoration(
            color: isSelected ? activeBg : Colors.transparent,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 18,
                color: isSelected ? Colors.white : inactiveText,
              ),
              const SizedBox(width: 6),
              Text(
                label,
                style: TextStyle(
                  fontFamily: AppTypography.fontFamily,
                  fontFamilyFallback: AppTypography.fontFallbacks,
                  fontSize: 13.5,
                  fontWeight: isSelected ? FontWeight.w700 : FontWeight.w600,
                  color: isSelected ? Colors.white : inactiveText,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// حقل إدخال مطابق لتصميم فيجما (خلفية ناعمة وأيقونة يمين وزر إظهار كلمة المرور يسار)
class QatfaAuthTextField extends StatelessWidget {
  final TextEditingController controller;
  final String hintText;
  final IconData prefixIcon;
  final TextInputType keyboardType;
  final TextInputAction textInputAction;
  final bool obscureText;
  final Widget? suffixIcon;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final int? maxLength;

  const QatfaAuthTextField({
    super.key,
    required this.controller,
    required this.hintText,
    required this.prefixIcon,
    this.keyboardType = TextInputType.text,
    this.textInputAction = TextInputAction.next,
    this.obscureText = false,
    this.suffixIcon,
    this.onChanged,
    this.onSubmitted,
    this.maxLength,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final fillCol = isDark
        ? AppColors.darkSurfaceElevated
        : const Color(0xFFF3F6F4);
    final borderCol = isDark ? AppColors.darkBorder : const Color(0xFFE7ECE9);
    final textCol = isDark
        ? AppColors.darkTextPrimary
        : const Color(0xFF1E293B);
    final hintCol = isDark ? AppColors.darkTextMuted : const Color(0xFF7C8A83);
    final iconCol = isDark
        ? AppColors.darkTextSecondary
        : const Color(0xFF64748B);

    return TextField(
      controller: controller,
      keyboardType: keyboardType,
      textInputAction: textInputAction,
      obscureText: obscureText,
      maxLength: maxLength,
      onChanged: onChanged,
      onSubmitted: onSubmitted,
      style: TextStyle(
        fontFamily: AppTypography.fontFamily,
        fontFamilyFallback: AppTypography.fontFallbacks,
        fontSize: 14,
        fontWeight: FontWeight.w600,
        color: textCol,
      ),
      decoration: InputDecoration(
        counterText: '',
        hintText: hintText,
        hintStyle: TextStyle(
          fontFamily: AppTypography.fontFamily,
          fontFamilyFallback: AppTypography.fontFallbacks,
          fontSize: 13.5,
          fontWeight: FontWeight.w500,
          color: hintCol,
        ),
        filled: true,
        fillColor: fillCol,
        prefixIcon: Icon(prefixIcon, size: 19, color: iconCol),
        suffixIcon: suffixIcon,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 14,
        ),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: borderCol, width: 1),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide(color: borderCol, width: 1),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: Color(0xFF058A42), width: 1.5),
        ),
      ),
    );
  }
}

/// زر الإجراء الرئيسي في شاشات المصادقة بلون فيجما الزمردي
class QatfaAuthSubmitButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool isLoading;
  final VoidCallback onPressed;

  const QatfaAuthSubmitButton({
    super.key,
    required this.label,
    required this.icon,
    required this.onPressed,
    this.isLoading = false,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: 50,
      child: ElevatedButton(
        onPressed: isLoading ? null : onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: const Color(0xFF058A42),
          foregroundColor: Colors.white,
          disabledBackgroundColor: const Color(0xFF058A42)
              .withValues(alpha: 0.6),
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
        child: isLoading
            ? const SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(
                  strokeWidth: 2.2,
                  valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                ),
              )
            : Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(icon, size: 20, color: Colors.white),
                  const SizedBox(width: 8),
                  Text(
                    label,
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontFamilyFallback: AppTypography.fontFallbacks,
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

/// شريط التذييل مع خطين جانبيين ونص الانتقال بين تسجيل الدخول وإنشاء الحساب
class QatfaAuthFooterDivider extends StatelessWidget {
  final String promptText;
  final String actionText;
  final VoidCallback onActionTap;
  final Key? actionKey;

  const QatfaAuthFooterDivider({
    super.key,
    required this.promptText,
    required this.actionText,
    required this.onActionTap,
    this.actionKey,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final lineCol = isDark ? AppColors.darkBorder : const Color(0xFFD5DFD9);
    final promptCol = isDark
        ? AppColors.darkTextSecondary
        : const Color(0xFF526059);

    return Row(
      children: [
        Expanded(child: Container(height: 1, color: lineCol)),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                promptText,
                style: TextStyle(
                  fontFamily: AppTypography.fontFamily,
                  fontFamilyFallback: AppTypography.fontFallbacks,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w500,
                  color: promptCol,
                ),
              ),
              const SizedBox(width: 4),
              InkWell(
                key: actionKey,
                onTap: onActionTap,
                borderRadius: BorderRadius.circular(6),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 4,
                    vertical: 2,
                  ),
                  child: Text(
                    actionText,
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontFamilyFallback: AppTypography.fontFallbacks,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                      color: const Color(0xFF058A42),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        Expanded(child: Container(height: 1, color: lineCol)),
      ],
    );
  }
}

/// رسام زخرفة أفق المدينة التراثي والأوراق الخضراء في الهيدر
class _HeaderSkylineAndLeavesPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final skylinePaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.08)
      ..style = PaintingStyle.fill;

    // مبانٍ تراثية مبسطة على امتداد العرض العلوي
    final buildings = <Rect>[
      Rect.fromLTWH(
        size.width * 0.03,
        size.height * 0.16,
        26,
        size.height * 0.56,
      ),
      Rect.fromLTWH(
        size.width * 0.11,
        size.height * 0.24,
        34,
        size.height * 0.48,
      ),
      Rect.fromLTWH(
        size.width * 0.21,
        size.height * 0.12,
        28,
        size.height * 0.60,
      ),
      Rect.fromLTWH(
        size.width * 0.72,
        size.height * 0.15,
        28,
        size.height * 0.57,
      ),
      Rect.fromLTWH(
        size.width * 0.81,
        size.height * 0.22,
        34,
        size.height * 0.50,
      ),
      Rect.fromLTWH(
        size.width * 0.90,
        size.height * 0.18,
        24,
        size.height * 0.54,
      ),
    ];
    for (final rect in buildings) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect, const Radius.circular(3)),
        skylinePaint,
      );
    }

    // أوراق شجر خضراء زخرفية على أطراف الهيدر كما في فيجما
    final leafPaint = Paint()
      ..color = const Color(0xFF22C55E).withValues(alpha: 0.28)
      ..style = PaintingStyle.fill;

    _drawLeaf(
      canvas,
      Offset(size.width - 14, size.height * 0.26),
      28,
      -0.5,
      leafPaint,
    );
    _drawLeaf(
      canvas,
      Offset(size.width - 28, size.height * 0.36),
      20,
      -1.0,
      leafPaint,
    );
    _drawLeaf(canvas, Offset(16, size.height * 0.72), 26, 0.7, leafPaint);
    _drawLeaf(
      canvas,
      Offset(size.width - 14, size.height * 0.76),
      24,
      -0.8,
      leafPaint,
    );
  }

  void _drawLeaf(
    Canvas canvas,
    Offset center,
    double length,
    double angle,
    Paint paint,
  ) {
    canvas.save();
    canvas.translate(center.dx, center.dy);
    canvas.rotate(angle);
    final path = Path()
      ..moveTo(0, -length * 0.5)
      ..quadraticBezierTo(length * 0.42, 0, 0, length * 0.5)
      ..quadraticBezierTo(-length * 0.42, 0, 0, -length * 0.5)
      ..close();
    canvas.drawPath(path, paint);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// رسام زخرفة الأوراق الخضراء في الزوايا السفلية وأفق المدينة الخفيف
class _BottomAuthDecorPainter extends CustomPainter {
  final bool isDark;

  const _BottomAuthDecorPainter({required this.isDark});

  @override
  void paint(Canvas canvas, Size size) {
    final skylinePaint = Paint()
      ..color = (isDark ? Colors.white : const Color(0xFF0E5A2B)).withValues(
        alpha: isDark ? 0.04 : 0.05,
      )
      ..style = PaintingStyle.fill;

    // أفق خفيف في الأسفل
    final w = size.width;
    final h = size.height;
    final blocks = [
      Rect.fromLTWH(w * 0.14, h - 42, 22, 42),
      Rect.fromLTWH(w * 0.21, h - 58, 28, 58),
      Rect.fromLTWH(w * 0.30, h - 36, 20, 36),
      Rect.fromLTWH(w * 0.64, h - 44, 24, 44),
      Rect.fromLTWH(w * 0.72, h - 62, 30, 62),
      Rect.fromLTWH(w * 0.81, h - 38, 22, 38),
    ];
    for (final b in blocks) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(b, const Radius.circular(2)),
        skylinePaint,
      );
    }

    // باقة أوراق الزاوية السفلية اليسرى واليمنى
    final leafLight = Paint()
      ..color = const Color(0xFF4ADE80).withValues(alpha: isDark ? 0.18 : 0.35)
      ..style = PaintingStyle.fill;
    final leafDark = Paint()
      ..color = const Color(0xFF16A34A).withValues(alpha: isDark ? 0.20 : 0.32)
      ..style = PaintingStyle.fill;

    // الزاوية السفلية اليسرى
    _drawLeaf(canvas, Offset(18, h - 22), 42, 0.55, leafDark);
    _drawLeaf(canvas, Offset(38, h - 12), 34, 1.05, leafLight);
    _drawLeaf(canvas, Offset(8, h - 44), 30, 0.25, leafLight);

    // الزاوية السفلية اليمنى
    _drawLeaf(canvas, Offset(w - 18, h - 22), 42, -0.55, leafDark);
    _drawLeaf(canvas, Offset(w - 38, h - 12), 34, -1.05, leafLight);
    _drawLeaf(canvas, Offset(w - 8, h - 44), 30, -0.25, leafLight);
  }

  void _drawLeaf(
    Canvas canvas,
    Offset center,
    double length,
    double angle,
    Paint paint,
  ) {
    canvas.save();
    canvas.translate(center.dx, center.dy);
    canvas.rotate(angle);
    final path = Path()
      ..moveTo(0, -length * 0.52)
      ..quadraticBezierTo(length * 0.40, 0, 0, length * 0.52)
      ..quadraticBezierTo(-length * 0.40, 0, 0, -length * 0.52)
      ..close();
    canvas.drawPath(path, paint);
    final veinPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.35)
      ..strokeWidth = 1.2
      ..style = PaintingStyle.stroke;
    canvas.drawLine(
      Offset(0, -length * 0.35),
      Offset(0, length * 0.40),
      veinPaint,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _BottomAuthDecorPainter oldDelegate) =>
      oldDelegate.isDark != isDark;
}

/// شريط عرض رسالة الخطأ داخل البطاقة
class QatfaAuthErrorBanner extends StatelessWidget {
  final String message;

  const QatfaAuthErrorBanner({super.key, required this.message});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF3F1515) : const Color(0xFFFEF2F2),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: isDark ? const Color(0xFF7F1D1D) : const Color(0xFFFECACA),
        ),
      ),
      child: Row(
        children: [
          Icon(
            Icons.error_outline_rounded,
            size: 18,
            color: isDark ? const Color(0xFFF87171) : const Color(0xFFDC2626),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontFamilyFallback: AppTypography.fontFallbacks,
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: isDark
                    ? const Color(0xFFFCA5A5)
                    : const Color(0xFFB91C1C),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
