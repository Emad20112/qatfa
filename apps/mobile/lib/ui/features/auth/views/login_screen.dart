import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../seller/views/seller_onboarding_screen.dart';
import '../view_models/auth_view_model.dart';
import '../widgets/qatfa_auth_scaffold.dart';
import 'otp_verification_screen.dart';
import 'signup_screen.dart';

/// شاشة تسجيل الدخول في منصة قطفة وفق تصميم فيجما (بدون محدد النوع مشتري/بائع) ومرتبطة بالخادم
class LoginScreen extends StatefulWidget {
  final AuthViewModel? viewModel;
  final VoidCallback? onLoginSuccess;
  final String? initialRole;

  const LoginScreen({
    super.key,
    this.viewModel,
    this.onLoginSuccess,
    this.initialRole,
  });

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  late final AuthViewModel _viewModel;
  late final bool _ownsViewModel;

  final TextEditingController _phoneController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();

  bool _obscurePassword = true;
  String? _localError;

  @override
  void initState() {
    super.initState();
    _ownsViewModel = widget.viewModel == null;
    _viewModel = widget.viewModel ??
        AuthViewModel(initialRole: widget.initialRole ?? 'CUSTOMER');
    if (widget.initialRole != null) {
      _viewModel.setRole(widget.initialRole!);
    }
  }

  @override
  void dispose() {
    _phoneController.dispose();
    _passwordController.dispose();
    if (_ownsViewModel) {
      _viewModel.dispose();
    }
    super.dispose();
  }

  Future<void> _handleLogin() async {
    FocusScope.of(context).unfocus();
    setState(() => _localError = null);

    final phone = _phoneController.text.trim();
    final password = _passwordController.text;

    if (!AuthViewModel.isValidYemeniPhone(phone)) {
      setState(
        () => _localError =
            'يرجى إدخال رقم هاتف يمني صحيح يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70',
      );
      return;
    }

    if (password.isEmpty) {
      setState(() => _localError = 'يرجى إدخال كلمة المرور');
      return;
    }

    final success = await _viewModel.login(
      phone: phone,
      password: password,
    );

    if (success && mounted) {
      widget.onLoginSuccess?.call();
      if ((_viewModel.user?.isSeller ?? false) &&
          (_viewModel.user?.storeId == null ||
              _viewModel.user!.storeId!.isEmpty)) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) => const SellerOnboardingScreen(),
          ),
        );
        return;
      }
      if (widget.onLoginSuccess == null) {
        if (Navigator.of(context).canPop()) {
          Navigator.of(context).pop(true);
        } else {
          Navigator.of(context).pushNamedAndRemoveUntil('/', (_) => false);
        }
      }
    }
  }

  void _openForgotPasswordSheet() {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: isDark ? AppColors.darkSurface : Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => _ForgotPasswordSheet(
        initialPhone: _phoneController.text.trim(),
        isLoading: _viewModel.isLoading,
        onSubmitPhone: (rawPhone) async {
          _phoneController.text = rawPhone;
          final ok = await _viewModel.requestOtp(phone: rawPhone);
          if (ok && mounted) {
            Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => OtpVerificationScreen(
                  viewModel: _viewModel,
                  onVerificationSuccess: widget.onLoginSuccess,
                ),
              ),
            );
          }
        },
      ),
    );
  }

  void _navigateToSignUp() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => SignUpScreen(
          viewModel: widget.viewModel,
          onSignUpSuccess: widget.onLoginSuccess,
          initialRole: widget.initialRole ?? _viewModel.selectedRole,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final titleCol =
        isDark ? AppColors.darkTextPrimary : const Color(0xFF0F172A);

    return ListenableBuilder(
      listenable: _viewModel,
      builder: (context, _) {
        final activeError = _localError ?? _viewModel.errorMessage;

        return QatfaAuthScaffold(
          title: 'مرحباً بعودتك!',
          subtitle: 'سجّل دخولك وتابع طلباتك بكل سهولة',
          cardContent: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // عنوان البطاقة: أيقونة القفل + تسجيل الدخول
              Row(
                children: [
                  const Icon(
                    Icons.lock_rounded,
                    size: 20,
                    color: Color(0xFF0D4E26),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    'تسجيل الدخول',
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontFamilyFallback: AppTypography.fontFallbacks,
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: titleCol,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.s16),

              // حقل رقم الهاتف
              QatfaAuthTextField(
                key: const Key('login_phone_field'),
                controller: _phoneController,
                hintText: 'رقم الهاتف',
                prefixIcon: Icons.phone_outlined,
                keyboardType: TextInputType.phone,
                maxLength: 14,
                onChanged: (_) {
                  if (_localError != null) setState(() => _localError = null);
                },
              ),
              const SizedBox(height: AppSpacing.s12),

              // حقل كلمة المرور
              QatfaAuthTextField(
                key: const Key('login_password_field'),
                controller: _passwordController,
                hintText: 'كلمة المرور',
                prefixIcon: Icons.lock_outline_rounded,
                textInputAction: TextInputAction.done,
                obscureText: _obscurePassword,
                suffixIcon: IconButton(
                  onPressed: () =>
                      setState(() => _obscurePassword = !_obscurePassword),
                  icon: Icon(
                    _obscurePassword
                        ? Icons.visibility_off_outlined
                        : Icons.visibility_outlined,
                    size: 19,
                    color: const Color(0xFF7C8A83),
                  ),
                ),
                onChanged: (_) {
                  if (_localError != null) setState(() => _localError = null);
                },
                onSubmitted: (_) => _handleLogin(),
              ),
              const SizedBox(height: AppSpacing.s10),

              // رابط نسيت كلمة المرور؟
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: InkWell(
                  key: const Key('forgot_password_button'),
                  onTap: _openForgotPasswordSheet,
                  borderRadius: BorderRadius.circular(6),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 2,
                      vertical: 4,
                    ),
                    child: Text(
                      'نسيت كلمة المرور؟',
                      style: TextStyle(
                        fontFamily: AppTypography.fontFamily,
                        fontFamilyFallback: AppTypography.fontFallbacks,
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: const Color(0xFF058A42),
                      ),
                    ),
                  ),
                ),
              ),

              if (activeError != null) ...[
                const SizedBox(height: AppSpacing.s10),
                QatfaAuthErrorBanner(message: activeError),
              ],

              const SizedBox(height: AppSpacing.s14),

              // زر تسجيل الدخول
              QatfaAuthSubmitButton(
                key: const Key('login_submit_button'),
                label: _viewModel.isLoading
                    ? 'جارٍ تسجيل الدخول...'
                    : 'تسجيل الدخول',
                icon: Icons.login_rounded,
                isLoading: _viewModel.isLoading,
                onPressed: _handleLogin,
              ),
            ],
          ),
          footer: QatfaAuthFooterDivider(
            actionKey: const Key('go_to_signup_button'),
            promptText: 'ليس لديك حساب؟',
            actionText: 'إنشاء حساب',
            onActionTap: _navigateToSignUp,
          ),
        );
      },
    );
  }
}

