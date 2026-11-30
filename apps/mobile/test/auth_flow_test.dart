import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/core/theme/app_theme.dart';
import 'package:qatfa/data/models/auth_models.dart';
import 'package:qatfa/data/repositories/auth_repository.dart';
import 'package:qatfa/data/services/auth_session.dart';
import 'package:qatfa/ui/features/auth/view_models/auth_view_model.dart';
import 'package:qatfa/ui/features/auth/views/login_screen.dart';
import 'package:qatfa/ui/features/auth/views/otp_verification_screen.dart';
import 'package:qatfa/ui/features/auth/views/signup_screen.dart';
import 'package:qatfa/ui/features/seller/views/seller_onboarding_screen.dart';

class FakeAuthRepository implements IAuthRepository {
  AuthUser? _currentUser;
  final Map<String, ({AuthUser user, String password})> _accounts = {};
  bool shouldFail = false;

  @override
  Future<AuthResult> register({
    required String fullName,
    required String username,
    required String phoneNumber,
    required String password,
    String? role,
  }) async {
    if (shouldFail) {
      throw Exception('تعذر إنشاء الحساب');
    }
    if (_accounts.containsKey(phoneNumber)) {
      throw const AuthConflictException('رقم الهاتف مسجل مسبقاً');
    }
    final user = AuthUser(
      id: 'usr_reg_101',
      phoneNumber: phoneNumber,
      username: username.trim().toLowerCase(),
      fullName: fullName.trim(),
      role: role ?? 'CUSTOMER',
    );
    _accounts[phoneNumber] = (user: user, password: password);
    _currentUser = user;
    return AuthResult(
      token: 'jwt_mock_reg_token_101',
      user: user,
      isNewUser: true,
    );
  }

  @override
  Future<AuthResult> login({
    required String phoneNumber,
    required String password,
  }) async {
    if (shouldFail) {
      throw Exception('تعذر تسجيل الدخول');
    }
    final record = _accounts[phoneNumber];
    if (record != null && record.password != password) {
      throw const InvalidOtpException('رقم الهاتف أو كلمة المرور غير صحيحة');
    }
    final user = record?.user ??
        AuthUser(
          id: 'usr_login_101',
          phoneNumber: phoneNumber,
          username: 'qatfa_user',
          fullName: 'أحمد صالح الحشيشي',
          role: 'CUSTOMER',
        );
    _currentUser = user;
    return AuthResult(
      token: 'jwt_mock_login_token_101',
      user: user,
      isNewUser: false,
    );
  }

