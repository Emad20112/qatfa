import 'package:flutter/material.dart';

import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';

/// بانر العرض المميز البطل (Hero Featured Drop Card Banner)
/// يطابق تماماً تصميم فيجما (Node 2:3):
/// خلفية فوتوغرافية مع تراكب داكن، شارة التوقيت بلمسة ذهبية، عنوان بارز على سطرين، وزر نداء الإجراء البرتقالي.
class HeroDropBanner extends StatelessWidget {
  final VoidCallback onActionTap;

  const HeroDropBanner({super.key, required this.onActionTap});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      height: 168,
      decoration: BoxDecoration(
        borderRadius: AppSpacing.radius20,
        boxShadow: AppShadows.lightCard,
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        fit: StackFit.expand,
        children: [
          // صورة الخلفية الفوتوغرافية مع بديل لوني آمن
          Image.asset(
            'assets/images/hero_banner_figma.png',
            fit: BoxFit.cover,
            errorBuilder: (context, error, stackTrace) => Container(
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  colors: [
                    Color(0xFF092E1B),
                    Color(0xFF0E4327),
                    Color(0xFF14532D),
                  ],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
              ),
            ),
          ),

          // تراكب التدرج اللوني الداكن لتعزيز التباين والقراءة
          Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [
                  Colors.black.withValues(alpha: 0.65),
                  Colors.black.withValues(alpha: 0.35),
                  Colors.black.withValues(alpha: 0.70),
                ],
                begin: Alignment.topRight,
                end: Alignment.bottomLeft,
              ),
            ),
          ),

          // محتوى البانر المتجاوب
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                // الشارة العلوية: التوقيت ومحدودية الكمية
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.55),
                        borderRadius: AppSpacing.radiusFull,
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.20),
                          width: 1,
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.access_time_rounded,
                            size: 13,
                            color: Color(0xFFF59E0B),
                          ),
                          const SizedBox(width: AppSpacing.s4),
                          RichText(
                            text: TextSpan(
                              style: TextStyle(
                                fontFamily: AppTypography.fontFamily,
                                fontFamilyFallback: AppTypography.fontFallbacks,
                                fontSize: 11,
                                color: Colors.white,
                              ),
                              children: const [
                                TextSpan(text: 'وصل قبل '),
                                TextSpan(
                                  text: '25 دقيقة',
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFFF59E0B),
                                  ),
                                ),
                                TextSpan(text: ' • الكمية محدودة'),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const Icon(
                      Icons.eco_rounded,
                      size: 18,
                      color: Color(0xFF22C55E),
                    ),
                  ],
                ),

                // العنوان التسويقي البارز على سطرين + زر الحجز
                Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    // زر نداء الإجراء البرتقالي (على اليسار في RTL)
                    Material(
                      color: Colors.transparent,
                      child: InkWell(
                        onTap: onActionTap,
                        borderRadius: AppSpacing.radiusFull,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              colors: [Color(0xFFEA580C), Color(0xFFF97316)],
                            ),
                            borderRadius: AppSpacing.radiusFull,
                            boxShadow: [
                              BoxShadow(
                                color: const Color(0xFFEA580C)
                                    .withValues(alpha: 0.45),
                                offset: const Offset(0, 4),
                                blurRadius: 10,
                              ),
                            ],
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                'احجز حزمتك الآن',
                                style: TextStyle(
                                  fontFamily: AppTypography.fontFamily,
                                  fontFamilyFallback:
                                      AppTypography.fontFallbacks,
                                  fontSize: 12,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.white,
                                ),
                              ),
                              const SizedBox(width: AppSpacing.s4),
                              const Icon(
                                Icons.chevron_left_rounded,
                                size: 16,
                                color: Colors.white,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),

                    // العنوان العريض على سطرين
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'قطفة مميزة',
                          style: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontFamilyFallback: AppTypography.fontFallbacks,
                            fontSize: 19,
                            fontWeight: FontWeight.w900,
                            color: Colors.white,
                            height: 1.2,
                          ),
                        ),
                        Text(
                          'من أجود الأنواع',
                          style: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontFamilyFallback: AppTypography.fontFallbacks,
                            fontSize: 19,
                            fontWeight: FontWeight.w900,
                            color: const Color(0xFFF59E0B),
                            height: 1.2,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
