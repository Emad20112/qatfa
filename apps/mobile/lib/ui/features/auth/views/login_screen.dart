import 'package:flutter/material.dart';
import '../../../../core/responsive/text_scaler_boundary.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../view_models/auth_view_model.dart';
import 'otp_verification_screen.dart';

/// شاشة تسجيل الدخول وإنشاء الحساب في منصة قطفة
/// بتصميم عصري وأنيق مبني وفق مهارة ui-ux-pro-max والهوية التراثية الأصيلة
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

  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _phoneController = TextEditingController();
  String _operatorLabel = '';

  final List<Map<String, String>> _yemeniOperators = const [
    {'code': '77', 'name': 'يمن موبايل', 'color': '0xFFBE123C'},
    {'code': '78', 'name': 'يمن موبايل', 'color': '0xFFBE123C'},
    {'code': '73', 'name': 'يو (YOU)', 'color': '0xFFD97706'},
    {'code': '71', 'name': 'سبأفون', 'color': '0xFFDC2626'},
    {'code': '70', 'name': 'واي (Y)', 'color': '0xFF0284C7'},
  ];

  @override
  void initState() {
    super.initState();
    _ownsViewModel = widget.viewModel == null;
    _viewModel = widget.viewModel ??
        AuthViewModel(initialRole: widget.initialRole ?? 'CUSTOMER');
    if (widget.initialRole != null) {
      _viewModel.setRole(widget.initialRole!);
    }
    _phoneController.addListener(_onPhoneChanged);
  }

  void _onPhoneChanged() {
    final text = _phoneController.text.trim();
    final op = AuthViewModel.getYemeniOperator(text);
    if (op != _operatorLabel) {
      setState(() {
        _operatorLabel = op;
      });
    }
  }

  void _setOperatorPrefix(String prefix) {
    String current = _phoneController.text.trim();
    // إزالة البادئات السابقة إن وجدت
    for (final op in ['77', '78', '73', '71', '70']) {
      if (current.startsWith(op)) {
        current = current.substring(2);
        break;
      }
    }
    _phoneController.text = '$prefix$current';
    _phoneController.selection = TextSelection.fromPosition(
      TextPosition(offset: _phoneController.text.length),
    );
  }

  @override
  void dispose() {
    _phoneController.removeListener(_onPhoneChanged);
    _nameController.dispose();
    _phoneController.dispose();
    if (_ownsViewModel) {
      _viewModel.dispose();
    }
    super.dispose();
  }

  Future<void> _handleSendOtp() async {
    FocusScope.of(context).unfocus();
    final success = await _viewModel.requestOtp(
      phone: _phoneController.text,
      name: _nameController.text,
    );

    if (success && mounted) {
      Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => OtpVerificationScreen(
            viewModel: _viewModel,
            onVerificationSuccess: widget.onLoginSuccess,
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    final bgLight = isDark ? const Color(0xFF0F172A) : const Color(0xFFF6F8F6);
    final cardBg = isDark ? const Color(0xFF1E293B) : Colors.white;
    final textPrimary = isDark ? Colors.white : const Color(0xFF0F172A);
    final textSecondary =
        isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);
    final inputBg = isDark ? const Color(0xFF0F172A) : const Color(0xFFF8FAF8);
    final borderCol = isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0);

    return ListenableBuilder(
      listenable: _viewModel,
      builder: (context, _) {
        return Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(
            backgroundColor: bgLight,
            body: TextScalerBoundary(
              child: SingleChildScrollView(
                child: Column(
                  children: [
                    // 1. الهيدر التراثي المتدرج (Heritage Hero Header)
                    Container(
                      width: double.infinity,
                      decoration: const BoxDecoration(
                        gradient: LinearGradient(
                          colors: [
                            Color(0xFF06210A),
                            Color(0xFF0E3813),
                            Color(0xFF1B5E20),
                          ],
                          begin: Alignment.topRight,
                          end: Alignment.bottomLeft,
                        ),
                        borderRadius: BorderRadius.only(
                          bottomLeft: Radius.circular(32),
                          bottomRight: Radius.circular(32),
                        ),
                      ),
                      child: SafeArea(
                        bottom: false,
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.s20,
                            AppSpacing.s12,
                            AppSpacing.s20,
                            AppSpacing.s32,
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              // شريط التطبيق العلوي مع زر الرجوع والشعار
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  IconButton(
                                    onPressed: () =>
                                        Navigator.of(context).maybePop(),
                                    icon: Container(
                                      padding: const EdgeInsets.all(8),
                                      decoration: BoxDecoration(
                                        color: Colors.white.withValues(alpha: 0.15),
                                        shape: BoxShape.circle,
                                        border: Border.all(
                                          color: Colors.white
                                              .withValues(alpha: 0.25),
                                        ),
                                      ),
                                      child: const Icon(
                                        Icons.arrow_forward_ios_rounded,
                                        color: Colors.white,
                                        size: 16,
                                      ),
                                    ),
                                  ),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 14,
                                      vertical: 6,
                                    ),
                                    decoration: BoxDecoration(
                                      color: Colors.white.withValues(alpha: 0.12),
                                      borderRadius: BorderRadius.circular(14),
                                      border: Border.all(
                                        color: Colors.white
                                            .withValues(alpha: 0.2),
                                      ),
                                    ),
                                    child: ClipRRect(
                                      borderRadius: BorderRadius.circular(6),
                                      child: Image.asset(
                                        'assets/images/qatfa_logo.png',
                                        height: 28,
                                        fit: BoxFit.contain,
                                        errorBuilder: (_, _, _) => const Icon(
                                          Icons.eco_rounded,
                                          color: Color(0xFF4ADE80),
                                          size: 26,
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: AppSpacing.s24),

                              // عبارات الترحيب التراثية الأنيقة
                              const Text(
                                'مرحباً بك في قَطفة 🌿',
                                style: TextStyle(
                                  fontSize: 24,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.white,
                                  letterSpacing: -0.5,
                                ),
                              ),
                              const SizedBox(height: AppSpacing.s8),
                              Text(
                                'بوابتك الذكية والمباشرة لأسواق القات في اليمن، مع تحديثات الأسعار لحظة بلحظة.',
                                style: TextStyle(
                                  fontSize: 13.5,
                                  height: 1.5,
                                  color: Colors.white.withValues(alpha: 0.85),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.s12),

                              // شارة الميزة: دخول فوري بدون كلمة سر
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 4,
                                ),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.12),
                                  borderRadius: BorderRadius.circular(20),
                                  border: Border.all(
                                    color: Colors.white.withValues(alpha: 0.2),
                                  ),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: const [
                                    Icon(
                                      Icons.bolt_rounded,
                                      size: 15,
                                      color: Color(0xFFFBBF24),
                                    ),
                                    SizedBox(width: 4),
                                    Text(
                                      'دخول سريع برمز OTP وبدون كلمة سر',
                                      style: TextStyle(
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.bold,
                                        color: Colors.white,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),

                    // 2. بطاقة تسجيل الدخول العائمة (Floating Auth Card)
                    Transform.translate(
                      offset: const Offset(0, -22),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.s16,
                        ),
                        child: Container(
                          padding: const EdgeInsets.all(AppSpacing.s20),
                          decoration: BoxDecoration(
                            color: cardBg,
                            borderRadius: BorderRadius.circular(26),
                            border: Border.all(color: borderCol),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.06),
                                blurRadius: 28,
                                offset: const Offset(0, 10),
                              ),
                            ],
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              // العنوان الفرعي للبطاقة
                              Row(
                                children: [
                                  Container(
                                    width: 4,
                                    height: 18,
                                    decoration: BoxDecoration(
                                      color: AppColors.primaryGreen,
                                      borderRadius: BorderRadius.circular(2),
                                    ),
                                  ),
                                  const SizedBox(width: AppSpacing.s8),
                                  Text(
                                    'بيانات الدخول السريع',
                                    style: TextStyle(
                                      fontSize: 16,
                                      fontWeight: FontWeight.bold,
                                      color: textPrimary,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: AppSpacing.s16),

                              // اختيار الصفة قبل تسجيل الدخول: مشتري أم بائع
                              Text(
                                'صفتك في منصة قطفة',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                  color: textPrimary,
                                ),
                              ),
                              const SizedBox(height: AppSpacing.s8),
                              Row(
                                children: [
                                  // خيار مشتري
                                  Expanded(
                                    child: _buildRoleSelectOption(
                                      key: const Key('role_option_customer'),
                                      title: 'مشتري (زبون)',
                                      subtitle: 'تصفح وحجز من المفارش',
                                      icon: Icons.shopping_bag_outlined,
                                      isSelected: !_viewModel.isSellerRole,
                                      activeColor: AppColors.primaryGreen,
                                      onTap: () => _viewModel.setRole('CUSTOMER'),
                                      cardBg: cardBg,
                                      borderCol: borderCol,
                                      textPrimary: textPrimary,
                                      textSecondary: textSecondary,
                                    ),
                                  ),
                                  const SizedBox(width: AppSpacing.s10),
                                  // خيار مقاوِتي / بائع
                                  Expanded(
                                    child: _buildRoleSelectOption(
                                      key: const Key('role_option_seller'),
                                      title: 'مقاوِتي (بائع)',
                                      subtitle: 'نشر القطفات وعرض المفرش',
                                      icon: Icons.storefront_rounded,
                                      isSelected: _viewModel.isSellerRole,
                                      activeColor: const Color(0xFFD97706),
                                      onTap: () => _viewModel.setRole('SELLER'),
                                      cardBg: cardBg,
                                      borderCol: borderCol,
                                      textPrimary: textPrimary,
                                      textSecondary: textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: AppSpacing.s16),

                              // حقل الاسم الكامل
                              Text(
                                'الاسم الكامل',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                  color: textPrimary,
                                ),
                              ),
                              const SizedBox(height: AppSpacing.s6),
                              TextField(
                                controller: _nameController,
                                textInputAction: TextInputAction.next,
                                decoration: InputDecoration(
                                  hintText: 'مثال: يحيى صالح الحرازي',
                                  hintStyle: TextStyle(
                                    fontSize: 12.5,
                                    color: textSecondary,
                                  ),
                                  prefixIcon: const Icon(
                                    Icons.person_outline_rounded,
                                    color: AppColors.primaryGreen,
                                    size: 20,
                                  ),
                                  filled: true,
                                  fillColor: inputBg,
                                  contentPadding: const EdgeInsets.symmetric(
                                    horizontal: 16,
                                    vertical: 14,
                                  ),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: BorderSide(color: borderCol),
                                  ),
                                  enabledBorder: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: BorderSide(color: borderCol),
                                  ),
                                  focusedBorder: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: const BorderSide(
                                      color: AppColors.primaryGreen,
                                      width: 1.5,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.s16),

                              // حقل رقم الهاتف مع بادئة اليمن وكاشف الشبكة
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    'رقم الهاتف اليمني',
                                    style: TextStyle(
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w700,
                                      color: textPrimary,
                                    ),
                                  ),
                                  if (_operatorLabel.isNotEmpty)
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 2,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppColors.primaryGreen
                                            .withValues(alpha: 0.1),
                                        borderRadius:
                                            BorderRadius.circular(12),
                                      ),
                                      child: Text(
                                        _operatorLabel,
                                        style: const TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.bold,
                                          color: AppColors.primaryGreen,
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                              const SizedBox(height: AppSpacing.s6),
                              TextField(
                                controller: _phoneController,
                                keyboardType: TextInputType.phone,
                                textInputAction: TextInputAction.done,
                                onSubmitted: (_) => _handleSendOtp(),
                                decoration: InputDecoration(
                                  hintText: '77XXXXXXX أو 73XXXXXXX',
                                  hintStyle: TextStyle(
                                    fontSize: 12.5,
                                    color: textSecondary,
                                  ),
                                  prefixIcon: Container(
                                    margin: const EdgeInsets.only(
                                      left: 12,
                                      right: 12,
                                    ),
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                    ),
                                    decoration: BoxDecoration(
                                      border: Border(
                                        left: BorderSide(color: borderCol),
                                      ),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: const [
                                        Text(
                                          '🇾🇪',
                                          style: TextStyle(fontSize: 16),
                                        ),
                                        SizedBox(width: 4),
                                        Text(
                                          '+967',
                                          style: TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.bold,
                                            color: AppColors.primaryGreen,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  filled: true,
                                  fillColor: inputBg,
                                  contentPadding: const EdgeInsets.symmetric(
                                    horizontal: 16,
                                    vertical: 14,
                                  ),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: BorderSide(color: borderCol),
                                  ),
                                  enabledBorder: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: BorderSide(color: borderCol),
                                  ),
                                  focusedBorder: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: const BorderSide(
                                      color: AppColors.primaryGreen,
                                      width: 1.5,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.s8),

                              // شريط اختيار الشبكة السريع (77، 73، 71، 70)
                              SingleChildScrollView(
                                scrollDirection: Axis.horizontal,
                                child: Row(
                                  children: _yemeniOperators.map((op) {
                                    return Padding(
                                      padding: const EdgeInsets.only(left: 6),
                                      child: InkWell(
                                        onTap: () =>
                                            _setOperatorPrefix(op['code']!),
                                        borderRadius:
                                            BorderRadius.circular(10),
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 10,
                                            vertical: 5,
                                          ),
                                          decoration: BoxDecoration(
                                            color: isDark
                                                ? const Color(0xFF0F172A)
                                                : const Color(0xFFF1F5F9),
                                            borderRadius:
                                                BorderRadius.circular(10),
                                            border:
                                                Border.all(color: borderCol),
                                          ),
                                          child: Row(
                                            mainAxisSize: MainAxisSize.min,
                                            children: [
                                              Text(
                                                op['code']!,
                                                style: const TextStyle(
                                                  fontSize: 11.5,
                                                  fontWeight: FontWeight.bold,
                                                  color: AppColors.primaryGreen,
                                                ),
                                              ),
                                              const SizedBox(width: 4),
                                              Text(
                                                op['name']!,
                                                style: TextStyle(
                                                  fontSize: 10.5,
                                                  color: textSecondary,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                    );
                                  }).toList(),
                                ),
                              ),

                              // رسالة الخطأ إن وجدت
                              if (_viewModel.errorMessage != null) ...[
                                const SizedBox(height: AppSpacing.s12),
                                Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: AppColors.statusDanger
                                        .withValues(alpha: 0.1),
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(
                                      color: AppColors.statusDanger
                                          .withValues(alpha: 0.3),
                                    ),
                                  ),
                                  child: Row(
                                    children: [
                                      const Icon(
                                        Icons.error_outline_rounded,
                                        size: 16,
                                        color: AppColors.statusDanger,
                                      ),
                                      const SizedBox(width: 8),
                                      Expanded(
                                        child: Text(
                                          _viewModel.errorMessage!,
                                          style: const TextStyle(
                                            fontSize: 11.5,
                                            color: AppColors.statusDanger,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],

                              const SizedBox(height: AppSpacing.s16),

                              // تنبيه التجربة: إرسال الرمز للوحة التحكم
                              Container(
                                padding: AppSpacing.p12,
                                decoration: BoxDecoration(
                                  color: AppColors.statusInfoLight
                                      .withValues(alpha: 0.35),
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: AppColors.statusInfo
                                        .withValues(alpha: 0.25),
                                  ),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(
                                      Icons.developer_mode_rounded,
                                      color: AppColors.statusInfo,
                                      size: 18,
                                    ),
                                    const SizedBox(width: AppSpacing.s8),
                                    Expanded(
                                      child: Text(
                                        'وضع تجريبي: يتم إرسال رمز التحقق OTP إلى لوحة تحكم الإدارة (OTP Monitor) مباشرة.',
                                        style: TextStyle(
                                          fontSize: 11.5,
                                          color: textSecondary,
                                          height: 1.4,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),

                              const SizedBox(height: AppSpacing.s20),

                              // زر الإرسال الأساسي بتدرج عقيقي فخم
                              QatfaPrimaryButton(
                                label: _viewModel.isLoading
                                    ? 'جارٍ تجهيز الرمز...'
                                    : 'إرسال رمز التحقق (OTP)',
                                leadingIcon: const Icon(
                                  Icons.send_rounded,
                                  color: Colors.white,
                                  size: 18,
                                ),
                                onPressed: _viewModel.isLoading
                                    ? () {}
                                    : _handleSendOtp,
                              ),
                              const SizedBox(height: AppSpacing.s12),

                              // زر التخطي والمتابعة كضيف
                              Center(
                                child: TextButton.icon(
                                  onPressed: () {
                                    Navigator.of(context).maybePop();
                                  },
                                  icon: Icon(
                                    Icons.arrow_back_rounded,
                                    size: 16,
                                    color: textSecondary,
                                  ),
                                  label: Text(
                                    'أو التصفح والاستكشاف كضيف',
                                    style: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w600,
                                      color: textSecondary,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),

                    // 3. شريط مميزات الأمان والموثوقية (Trust Badges)
                    Padding(
                      padding: const EdgeInsets.symmetric(
                        horizontal: AppSpacing.s20,
                      ),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceAround,
                        children: [
                          _buildTrustPill(
                            icon: Icons.lock_outline_rounded,
                            label: 'مشفر بالكامل',
                            textSecondary: textSecondary,
                          ),
                          _buildTrustPill(
                            icon: Icons.shield_outlined,
                            label: 'بدون كلمة سر',
                            textSecondary: textSecondary,
                          ),
                          _buildTrustPill(
                            icon: Icons.signal_cellular_alt_rounded,
                            label: 'لكل شبكات اليمن',
                            textSecondary: textSecondary,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.s28),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _buildTrustPill({
    required IconData icon,
    required String label,
    required Color textSecondary,
  }) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 14, color: AppColors.primaryGreen),
        const SizedBox(width: 4),
        Text(
          label,
          style: TextStyle(
            fontSize: 11,
            color: textSecondary,
            fontWeight: FontWeight.w500,
          ),
        ),
      ],
    );
  }

  Widget _buildRoleSelectOption({
    Key? key,
    required String title,
    required String subtitle,
    required IconData icon,
    required bool isSelected,
    required Color activeColor,
    required VoidCallback onTap,
    required Color cardBg,
    required Color borderCol,
    required Color textPrimary,
    required Color textSecondary,
  }) {
    return InkWell(
      key: key,
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 200),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
        decoration: BoxDecoration(
          color: isSelected ? activeColor.withValues(alpha: 0.08) : cardBg,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: isSelected ? activeColor : borderCol,
            width: isSelected ? 1.8 : 1.0,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(6),
                  decoration: BoxDecoration(
                    color: isSelected ? activeColor : activeColor.withValues(alpha: 0.12),
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    icon,
                    size: 16,
                    color: isSelected ? Colors.white : activeColor,
                  ),
                ),
                const Spacer(),
                if (isSelected)
                  Icon(Icons.check_circle_rounded, size: 18, color: activeColor)
                else
                  Icon(Icons.circle_outlined, size: 18, color: textSecondary.withValues(alpha: 0.4)),
              ],
            ),
            const SizedBox(height: AppSpacing.s8),
            Text(
              title,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.bold,
                color: isSelected ? activeColor : textPrimary,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              subtitle,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 10,
                color: textSecondary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