  @override
  Future<OtpRequestResult> requestOtp({
    required String phoneNumber,
    String? fullName,
    String? role,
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
    String? role,
  }) async {
    if (shouldFail || code != '654321') {
      throw Exception('رمز التحقق غير صحيح');
    }
    _currentUser = AuthUser(
      id: 'usr_test_101',
      phoneNumber: phoneNumber,
      username: 'qatfa_otp',
      fullName: fullName ?? 'أحمد صالح الحشيشي',
      role: role ?? 'CUSTOMER',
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
    test('Yemeni phone normalization, username validation, and operator detection', () {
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

      expect(AuthViewModel.isValidUsername('zaid_ye'), isTrue);
      expect(AuthViewModel.isValidUsername('zaid.2026'), isTrue);
      expect(AuthViewModel.isValidUsername('ab'), isFalse);
      expect(AuthViewModel.isValidUsername('zaid ye'), isFalse);

      expect(AuthViewModel.getYemeniOperator('771234567'), equals('يمن موبايل'));
      expect(AuthViewModel.getYemeniOperator('731234567'), equals('يو (YOU)'));
      expect(AuthViewModel.getYemeniOperator('711234567'), equals('سبأفون'));
      expect(AuthViewModel.getYemeniOperator('701234567'), equals('واي (Y)'));
    });

    test('register and login lifecycle with username', () async {
      final fakeRepo = FakeAuthRepository();
      final vm = AuthViewModel(authRepository: fakeRepo);
      addTearDown(() => vm.dispose());

      final regOk = await vm.register(
        fullName: 'زيد الهمداني',
        username: 'Zaid_YE',
        phone: '771234567',
        password: 'password123',
      );
      expect(regOk, isTrue);
      expect(vm.isAuthenticated, isTrue);
      expect(vm.user?.username, equals('zaid_ye'));
      expect(vm.user?.fullName, equals('زيد الهمداني'));

      await vm.logout();
      expect(vm.isAuthenticated, isFalse);

      final loginWrong = await vm.login(phone: '771234567', password: 'wrong');
      expect(loginWrong, isFalse);
      expect(vm.status, equals(AuthStatus.error));

      final loginOk = await vm.login(phone: '771234567', password: 'password123');
      expect(loginOk, isTrue);
      expect(vm.isAuthenticated, isTrue);
      expect(vm.user?.username, equals('zaid_ye'));
    });

    test('requestOtp, verifyOtp, and logout state lifecycle', () async {
      final fakeRepo = FakeAuthRepository();
      final vm = AuthViewModel(authRepository: fakeRepo);
      addTearDown(() => vm.dispose());

      expect(vm.status, equals(AuthStatus.initial));

      final invalidRes = await vm.requestOtp(phone: '12345');
      expect(invalidRes, isFalse);
      expect(vm.status, equals(AuthStatus.error));

      final validRes = await vm.requestOtp(
        phone: '771234567',
        name: 'أحمد صالح الحشيشي',
      );
      expect(validRes, isTrue);
      expect(vm.status, equals(AuthStatus.otpSent));
      expect(vm.demoOtp, equals('654321'));
      expect(vm.phoneNumber, equals('+967771234567'));
      expect(vm.fullName, equals('أحمد صالح الحشيشي'));

      final verifyWrong = await vm.verifyOtp('000000');
      expect(verifyWrong, isFalse);
      expect(vm.status, equals(AuthStatus.error));

      final verifySuccess = await vm.verifyOtp('654321');
      expect(verifySuccess, isTrue);
      expect(vm.status, equals(AuthStatus.authenticated));
      expect(vm.user?.fullName, equals('أحمد صالح الحشيشي'));
      expect(vm.isAuthenticated, isTrue);

      await vm.logout();
      expect(vm.status, equals(AuthStatus.initial));
      expect(vm.isAuthenticated, isFalse);
      expect(vm.user, isNull);
    });
  });

  group('Auth UI Widget Tests', () {
    testWidgets('LoginScreen matches Figma without role selector and logs in',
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
      bool loggedIn = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: LoginScreen(
            viewModel: vm,
            onLoginSuccess: () => loggedIn = true,
          ),
        ),
      );
      await tester.pump();

      expect(find.text('مرحباً بعودتك!'), findsOneWidget);
      expect(find.text('تسجيل الدخول'), findsWidgets);
      expect(find.text('رقم الهاتف'), findsOneWidget);
      expect(find.text('كلمة المرور'), findsOneWidget);
      expect(find.text('نسيت كلمة المرور؟'), findsOneWidget);
      expect(find.text('ليس لديك حساب؟'), findsOneWidget);
      expect(find.text('إنشاء حساب'), findsOneWidget);

      // التأكد من عدم وجود محدد النوع مشتري/بائع في شاشة تسجيل الدخول
      expect(find.text('مشتري'), findsNothing);
      expect(find.text('بائع'), findsNothing);
      expect(find.byKey(const Key('role_option_customer')), findsNothing);
      expect(find.byKey(const Key('role_option_seller')), findsNothing);

      await tester.enterText(
        find.byKey(const Key('login_phone_field')),
        '772233445',
      );
      await tester.enterText(
        find.byKey(const Key('login_password_field')),
        '123456',
      );
      await tester.pump();

      await tester.tap(find.byKey(const Key('login_submit_button')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      expect(vm.status, equals(AuthStatus.authenticated));
      expect(vm.phoneNumber, equals('+967772233445'));
      expect(loggedIn, isTrue);
    });

    testWidgets('SignUpScreen renders username field, role toggle, and registers',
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
      bool signedUp = false;

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: SignUpScreen(
            viewModel: vm,
            onSignUpSuccess: () => signedUp = true,
          ),
        ),
      );
      await tester.pump();

