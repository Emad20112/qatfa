import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../data/models/auth_models.dart';
import '../../../../data/repositories/auth_repository.dart';

enum AuthStatus { initial, loading, otpSent, authenticated, error }

class AuthViewModel extends ChangeNotifier {
  final IAuthRepository _authRepository;

  AuthStatus _status = AuthStatus.initial;
  String? _errorMessage;
  String _phoneNumber = '';
  String _fullName = '';
  String _selectedRole = 'CUSTOMER';
  String? _demoOtp;
  bool _devOtpAvailable = false;
  bool _accountAlreadyExists = false;
  AuthUser? _user;
  int _resendCountdown = 0;
  Timer? _countdownTimer;

  AuthViewModel({
    IAuthRepository? authRepository,
    String initialRole = 'CUSTOMER',
  }) : _authRepository = authRepository ?? AuthRepository(),
       _selectedRole = initialRole;

  AuthStatus get status => _status;
  bool get isLoading => _status == AuthStatus.loading;
  bool get isOtpSent => _status == AuthStatus.otpSent;
  bool get isAuthenticated =>
      _status == AuthStatus.authenticated && _user != null;
  String? get errorMessage => _errorMessage;
  String get phoneNumber => _phoneNumber;
  String get fullName => _fullName;
  String get selectedRole => _selectedRole;
  bool get isSellerRole => _selectedRole == 'SELLER';

  /// رمز التحقق التجريبي — يُرجعه الخادم في بيئة التطوير/الاختبار فقط
  /// (NODE_ENV=development/test). في الإنتاج يبقى null دائماً.
  String? get demoOtp => _demoOtp;

  /// هل بيئة الخادم الحالية هي تطوير/اختبار تُظهر رمز التحقق في الشاشة؟
  /// يُستخدم لتوضيح سبب غياب الرمز دون تدخّل من المستخدم.
  bool get isDevOtpAvailable => _devOtpAvailable;

  /// الرقم المدخل يملك حساباً بالفعل أثناء محاولة إنشاء حساب جديد.
  bool get accountAlreadyExists => _accountAlreadyExists;

  AuthUser? get user => _user;
  int get resendCountdown => _resendCountdown;
  bool get canResend => _resendCountdown <= 0 && !isLoading;

  /// تعيين الدور المختار (مشتري أم بائع)
  void setRole(String role) {
    if (_selectedRole != role) {
      _selectedRole = role;
      notifyListeners();
    }
  }

  /// تنظيف وتوحيد رقم الهاتف
  static String cleanPhone(String raw) {
    String cleaned = raw.replaceAll(RegExp(r'[\s\-\(\)]'), '');
    if (cleaned.startsWith('00967')) {
      cleaned = '+967${cleaned.substring(5)}';
    } else if (cleaned.startsWith('967')) {
      cleaned = '+967${cleaned.substring(3)}';
    } else if (cleaned.startsWith('0')) {
      cleaned = '+967${cleaned.substring(1)}';
    } else if (!cleaned.startsWith('+967') && cleaned.isNotEmpty) {
      cleaned = '+967$cleaned';
    }
    return cleaned;
  }

  /// التحقق من صحة الرقم اليمني
  static bool isValidYemeniPhone(String raw) {
    final cleaned = cleanPhone(raw);
    final regExp = RegExp(r'^\+967(77|78|73|71|70)[0-9]{7}$');
    return regExp.hasMatch(cleaned);
  }

  /// تسجيل حساب جديد: الاسم الكامل + رقم الهاتف فقط، مع تخطي شاشة OTP تلقائياً
  /// أثناء مرحلة التطوير وإتمام التسجيل والمصادقة مباشرة.
  Future<bool> register({
    required String fullName,
    required String phone,
  }) async {
    final trimmedName = fullName.trim();
    final trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      _errorMessage = 'يرجى إدخال الاسم الكامل (حرفين على الأقل)';
      _status = AuthStatus.error;
      notifyListeners();
      return false;
    }
    if (!isValidYemeniPhone(trimmedPhone)) {
      _errorMessage =
          'يرجى إدخال رقم هاتف يمني صحيح يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70';
      _status = AuthStatus.error;
      notifyListeners();
      return false;
    }

