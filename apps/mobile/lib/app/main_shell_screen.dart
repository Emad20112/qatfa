import 'dart:async';

import 'package:flutter/material.dart';

import '../core/widgets/navigation/qatfa_bottom_nav_bar.dart';
import '../data/services/auth_session.dart';
import '../data/services/session/session_manager.dart';
import '../ui/features/auth/views/login_screen.dart';
import '../ui/features/bookings/views/bookings_screen.dart';
import '../ui/features/home/views/home_screen.dart';
import '../ui/features/markets/views/markets_screen.dart';
import '../ui/features/profile/views/profile_screen.dart';
import '../ui/features/seller/views/quick_publish_screen.dart';
import '../ui/features/seller/views/seller_onboarding_screen.dart';
import '../ui/features/seller_interactions/views/seller_interactions_screen.dart';

/// الشاشة الهيكلية الرئيسية للتطبيق (Main Shell Screen)
/// تربط شريط التنقل السفلي المطور مع التبويبات الأربعة وزر النشر العائم
class MainShellScreen extends StatefulWidget {
  const MainShellScreen({super.key});

  @override
  State<MainShellScreen> createState() => _MainShellScreenState();
}

class _MainShellScreenState extends State<MainShellScreen> {
  int _currentIndex = 0;
  StreamSubscription<SessionEndReason>? _sessionEndSub;

  @override
  void initState() {
    super.initState();
    // نستمع لانتهاء الجلسة لإعادة بناء الواجهة فوراً (ضيف/مسجل).
    // تغيّر الجلسة من ضيف إلى مسجل بعد OTP لا يُبث عبر onSessionEnd، لكن
    // العودة للجذر تعيد بناء هذه الشاشة أصلاً — فيظهر المستخدم المسجل.
    _sessionEndSub = SessionManager.instance.onSessionEnd.listen((_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _sessionEndSub?.cancel();
    super.dispose();
  }

  /// يستدعى من الأبناء بعد أي تغيير في المصادقة لإعادة بناء التبويبات
  /// (الملف الشخصي / الحجوزات) التي تعتمد على حالة الجلسة.
  void _onAuthChanged() {
    if (mounted) setState(() {});
  }
  void _onTabSelected(int index) {
    setState(() {
      _currentIndex = index;
    });
  }

  void _openQuickPublish() {
    if (AuthSession.instance.isGuest) {
      // توجيه المستخدم الضيف مباشرة إلى واجهة تسجيل الدخول كبائع مقاوِتي
      Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => const LoginScreen(initialRole: 'SELLER'),
        ),
      );
      return;
    }

    final user = AuthSession.instance.currentUser;
    if (user != null && !user.isSeller) {
      // إذا كان مسجلاً كمشتري ويريد نشر قطفة، يوجه لإعداد مفرشه كبائع
      Navigator.of(
        context,
      ).push(MaterialPageRoute(builder: (_) => const SellerOnboardingScreen()));
      return;
    }

    // للمقاوتي المسجل، فتح شاشة النشر السريع
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => QuickPublishScreen(
          storeName: user?.storeName ?? 'مفرش القات المختار',
          sellerPhoneNumber: user?.phoneNumber ?? '+967777111222',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isSeller = AuthSession.instance.currentUser?.isSeller ?? false;

    return Scaffold(
      // تنسيق الشريط العائم: ملتصق بأسفل الشاشة بدون مساحة بيضاء إضافية
      extendBody: true,
      body: IndexedStack(
        index: _currentIndex,
        children: [
          HomeScreen(onOpenMarkets: () => _onTabSelected(1)),
          const MarketsScreen(),
          isSeller ? const SellerInteractionsScreen() : const BookingsScreen(),
          ProfileScreen(
            onPostDropTap: _openQuickPublish,
            onNavigateBookings: () => _onTabSelected(2),
            onAuthChanged: _onAuthChanged,
          ),
        ],
      ),
      bottomNavigationBar: QatfaBottomNavBar(
        currentIndex: _currentIndex,
        onTap: _onTabSelected,
        onPostDropTap: _openQuickPublish,
        thirdTabLabel: isSeller ? 'التفاعلات' : 'حجوزاتي',
        thirdTabIcon: isSeller
            ? Icons.insights_outlined
            : Icons.shopping_bag_outlined,
        thirdTabActiveIcon: isSeller
            ? Icons.insights_rounded
            : Icons.shopping_bag_rounded,
      ),
    );
  }
}
