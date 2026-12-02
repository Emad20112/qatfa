import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../data/repositories/offers_repository.dart';
import '../../../../domain/models/offer_models.dart';
import '../constants/offer_constants.dart';
import '../view_models/offers_feed_view_model.dart';
import '../widgets/offer_card.dart';
import '../widgets/offer_states.dart';
import 'offer_detail_screen.dart';

/// صفحة العروض المستقلة للمشتري.
///
/// هذه الطبقة عرض فقط: الجلب والتبويب في [OffersFeedViewModel]، وكل
/// رقاقة/بطاقة/حالة في مكوّن مستقل. تُعرض النتائج كما يعيدها الخادم فقط
/// (معتمدة وسارية).
class OffersScreen extends StatefulWidget {
  final OffersRepository? repository;
  final String initialTab;

  const OffersScreen({super.key, this.repository, this.initialTab = 'ALL'});

  @override
  State<OffersScreen> createState() => _OffersScreenState();
}

class _OffersScreenState extends State<OffersScreen> {
  late final OffersFeedViewModel _viewModel;

  @override
  void initState() {
    super.initState();
    _viewModel = OffersFeedViewModel(repository: widget.repository);
    if (widget.initialTab != 'ALL') {
      _viewModel.selectTab(widget.initialTab);
    }
  }

  @override
  void dispose() {
    _viewModel.dispose();
    super.dispose();
  }

  void _openOffer(PublicOffer offer) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => OfferDetailScreen(
          offerId: offer.id,
          initialOffer: offer,
          repository: widget.repository,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: colors.surfaceElevated,
        appBar: AppBar(
          backgroundColor: colors.surface,
          elevation: 0,
          centerTitle: true,
          title: Text(
            OfferConstants.offersTitle,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w900,
              color: colors.textPrimary,
            ),
          ),
          iconTheme: IconThemeData(color: colors.textPrimary),
        ),
        body: ListenableBuilder(
          listenable: _viewModel,
          builder: (context, _) {
            final state = _viewModel.state;
            return Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.s16,
                    AppSpacing.s12,
                    AppSpacing.s16,
                    AppSpacing.s4,
                  ),
                  child: SegmentedButton<String>(
                    segments: OfferConstants.publicTabs
                        .map(
                          (tab) => ButtonSegment(
                            value: tab.key,
                            label: Text(tab.label),
                            icon: tab.icon == null
                                ? null
                                : Icon(tab.icon, size: 16),
                          ),
                        )
                        .toList(),
                    selected: {state.selectedTab},
                    showSelectedIcon: false,
                    onSelectionChanged: (value) =>
                        _viewModel.selectTab(value.first),
                  ),
                ),
                Expanded(child: _buildBody(state)),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _buildBody(OffersFeedState state) {
    if (state.isLoading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (state.errorMessage != null) {
      return OfferErrorState(
        message: state.errorMessage!,
        onRetry: _viewModel.load,
      );
    }
    if (state.isEmpty) {
      return OfferEmptyState(
        title: state.selectedTab == OfferConstants.typeVip
            ? OfferConstants.emptyVipOffers
            : OfferConstants.emptyOffers,
        hint: OfferConstants.emptyOffersHint,
        onRefresh: _viewModel.load,
      );
    }
    final visible = state.visibleOffers;
    return RefreshIndicator(
      onRefresh: _viewModel.load,
      child: ListView.separated(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.s16,
          AppSpacing.s12,
          AppSpacing.s16,
          AppSpacing.s24,
        ),
        itemCount: visible.length,
        separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.s12),
        itemBuilder: (context, index) {
          final offer = visible[index];
          return OfferCard(offer: offer, onTap: () => _openOffer(offer));
        },
      ),
    );
  }
}
