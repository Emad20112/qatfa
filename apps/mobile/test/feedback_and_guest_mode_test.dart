import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/theme/app_theme.dart';
import 'package:qatfa/core/widgets/dialogs/auth_required_bottom_sheet.dart';
import 'package:qatfa/data/models/auth_models.dart';
import 'package:qatfa/data/services/auth_session.dart';
import 'package:qatfa/data/services/feedback_service.dart';
import 'package:qatfa/ui/features/reports/views/report_bottom_sheet.dart';
import 'package:qatfa/ui/features/reviews/views/review_bottom_sheet.dart';

class FakeFeedbackService extends FeedbackService {
  bool alreadyReported;
  FakeFeedbackService({this.alreadyReported = false});

  @override
  Future<bool> checkReportStatus({
    required String targetType,
    required String targetId,
  }) async {
    return alreadyReported;
  }

  @override
  Future<Map<String, dynamic>> submitReport({
    required String targetType,
    required String targetId,
    required String reason,
    String? comment,
  }) async {
    if (alreadyReported) {
      return {
        'success': false,
        'isDuplicate': true,
        'message': 'لقد قمت بتقديم بلاغ مسبقاً عن هذا البائع أو المنتج، والبلاغ قيد المراجعة والمتابعة لدى الإدارة.',
      };
    }
    alreadyReported = true;
    return {
      'success': true,
      'message':
          'تم استلام بلاغك بنجاح وسيتولى فريق الرقابة والمتابعة مراجعته فوراً',
    };
  }

  @override
  Future<Map<String, dynamic>> submitReview({
    required String storeId,
    required int rating,
    String? comment,
    List<String>? tags,
  }) async {
    return {'success': true, 'message': 'تم تسجيل تقييمك بنجاح'};
  }
}

void main() {
  group('Guest Mode & AuthSession Tests', () {
    test(
      'AuthSession initializes as guest and transitions on login/logout',
      () {
        final session = AuthSession.instance;
        session.logout();

        expect(session.isGuest, isTrue);
        expect(session.isAuthenticated, isFalse);
        expect(session.currentUser, isNull);

        session.setAuthenticated(
          const AuthUser(
            id: 'usr-test',
            phoneNumber: '+967 770 000 000',
            fullName: 'مستخدم تجريبي',
          ),
          'token-123',
        );

        expect(session.isGuest, isFalse);
        expect(session.isAuthenticated, isTrue);
        expect(session.currentUser?.fullName, 'مستخدم تجريبي');

        session.logout();
        expect(session.isGuest, isTrue);
      },
    );

    testWidgets('AuthRequiredBottomSheet renders explanation and buttons', (
      tester,
    ) async {
      bool? modalResult;

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: Scaffold(
            body: Builder(
              builder: (context) => ElevatedButton(
                onPressed: () async {
                  modalResult = await AuthRequiredBottomSheet.show(
                    context,
                    actionTitle: 'الاتصال بالمقاوتي',
                  );
                },
                child: const Text('افتح النافذة'),
              ),
            ),
          ),
        ),
      );

      await tester.tap(find.text('افتح النافذة'));
      await tester.pumpAndSettle();

      expect(find.text('تسجيل الدخول مطلوب'), findsOneWidget);
      expect(find.textContaining('الاتصال بالمقاوتي'), findsOneWidget);
      expect(find.text('تسجيل الدخول / إنشاء حساب'), findsOneWidget);
      expect(find.text('المتابعة كضيف (إلغاء)'), findsOneWidget);

      // Cancel button dismisses with false (no interaction recorded)
      await tester.tap(find.text('المتابعة كضيف (إلغاء)'));
      await tester.pumpAndSettle();

      expect(modalResult, isFalse);
    });
  });

  group('Reports & Reviews System Tests', () {
    testWidgets(
      'ReportBottomSheet submits once and prevents duplicate reports',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        final fakeService = FakeFeedbackService(alreadyReported: false);

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light,
            home: Scaffold(
              body: Builder(
                builder: (ctx) => ElevatedButton(
                  onPressed: () {
                    showModalBottomSheet(
                      context: ctx,
                      isScrollControlled: true,
                      builder: (_) => ReportBottomSheet(
                        targetType: 'PRODUCT',
                        targetId: 'drop-101',
                        targetTitle: 'همداني رؤوس ممتاز',
                        feedbackService: fakeService,
                      ),
                    );
                  },
                  child: const Text('افتح البلاغ'),
                ),
              ),
            ),
          ),
        );

        // 1. افتح نافذة البلاغ في المرة الأولى
        await tester.tap(find.text('افتح البلاغ'));
        await tester.pumpAndSettle();

        expect(find.text('إرسال بلاغ للإدارة'), findsOneWidget);
        expect(find.text('همداني رؤوس ممتاز'), findsOneWidget);
        expect(find.text('ما سبب البلاغ؟'), findsOneWidget);

        // إرسال البلاغ
        await tester.tap(find.text('إرسال البلاغ للإدارة'));
        await tester.pumpAndSettle();

        expect(fakeService.alreadyReported, isTrue);

        // 2. إعادة فتح نافذة البلاغ لنفس الهدف للتحقق من منع التكرار
        await tester.tap(find.text('افتح البلاغ'));
        await tester.pumpAndSettle();

        // ظهور شارة المنع الصارمة من التكرار وإخفاء زر الإرسال
        expect(find.text('تم تقديم بلاغ سابق'), findsOneWidget);
        expect(find.text('إغلاق'), findsOneWidget);
        expect(find.text('إرسال البلاغ للإدارة'), findsNothing);
      },
    );

    testWidgets(
      'ReviewBottomSheet selects rating and submits review successfully',
      (tester) async {
        final fakeService = FakeFeedbackService();

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light,
            home: Scaffold(
              body: ReviewBottomSheet(
                storeId: 'store-1',
                sellerName: 'مفرش الهمداني',
                marketName: 'سوق الملح',
                feedbackService: fakeService,
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('تقييم المقاوتي'), findsOneWidget);
        expect(find.text('مفرش الهمداني • سوق الملح'), findsOneWidget);

        // Select tag
        await tester.tap(find.text('🌿 طازج وندي'));
        await tester.pump();

        // Submit review
        await tester.tap(find.text('إرسال التقييم'));
        await tester.pumpAndSettle();
      },
    );
  });
}
