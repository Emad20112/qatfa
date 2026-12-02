import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../domain/models/offer_models.dart';
import 'offer_badges.dart';

/// صورة العرض مع بديل بسيط عند فشل التحميل.
class OfferImage extends StatelessWidget {
  final String? image;
  final double width;
  final double height;
  final double iconSize;

  const OfferImage({
    super.key,
    required this.image,
    required this.width,
    required this.height,
    this.iconSize = 32,
  });

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    Widget fallback() => Container(
      color: colors.primaryContainer,
      child: Icon(Icons.eco_rounded, color: colors.primary, size: iconSize),
    );

    return SizedBox(
      width: width,
      height: height,
      child: image == null
          ? fallback()
          : Image.network(
              image!,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => fallback(),
            ),
    );
  }
}

/// بطاقة عرض أفقيّة في صفحة العروض.
class OfferCard extends StatelessWidget {
  final PublicOffer offer;
  final VoidCallback onTap;

  const OfferCard({super.key, required this.offer, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final title = offer.product?.title ?? offer.offerText;

    return Semantics(
      button: true,
      label:
          '$title، سعر العرض ${offer.offerPrice} بدلاً من ${offer.originalPrice} ريال، '
          '${offer.isVip ? "عرض VIP" : "عرض عادي"}',
      child: Material(
        color: colors.surface,
        borderRadius: AppSpacing.radius16,
        child: InkWell(
          onTap: onTap,
          borderRadius: AppSpacing.radius16,
          child: Container(
            decoration: BoxDecoration(
              borderRadius: AppSpacing.radius16,
              border: Border.all(color: colors.border),
              boxShadow: AppShadows.lightCard,
            ),
            clipBehavior: Clip.antiAlias,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                OfferImage(image: offer.imageUrl, width: 112, height: 132),
                Expanded(
                  child: Padding(
                    padding: AppSpacing.p12,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Row(
                          children: [
                            OfferTypeBadge(isVip: offer.isVip, compact: true),
                            const SizedBox(width: AppSpacing.s6),
                            Flexible(
                              child: OfferCountdownChip(
                                label: offer.expiresAt == null
                                    ? ''
                                    : offer.remainingLabel,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.s8),
                        Text(
                          title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w800,
                            color: colors.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${offer.product?.qatType ?? ""}'
                          '${offer.store?.storeName != null ? " • ${offer.store!.storeName}" : ""}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11.5,
                            color: colors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: AppSpacing.s6),
                        if (offer.offerText.trim().isNotEmpty)
                          Text(
                            offer.offerText,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 11.5,
                              color: colors.textSecondary,
                            ),
                          ),
                        const Spacer(),
                        OfferPriceRow(offer: offer),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// صف السعر الموحد (السعر الحالي + السابق + نسبة الخصم).
class OfferPriceRow extends StatelessWidget {
  final PublicOffer offer;

  const OfferPriceRow({super.key, required this.offer});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.baseline,
      textBaseline: TextBaseline.alphabetic,
      children: [
        Text(
          '${offer.offerPrice}',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w900,
            color: colors.agate,
          ),
        ),
        const SizedBox(width: 2),
        Text(
          'ريال / ${offer.priceUnit}',
          style: TextStyle(fontSize: 11, color: colors.textSecondary),
        ),
        const SizedBox(width: AppSpacing.s8),
        Text(
          '${offer.originalPrice}',
          style: TextStyle(
            fontSize: 11.5,
            color: colors.textMuted,
            decoration: TextDecoration.lineThrough,
          ),
        ),
        if (offer.discountPercent > 0) ...[
          const SizedBox(width: AppSpacing.s8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(
              color: colors.agateContainer,
              borderRadius: AppSpacing.radiusFull,
            ),
            child: Text(
              'خصم ${offer.discountPercent}%',
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w800,
                color: colors.agate,
              ),
            ),
          ),
        ],
      ],
    );
  }
}
