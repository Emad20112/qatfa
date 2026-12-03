import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import 'core/network/connectivity/network_connectivity_manager.dart';
import 'core/network/widgets/connectivity_banner_host.dart';
import 'core/theme/app_theme.dart';
import 'core/responsive/text_scaler_boundary.dart';
import 'app/app_router.dart';
import 'app/main_shell_screen.dart';
import 'logic/blocs/drops_feed_bloc.dart';
import 'logic/blocs/markets_bloc.dart';
import 'logic/blocs/city_selector_bloc.dart';
import 'data/services/auth_session.dart';
import 'data/services/session/session_manager.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // تهيئة مركزية واحدة للجلسة (قراءة آمنة واحدة، بدون طلبات شبكة)
  await SessionManager.instance.init();
  await AuthSession.instance.init();
  unawaited(NetworkConnectivityManager.instance.initialize());
  runApp(const QatfaApp());
}

/// التطبيق الرئيسي لمنصة قطفة
class QatfaApp extends StatelessWidget {
  const QatfaApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: [
        BlocProvider<CitySelectorBloc>(create: (_) => CitySelectorBloc()),
        BlocProvider<DropsFeedBloc>(
          create: (_) => DropsFeedBloc()..add(const LoadDropsFeed()),
        ),
        BlocProvider<MarketsBloc>(
          create: (_) => MarketsBloc()..add(const LoadMarkets()),
        ),
      ],
      child: MaterialApp(
        title: 'قطفة - Qatfa',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light,
        darkTheme: AppTheme.dark,
        themeMode: ThemeMode.system,
        builder: (context, child) {
          // تطويق التطبيق لحماية الشاشات من انهيار الخطوط الكبيرة وعرض حالة الاتصال المركزية
          return Directionality(
            textDirection: TextDirection.rtl,
            child: ConnectivityBannerHost(
              child: TextScalerBoundary(
                minScale: 0.85,
                maxScale: 1.30,
                child: child ?? const SizedBox.shrink(),
              ),
            ),
          );
        },
        initialRoute: AppRouter.home,
        onGenerateRoute: AppRouter.onGenerateRoute,
        home: const MainShellScreen(),
      ),
    );
  }
}
