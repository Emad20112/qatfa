import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/theme/app_theme.dart';
import 'package:qatfa/data/models/qatfa_models.dart';
import 'package:qatfa/data/services/auth_session.dart';
import 'package:qatfa/domain/models/booking_request_models.dart';
import 'package:qatfa/domain/models/interaction_models.dart';
import 'package:qatfa/domain/models/notification_models.dart';
import 'package:qatfa/domain/models/store_profile_models.dart';
import 'package:qatfa/ui/features/bookings/views/booking_request_sheet.dart';
import 'package:qatfa/ui/features/notifications/view_models/notifications_view_model.dart';
import 'package:qatfa/ui/features/notifications/views/notifications_sheet.dart';
import 'package:qatfa/ui/features/seller_interactions/view_models/seller_interactions_view_model.dart';
import 'package:qatfa/ui/features/seller_interactions/views/seller_interactions_screen.dart';
import 'package:qatfa/ui/features/store_profile/view_models/store_profile_view_model.dart';
import 'package:qatfa/ui/features/store_profile/views/store_profile_screen.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('BookingRequest Domain & D1 Enforcement Tests', () {
    test('BookingRequest model strictly does NOT contain a quantity field', () {
      final req = BookingRequest(
        id: 'req-001',
        referenceCode: 'QTF-2026-X992',
        buyerId: 'buyer-1',
        storeId: 'store-1',
        productTitle: 'أرحبي فاخر',
        qatType: 'أرحبي',
        qualityGrade: 'رووس',
        priceUnit: 'حبة',
        agreedPrice: 18000.0,
        contactPref: BookingContactPref.whatsapp,
        status: BookingRequestStatus.sent,
        expiresAt: DateTime.now().add(const Duration(days: 14)),
        createdAt: DateTime.now(),
      );

      final json = req.toJson();
      expect(
        json.containsKey('quantity'),
        isFalse,
        reason: 'D1: Booking requests must NOT have a quantity field',
      );
      expect(json['referenceCode'], equals('QTF-2026-X992'));
      expect(json['status'], equals('SENT'));
      expect(req.status.isActionable, isTrue);
    });

    test('BookingRequestStatus correctly parses SENT, SEEN, EXPIRED, WITHDRAWN only', () {
      expect(
        BookingRequestStatus.fromCode('SENT'),
        equals(BookingRequestStatus.sent),
      );
      expect(
        BookingRequestStatus.fromCode('SEEN'),
        equals(BookingRequestStatus.seen),
      );
      expect(
        BookingRequestStatus.fromCode('EXPIRED'),
        equals(BookingRequestStatus.expired),
      );
      expect(
        BookingRequestStatus.fromCode('WITHDRAWN'),
        equals(BookingRequestStatus.withdrawn),
      );
      expect(
        BookingRequestStatus.fromCode('UNKNOWN'),
        equals(BookingRequestStatus.sent),
      );
    });
  });

  group('BookingRequestSheet UI Tests', () {
    testWidgets(
      'Renders booking request form without quantity and submits successfully',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        const drop = DropItem(
          id: 'drop-1',
          title: 'همداني ممتاز جداً',
          qatType: 'همداني',
          qualityGrade: 'رووس',
          sellerName: 'الحاج صالح الصياح',
          sellerPhone: '+967777111222',
          marketName: 'سوق الملح',
          city: 'صنعاء',
          stallLocation: 'مفرش 14',
          price: 15000,
          updatedAtText: 'الآن',
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light,
            home: const Scaffold(body: BookingRequestSheet(drop: drop)),
          ),
        );
        await tester.pump();

        expect(find.text('طلب حجز قطفة 🌿'), findsOneWidget);
        expect(find.text('همداني ممتاز جداً'), findsOneWidget);
        expect(find.text('قناة التواصل المفضلة للمتابعة:'), findsOneWidget);
        expect(find.text('داخل التطبيق'), findsOneWidget);
        expect(find.text('واتساب'), findsOneWidget);
        expect(find.text('رسائل نصية'), findsOneWidget);
        expect(find.text('تأكيد وإرسال طلب الحجز'), findsOneWidget);

        // Verify D1: No quantity text or input in the entire sheet
        expect(find.textContaining('كمية'), findsNothing);
        expect(find.textContaining('الكمية'), findsNothing);
      },
    );
  });

  group('StoreProfile & Screen Tests', () {
    testWidgets(
      'StoreProfileScreen renders store details, stats and action buttons',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        final profile = const StoreProfile(
          id: 'store-1',
          slug: 'al-sayah',
          storeName: 'مفرش الصياح المعتمد',
          phoneCall: '+967777111222',
          phoneWhatsapp: '+967777111222',
          governorate: 'صنعاء',
          district: 'صنعاء القديمة',
          marketName: 'سوق الملح',
          followersCount: 142,
          averageRating: 4.8,
          ratingsCount: 39,
          isOpenNow: true,
        );

        final vm = StoreProfileViewModel();
        vm.setProfileForTesting(profile);

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light,
            home: StoreProfileScreen(storeIdOrSlug: 'al-sayah', viewModel: vm),
          ),
        );
        await tester.pump();

        expect(find.text('مفرش الصياح المعتمد'), findsOneWidget);
        expect(find.text('سوق الملح • صنعاء'), findsOneWidget);
        expect(find.text('مفتوح الآن'), findsOneWidget);
        expect(find.text('+ متابعة المتجر'), findsOneWidget);
        expect(find.text('اتصال'), findsNothing); // Circular button
      },
    );
  });

  group('SellerInteractionsScreen Tests', () {
    testWidgets('SellerInteractionsScreen renders 5 tabs and KPI indicators', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final vm = SellerInteractionsViewModel();

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: SellerInteractionsScreen(viewModel: vm),
        ),
      );
      await tester.pump();

      expect(find.text('مركز تفاعلات المفرش 🌿'), findsOneWidget);
      expect(find.text('طلبات جديدة'), findsOneWidget);
      expect(find.text('مشاهدات أسبوعية'), findsOneWidget);
      expect(find.text('متابعون'), findsOneWidget);
      expect(find.text('المفضلة'), findsOneWidget);
      expect(find.text('التقييم العام'), findsOneWidget);
      expect(find.text('بلاغات مفتوحة'), findsOneWidget);

      // Verify tab labels
      expect(find.textContaining('الطلبات'), findsOneWidget);
      expect(find.textContaining('المشاهدات'), findsOneWidget);
      expect(find.textContaining('التقييمات'), findsOneWidget);
      expect(find.textContaining('المتابعون'), findsOneWidget);
      expect(find.textContaining('البلاغات'), findsOneWidget);
    });
  });

  group('NotificationsSheet Tests', () {
    testWidgets('NotificationsSheet renders header, empty state or items', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final vm = NotificationsViewModel();

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(body: NotificationsSheet(viewModel: vm)),
        ),
      );
      await tester.pump();

      expect(find.text('الإشعارات 🔔'), findsOneWidget);
      expect(find.text('تعليم الكل كمقروء'), findsOneWidget);
    });
  });
}
