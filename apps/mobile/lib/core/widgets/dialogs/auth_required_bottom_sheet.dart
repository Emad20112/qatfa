import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../buttons/qatfa_primary_button.dart';

/// نافذة طلب تسجيل الدخول العصرية (Auth Required BottomSheet)
/// مبنية وفق توجيهات ui-ux-pro-max مع مراعاة الهوية التراثية لمنصة قطفة
class AuthRequiredBottomSheet extends StatelessWidget {
  final String actionTitle;
  final String? actionDescription;

  const AuthRequiredBottomSheet({
    super.key,
    required this.actionTitle,
    this.actionDescription,
  });

  /// دالة مساعدة لفتح النافذة المنبثقة وإرجاع true في حال وافق المستخدم على الانتقال لتسجيل الدخول
  static Future<bool> show(
    BuildContext context, {
    required String actionTitle,
    String? actionDescription,
  }) async {
    final result = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => AuthRequiredBottomSheet(
        actionTitle: actionTitle,
        actionDescription: actionDescription,
      ),
    );
    return result ?? false;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    final sheetBg = isDark ? const Color(0xFF1E293B) : Colors.white;
    final textPrimary = isDark ? Colors.white : const Color(0xFF0F172A);
    final textSecondary = isDark
        ? const Color(0xFF94A3B8)
        : const Color(0xFF64748B);
    final borderCol = isDark
        ? const Color(0xFF334155)
        : const Color(0xFFE2E8F0);

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Container(
        decoration: BoxDecoration(
          color: sheetBg,
          borderRadius: const BorderRadius.vertical(
            top: Radius.circular(AppSpacing.r28),
          ),
          boxShadow: const [
            BoxShadow(
              color: Color(0x33000000),
              blurRadius: 32,
              offset: Offset(0, -8),
            ),
          ],
        ),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(
              AppSpacing.s20,
              AppSpacing.s12,
              AppSpacing.s20,
              AppSpacing.s24,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // مقبض السحب العلوي (Drag Handle)
                Center(
                  child: Container(
                    width: 44,
                    height: 4,
                    decoration: BoxDecoration(
                      color: borderCol,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.s20),

                // أيقونة شارة الأمان العقيقية المتوهجة
                Center(
                  child: Container(
                    width: 68,
                    height: 68,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          AppColors.agateOrange.withValues(alpha: 0.15),
                          AppColors.agateOrange.withValues(alpha: 0.05),
                        ],
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                      ),
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: AppColors.agateOrange.withValues(alpha: 0.35),
                        width: 1.5,
                      ),
                    ),
                    child: const Center(
                      child: Icon(
                        Icons.lock_person_rounded,
                        size: 34,
                        color: AppColors.agateOrange,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.s16),

                // العنوان الرئيسي
                Text(
                  'تسجيل الدخول مطلوب',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 18,
                    color: textPrimary,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: AppSpacing.s8),

                // الوصف السياقي للإجراء
                Text(
                  actionDescription ??
                      'لإتمام إجراء ($actionTitle)، يُرجى تسجيل الدخول أو إنشاء حسابك الجديد برقم الهاتف في ثوانٍ وبكل أمان.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    color: textSecondary,
                    height: 1.55,
                  ),
                ),
                const SizedBox(height: AppSpacing.s20),

                // بطاقة مزايا التسجيل السريع
                Container(
                  padding: AppSpacing.p12,
                  decoration: BoxDecoration(
                    color: isDark
                        ? const Color(0xFF0F172A)
                        : const Color(0xFFF8FAF8),
                    borderRadius: AppSpacing.radius16,
                    border: Border.all(color: borderCol),
                  ),
                  child: Column(
                    children: [
                      _buildFeatureRow(
                        icon: Icons.flash_on_rounded,
                        text: 'تواصل وحجز مباشر مع المقاوتة عبر الهاتف وواتساب',
                        isDark: isDark,
                      ),
                      const SizedBox(height: AppSpacing.s8),
                      _buildFeatureRow(
                        icon: Icons.favorite_rounded,
                        text: 'حفظ القطفات والمفارش المفضلة ومتابعة الأسعار لحظياً',
                        isDark: isDark,
                      ),
                      const SizedBox(height: AppSpacing.s8),
                      _buildFeatureRow(
                        icon: Icons.rate_review_rounded,
                        text: 'تقييم جودة القات والمفرش والمساهمة في موثوقية السوق',
                        isDark: isDark,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: AppSpacing.s24),

                // زر تسجيل الدخول الأساسي
                QatfaPrimaryButton(
                  label: 'تسجيل الدخول / إنشاء حساب',
                  leadingIcon: const Icon(
                    Icons.login_rounded,
                    color: Colors.white,
                    size: 20,
                  ),
                  onPressed: () {
                    Navigator.of(context).pop(true);
                  },
                ),
                const SizedBox(height: AppSpacing.s8),

                // زر المتابعة كضيف (إلغاء دون تسجيل أي تفاعل)
                TextButton(
                  style: TextButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    foregroundColor: textSecondary,
                    shape: const RoundedRectangleBorder(
                      borderRadius: AppSpacing.radius12,
                    ),
                  ),
                  onPressed: () {
                    // إلغاء صريح ومغادرة دون تسجيل أي تفاعل
                    Navigator.of(context).pop(false);
                  },
                  child: const Text(
                    'المتابعة كضيف (إلغاء)',
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildFeatureRow({
    required IconData icon,
    required String text,
    required bool isDark,
  }) {
    return Row(
      children: [
        Icon(icon, size: 18, color: AppColors.primaryGreen),
        const SizedBox(width: AppSpacing.s10),
        Expanded(
          child: Text(
            text,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w500,
              color: isDark ? const Color(0xFFCBD5E1) : const Color(0xFF334155),
            ),
          ),
        ),
      ],
    );
  }
}
