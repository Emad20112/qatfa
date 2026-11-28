import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/theme/app_theme.dart';
import 'package:qatfa/data/models/auth_models.dart';
import 'package:qatfa/data/repositories/auth_repository.dart';
import 'package:qatfa/ui/features/auth/view_models/auth_view_model.dart';
import 'package:qatfa/ui/features/auth/views/login_screen.dart';
import 'package:qatfa/ui/features/auth/views/otp_verification_screen.dart';

class FakeAuthRepository implements IAuthRepository {
  AuthUser? _currentUser;
  bool shouldFail = false;

  @override
  Future<OtpRequestResult> requestOtp({
    required String phoneNumber,
    String? fullName,
  }) async {
    if (shouldFail) {
      throw Exception('تعذر إرسال الرمز للرقم');
    }
    return const OtpRequestResult(
      retryAfterSeconds: 60,
      demoOtp: '654321',
      message: 'تم إرسال رمز التحقق بنجاح',
    );
  }

  @override
  Future<AuthResult> verifyOtp({
    required String phoneNumber,
    required String code,
    String? fullName,
  }) async {
    if (shouldFail || code != '654321') {
      throw Exception('رمز التحقق غير صحيح');
    }
    _currentUser = AuthUser(
      id: 'usr_test_101',
      phoneNumber: phoneNumber,
      fullName: fullName ?? 'أحمد صالح الحشيشي',
      role: 'CUSTOMER',
    );
    return AuthResult(
      token: 'jwt_mock_token_101',
      user: _currentUser!,
      isNewUser: false,
    );
  }

  @override
  Future<AuthUser?> getCurrentUser() async => _currentUser;

  @override
  Future<void> logout() async {
    _currentUser = null;
  }
}

void main() {
  group('AuthViewModel Unit Tests', () {
    test('Yemeni phone normalization and operator detection', () {
      expect(AuthViewModel.cleanPhone('771234567'), equals('+967771234567'));
      expect(AuthViewModel.cleanPhone('0771234567'), equals('+967771234567'));
      expect(AuthViewModel.cleanPhone('967771234567'), equals('+967771234567'));
      expect(AuthViewModel.cleanPhone('+967 77 123 4567'), equals('+967771234567'));

      expect(AuthViewModel.isValidYemeniPhone('771234567'), isTrue);
      expect(AuthViewModel.isValidYemeniPhone('731234567'), isTrue);
      expect(AuthViewModel.isValidYemeniPhone('711234567'), isTrue);
      expect(AuthViewModel.isValidYemeniPhone('701234567'), isTrue);
      expect(AuthViewModel.isValidYemeniPhone('123456'), isFalse);
      expect(AuthViewModel.isValidYemeniPhone('791234567'), isFalse);

      expect(AuthViewModel.getYemeniOperator('771234567'), equals('يمن موبايل'));
      expect(AuthViewModel.getYemeniOperator('731234567'), equals('يو (YOU)'));
      expect(AuthViewModel.getYemeniOperator('711234567'), equals('سبأفون'));
      expect(AuthViewModel.getYemeniOperator('701234567'), equals('واي (Y)'));
    });

    test('requestOtp, verifyOtp, and logout state lifecycle', () async {
      final fakeRepo = FakeAuthRepository();
      final vm = AuthViewModel(authRepository: fakeRepo);
      addTearDown(() => vm.dispose());

      expect(vm.status, equals(AuthStatus.initial));

      // طلب رمز برقم غير صحيح
      final invalidRes = await vm.requestOtp(phone: '12345');
      expect(invalidRes, isFalse);
      expect(vm.status, equals(AuthStatus.error));

      // طلب رمز برقم يمني صحيح مع اسم
      final validRes = await vm.requestOtp(
        phone: '771234567',
        name: 'أحمد صالح الحشيشي',
      );
      expect(validRes, isTrue);
      expect(vm.status, equals(AuthStatus.otpSent));
      expect(vm.demoOtp, equals('654321'));
      expect(vm.phoneNumber, equals('+967771234567'));
      expect(vm.fullName, equals('أحمد صالح الحشيشي'));

      // التحقق برمز خاطئ
      final verifyWrong = await vm.verifyOtp('000000');
      expect(verifyWrong, isFalse);
      expect(vm.status, equals(AuthStatus.error));

      // التحقق بالرمز الصحيح
      final verifySuccess = await vm.verifyOtp('654321');
      expect(verifySuccess, isTrue);
      expect(vm.status, equals(AuthStatus.authenticated));
      expect(vm.user?.fullName, equals('أحمد صالح الحشيشي'));
      expect(vm.isAuthenticated, isTrue);

      // تسجيل الخروج
      await vm.logout();
      expect(vm.status, equals(AuthStatus.initial));
      expect(vm.isAuthenticated, isFalse);
      expect(vm.user, isNull);
    });
  });

  group('Auth UI Widget Tests', () {
    testWidgets('LoginScreen renders inputs and initiates OTP request',
        (WidgetTester tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final fakeRepo = FakeAuthRepository();
      final vm = AuthViewModel(authRepository: fakeRepo);
      addTearDown(() => vm.dispose());

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: LoginScreen(viewModel: vm),
        ),
      );
      await tester.pump();

      expect(find.text('مرحباً بك في قَطفة 🌿'), findsOneWidget);
      expect(find.text('بيانات الدخول السريع'), findsOneWidget);
      expect(find.text('الاسم الكامل'), findsOneWidget);
      expect(find.text('رقم الهاتف اليمني'), findsOneWidget);
      expect(find.text('+967'), findsOneWidget);
      expect(find.text('إرسال رمز التحقق (OTP)'), findsOneWidget);

      // إدخال الاسم ورقم الهاتف
      final nameField = find.byType(TextField).at(0);
      final phoneField = find.byType(TextField).at(1);

      await tester.enterText(nameField, 'زيد الهمداني');
      await tester.enterText(phoneField, '772233445');
      await tester.pump();

      expect(find.text('يمن موبايل'), findsWidgets);

      // الضغط على إرسال رمز التحقق
      await tester.tap(find.text('إرسال رمز التحقق (OTP)'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      expect(vm.status, equals(AuthStatus.otpSent));
      expect(vm.fullName, equals('زيد الهمداني'));
      expect(vm.phoneNumber, equals('+967772233445'));
    });

    testWidgets('OtpVerificationScreen renders 6 pin boxes and verifies code',
        (WidgetTester tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final fakeRepo = FakeAuthRepository();
      final vm = AuthViewModel(authRepository: fakeRepo);
      addTearDown(() => vm.dispose());
      await vm.requestOtp(phone: '772233445', name: 'زيد الهمداني');

      bool verified = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: OtpVerificationScreen(
            viewModel: vm,
            onVerificationSuccess: () {
              verified = true;
            },
          ),
        ),
      );
      await tester.pump();

      expect(find.text('أدخل رمز التحقق (OTP)'), findsOneWidget);
      expect(find.byType(TextField), findsNWidgets(6));
      expect(find.text('تأكيد ودخول'), findsOneWidget);

      // الضغط على التعبئة التلقائية للرمز التجريبي
      final quickFill = find.text('تعبئة تلقائية للرمز التجريبي: [654321]');
      expect(quickFill, findsOneWidget);
      await tester.tap(quickFill);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      expect(vm.status, equals(AuthStatus.authenticated));
      expect(verified, isTrue);
    });
  });
}