    _fullName = trimmedName;
    _accountAlreadyExists = false;
    // mode=register: يعلن الخادم النية فيرفض الرقم المسجّل مسبقاً، وإلا يضيف المستخدم ويسجله مباشرة.
    return authenticateWithoutOtp(
      phone: trimmedPhone,
      name: trimmedName,
      mode: 'register',
    );
  }

  /// تسجيل الدخول برقم الهاتف مباشرة مع تخطي شاشة التحقق OTP أثناء مرحلة التطوير
  Future<bool> login({required String phone}) async {
    final trimmedPhone = phone.trim();
    if (!isValidYemeniPhone(trimmedPhone)) {
      _errorMessage =
          'يرجى إدخال رقم هاتف يمني صحيح يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70';
      _status = AuthStatus.error;
      notifyListeners();
      return false;
    }

    _accountAlreadyExists = false;
    return authenticateWithoutOtp(phone: trimmedPhone, mode: 'login');
  }

  /// مصادقة مباشرة بدون شاشة OTP (مرحلة التطوير)
  Future<bool> authenticateWithoutOtp({
    required String phone,
    String? name,
    String? mode,
  }) async {
    final trimmedPhone = phone.trim();
    if (!isValidYemeniPhone(trimmedPhone)) {
      _errorMessage =
          'يرجى إدخال رقم هاتف يمني صحيح يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70';
      _status = AuthStatus.error;
      notifyListeners();
      return false;
    }

    _phoneNumber = cleanPhone(trimmedPhone);
    if (name != null && name.trim().isNotEmpty) {
      _fullName = name.trim();
    }

    _status = AuthStatus.loading;
    _errorMessage = null;
    notifyListeners();

    try {
      final result = await _authRepository.bypassOtpAuth(
        phoneNumber: _phoneNumber,
        fullName: _fullName.isNotEmpty ? _fullName : null,
        role: _selectedRole,
        mode: mode,
      );
      _user = result.user;
      _accountAlreadyExists = false;
      _status = AuthStatus.authenticated;
      _cancelCountdown();
      notifyListeners();
      return true;
    } on AuthConflictException catch (e) {
      _status = AuthStatus.error;
      _accountAlreadyExists = e.isAccountExists;
      _errorMessage = e.message;
      notifyListeners();
      return false;
    } catch (e) {
      _status = AuthStatus.error;
      _errorMessage = e.toString().replaceFirst('Exception: ', '');
      notifyListeners();
      return false;
    }
  }

  /// مزامنة حالة "الرقم مسجّل مسبقاً" من واجهة التسجيل (قبل طلب الرمز أو بعده).
  void markAccountAlreadyExists(String? message) {
    _accountAlreadyExists = true;
    _status = AuthStatus.error;
    _errorMessage = message ?? 'هذا الرقم مسجل لدينا بالفعل، يرجى تسجيل الدخول إلى حسابك بدلاً من إنشاء حساب جديد';
    notifyListeners();
  }

  /// إلغاء حالة Error والتوجه لتسجيل الدخول بعد معرفة أن الحساب موجود.
  void acknowledgeAccountExists() {
    _accountAlreadyExists = false;
    _status = AuthStatus.initial;
    _errorMessage = null;
    notifyListeners();
  }

  /// تحديد مزود الخدمة اليمني وفق البادئة
  static String getYemeniOperator(String raw) {
    final cleaned = cleanPhone(raw);
    if (cleaned.length < 7) return '';
    final prefix = cleaned.replaceFirst('+967', '').substring(0, 2);
    switch (prefix) {
      case '77':
      case '78':
        return 'يمن موبايل';
      case '73':
        return 'يو (YOU)';
      case '71':
        return 'سبأفون';
      case '70':
        return 'واي (Y)';
      default:
        return 'شبكة يمنية';
    }
  }

  /// طلب إرسال رمز التحقق OTP (لاستعادة الحساب أو الدخول السريع)
  /// [mode] = 'register' لمحاولات إنشاء حساب جديد، وnull/'login' للدخول.
  Future<bool> requestOtp({
    required String phone,
    String? name,
    String? mode,
  }) async {
    final trimmedPhone = phone.trim();
    if (!isValidYemeniPhone(trimmedPhone)) {
      _errorMessage =
          'يرجى إدخال رقم هاتف يمني صحيح يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70';
      _status = AuthStatus.error;
      notifyListeners();
      return false;
    }

    _phoneNumber = cleanPhone(trimmedPhone);
    if (name != null && name.trim().isNotEmpty) {
      _fullName = name.trim();
    }

    _status = AuthStatus.loading;
    _errorMessage = null;
    notifyListeners();

    try {
      final result = await _authRepository.requestOtp(
        phoneNumber: _phoneNumber,
        fullName: _fullName.isNotEmpty ? _fullName : null,
        role: _selectedRole,
        mode: mode,
      );
      _demoOtp = result.demoOtp;
      _devOtpAvailable = result.devOtpEnabled;
      _accountAlreadyExists = false;
      _status = AuthStatus.otpSent;
      _startCountdown(result.retryAfterSeconds);
      notifyListeners();
      return true;
    } on AuthConflictException catch (e) {
      _status = AuthStatus.error;
      _accountAlreadyExists = e.isAccountExists;
      _errorMessage = e.message;
      notifyListeners();
      return false;
    } catch (e) {
      _status = AuthStatus.error;
      _errorMessage = e.toString().replaceFirst('Exception: ', '');
      notifyListeners();
      return false;
    }
  }

  /// إعادة إرسال رمز التحقق
  Future<bool> resendOtp() async {
    if (!canResend || _phoneNumber.isEmpty) return false;
    return requestOtp(phone: _phoneNumber, name: _fullName);
  }

  /// التحقق من الرمز المدخل وتسجيل الدخول
  Future<bool> verifyOtp(String code) async {
    final trimmedCode = code.trim();
    if (trimmedCode.length != 6) {
      _errorMessage = 'يرجى إدخال رمز التحقق المكون من 6 أرقام';
      _status = AuthStatus.error;
      notifyListeners();
      return false;
    }

    _status = AuthStatus.loading;
    _errorMessage = null;
    notifyListeners();

    try {
      final result = await _authRepository.verifyOtp(
        phoneNumber: _phoneNumber,
        code: trimmedCode,
        fullName: _fullName.isNotEmpty ? _fullName : null,
        role: _selectedRole,
      );
      _user = result.user;
      _status = AuthStatus.authenticated;
      _cancelCountdown();
      notifyListeners();
      return true;
    } catch (e) {
      _status = AuthStatus.error;
      _accountAlreadyExists = e is AuthConflictException && e.isAccountExists;
      _errorMessage = e.toString().replaceFirst('Exception: ', '');
      notifyListeners();
      return false;
    }
  }

  /// تسجيل الخروج
  Future<void> logout() async {
    await _authRepository.logout();
    _user = null;
    _status = AuthStatus.initial;
    _phoneNumber = '';
    _fullName = '';
    _demoOtp = null;
    _devOtpAvailable = false;
    _accountAlreadyExists = false;
    _cancelCountdown();
    notifyListeners();
  }

  void _startCountdown(int seconds) {
    _cancelCountdown();
    _resendCountdown = seconds > 0 ? seconds : 60;
    _countdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_resendCountdown > 1) {
        _resendCountdown -= 1;
        notifyListeners();
      } else {
        _resendCountdown = 0;
        _cancelCountdown();
        notifyListeners();
      }
    });
  }

  void _cancelCountdown() {
    _countdownTimer?.cancel();
    _countdownTimer = null;
  }

  @override
  void dispose() {
    _cancelCountdown();
    super.dispose();
  }
}
