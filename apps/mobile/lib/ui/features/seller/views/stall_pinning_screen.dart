import 'package:flutter/material.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../../../../core/widgets/maps/qatfa_map_view.dart';
import '../../../../data/models/qatfa_models.dart';
import '../../../../data/services/mock_qatfa_data.dart';
import '../../../../data/services/stores_service.dart';

/// شاشة تثبيت موقع مفرش المقاوتي على الخريطة التفاعلية
class StallPinningScreen extends StatefulWidget {
  final String? initialCity;
  final String? initialMarketName;
  final VoidCallback? onSaved;

  const StallPinningScreen({
    super.key,
    this.initialCity,
    this.initialMarketName,
    this.onSaved,
  });

  @override
  State<StallPinningScreen> createState() => _StallPinningScreenState();
}

class _StallPinningScreenState extends State<StallPinningScreen> {
  final GlobalKey<QatfaMapViewState> _mapKey = GlobalKey<QatfaMapViewState>();
  final StoresService _storesService = StoresService();
  final TextEditingController _stallNumberCtrl = TextEditingController();
  final TextEditingController _landmarkCtrl = TextEditingController();

  late MarketItem _selectedMarket;
  late LatLng _pinCoords;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _selectedMarket = MockQatfaData.initialMarkets.firstWhere(
      (m) =>
          (widget.initialMarketName != null && m.name.contains(widget.initialMarketName!)) ||
          (widget.initialCity != null && m.city == widget.initialCity),
      orElse: () => MockQatfaData.initialMarkets.first,
    );
    _pinCoords = LatLng(_selectedMarket.latitude, _selectedMarket.longitude);
  }

  @override
  void dispose() {
    _stallNumberCtrl.dispose();
    _landmarkCtrl.dispose();
    super.dispose();
  }

  Future<void> _saveLocation() async {
    setState(() {
      _error = null;
      _saving = true;
    });
    try {
      await _storesService.saveStoreLocation(
        latitude: _pinCoords.latitude,
        longitude: _pinCoords.longitude,
        stallNumber: _stallNumberCtrl.text,
        stallLandmark: _landmarkCtrl.text,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم تثبيت إحداثيات ومعلم المفرش بنجاح 📍')),
      );
      widget.onSaved?.call();
      Navigator.pop(context, {
        'latitude': _pinCoords.latitude,
        'longitude': _pinCoords.longitude,
        'stallNumber': _stallNumberCtrl.text.trim(),
        'stallLandmark': _landmarkCtrl.text.trim(),
      });
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Invalid argument(s): ', ''));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Scaffold(
      appBar: AppBar(
        title: const Text('تثبيت موقع المفرش على الخريطة'),
        backgroundColor: colors.primary,
        foregroundColor: Colors.white,
      ),
      body: ListView(
        padding: AppSpacing.p16,
        children: [
          DropdownButtonFormField<MarketItem>(
            value: _selectedMarket,
            decoration: const InputDecoration(
              labelText: 'السوق الشعبي',
              border: OutlineInputBorder(),
            ),
            items: MockQatfaData.initialMarkets
                .map((m) => DropdownMenuItem(value: m, child: Text('${m.name} - ${m.city}')))
                .toList(),
            onChanged: (next) {
              if (next == null) return;
              setState(() {
                _selectedMarket = next;
                _pinCoords = LatLng(next.latitude, next.longitude);
              });
            },
          ),
          const SizedBox(height: AppSpacing.s12),
          SizedBox(
            height: 280,
            child: ClipRRect(
              borderRadius: AppSpacing.radius16,
              child: QatfaMapView(
                key: _mapKey,
                market: _selectedMarket,
                pinningMode: true,
                pinnedPosition: _pinCoords,
                onPinChanged: (pos) => setState(() => _pinCoords = pos),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.s8),
          OutlinedButton.icon(
            onPressed: () => _mapKey.currentState?.locateMeOnce(),
            icon: const Icon(Icons.my_location_rounded),
            label: const Text('التقاط موقعي الحالي عبر GPS (لمرة واحدة)'),
          ),
          const SizedBox(height: AppSpacing.s12),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(_error!, style: const TextStyle(color: Colors.red, fontWeight: FontWeight.bold)),
            ),
          TextField(
            controller: _stallNumberCtrl,
            decoration: const InputDecoration(
              labelText: 'رقم المفرش (إلزامي) *',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: AppSpacing.s12),
          TextField(
            controller: _landmarkCtrl,
            decoration: const InputDecoration(
              labelText: 'وصف المعلم البارز بالسوق (إلزامي) *',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: AppSpacing.s16),
          QatfaPrimaryButton(
            label: 'حفظ موقع المفرش',
            isLoading: _saving,
            onPressed: _saveLocation,
            height: 50,
          ),
        ],
      ),
    );
  }
}
