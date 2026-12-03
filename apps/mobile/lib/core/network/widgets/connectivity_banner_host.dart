import 'dart:async';

import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../connectivity/network_connectivity_manager.dart';
import '../models/connectivity_status.dart';

enum _BannerKind {
  none,
  offline,
  serverUnavailable,
  serverSlow,
  recovering,
  backOnline,
}

/// عارض حالة الاتصال المركزي في أعلى الواجهة.
///
/// - يعرض رسائل عربية واضحة غير تقنية دون تعطيل التطبيق (بدون Dialogs مزعجة).
/// - يدعم RTL والوضعين الفاتح والداكن.
/// - يمنع تكرار التنبيهات أو تكدسها.
/// - يُخفي رسالة الانقطاع تلقائياً عند عودة الاتصال، ولا يعرض رسالة العودة
///   إلا بعد انقطاع فعلي مؤكد.
/// - يربط دورة حياة التطبيق (`WidgetsBindingObserver`) بـ [NetworkConnectivityManager].
class ConnectivityBannerHost extends StatefulWidget {
  final Widget child;
  final NetworkConnectivityManager? manager;

  const ConnectivityBannerHost({super.key, required this.child, this.manager});

  @override
  State<ConnectivityBannerHost> createState() => _ConnectivityBannerHostState();
}