      expect(find.text('أنشئ حسابك في قطفة'), findsOneWidget);
      expect(find.text('مشتري'), findsOneWidget);
      expect(find.text('بائع'), findsOneWidget);
      expect(find.text('بيانات المشتري'), findsOneWidget);
      expect(find.text('الاسم الكامل'), findsOneWidget);
      expect(find.text('اسم المستخدم'), findsOneWidget);
      expect(find.text('رقم الهاتف'), findsOneWidget);
      expect(find.text('كلمة المرور'), findsOneWidget);
      expect(find.text('تأكيد كلمة المرور'), findsOneWidget);
      expect(find.text('إنشاء حساب'), findsOneWidget);
      expect(find.text('لديك حساب بالفعل؟'), findsOneWidget);

      await tester.tap(find.byKey(const Key('role_option_seller')));
      await tester.pump();
      expect(vm.isSellerRole, isTrue);
      expect(find.text('بيانات البائع'), findsOneWidget);

      await tester.tap(find.byKey(const Key('role_option_customer')));
      await tester.pump();
      expect(vm.isSellerRole, isFalse);
      expect(find.text('بيانات المشتري'), findsOneWidget);

      await tester.enterText(
        find.byKey(const Key('signup_name_field')),
        'زيد الهمداني',
      );
      await tester.enterText(
        find.byKey(const Key('signup_username_field')),
        'zaid_hamdani',
      );
      await tester.enterText(
        find.byKey(const Key('signup_phone_field')),
        '772233445',
      );
      await tester.enterText(
        find.byKey(const Key('signup_password_field')),
        '123456',
      );
      await tester.enterText(
        find.byKey(const Key('signup_confirm_password_field')),
        '123456',
      );
      await tester.tap(find.byKey(const Key('terms_checkbox')));
      await tester.pump();

      await tester.tap(find.byKey(const Key('signup_submit_button')));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      expect(vm.status, equals(AuthStatus.authenticated));
      expect(vm.fullName, equals('زيد الهمداني'));
      expect(vm.username, equals('zaid_hamdani'));
      expect(vm.user?.username, equals('zaid_hamdani'));
      expect(vm.phoneNumber, equals('+967772233445'));
      expect(signedUp, isTrue);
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

      final quickFill = find.text('تعبئة تلقائية للرمز التجريبي: [654321]');
      expect(quickFill, findsOneWidget);
      await tester.tap(quickFill);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));

      expect(vm.status, equals(AuthStatus.authenticated));
      expect(verified, isTrue);
    });

    testWidgets(
        'Seller role OTP verification navigates to SellerOnboardingScreen when no store',
        (WidgetTester tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final fakeRepo = FakeAuthRepository();
      final vm = AuthViewModel(authRepository: fakeRepo, initialRole: 'SELLER');
      addTearDown(() => vm.dispose());

      await vm.requestOtp(phone: '772233445', name: 'أبو صالح المقاوِتي');

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: OtpVerificationScreen(viewModel: vm),
        ),
      );
      await tester.pump();

      final quickFill = find.text('تعبئة تلقائية للرمز التجريبي: [654321]');
      await tester.tap(quickFill);
      await tester.pumpAndSettle();

      expect(find.byType(SellerOnboardingScreen), findsOneWidget);
      expect(find.text('وثّق موقع مفرشك وسوقك 🌿'), findsOneWidget);
    });

    testWidgets('SellerOnboardingScreen renders geo selectors and saves store',
        (WidgetTester tester) async {
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      AuthSession.instance.logout();

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: const SellerOnboardingScreen(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('الموقع الجغرافي والسوق'), findsOneWidget);
      expect(find.text('بيانات وهوية المفرش'), findsOneWidget);
      expect(find.text('صنعاء'), findsOneWidget);
      expect(find.text('معين'), findsOneWidget);
      expect(find.text('سوق مذبح المركزي'), findsOneWidget);

      final storeNameField = find.byType(TextField).at(0);
      final stallLocField = find.byType(TextField).at(1);
      await tester.enterText(storeNameField, 'مفرش الأمانة الفاخر');
      await tester.enterText(stallLocField, 'مفرش 18 - بوابة 3');
      await tester.pump();

      final saveBtn = find.byKey(const Key('save_seller_store_button'));
      expect(saveBtn, findsOneWidget);
      await tester.tap(saveBtn);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 600));

      expect(AuthSession.instance.currentUser?.role, equals('SELLER'));
      expect(AuthSession.instance.currentUser?.storeName, equals('مفرش الأمانة الفاخر'));
    });
  });
}
