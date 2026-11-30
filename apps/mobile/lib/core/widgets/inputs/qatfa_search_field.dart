import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';

/// حقل البحث البيضاوي المخصص مع زر الفلترة (Search & Filter Bar)
class QatfaSearchField extends StatelessWidget {
  final TextEditingController? controller;
  final ValueChanged<String>? onChanged;
  final VoidCallback? onFilterTap;
  final VoidCallback? onSubmitted;
  final String hintText;
  final bool autoFocus;

  const QatfaSearchField({
    super.key,
    this.controller,
    this.onChanged,
    this.onFilterTap,
    this.onSubmitted,
    this.hintText = 'ابحث عن نوع القات (همداني، أرحبي، شامي...) أو المقاوتي...',
    this.autoFocus = false,
  });

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      height: 48,
      padding: const EdgeInsetsDirectional.only(
        start: AppSpacing.s6,
        end: AppSpacing.s14,
      ),
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: AppSpacing.radiusFull,
        border: Border.all(
          color: isDark ? colors.border : colors.border.withValues(alpha: 0.5),
        ),
        boxShadow: [
          BoxShadow(
            color: isDark ? const Color(0x4D000000) : const Color(0x140F172A),
            offset: const Offset(0, 4),
            blurRadius: 14,
            spreadRadius: -2,
          ),
        ],
      ),
      child: Row(
        children: [
          // زر الفلترة الأخضر على الحافة اليسرى (مطابق لفيجما)
          if (onFilterTap != null)
            Semantics(
              button: true,
              label: 'الفلترة الذكية',
              child: Material(
                color: Colors.transparent,
                shape: const CircleBorder(),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: onFilterTap,
                  child: Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: const Color(0xFF0B4D36).withValues(alpha: 0.08),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.tune_rounded,
                      color: Color(0xFF009944),
                      size: 20,
                    ),
                  ),
                ),
              ),
            ),
          const SizedBox(width: AppSpacing.s8),
          Expanded(
            child: TextField(
              controller: controller,
              autofocus: autoFocus,
              onChanged: onChanged,
              onSubmitted: (_) => onSubmitted?.call(),
              textInputAction: TextInputAction.search,
              textAlign: TextAlign.right,
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontFamilyFallback: AppTypography.fontFallbacks,
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: colors.textPrimary,
              ),
              decoration: InputDecoration(
                hintText: hintText,
                hintStyle: TextStyle(
                  fontFamily: AppTypography.fontFamily,
                  fontFamilyFallback: AppTypography.fontFallbacks,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w500,
                  color: colors.textMuted,
                ),
                contentPadding: EdgeInsets.zero,
                border: InputBorder.none,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                filled: false,
                isDense: true,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.s8),
          Icon(Icons.search_rounded, color: colors.textMuted, size: 23),
        ],
      ),
    );
  }
}
