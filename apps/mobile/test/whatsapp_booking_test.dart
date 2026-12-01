import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/theme/app_theme.dart';
import 'package:qatfa/core/utils/whatsapp_helper.dart';
import 'package:qatfa/core/widgets/buttons/qatfa_whatsapp_button.dart';
import 'package:qatfa/core/widgets/dialogs/auth_required_bottom_sheet.dart';
import 'package:qatfa/data/models/auth_models.dart';
import 'package:qatfa/data/models/qatfa_models.dart';
import 'package:qatfa/data/services/auth_session.dart';
import 'package:qatfa/ui/features/drop_detail/views/drop_detail_screen.dart';

void main() {
  setUp(() {
    AuthSession.instance.logout();
  });

  tearDown(() {
    AuthSession.instance.logout();
  });

  group('WhatsAppBookingHelper Unit Tests', () {
    test(
      'formatYemeniPhoneNumber formats local and international Yemeni numbers',
      () {
        expect(
          WhatsAppBookingHelper.formatYemeniPhoneNumber('0771234567'),
          equals('967771234567'),
        );
        expect(
          WhatsAppBookingHelper.formatYemeniPhoneNumber('771234567'),
          equals('967771234567'),
        );
        expect(
          WhatsAppBookingHelper.formatYemeniPhoneNumber('+967 771 234 567'),
          equals('967771234567'),
        );
        expect(
          WhatsAppBookingHelper.formatYemeniPhoneNumber('00967771234567'),
          equals('967771234567'),
        );
      },
    );

    test('generateBookingCode creates consistent structured codes with current year', () {
      final now = DateTime(2026, 4, 15);
      final code1 = WhatsAppBookingHelper.generateBookingCode(
        'D101',
        date: now,
      );
      expect(code1, equals('QTF-2026-D101'));

      final code2 = WhatsAppBookingHelper.generateBookingCode(
        'drop#abc-88',
        date: now,
      );
      expect(code2, equals('QTF-2026-DROPABC88'));
    });

    test('buildDropBookingMessage contains all structured booking details and courtesy phrasing', () {
      final msg = WhatsAppBookingHelper.buildDropBookingMessage(
        bookingCode: 'QTF-2026-D101',
        dropTitle: 'همداني غيلي فاخر',
        qatType: 'همداني',
        qualityGrade: 'رووس',
        price: '15,000 ريال يمني / حبة',
        sellerName: 'أبو صالح الهمداني',
        marketName: 'سوق مذبح المركزي',
        stallLocation: 'مفرش 14',
        harvestTime: 'اليوم الساعة 5:00 فجراً',
        buyerName: 'عماد محمد',
        buyerPhone: '777000111',
      );

      expect(msg, contains('السلام عليكم ورحمة الله وبركاته يا غالي 🌿'));
      expect(msg, contains('🔖 كود الحجز: QTF-2026-D101'));
      expect(msg, contains('🌱 القطفة: همداني غيلي فاخر'));
      expect(msg, contains('🌿 النوع والجودة: همداني (رووس)'));
      expect(msg, contains('💰 السعر المعروض: 15,000 ريال يمني / حبة'));
      expect(
        msg,
        contains('📍 مفرش المقاوتي: أبو صالح الهمداني - سوق مذبح المركزي'),
      );
      expect(msg, contains('🏷️ موقع المفرش: مفرش 14'));
      expect(msg, contains('⏰ وقت القطف: اليوم الساعة 5:00 فجراً'));
      expect(msg, contains('👤 اسم المشتري: عماد محمد'));
      expect(msg, contains('📱 هاتف المشتري: 777000111'));
      expect(
        msg,
        contains(
          'هل القطفة لا زالت متوفرة وجاهزة للاستلام المباشر كاش من المفرش؟',
        ),
      );
    });

    test('buildBookingFollowupMessage generates structured follow-up text for existing bookings', () {
      final msg = WhatsAppBookingHelper.buildBookingFollowupMessage(
        bookingCode: 'QTF-2026-B202',
        title: 'شامي سوبر ممتاز',
        sellerName: 'مقاوتي الأمانة',
        marketName: 'سوق نقم',
        stallNumber: 'مفرش 7',
        price: '22,000 ر.ي',
        quantity: '2 حزمة',
        expectedTimeText: 'اليوم خلال ساعة',
        buyerName: 'صقر صنعاء',
        buyerPhone: '771234567',
      );

      expect(msg, contains('🔖 كود الحجز: QTF-2026-B202'));
      expect(msg, contains('🌱 القطفة: شامي سوبر ممتاز'));
      expect(msg, contains('📦 الكمية: 2 حزمة'));
      expect(msg, contains('💰 السعر المتفق عليه: 22,000 ر.ي'));
      expect(msg, contains('📍 المفرش: مقاوتي الأمانة (سوق نقم - مفرش 7)'));
      expect(msg, contains('⏰ موعد الاستلام المتوقع: اليوم خلال ساعة'));
      expect(msg, contains('👤 اسم المشتري: صقر صنعاء'));
      expect(
        msg,
        contains('أنا في طريقي إليكم للاستلام، هل القطفة جاهزة بالمفرش؟'),
      );
    });

    test('launchWhatsApp returns true safely under test environment without crashing', () async {
      final result = await WhatsAppBookingHelper.launchWhatsApp(
        phoneNumber: '771234567',
        message: 'رسالة اختبار كود الحجز',
      );
      expect(result, isTrue);
    });
  });

  group('QatfaWhatsAppButton Widget Tests', () {
    testWidgets(
      'Renders WhatsApp button with correct label and WhatsApp brand color',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light,
            home: const Scaffold(
              body: QatfaWhatsAppButton(
                phoneNumber: '771234567',
                dropTitle: 'همداني',
                label: 'محادثة وحجز واتساب',
              ),
            ),
          ),
        );

        expect(find.text('محادثة وحجز واتساب'), findsOneWidget);
        expect(find.byIcon(Icons.chat_bubble_outline_rounded), findsOneWidget);

        final button = tester.widget<ElevatedButton>(
          find.byType(ElevatedButton),
        );
        expect(
          button.style?.backgroundColor?.resolve({}),
          equals(const Color(0xFF25D366)),
        );
      },
    );

    testWidgets('Tapping custom onPressed callback invokes handler', (
      tester,
    ) async {
      bool tapped = false;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: QatfaWhatsAppButton(
              phoneNumber: '771234567',
              label: 'واتساب',
              onPressed: () {
                tapped = true;
              },
            ),
          ),
        ),
      );

      await tester.tap(find.text('واتساب'));
      await tester.pump();
      expect(tapped, isTrue);
    });
  });

  group('DropDetailScreen WhatsApp Booking Integration Tests', () {
    const testDrop = DropItem(
      id: 'drop-99',
      title: 'همداني قاع رشم',
      qatType: 'همداني',
      qualityGrade: 'رووس فاخر',
      sellerName: 'يحيى المقاوتي',
      sellerPhone: '772345678',
      marketName: 'سوق مذبح',
      city: 'صنعاء',
      stallLocation: 'مفرش 12',
      price: 18000,
      unit: 'حبة',
      updatedAtText: 'منذ 5 دقائق',
    );

    testWidgets(
      'Guest user tapping WhatsApp button is prompted with AuthRequiredBottomSheet',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light,
            home: const DropDetailScreen(drop: testDrop),
          ),
        );
        await tester.pump();

        // Find WhatsApp booking button in sticky bottom bar
        final whatsappBtn = find.text('محادثة وحجز واتساب');
        expect(whatsappBtn, findsOneWidget);

        await tester.tap(whatsappBtn);
        await tester.pumpAndSettle();

        // Verifies auth bottom sheet is shown
        expect(find.byType(AuthRequiredBottomSheet), findsOneWidget);
        expect(find.text('تسجيل الدخول مطلوب'), findsOneWidget);
        expect(
          find.textContaining('مراسلة وحجز القطفة عبر واتساب'),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'Authenticated user tapping WhatsApp launches without auth blocker',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        AuthSession.instance.setAuthenticated(
          const AuthUser(
            id: 'u-1',
            phoneNumber: '777112233',
            fullName: 'محمد الصنعاني',
          ),
          'valid-token',
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light,
            home: const DropDetailScreen(drop: testDrop),
          ),
        );
        await tester.pump();

        final whatsappBtn = find.text('محادثة وحجز واتساب');
        expect(whatsappBtn, findsOneWidget);

        await tester.tap(whatsappBtn);
        await tester.pumpAndSettle();

        // No auth required sheet should appear
        expect(find.byType(AuthRequiredBottomSheet), findsNothing);
      },
    );
  });
}
