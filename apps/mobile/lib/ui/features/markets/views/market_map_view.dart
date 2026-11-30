import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/buttons/qatfa_phone_button.dart';
import '../../../../core/widgets/buttons/qatfa_whatsapp_button.dart';
import '../../../../core/widgets/chips/qatfa_status_badge.dart';
import '../../../../core/widgets/maps/qatfa_map_view.dart';
import '../../../../data/models/qatfa_models.dart';
import '../../../../data/services/mock_qatfa_data.dart';

/// شاشة خريطة السوق التفاعلية ومواقع المفارش عبر MapLibre GL
class MarketMapView extends StatefulWidget {
  final MarketItem market;

  const MarketMapView({super.key, required this.market});

  @override
  State<MarketMapView> createState() => _MarketMapViewState();
}

class _MarketMapViewState extends State<MarketMapView> {
  final GlobalKey<QatfaMapViewState> _mapKey = GlobalKey<QatfaMapViewState>();
  late List<StallItem> _marketStalls;
  StallItem? _selectedStall;

  @override
  void initState() {
    super.initState();
    final byMarket = MockQatfaData.stalls
        .where((s) => s.marketId == widget.market.id)
        .toList();
    _marketStalls = byMarket.isNotEmpty
        ? byMarket
        : MockQatfaData.stalls
            .where((s) => s.city == widget.market.city)
            .toList();
    if (_marketStalls.isEmpty) {
      _marketStalls = MockQatfaData.stalls;
    }
    _selectedStall = _marketStalls.firstWhere(
      (s) => s.isAvailable,
      orElse: () => _marketStalls.first,
    );
  }

  Future<void> _openExternalMaps(StallItem stall) async {
    final lat = stall.latitude ?? widget.market.latitude;
    final lng = stall.longitude ?? widget.market.longitude;
    final uri = Uri.parse(
      'https://www.openstreetmap.org/?mlat=$lat&mlon=$lng#map=17/$lat/$lng',
    );
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Scaffold(
      backgroundColor: colors.surfaceElevated,
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'خريطة ${widget.market.name}',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: colors.textPrimary,
              ),
            ),
            Text(
              '${widget.market.city} — ${widget.market.address}',
              style: TextStyle(fontSize: 11, color: colors.textSecondary),
            ),
          ],
        ),
        backgroundColor: colors.surface,
        elevation: 0,
        leading: IconButton(
          icon: Icon(Icons.arrow_back_rounded, color: colors.textPrimary),
          onPressed: () => Navigator.pop(context),
        ),
      ),
      body: Stack(
        children: [
          Positioned.fill(
            child: QatfaMapView(
              key: _mapKey,
              market: widget.market,
              stalls: _marketStalls,
              selectedStall: _selectedStall,
              onStallSelected: (stall) => setState(() => _selectedStall = stall),
              onStatusMessage: (msg) {
                if (!mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text(msg), duration: const Duration(seconds: 2)),
                );
              },
            ),
          ),
          Positioned(
            top: AppSpacing.s16,
            left: AppSpacing.s16,
            child: FloatingActionButton.extended(
              heroTag: 'my_location_btn',
              onPressed: () => _mapKey.currentState?.locateMeOnce(),
              backgroundColor: colors.surface,
              foregroundColor: colors.primary,
              icon: const Icon(Icons.my_location_rounded, size: 18),
              label: const Text(
                'موقعي الحالي',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
              ),
            ),
          ),
          if (_selectedStall != null)
            Positioned(
              left: AppSpacing.s16,
              right: AppSpacing.s16,
              bottom: AppSpacing.s20,
              child: _buildStallPeekCard(colors, _selectedStall!),
            ),
        ],
      ),
    );
  }

  Widget _buildStallPeekCard(QatfaColors colors, StallItem stall) {
    return Material(
      elevation: 8,
      borderRadius: AppSpacing.radius20,
      color: colors.surface,
      child: Padding(
        padding: AppSpacing.p16,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                ClipRRect(
                  borderRadius: AppSpacing.radius12,
                  child: Container(
                    width: 70,
                    height: 70,
                    color: colors.surfaceElevated,
                    child: stall.dropImageUrl != null
                        ? Image.network(
                            stall.dropImageUrl!,
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) => const Icon(
                              Icons.eco_rounded,
                              color: Colors.green,
                            ),
                          )
                        : const Icon(Icons.eco_rounded, color: Colors.green),
                  ),
                ),
                const SizedBox(width: AppSpacing.s12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              stall.sellerName,
                              style: TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.bold,
                                color: colors.textPrimary,
                              ),
                            ),
                          ),
                          QatfaStatusBadge(
                            label: stall.isAvailable ? 'متوفر الآن' : 'نفدت الكمية',
                            statusType: stall.isAvailable
                                ? QatfaStatusType.fresh
                                : QatfaStatusType.soldOut,
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.s4),
                      Text(
                        'مفرش ${stall.stallNumber} • ${stall.stallLandmark}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: colors.primary,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.s2),
                      Text(
                        stall.dropTitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(fontSize: 12, color: colors.textSecondary),
                      ),
                      const SizedBox(height: AppSpacing.s4),
                      Row(
                        children: [
                          Text(
                            '${stall.price} ريال',
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w900,
                              color: Color(0xFFE65100),
                            ),
                          ),
                          Text(
                            ' / ${stall.unit}',
                            style: TextStyle(fontSize: 11, color: colors.textSecondary),
                          ),
                          const Spacer(),
                          if (stall.isVerified)
                            Row(
                              children: [
                                Icon(Icons.verified_rounded, size: 14, color: colors.primary),
                                const SizedBox(width: AppSpacing.s2),
                                Text(
                                  'رقم موثق',
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.bold,
                                    color: colors.primary,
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
            const SizedBox(height: AppSpacing.s12),
            Row(
              children: [
                Expanded(
                  child: QatfaWhatsAppButton(
                    phoneNumber: stall.phoneNumber,
                    dropTitle: stall.dropTitle,
                    price: '${stall.price} ريال',
                    label: 'مراسلة واتساب',
                    height: 40,
                  ),
                ),
                const SizedBox(width: AppSpacing.s8),
                QatfaPhoneButton(
                  phoneNumber: stall.phoneNumber,
                  isCircle: true,
                  size: 40,
                ),
                const SizedBox(width: AppSpacing.s8),
                IconButton.outlined(
                  onPressed: () => _openExternalMaps(stall),
                  tooltip: 'فتح في خرائط الهاتف',
                  icon: Icon(Icons.directions_rounded, color: colors.primary),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
