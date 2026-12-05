import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../view_models/auth_view_model.dart';
import '../widgets/qatfa_auth_scaffold.dart';
import 'login_screen.dart';
import '../../seller/views/seller_onboarding_screen.dart';

/// شاشة إنشاء حساب جديد في منصة قطفة وفق تصميم فيجما ومرتبطة بالخادم
class SignUpScreen extends StatefulWidget {
  final AuthViewModel? viewModel;
  final VoidCallback? onSignUpSuccess;
  final String? initialRole;

  const SignUpScreen({
    super.key,
    this.viewModel,
    this.onSignUpSuccess,
    this.initialRole,
  });

  @override
  State<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends State<SignUpScreen> {
  late final AuthViewModel _viewModel;
  late final bool _ownsViewModel;

  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _phoneController = TextEditingController();

  bool _acceptedTerms = false;
  String? _localError;

  @override
  void initState() {
    super.initState();
    _ownsViewModel = widget.viewModel == null;
    _viewModel =
        widget.viewModel ??
        AuthViewModel(initialRole: widget.initialRole ?? 'CUSTOMER');
    if (widget.initialRole != null) {
      _viewModel.setRole(widget.initialRole!);
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    if (_ownsViewModel) {
      _viewModel.dispose();
    }
    super.dispose();
  }

  Future<void> _handleSignUp() async {
    FocusScope.of(context).unfocus();
    setState(() => _localError = null);

    final fullName = _nameController.text.trim();
    final phone = _phoneController.text.trim();

    if (fullName.length < 2) {
      setState(() => _localError = 'يرجى إدخال الاسم الكامل (حرفين على الأقل)');
      return;
    }
    if (!AuthViewModel.isValidYemeniPhone(phone)) {
      setState(
        () => _localError =
            'يرجى إدخال رقم هاتف يمني صحيح يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70',
      );
      return;
    }
    if (!_acceptedTerms) {
      setState(
        () => _localError = 'يرجى الموافقة على الشروط والأحكام للمتابعة',
      );
      return;
    }

    // مرحلة التطوير: تخطي شاشة التحقق OTP تلقائياً وإضافة المستخدم وتسجيل دخوله مباشرة.
    // إذا كان الرقم مسجلاً مسبقاً يرفض الخادم الطلب (409 GO_TO_LOGIN).
    final registered = await _viewModel.register(
      fullName: fullName,
      phone: phone,
    );

    if (!mounted) return;

    // الرقم يملك حساباً بالفعل: نعرض خيار الانتقال لتسجيل الدخول.
    if (_viewModel.accountAlreadyExists) {
      _showAccountExistsDialog();
      return;
    }

    if (registered) {
      _completeAuthentication();
    }
  }

  /// يكمل توجيه المستخدم بعد إنشاء الحساب وتسجيل الدخول المباشر دون شاشة OTP.
  void _completeAuthentication() {
    final vm = _viewModel;
    final messenger = ScaffoldMessenger.of(context);

    if ((vm.selectedRole == 'SELLER' || (vm.user?.isSeller ?? false)) &&
        (vm.user?.storeId == null || vm.user!.storeId!.isEmpty)) {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) =>
              SellerOnboardingScreen(onComplete: widget.onSignUpSuccess),
        ),
      );
      return;
    }

    widget.onSignUpSuccess?.call();
    Navigator.of(context).pushNamedAndRemoveUntil('/', (_) => false);

