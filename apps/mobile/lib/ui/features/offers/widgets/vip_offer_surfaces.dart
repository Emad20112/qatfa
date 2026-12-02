import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../domain/models/offer_models.dart';
import '../constants/offer_constants.dart';
import 'offer_badges.dart';
import 'offer_card.dart';

/// بانر VIP في الرئيسية — يظهر فقط عند وجود عرض VIP نشط من الخادم.
class VipOfferBanner extends StatelessWidget {
  final List<PublicOffer> offers;
  final ValueChanged<PublicOffer> onOfferTap;
  final VoidCallback? onSeeAllTap;

  const VipOfferBanner({
    super.key,
    required this.offers,
    required this.onOfferTap,
    this.onSeeAllTap,
  });

  @override
  Widget build(BuildContext context) {
    if (offers.isEmpty) return const SizedBox.shrink();
    final offer = offers.first;
    final image = offer.imageUrl;

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.s16,
        AppSpacing.s4,
        AppSpacing.s16,
        AppSpacing.s8,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  const Icon(
                    Icons.workspace_premium_rounded,
                    size: 18,
                    color: Color(0xFFD97706),
                  ),
                  const SizedBox(width: AppSpacing.s6),
                  Text(
                    OfferConstants.vipSectionTitle,
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w900,
                      color: context.colors.textPrimary,
                    ),
                  ),
                ],
              ),
              if (onSeeAllTap != null)
                TextButton(
                  onPressed: onSeeAllTap,
                  child: const Text(
                    OfferConstants.seeAllOffers,
                    style: TextStyle(fontSize: 12),
                  ),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.s4),
          SizedBox(
            height: 168,
            child: Material(
              borderRadius: AppSpacing.radius20,
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: () => onOfferTap(offer),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (image != null)
                      Image.network(
                        image,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) =>
                            const ColoredBox(color: Color(0xFF0E4327)),
                      )
                    else
                      const ColoredBox(color: Color(0xFF0E4327)),
                    const DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          colors: [Color(0xB3000000), Color(0x59000000)],
                          begin: Alignment.topRight,
                          end: Alignment.bottomLeft,
                        ),
                      ),
                    ),
                    Padding(
                      padding: AppSpacing.p16,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              OfferCountdownChip(
                                label: offer.remainingLabel,
                                onDark: true,
                              ),
                              const OfferTypeBadge(isVip: true, compact: true),
                            ],
                          ),
                          _BannerFooter(offer: offer),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _BannerFooter extends StatelessWidget {
  final PublicOffer offer;

  const _BannerFooter({required this.offer});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          offer.product?.title ?? offer.offerText,
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w900,
            color: Colors.white,
            height: 1.2,
          ),
        ),
        const SizedBox(height: AppSpacing.s6),
        Row(
          children: [
            Text(
              '${offer.offerPrice} ريال',
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w900,
                color: Color(0xFFF59E0B),
              ),
            ),
            const SizedBox(width: AppSpacing.s8),
            Text(
              '${offer.originalPrice}',
              style: const TextStyle(
                fontSize: 12,
                color: Colors.white70,
                decoration: TextDecoration.lineThrough,
              ),
            ),
            const Spacer(),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFFEA580C), Color(0xFFF97316)],
                ),
                borderRadius: AppSpacing.radiusFull,
              ),
              child: const Text(
                'عرض التفاصيل',
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w800,
                  color: Colors.white,
                ),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

/// شريط اقتراحات VIP أفقي — يُعرض فقط في الرئيسية وأسفل تفاصيل المنتج.
class VipOffersStrip extends StatelessWidget {
  final List<PublicOffer> offers;
  final ValueChanged<PublicOffer> onOfferTap;
  final VoidCallback? onSeeAllTap;

  const VipOffersStrip({
    super.key,
    required this.offers,
    required this.onOfferTap,
    this.onSeeAllTap,
  });

  @override
  Widget build(BuildContext context) {
    if (offers.isEmpty) return const SizedBox.shrink();
    final colors = context.colors;
    final items = offers.take(6).toList();

    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.s8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: AppSpacing.ph16,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  OfferConstants.vipSuggestionsTitle,
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w900,
                    color: colors.textPrimary,
                  ),
                ),
                if (onSeeAllTap != null)
                  TextButton(
                    onPressed: onSeeAllTap,
                    child: const Text(
                      OfferConstants.seeAllOffers,
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
              ],
            ),
          ),
          SizedBox(
            height: 190,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: AppSpacing.ph16,
              itemCount: items.length,
              separatorBuilder: (_, _) => const SizedBox(width: AppSpacing.s12),
              itemBuilder: (context, index) => _VipSuggestionCard(
                offer: items[index],
                onTap: () => onOfferTap(items[index]),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _VipSuggestionCard extends StatelessWidget {
  final PublicOffer offer;
  final VoidCallback onTap;

  const _VipSuggestionCard({required this.offer, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Semantics(
      button: true,
      label: 'اقتراح VIP: ${offer.product?.title ?? offer.offerText}',
      child: SizedBox(
        width: 160,
        child: Material(
          color: colors.surface,
          borderRadius: AppSpacing.radius16,
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                OfferImage(
                  image: offer.imageUrl,
                  width: double.infinity,
                  height: 104,
                ),
                Padding(
                  padding: AppSpacing.p8,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        offer.product?.title ?? offer.offerText,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: colors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Row(
                        children: [
                          Text(
                            '${offer.offerPrice}',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w900,
                              color: colors.agate,
                            ),
                          ),
                          const SizedBox(width: 4),
                          Text(
                            '${offer.originalPrice}',
                            style: TextStyle(
                              fontSize: 10.5,
                              color: colors.textMuted,
                              decoration: TextDecoration.lineThrough,
                            ),
                          ),
                        ],
                      ),
                      Text(
                        offer.remainingLabel,
                        maxLines: 1,
                        style: TextStyle(
                          fontSize: 10,
                          color: colors.textSecondary,
                        ),
                      ),
                    ],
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
