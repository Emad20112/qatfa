import 'package:flutter/material.dart';
import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../theme/app_typography.dart';
import '../buttons/qatfa_phone_button.dart';
import '../buttons/qatfa_whatsapp_button.dart';

/// بطاقة القطفة اليومية في الشبكة الرئيسية (Daily Drop Grid Card)
/// تطابق تماماً التصميم البصري للبطاقة في الصورة 4
class DropGridCard extends StatelessWidget {
  final String title;
  final String sellerName;
  final String price;
  final String? oldPrice;
  final String? imageUrl;
  final String phoneNumber;
  final VoidCallback onTap;
  final bool isFresh;

  /// بيانات إضافية مطابقة للصورة (قيم افتراضية آمنة إن لم تُمرر)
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

    return Material(
      color: colors.surface,
      borderRadius: AppSpacing.radius28,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: AppSpacing.radius28,
            border: Border.all(color: colors.border.withValues(alpha: 0.75)),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // الصورة وشارات التراكب
              Expanded(
                flex: 12,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    Container(
                      color: colors.surfaceElevated,
                      child: imageUrl != null && imageUrl!.isNotEmpty
                          ? Image.network(
                              imageUrl!,
                              fit: BoxFit.cover,
                              errorBuilder: (_, _, _) =>
                                  _buildPlaceholder(colors),
                            )
                          : _buildPlaceholder(colors),
                    ),
                    // تدرج خفيف يساعد الشارات على الوضوح
                    Positioned.fill(
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [
                              Colors.black.withValues(alpha: 0.26),
                              Colors.transparent,
                              Colors.black.withValues(alpha: 0.12),
                            ],
                            stops: const [0, 0.42, 1],
                          ),
                        ),
                      ),
                    ),
                    // زر المفضلة (أعلي يسار الصورة)
                    PositionedDirectional(
                      top: AppSpacing.s6,
                      end: AppSpacing.s6,
                      child: Semantics(
                        button: true,
                        label: isFavorite
                            ? 'إزالة $title من المفضلة'
                            : 'إضافة $title إلى المفضلة',
                        child: InkResponse(
                          onTap: onFavoriteTap,
                          radius: 24,
                          child: Container(
                            width: 32,
                            height: 32,
                            decoration: BoxDecoration(
                              color: Colors.white.withValues(alpha: 0.92),
                              shape: BoxShape.circle,
                            ),
                            child: Icon(
                              isFavorite
                                  ? Icons.favorite_rounded
                                  : Icons.favorite_border_rounded,
                              size: 17,
                              color: isFavorite
                                  ? const Color(0xFFE11D48)
                                  : colors.textSecondary,
                            ),
                          ),
                        ),
                      ),
                    ),
                    // شارة الطزاجة (أسفل يمين الصورة)
                    if (isFresh)
                      PositionedDirectional(
                        bottom: AppSpacing.s8,
                        end: AppSpacing.s8,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.s6,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.96),
                            borderRadius: AppSpacing.radiusFull,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.eco_rounded,
                                size: 11,
                                color: AppColors.freshGreen,
                              ),
                              const SizedBox(width: 2),
                              Text(
                                'طازج الآن',
                                style: TextStyle(
                                  fontFamily: AppTypography.fontFamily,
                                  fontFamilyFallback:
                                      AppTypography.fontFallbacks,
                                  fontSize: 9,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.primaryGreen,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),

              // المعلومات والإجراءات
              Expanded(
                flex: 10,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.s10,
                    AppSpacing.s8,
                    AppSpacing.s10,
                    AppSpacing.s8,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // العنوان
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontFamilyFallback: AppTypography.fontFallbacks,
                          fontSize: 13.5,
                          fontWeight: FontWeight.w800,
                          height: 1.3,
                          color: colors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 3),

                      // اسم المقاوتي + أيقونة التوثيق
                      Row(
                        children: [
                          Icon(
                            Icons.person_rounded,
                            size: 13,
                            color: colors.textSecondary,
                          ),
                          const SizedBox(width: 3),
                          Expanded(
                            child: Text(
                              sellerName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontFamily: AppTypography.fontFamily,
                                fontFamilyFallback:
                                    AppTypography.fontFallbacks,
                                fontSize: 10.5,
                                fontWeight: FontWeight.w600,
                                color: colors.textSecondary,
                              ),
                            ),
                          ),
                          const SizedBox(width: 3),
                          Icon(
                            Icons.verified_rounded,
                            size: 13,
                            color: colors.textMuted,
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.s6),

                      // السعر الحالي بارز بالبرتقالي + السعر القديم مشطوب
                      FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: AlignmentDirectional.centerStart,
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.baseline,
                          textBaseline: TextBaseline.alphabetic,
                          children: [
                            Text(
                              '$price ر.ي',
                              style: TextStyle(
                                fontFamily: AppTypography.fontFamily,
                                fontFamilyFallback:
                                    AppTypography.fontFallbacks,
                                fontSize: 15,
                                fontWeight: FontWeight.w900,
                                height: 1.2,
                                color: colors.agate,
                              ),
                            ),
                            if (oldPrice != null) ...[
                              const SizedBox(width: AppSpacing.s8),
                              Text(
                                '$oldPrice ر.ي',
                                style: TextStyle(
                                  fontFamily: AppTypography.fontFamily,
                                  fontFamilyFallback:
                                      AppTypography.fontFallbacks,
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                  decoration: TextDecoration.lineThrough,
                                  decorationColor: colors.textMuted,
                                  color: colors.textMuted,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),

                      const Spacer(),

                      // أزرار الاتصال والواتساب
                      Row(
                        children: [
                          QatfaPhoneButton(
                            phoneNumber: phoneNumber,
                            isCircle: true,
                            size: 34,
                          ),
                          const SizedBox(width: AppSpacing.s6),
                          Expanded(
                            child: QatfaWhatsAppButton(
                              phoneNumber: phoneNumber,
                              dropTitle: title,
                              price: '$price ر.ي',
                              height: 34,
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

  Widget _buildPlaceholder(QatfaColors colors) {
    return Center(
      child: Icon(
        Icons.eco_rounded,
        size: 38,
        color: colors.primary.withValues(alpha: 0.3),
      ),
    );
  }
}
