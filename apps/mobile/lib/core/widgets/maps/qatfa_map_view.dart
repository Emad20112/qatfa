import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:maplibre_gl/maplibre_gl.dart';
import '../../../data/models/qatfa_models.dart';

/// ويدجت خريطة قطفة التفاعلية المبني على MapLibre GL بهوية قطفة البصرية (#15803D)
/// يلتزم بعدم تتبع GPS في الخلفية والطلب لمرة واحدة فقط عند النقر
class QatfaMapView extends StatefulWidget {
  final MarketItem market;
  final List<StallItem> stalls;
  final StallItem? selectedStall;
  final ValueChanged<StallItem>? onStallSelected;
  final bool pinningMode;
  final LatLng? pinnedPosition;
  final ValueChanged<LatLng>? onPinChanged;
  final ValueChanged<String>? onStatusMessage;

  const QatfaMapView({
    super.key,
    required this.market,
    this.stalls = const [],
    this.selectedStall,
    this.onStallSelected,
    this.pinningMode = false,
    this.pinnedPosition,
    this.onPinChanged,
    this.onStatusMessage,
  });

  @override
  State<QatfaMapView> createState() => QatfaMapViewState();
}

class QatfaMapViewState extends State<QatfaMapView> {
  static const String _customStyleUrl = String.fromEnvironment('MAP_TILE_STYLE_URL');
  static const String _geoapifyApiKey = String.fromEnvironment(
    'GEOAPIFY_API_KEY',
    defaultValue: '314c67e37a9a45ab96c5ec6fa587cd48',
  );

  static String get _geoapifyVectorStyleUrl =>
      'https://maps.geoapify.com/v1/styles/osm-bright/style.json?apiKey=$_geoapifyApiKey';
  MapLibreMapController? _controller;
  bool _locating = false;
  bool _styleLoaded = false;
  final Map<String, StallItem> _circleStallMap = {};
  Circle? _pinCircle;

  bool get _isWidgetTest =>
      !kIsWeb && Platform.environment.containsKey('FLUTTER_TEST');

  static String get _fallbackOsmStyleJson => jsonEncode({
        'version': 8,
        'name': 'Qatfa Yemen OSM',
        'sources': {
          'osm-raster': {
            'type': 'raster',
            'tiles': ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            'tileSize': 256,
            'maxzoom': 19,
            'attribution': '© OpenStreetMap contributors',
          },
        },
        'layers': [
          {
            'id': 'osm-raster-layer',
            'type': 'raster',
            'source': 'osm-raster',
          },
        ],
      });

  String get _resolvedStyle {
    if (_customStyleUrl.isNotEmpty) return _customStyleUrl;
    if (_geoapifyApiKey.isNotEmpty) return _geoapifyVectorStyleUrl;
    return _fallbackOsmStyleJson;
  }

  List<LatLng> _marketBoundaryLatLngs() {
    final raw = widget.market.boundaryPolygon;
    if (raw != null && raw.length >= 3) {
      return raw.map((p) => LatLng(p[1], p[0])).toList();
    }
    final lat = widget.market.latitude;
    final lng = widget.market.longitude;
    return [
      LatLng(lat + 0.0013, lng - 0.0018),
      LatLng(lat + 0.0012, lng + 0.0018),
      LatLng(lat - 0.0013, lng + 0.0019),
      LatLng(lat - 0.0012, lng - 0.0019),
      LatLng(lat + 0.0013, lng - 0.0018),
    ];
  }

  LatLng _stallLatLng(StallItem stall) {
    if (stall.latitude != null && stall.longitude != null) {
      return LatLng(stall.latitude!, stall.longitude!);
    }
    final latOffset = (0.5 - stall.latitudeOffset) * 0.0022;
    final lngOffset = (stall.longitudeOffset - 0.5) * 0.0026;
    return LatLng(
      widget.market.latitude + latOffset,
      widget.market.longitude + lngOffset,
    );
  }

  void _onMapCreated(MapLibreMapController controller) {
    _controller = controller;
    controller.onCircleTapped.add((circle) {
      final stall = _circleStallMap[circle.id];
      if (stall != null) {
        widget.onStallSelected?.call(stall);
      }
    });
  }

