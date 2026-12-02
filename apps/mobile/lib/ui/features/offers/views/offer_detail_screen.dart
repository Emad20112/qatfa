import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../data/repositories/offers_repository.dart';
import '../../../../domain/models/offer_models.dart';
import '../constants/offer_constants.dart';
import '../view_models/offers_feed_view_model.dart';
import '../widgets/offer_badges.dart';
import '../widgets/offer_card.dart';
import '../widgets/offer_states.dart';

/// تفاصيل عرض معتمد وساري كما يعيدها الخادم فقط.
///
/// الجلب/الخطأ/الانتهاء في [OfferDetailViewModel]، والمحتوى في مكوّنات ثابتة.
class OfferDetailScreen extends StatefulWidget {
  final String offerId;
  final PublicOffer? initialOffer;
  final OffersRepository? repository;

  const OfferDetailScreen({
    super.key,
    required this.offerId,
    this.initialOffer,
    this.repository,
  });

  @override
  State<OfferDetailScreen> createState() => _OfferDetailScreenState();
}

class _OfferDetailScreenState extends State<OfferDetailScreen> {
  late final OfferDetailViewModel _viewModel;

  @override
  void initState() {
    super.initState();
    _viewModel = OfferDetailViewModel(
      offerId: widget.offerId,
      repository: widget.repository,
      initialOffer: widget.initialOffer,
    );
    if (widget.initialOffer == null) _viewModel.load();
  }

  @override
  void dispose() {
    _viewModel.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: ListenableBuilder(
        listenable: _viewModel,
        builder: (context, _) {
          final state = _viewModel.state;
          return Scaffold(
            backgroundColor: colors.surfaceElevated,
            appBar: AppBar(
              backgroundColor: colors.surface,
              elevation: 0,
              title: Text(
                state.offer?.isVip == true
                    ? OfferConstants.vipSectionTitle
                    : 'تفاصيل العرض',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w900,
                  color: colors.textPrimary,
                ),
              ),
              iconTheme: IconThemeData(color: colors.textPrimary),
            ),
            body: state.isLoading
                ? const Center(child: CircularProgressIndicator())
                : state.offer == null
                ? OfferErrorState(
                    message: state.errorMessage ?? OfferConstants.expiredOffer,
                    onRetry: _viewModel.load,
                    actionLabel: OfferConstants.refresh,
                    icon: Icons.timer_off_outlined,
                  )
                : OfferDetailContent(offer: state.offer!),
          );
        },
      ),
    );
  }
}

/// محتوى تفاصيل العرض (ثابت، لا يحمل حالة شبكة).
class OfferDetailContent extends StatelessWidget {
  final PublicOffer offer;

  const OfferDetailContent({super.key, required this.offer});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return ListView(
      padding: AppSpacing.p16,
      children: [
        ClipRRect(
          borderRadius: AppSpacing.radius20,
          child: AspectRatio(
            aspectRatio: 16 / 10,
            child: OfferImage(
              image: offer.imageUrl,
              width: double.infinity,
              height: double.infinity,
              iconSize: 56,
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.s12),
        Row(
          children: [
            OfferTypeBadge(isVip: offer.isVip),
            const SizedBox(width: AppSpacing.s8),
            OfferCountdownChip(label: offer.remainingLabel),
          ],
        ),
        const SizedBox(height: AppSpacing.s10),
        Text(
          offer.product?.title ?? offer.offerText,
          style: TextStyle(
            fontSize: 19,
            fontWeight: FontWeight.w900,
            color: colors.textPrimary,
          ),
        ),
        if (offer.offerText.trim().isNotEmpty) ...[
          const SizedBox(height: AppSpacing.s6),
          Text(
            offer.offerText,
            style: TextStyle(fontSize: 13, color: colors.textSecondary),
          ),
        ],
        const SizedBox(height: AppSpacing.s12),
        OfferPriceRow(offer: offer),
        const SizedBox(height: AppSpacing.s16),
        if (offer.store != null) OfferStoreCard(store: offer.store!),
        const SizedBox(height: AppSpacing.s12),
        const OfferNoticeBox(message: OfferConstants.detailNote),
      ],
    );
  }
}

/// بطاقة معلومات مفرش العرض.
class OfferStoreCard extends StatelessWidget {
  final OfferStoreSummary store;

  const OfferStoreCard({super.key, required this.store});

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      padding: AppSpacing.p12,
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: AppSpacing.radius16,
        border: Border.all(color: colors.border),
      ),
      child: Row(
        children: [
          CircleAvatar(
            radius: 22,
            backgroundColor: colors.primaryContainer,
            child: Icon(Icons.storefront_rounded, color: colors.primary),
          ),
          const SizedBox(width: AppSpacing.s12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        store.storeName,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: colors.textPrimary,
                        ),
                      ),
                    ),
                    if (store.isVerifiedBadge) ...[
                      const SizedBox(width: AppSpacing.s4),
                      Icon(
                        Icons.verified_rounded,
                        size: 15,
                        color: colors.primary,
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  [
                    if (store.marketName != null) store.marketName!,
                    if (store.stallNumber != null) 'مفرش ${store.stallNumber}',
                  ].join(' • '),
                  style: TextStyle(fontSize: 11.5, color: colors.textSecondary),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