    messenger.showSnackBar(
      SnackBar(
        backgroundColor: AppColors.primaryGreenDark,
        content: Row(
          children: [
            const Icon(
              Icons.check_circle_rounded,
              color: Colors.white,
              size: 20,
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'أهلاً بك يا ${vm.user?.fullName ?? "مستخدم قطفة"}، تم إنشاء الحساب وتسجيل الدخول بنجاح!',
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// يحذر المستخدم بأن الرقم مسجل مسبقاً، ويقترح الانتقال مباشرة لتسجيل الدخول
  /// دون إفشاء وجود الحساب لأي أحد غير مالك الرقم (يطالب برمز OTP للدخول).
  Future<void> _showAccountExistsDialog() async {
    final phone = _phoneController.text.trim();
    final goToLogin = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Theme.of(context).brightness == Brightness.dark
          ? AppColors.darkSurface
          : Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        final isDark = Theme.of(ctx).brightness == Brightness.dark;
        return Directionality(
          textDirection: TextDirection.rtl,
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.s20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: const Color(0xFFFEF3C7),
                          borderRadius: AppSpacing.radius12,
                        ),
                        child: const Icon(
                          Icons.info_outline_rounded,
                          color: Color(0xFFB45309),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          'هذا الرقم مسجل مسبقاً',
                          style: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontFamilyFallback: AppTypography.fontFallbacks,
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                            color: isDark
                                ? AppColors.darkTextPrimary
                                : const Color(0xFF0F172A),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.s12),
                  Text(
                    'رقم الهاتف $phone مرتبط بحساب قطفة قائم. يُسمح بحساب واحد لكل رقم، '
                    'لذلك سجّل الدخول إلى حسابك بدلاً من إنشاء حساب جديد.',
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontFamilyFallback: AppTypography.fontFallbacks,
                      fontSize: 13,
                      height: 1.6,
                      color: isDark
                          ? AppColors.darkTextSecondary
                          : AppColors.lightTextSecondary,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.s20),
                  QatfaAuthSubmitButton(
                    key: const Key('go_to_login_from_signup'),
                    label: 'الانتقال لتسجيل الدخول',
                    icon: Icons.login_rounded,
                    onPressed: () => Navigator.of(ctx).pop(true),
                  ),
                  const SizedBox(height: AppSpacing.s8),
                  TextButton(
                    onPressed: () => Navigator.of(ctx).pop(false),
                    child: const Text('استخدام رقم آخر'),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );

    if (!mounted || goToLogin != true) return;

    // نحتفظ بالرقم في حقل الدخول ونتجه لشاشة تسجيل الدخول مباشرة. يعمل بذلك
    // سواء فُتحت التسجيل بالدفع (push) أو أُعيد استبدالها (pushReplacement).
    _viewModel.acknowledgeAccountExists();
    final route = MaterialPageRoute<void>(
      builder: (_) => LoginScreen(
        viewModel: widget.viewModel,
        onLoginSuccess: widget.onSignUpSuccess,
        initialRole: _viewModel.selectedRole,
        initialPhone: phone,
      ),
    );
    if (Navigator.of(context).canPop()) {
      Navigator.of(context).pushReplacement(route);
      return;
    }
    Navigator.of(context).push(route);
  }

  void _openTermsSheet() {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: isDark ? AppColors.darkSurface : Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.s20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'الشروط والأحكام',
                      style: TextStyle(
                        fontFamily: AppTypography.fontFamily,
                        fontFamilyFallback: AppTypography.fontFallbacks,
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(ctx).pop(),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.s8),
                Text(
                  '• يلتزم المستخدم بإدخال رقم هاتف يمني حقيقي وصحيح لإتمام التحقق والحجوزات.\n'
                  '• يلتزم البائع (المقاوِتي) بدقة الصور والأسعار المعروضة وموقع المفرش الفعلي.\n'
                  '• تحافظ منصة قطفة على سرية بياناتك ولا تشارك رقمك إلا عند تواصلك المباشر للحجز.',
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontFamilyFallback: AppTypography.fontFallbacks,
                    fontSize: 13,
                    height: 1.7,
                    color: isDark
                        ? AppColors.darkTextSecondary
                        : AppColors.lightTextSecondary,
                  ),
                ),
                const SizedBox(height: AppSpacing.s16),
                QatfaAuthSubmitButton(
                  label: 'موافق',
                  icon: Icons.check_circle_outline_rounded,
                  onPressed: () {
                    setState(() => _acceptedTerms = true);
                    Navigator.of(ctx).pop();
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _navigateToLogin() {
    if (Navigator.of(context).canPop()) {
      Navigator.of(context).pop();
      return;
    }
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => LoginScreen(
          viewModel: widget.viewModel,
          onLoginSuccess: widget.onSignUpSuccess,
          initialRole: _viewModel.selectedRole,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final titleCol = isDark
        ? AppColors.darkTextPrimary
        : const Color(0xFF0F172A);
    final secondaryCol = isDark
        ? AppColors.darkTextSecondary
        : const Color(0xFF475569);

    return ListenableBuilder(
      listenable: _viewModel,
      builder: (context, _) {
        final isSeller = _viewModel.isSellerRole;
        final activeError = _localError ?? _viewModel.errorMessage;

        return QatfaAuthScaffold(
          title: 'أنشئ حسابك في قطفة',
          subtitle: 'اختر نوع حسابك وابدأ رحلتك في السوق',
          headerOverlapWidget: QatfaAuthRoleToggle(
            isSeller: isSeller,
            onRoleChanged: (role) {
              setState(() => _localError = null);
              _viewModel.setRole(role);
            },
          ),
          cardContent: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // عنوان القسم داخل البطاقة (بيانات المشتري / بيانات البائع)
              Row(
                children: [
                  Icon(
                    isSeller ? Icons.storefront_rounded : Icons.person_rounded,
                    size: 21,
                    color: const Color(0xFF0D4E26),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    isSeller ? 'بيانات البائع' : 'بيانات المشتري',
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

              // حقل الاسم الكامل
              QatfaAuthTextField(
                key: const Key('signup_name_field'),
                controller: _nameController,
                hintText: 'الاسم الكامل',
                prefixIcon: Icons.person_outline_rounded,
                keyboardType: TextInputType.name,
                onChanged: (_) {
                  if (_localError != null) setState(() => _localError = null);
                },
              ),
              const SizedBox(height: AppSpacing.s12),

              // حقل رقم الهاتف
              QatfaAuthTextField(
                key: const Key('signup_phone_field'),
                controller: _phoneController,
                hintText: 'رقم الهاتف',
                prefixIcon: Icons.phone_outlined,
                keyboardType: TextInputType.phone,
                maxLength: 14,
                textInputAction: TextInputAction.done,
                onChanged: (_) {
                  if (_localError != null) setState(() => _localError = null);
                },
                onSubmitted: (_) => _handleSignUp(),
              ),
              const SizedBox(height: AppSpacing.s12),

              // مربع الموافقة على الشروط والأحكام
              Row(
                children: [
                  SizedBox(
                    width: 24,
                    height: 24,
                    child: Checkbox(
                      key: const Key('terms_checkbox'),
                      value: _acceptedTerms,
                      activeColor: const Color(0xFF058A42),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(5),
                      ),
                      side: BorderSide(
                        color: isDark
                            ? AppColors.darkBorder
                            : const Color(0xFFCBD5E1),
                        width: 1.4,
                      ),
                      onChanged: (val) {
                        setState(() {
                          _acceptedTerms = val ?? false;
                          _localError = null;
                        });
                      },
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        GestureDetector(
                          onTap: () =>
                              setState(() => _acceptedTerms = !_acceptedTerms),
                          child: Text(
                            'أوافق على ',
                            style: TextStyle(
                              fontFamily: AppTypography.fontFamily,
                              fontFamilyFallback: AppTypography.fontFallbacks,
                              fontSize: 12.5,
                              fontWeight: FontWeight.w500,
                              color: secondaryCol,
                            ),
                          ),
                        ),
                        InkWell(
                          onTap: _openTermsSheet,
                          borderRadius: BorderRadius.circular(4),
                          child: Text(
                            'الشروط والأحكام',
                            style: TextStyle(
                              fontFamily: AppTypography.fontFamily,
                              fontFamilyFallback: AppTypography.fontFallbacks,
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: const Color(0xFF058A42),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),

              if (activeError != null) ...[
                const SizedBox(height: AppSpacing.s12),
                QatfaAuthErrorBanner(message: activeError),
              ],

              const SizedBox(height: AppSpacing.s16),

              // زر إنشاء حساب
              QatfaAuthSubmitButton(
                key: const Key('signup_submit_button'),
                label: _viewModel.isLoading
                    ? 'جارٍ إنشاء الحساب...'
                    : 'إنشاء حساب',
                icon: Icons.person_add_alt_1_rounded,
                isLoading: _viewModel.isLoading,
                onPressed: _handleSignUp,
              ),
            ],
          ),
          footer: QatfaAuthFooterDivider(
            actionKey: const Key('go_to_login_button'),
            promptText: 'لديك حساب بالفعل؟',
            actionText: 'تسجيل الدخول',
            onActionTap: _navigateToLogin,
          ),
        );
      },
    );
  }
}