class _ConnectivityBannerHostState extends State<ConnectivityBannerHost>
    with WidgetsBindingObserver {
  late final NetworkConnectivityManager _manager;
  StreamSubscription<ConnectivitySnapshot>? _statusSub;
  StreamSubscription<ConnectivityRecoveryEvent>? _recoverySub;
  Timer? _backOnlineTimer;

  _BannerKind _bannerKind = _BannerKind.none;
  bool _slowDismissed = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _manager = widget.manager ?? NetworkConnectivityManager.instance;
    _syncBannerFromStatus(_manager.status);
    _statusSub = _manager.onStatusChanged.listen((snapshot) {
      if (!mounted) return;
      _syncBannerFromStatus(snapshot.status);
    });
    _recoverySub = _manager.onRecovered.listen((_) {
      if (!mounted) return;
      _showBackOnlineBanner();
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _manager.onAppLifecycleChanged(state);
  }

  void _syncBannerFromStatus(ConnectivityStatus status) {
    _BannerKind next;
    switch (status) {
      case ConnectivityStatus.offline:
        _backOnlineTimer?.cancel();
        _slowDismissed = false;
        next = _BannerKind.offline;
        break;
      case ConnectivityStatus.serverUnavailable:
        _backOnlineTimer?.cancel();
        _slowDismissed = false;
        next = _BannerKind.serverUnavailable;
        break;
      case ConnectivityStatus.serverSlow:
        if (_slowDismissed) return;
        next = _BannerKind.serverSlow;
        break;
      case ConnectivityStatus.recovering:
        next = _BannerKind.recovering;
        break;
      case ConnectivityStatus.online:
        _slowDismissed = false;
        if (_bannerKind == _BannerKind.backOnline) return;
        next = _BannerKind.none;
        break;
      case ConnectivityStatus.initializing:
      case ConnectivityStatus.checking:
        return;
    }

    if (next != _bannerKind && mounted) {
      setState(() => _bannerKind = next);
    }
  }

  void _showBackOnlineBanner() {
    _backOnlineTimer?.cancel();
    setState(() => _bannerKind = _BannerKind.backOnline);
    _backOnlineTimer = Timer(const Duration(seconds: 4), () {
      if (!mounted) return;
      if (_bannerKind == _BannerKind.backOnline) {
        setState(() => _bannerKind = _BannerKind.none);
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _backOnlineTimer?.cancel();
    _statusSub?.cancel();
    _recoverySub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        widget.child,
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          child: SafeArea(
            bottom: false,
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 260),
              switchInCurve: Curves.easeOutCubic,
              switchOutCurve: Curves.easeInCubic,
              child: _bannerKind == _BannerKind.none
                  ? const SizedBox.shrink()
                  : Padding(
                      key: ValueKey(_bannerKind),
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.s12,
                        AppSpacing.s8,
                        AppSpacing.s12,
                        0,
                      ),
                      child: _buildBanner(context, _bannerKind),
                    ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildBanner(BuildContext context, _BannerKind kind) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final colors = context.colors;

    late final String title;
    late final String subtitle;
    late final IconData icon;
    late final Color accentColor;
    late final Color bgColor;
    bool showRetry = false;
    bool dismissible = false;

    switch (kind) {
      case _BannerKind.offline:
        title = 'انقطع اتصال الإنترنت';
        subtitle = 'تحقق من اتصالك بالشبكة، وسنحاول استعادة الاتصال تلقائياً.';
        icon = Icons.wifi_off_rounded;
        accentColor = AppColors.statusDanger;
        bgColor = isDark
            ? const Color(0xFF2B1414)
            : AppColors.statusDangerLight;
        showRetry = true;
        break;
      case _BannerKind.serverUnavailable:
        title = 'نواجه مشكلة في الاتصال بالخدمة';
        subtitle = 'الخدمة غير متاحة حالياً، يرجى المحاولة بعد قليل.';
        icon = Icons.cloud_off_rounded;
        accentColor = AppColors.agateOrange;
        bgColor = isDark ? const Color(0xFF2A1C10) : AppColors.agateOrangeLight;
        showRetry = true;
        break;
      case _BannerKind.serverSlow:
        title = 'الاتصال بالإنترنت ضعيف';
        subtitle = 'قد يستغرق تحميل البيانات وقتاً أطول.';
        icon = Icons.network_check_rounded;
        accentColor = AppColors.statusWarning;
        bgColor = isDark
            ? const Color(0xFF2B2310)
            : AppColors.statusWarningLight;
        dismissible = true;
        break;
      case _BannerKind.recovering:
        title = 'جاري استعادة الاتصال...';
        subtitle = 'نتحقق من جاهزية الخدمة لإعادة المزامنة.';
        icon = Icons.sync_rounded;
        accentColor = AppColors.statusInfo;
        bgColor = isDark ? const Color(0xFF102430) : AppColors.statusInfoLight;
        break;
      case _BannerKind.backOnline:
        title = 'عاد الاتصال بالإنترنت';
        subtitle = 'يمكنك الآن متابعة استخدام التطبيق.';
        icon = Icons.check_circle_rounded;
        accentColor = AppColors.statusSuccess;
        bgColor = isDark ? const Color(0xFF11291B) : AppColors.freshGreenLight;
        dismissible = true;
        break;
      case _BannerKind.none:
        return const SizedBox.shrink();
    }

    return Semantics(
      liveRegion: true,
      label: '$title. $subtitle',
      child: Material(
        elevation: 4,
        borderRadius: BorderRadius.circular(14),
        color: bgColor,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: accentColor.withValues(alpha: 0.35)),
          ),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.s12,
            vertical: AppSpacing.s10,
          ),
          child: Row(
            children: [
              Icon(icon, color: accentColor, size: 22),
              const SizedBox(width: AppSpacing.s10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: colors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      style: TextStyle(
                        fontSize: 11.5,
                        color: colors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              if (showRetry)
                TextButton(
                  onPressed: () => _manager.checkNow(force: true),
                  style: TextButton.styleFrom(
                    foregroundColor: accentColor,
                    minimumSize: const Size(48, 36),
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                  ),
                  child: const Text(
                    'إعادة الفحص',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                  ),
                ),
              if (dismissible)
                IconButton(
                  onPressed: () {
                    setState(() {
                      if (_bannerKind == _BannerKind.serverSlow) {
                        _slowDismissed = true;
                      }
                      _bannerKind = _BannerKind.none;
                    });
                  },
                  icon: Icon(
                    Icons.close_rounded,
                    size: 18,
                    color: colors.textSecondary,
                  ),
                  tooltip: 'إغلاق التنبيه',
                  constraints: const BoxConstraints(
                    minWidth: 36,
                    minHeight: 36,
                  ),
                  padding: EdgeInsets.zero,
                ),
            ],
          ),
        ),
      ),
    );
  }
}
