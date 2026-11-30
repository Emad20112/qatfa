import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../buttons/qatfa_phone_button.dart';
import '../buttons/qatfa_whatsapp_button.dart';

/// بطاقة القطفة اليومية في الشبكة الرئيسية (Daily Drop Grid Card)
/// تطابق تماماً التصميم البصري للبطاقة في فيجما (Node 2:3):
/// شارة "طازج الآن" الخضراء في أعلى الصورة، اسم المقاوتي مع أيقونة الشخص الزرقاء،
/// السعر البارز البرتقالي مع السعر المشطوب، وزر حجز الواتساب الأخضر وزر الاتصال الدائري النعناعي.
class DropGridCard extends StatelessWidget {
  final String title;
  final String sellerName;
  final String price;
  final String? oldPrice;
  final String? imageUrl;
  final String phoneNumber;
  final VoidCallback onTap;
  final bool isFresh;

  final String? marketName;
  final String? city;
  final double? rating;
  final int? reviewsCount;
  final String? unit;
  final bool isFavorite;
  final VoidCallback? onFavoriteTap;

  const DropGridCard({
    super.key,
    required this.title,
    required this.sellerName,
    required this.price,
    this.oldPrice,
    this.imageUrl,
    required this.phoneNumber,
    required this.onTap,
    this.isFresh = true,
    this.marketName,
    this.city,
    this.rating,
    this.reviewsCount,
    this.unit,
    this.isFavorite = false,
    this.onFavoriteTap,
  });

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Material(
      color: colors.surface,
      borderRadius: BorderRadius.circular(16),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: isDark ? colors.border : const Color(0xFFE2E8F0),
            ),
            boxShadow: [
              BoxShadow(
                color: isDark
                    ? const Color(0x33000000)
                    : const Color(0x0A000000),
                offset: const Offset(0, 4),
                blurRadius: 10,
              ),
            ],
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // صورة القطفة مع شارة الطزاجة
              Expanded(
                flex: 12,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Container(
                      color: isDark
                          ? colors.surfaceElevated
                          : const Color(0xFFF1F5F9),
                      child: imageUrl != null && imageUrl!.isNotEmpty
                          ? Image.network(
                              imageUrl!,
                              fit: BoxFit.cover,
                              errorBuilder: (_, _, _) => _buildImageFallback(),
                            )
                          : _buildImageFallback(),
                    ),

                    // شارة "طازج الآن" الخضراء (أعلى يمين الصورة في RTL)
                    if (isFresh)
                      PositionedDirectional(
                        top: 8,
                        start: 8,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3.5,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(0xFF009944),
                            borderRadius: AppSpacing.radiusFull,
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.15),
                                offset: const Offset(0, 2),
                                blurRadius: 4,
                              ),
                            ],
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                'طازج الآن',
                                style: TextStyle(
                                  fontFamily: AppTypography.fontFamily,
                                  fontFamilyFallback:
                                      AppTypography.fontFallbacks,
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                              const SizedBox(width: 3),
                              const Icon(
                                Icons.eco_rounded,
                                size: 11,
                                color: Colors.white,
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),

              // التفاصيل والمعلومات الوظيفية
              Expanded(
                flex: 11,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      // اسم نوع القات
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontFamilyFallback: AppTypography.fontFallbacks,
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: isDark
                              ? colors.textPrimary
                              : const Color(0xFF1E293B),
                          height: 1.25,
                        ),
                      ),

                      // اسم المقاوتي مع أيقونة الشخص الزرقاء (كما في فيجما)
                      Row(
                        children: [
                          const Icon(
                            Icons.person_rounded,
                            size: 13,
                            color: Color(0xFF0284C7),
                          ),
                          const SizedBox(width: 4),
                          Expanded(
                            child: Text(
                              sellerName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontFamily: AppTypography.fontFamily,
                                fontFamilyFallback: AppTypography.fontFallbacks,
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: isDark
                                    ? colors.textSecondary
                                    : const Color(0xFF64748B),
                              ),
                            ),
                          ),
                        ],
                      ),

                      // السعر الحالي بالبرتقالي + السعر القديم المشطوب
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.baseline,
                            textBaseline: TextBaseline.alphabetic,
                            children: [
                              Text(
                                price,
                                style: TextStyle(
                                  fontFamily: AppTypography.fontFamily,
                                  fontFamilyFallback:
                                      AppTypography.fontFallbacks,
                                  fontSize: 15,
                                  fontWeight: FontWeight.w900,
                                  color: const Color(0xFFEA580C),
                                ),
                              ),
                              const SizedBox(width: 2),
                              Text(
                                'ر.ي',
                                style: TextStyle(
                                  fontFamily: AppTypography.fontFamily,
                                  fontFamilyFallback:
                                      AppTypography.fontFallbacks,
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: const Color(0xFFEA580C),
                                ),
                              ),
                            ],
                          ),
                          if (oldPrice != null)
                            Text(
                              '$oldPrice ر.ي',
                              style: TextStyle(
                                fontFamily: AppTypography.fontFamily,
                                fontFamilyFallback: AppTypography.fontFallbacks,
                                fontSize: 10.5,
                                fontWeight: FontWeight.w600,
                                decoration: TextDecoration.lineThrough,
                                decorationColor: const Color(0xFF94A3B8),
                                color: const Color(0xFF94A3B8),
                              ),
                            ),
                        ],
                      ),

                      // أزرار الإجراء: اتصال دائري نعناعي + حجز واتساب أخضر
                      Row(
                        children: [
                          QatfaPhoneButton(
                            phoneNumber: phoneNumber,
                            isCircle: true,
                            size: 32,
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: QatfaWhatsAppButton(
                              phoneNumber: phoneNumber,
                              dropTitle: title,
                              price: '$price ر.ي',
                              height: 32,
                              isCompact: true,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildImageFallback() {
    return Container(
      color: const Color(0xFFE8F5E9),
      child: Center(
        child: Icon(
          Icons.eco_rounded,
          size: 36,
          color: const Color(0xFF009944).withValues(alpha: 0.35),
        ),
      ),
    );
  }
}
