import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../data/repositories/offers_repository.dart';
import '../../../../domain/models/offer_models.dart';
import '../constants/offer_constants.dart';
import '../view_models/seller_offers_view_model.dart';
import '../widgets/offer_states.dart';
import '../widgets/seller_offer_tile.dart';
import 'create_offer_screen.dart';

/// Ø¥Ø¯Ø§Ø±Ø© Ø¹Ø±ÙˆØ¶ Ø§Ù„Ø¨Ø§Ø¦Ø¹: Ø§Ù„Ø³Ø¬Ù„ ÙˆØ§Ù„Ø­Ø§Ù„Ø§Øª ÙˆØ¥Ø±Ø³Ø§Ù„ Ø·Ù„Ø¨ Ø¬Ø¯ÙŠØ¯.
///
/// Ø§Ù„Ø­Ø§Ù„Ø© ÙÙŠ [SellerOffersViewModel]ØŒ ÙˆØ§Ù„Ø¹Ù†Ø§ØµØ± ÙÙŠ Ù…ÙƒÙˆÙ‘Ù†Ø§Øª Ù…Ø³ØªÙ‚Ù„Ø©.
class SellerOffersScreen extends StatefulWidget {
  final OffersRepository? repository;

  const SellerOffersScreen({super.key, this.repository});

  @override
  State<SellerOffersScreen> createState() => _SellerOffersScreenState();
}

class _SellerOffersScreenState extends State<SellerOffersScreen> {
  late final SellerOffersViewModel _viewModel;

  @override
  void initState() {
    super.initState();
    _viewModel = SellerOffersViewModel(repository: widget.repository);
  }

  @override
  void dispose() {
    _viewModel.dispose();
    super.dispose();
  }

  Future<void> _openCreateForm() async {
    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => CreateOfferScreen(repository: widget.repository),
      ),
    );
    if (created == true) await _viewModel.load();
  }

  Future<void> _cancelOffer(SellerOffer offer) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => Directionality(
        textDirection: TextDirection.rtl,
        child: AlertDialog(
          title: Text(
            offer.isApproved
                ? OfferConstants.cancelApprovedTitle
                : 'Ø¥Ù„ØºØ§Ø¡ Ø§Ù„Ø·Ù„Ø¨',
          ),
          content: Text(
            offer.isApproved
                ? OfferConstants.cancelApprovedBody
                : OfferConstants.cancelPendingBody,
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text(OfferConstants.back),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text(OfferConstants.confirm),
            ),
          ],
        ),
      ),
    );
    if (confirmed != true) return;
    final error = await _viewModel.cancelOffer(offer.id);
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(error ?? 'ØªÙ… Ø¥ÙŠÙ‚Ø§Ù Ø§Ù„Ø¹Ø±Ø¶')));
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
          title: Text(
            OfferConstants.sellerOffersTitle,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w900,
              color: colors.textPrimary,
            ),
          ),
          iconTheme: IconThemeData(color: colors.textPrimary),
        ),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: _openCreateForm,
          backgroundColor: colors.primary,
          foregroundColor: Colors.white,
          icon: const Icon(Icons.add_rounded),
          label: const Text(OfferConstants.addOffer),
        ),
        body: ListenableBuilder(
          listenable: _viewModel,
          builder: (context, _) => _buildBody(_viewModel.state),
        ),
      ),
    );
  }

  Widget _buildBody(SellerOffersState state) {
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
        title: OfferConstants.emptySellerOffers,
        hint: OfferConstants.emptySellerOffersHint,
        onRefresh: _viewModel.load,
      );
    }
    return RefreshIndicator(
      onRefresh: _viewModel.load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.s16,
          AppSpacing.s16,
          AppSpacing.s16,
          96,
        ),
        itemCount: state.offers.length,
        separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.s12),
        itemBuilder: (context, index) {
          final offer = state.offers[index];
          return SellerOfferTile(
            offer: offer,
            onCancel: () => _cancelOffer(offer),
          );
        },
      ),
    );
  }
}