class _ForgotPasswordSheet extends StatefulWidget {
  final String initialPhone;
  final bool isLoading;
  final Future<void> Function(String phone) onSubmitPhone;

  const _ForgotPasswordSheet({
    required this.initialPhone,
    required this.isLoading,
    required this.onSubmitPhone,
  });

  @override
  State<_ForgotPasswordSheet> createState() => _ForgotPasswordSheetState();
}

class _ForgotPasswordSheetState extends State<_ForgotPasswordSheet> {
  late final TextEditingController _recoveryController;
  String? _sheetError;

  @override
  void initState() {
    super.initState();
    _recoveryController = TextEditingController(text: widget.initialPhone);
  }

  @override
  void dispose() {
    _recoveryController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.s20,
          AppSpacing.s20,
          AppSpacing.s20,
          MediaQuery.viewInsetsOf(context).bottom + AppSpacing.s24,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'استعادة الحساب',
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontFamilyFallback: AppTypography.fontFallbacks,
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close_rounded),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.s6),
            Text(
              'أدخل رقم هاتفك اليمني لإرسال رمز تحقق سريع والدخول إلى حسابك.',
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontFamilyFallback: AppTypography.fontFallbacks,
                fontSize: 12.5,
                color: isDark
                    ? AppColors.darkTextSecondary
                    : AppColors.lightTextSecondary,
              ),
            ),
            const SizedBox(height: AppSpacing.s14),
            QatfaAuthTextField(
              controller: _recoveryController,
              hintText: 'رقم الهاتف',
              prefixIcon: Icons.phone_outlined,
              keyboardType: TextInputType.phone,
              maxLength: 14,
              onChanged: (_) {
                if (_sheetError != null) {
                  setState(() => _sheetError = null);
                }
              },
            ),
            if (_sheetError != null) ...[
              const SizedBox(height: AppSpacing.s10),
              QatfaAuthErrorBanner(message: _sheetError!),
            ],
            const SizedBox(height: AppSpacing.s16),
            QatfaAuthSubmitButton(
              label: 'إرسال رمز التحقق',
              icon: Icons.send_rounded,
              isLoading: widget.isLoading,
              onPressed: () async {
                final rawPhone = _recoveryController.text.trim();
                if (!AuthViewModel.isValidYemeniPhone(rawPhone)) {
                  setState(() {
                    _sheetError =
                        'يرجى إدخال رقم هاتف يمني صحيح (77/78/73/71/70)';
                  });
                  return;
                }
                Navigator.of(context).pop();
                await widget.onSubmitPhone(rawPhone);
              },
            ),
          ],
        ),
      ),
    );
  }
}