  @override
  void didUpdateWidget(covariant QatfaMapView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.market.id != widget.market.id) {
      _controller?.animateCamera(
        CameraUpdate.newLatLngZoom(
          LatLng(widget.market.latitude, widget.market.longitude),
          15.8,
        ),
      );
      _renderOverlays();
    } else if (oldWidget.stalls != widget.stalls ||
        oldWidget.pinnedPosition != widget.pinnedPosition) {
      _renderOverlays();
    }
  }

  Future<void> _onStyleLoaded() async {
    _styleLoaded = true;
    await _renderOverlays();
  }

  Future<void> _renderOverlays() async {
    final controller = _controller;
    if (controller == null || !_styleLoaded || !mounted) return;
    await controller.clearFills();
    await controller.clearLines();
    await controller.clearCircles();
    await controller.clearSymbols();
    _pinCircle = null;

    final polygon = _marketBoundaryLatLngs();
    await controller.addFill(
      FillOptions(
        geometry: [polygon],
        fillColor: '#15803D',
        fillOpacity: 0.16,
      ),
    );
    await controller.addLine(
      LineOptions(
        geometry: polygon,
        lineColor: '#15803D',
        lineWidth: 2.5,
      ),
    );

    if (widget.pinningMode) {
      final pos = widget.pinnedPosition ??
          LatLng(widget.market.latitude, widget.market.longitude);
      _pinCircle = await controller.addCircle(
        CircleOptions(
          geometry: pos,
          circleRadius: 11.0,
          circleColor: '#E65100',
          circleStrokeWidth: 3.0,
          circleStrokeColor: '#FFFFFF',
        ),
      );
      return;
    }

    _circleStallMap.clear();
    for (final stall in widget.stalls) {
      final coords = _stallLatLng(stall);
      final isActive = stall.isOpenNow && stall.isAvailable;
      final circle = await controller.addCircle(
        CircleOptions(
          geometry: coords,
          circleRadius: 10.0,
          circleColor: isActive ? '#15803D' : '#94A3B8',
          circleStrokeWidth: 2.5,
          circleStrokeColor: '#FFFFFF',
        ),
      );
      _circleStallMap[circle.id] = stall;
      await controller.addSymbol(
        SymbolOptions(
          geometry: coords,
          textField: 'مفرش ${stall.stallNumber}',
          textOffset: const Offset(0, 1.5),
          textSize: 12.0,
          textColor: '#1A202C',
          textHaloColor: '#FFFFFF',
          textHaloWidth: 1.5,
        ),
      );
    }
  }

  Future<void> _updatePin(LatLng next) async {
    widget.onPinChanged?.call(next);
    final controller = _controller;
    if (controller != null && _pinCircle != null) {
      await controller.updateCircle(
        _pinCircle!,
        CircleOptions(geometry: next),
      );
    }
  }

  /// طلب GPS لمرة واحدة فقط عند ضغط المستخدم على زر الموقع
  Future<void> locateMeOnce() async {
    if (_locating) return;
    setState(() => _locating = true);
    try {
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        widget.onStatusMessage?.call(
          'يرجى السماح بصلاحية الموقع لتحديد موقعك في السوق',
        );
        return;
      }
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 6),
        ),
      );
      final target = LatLng(pos.latitude, pos.longitude);
      await _controller?.animateCamera(
        CameraUpdate.newLatLngZoom(target, 16.5),
      );
      if (widget.pinningMode) {
        await _updatePin(target);
      }
      widget.onStatusMessage?.call('تم تحديد موقعك داخل السوق بدقة 🧭');
    } catch (_) {
      await _controller?.animateCamera(
        CameraUpdate.newLatLngZoom(
          LatLng(widget.market.latitude, widget.market.longitude),
          16.0,
        ),
      );
      widget.onStatusMessage?.call('تم التمركز على ${widget.market.name}');
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  @override
  void dispose() {
    _controller?.onCircleTapped.clear();
    _circleStallMap.clear();
    _controller = null;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_isWidgetTest) {
      return Container(
        color: const Color(0xFFECFDF5),
        child: Stack(
          children: [
            Center(
              child: Text(
                'خريطة ${widget.market.name} التفاعلية',
                style: const TextStyle(
                  color: Color(0xFF15803D),
                  fontWeight: FontWeight.bold,
                ),
              ),
            ),
            ...widget.stalls.map(
              (stall) => Align(
                alignment: FractionalOffset(
                  stall.longitudeOffset,
                  stall.latitudeOffset,
                ),
                child: GestureDetector(
                  onTap: () => widget.onStallSelected?.call(stall),
                  child: Chip(
                    label: Text('مفرش ${stall.stallNumber}'),
                    backgroundColor: Colors.white,
                  ),
                ),
              ),
            ),
          ],
        ),
      );
    }

    return Stack(
      children: [
        MapLibreMap(
          initialCameraPosition: CameraPosition(
            target: LatLng(widget.market.latitude, widget.market.longitude),
            zoom: 15.8,
          ),
          styleString: _resolvedStyle,
          minMaxZoomPreference: const MinMaxZoomPreference(14.0, 18.0),
          myLocationEnabled: false,
          compassEnabled: true,
          onMapCreated: _onMapCreated,
          onStyleLoadedCallback: _onStyleLoaded,
          onMapClick: widget.pinningMode
              ? (_, latLng) => _updatePin(latLng)
              : null,
        ),
        Positioned(
          right: 12,
          bottom: 8,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.85),
              borderRadius: BorderRadius.circular(6),
            ),
            child: const Text(
              'Powered by Geoapify | © OpenStreetMap contributors',
              style: TextStyle(fontSize: 10, color: Color(0xFF475569)),
            ),
          ),
        ),
      ],
    );
  }
}
