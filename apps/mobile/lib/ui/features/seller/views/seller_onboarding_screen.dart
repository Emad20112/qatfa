import 'package:flutter/material.dart';

import '../../../../core/responsive/text_scaler_boundary.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../../../../data/models/auth_models.dart';
import '../../../../data/services/auth_session.dart';
import '../../../../data/services/stores_service.dart';
import 'quick_publish_screen.dart';
import 'stall_pinning_screen.dart';

/// واجهة إعداد وتوثيق مفرش المقاوتي (Seller Onboarding & Store Location Setup)
/// تظهر للبائع فور التحقق من رمز الـ OTP لاختيار موقعه وسوقه وتوثيق مفرشه
class SellerOnboardingScreen extends StatefulWidget {
  final VoidCallback? onComplete;

  const SellerOnboardingScreen({super.key, this.onComplete});

  @override
  State<SellerOnboardingScreen> createState() => _SellerOnboardingScreenState();
}

class _SellerOnboardingScreenState extends State<SellerOnboardingScreen> {
  final StoresService _storesService = StoresService();

  late String _selectedGov;
  late String _selectedDistrict;
  late String _selectedMarket;

  final TextEditingController _storeNameController = TextEditingController();
  final TextEditingController _stallLocationController =
      TextEditingController();
  final TextEditingController _whatsappController = TextEditingController();

  bool _isSaving = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    // التهيئة بالقيم الأولى الافتراضية
    _selectedGov = StoresService.yemeniGeoData.keys.first;
    final districts = StoresService.yemeniGeoData[_selectedGov]!.keys;
    _selectedDistrict = districts.first;
    final markets =
        StoresService.yemeniGeoData[_selectedGov]![_selectedDistrict]!;
    _selectedMarket = markets.first;

    // استيراد بيانات المستخدم الحالي إن وجدت
    final current = AuthSession.instance.currentUser;
    if (current != null) {
      if (current.fullName.isNotEmpty && current.fullName != 'مستخدم قطفة') {
        _storeNameController.text = 'مفرش ${current.fullName}';
      }
      _whatsappController.text = current.phoneNumber;
    }
  }

  @override
  void dispose() {
    _storeNameController.dispose();
    _stallLocationController.dispose();
    _whatsappController.dispose();
    super.dispose();
  }

  void _onGovChanged(String? newGov) {
    if (newGov == null || newGov == _selectedGov) return;
    setState(() {
      _selectedGov = newGov;
      final districts = StoresService.yemeniGeoData[_selectedGov]!.keys;
      _selectedDistrict = districts.first;
      final markets =
          StoresService.yemeniGeoData[_selectedGov]![_selectedDistrict]!;
      _selectedMarket = markets.first;
    });
  }

  void _onDistrictChanged(String? newDistrict) {
    if (newDistrict == null || newDistrict == _selectedDistrict) return;
    setState(() {
      _selectedDistrict = newDistrict;
      final markets =
          StoresService.yemeniGeoData[_selectedGov]![_selectedDistrict]!;
      _selectedMarket = markets.first;
    });
  }

  Future<void> _handleSaveStore() async {
    final storeName = _storeNameController.text.trim();
    final stallLocation = _stallLocationController.text.trim();
    final whatsapp = _whatsappController.text.trim();

    if (storeName.isEmpty) {
      setState(() => _errorMessage = 'يرجى إدخال اسم المفرش التجاري');
      return;
    }

    if (stallLocation.isEmpty) {
      setState(
        () => _errorMessage = 'يرجى إدخال رقم أو موقع المفرش داخل السوق',
      );
      return;
    }

    setState(() {
      _isSaving = true;
      _errorMessage = null;
    });

    try {
      final currentUser = AuthSession.instance.currentUser;
      final phone = currentUser?.phoneNumber ?? whatsapp;

      final result = await _storesService.createStore(
        storeName: storeName,
        governorate: _selectedGov,
        district: _selectedDistrict,
        marketName: _selectedMarket,
        stallLocation: stallLocation,
        phoneCall: phone,
        phoneWhatsapp: whatsapp.isNotEmpty ? whatsapp : phone,
      );

      final storeId =
          result['id']?.toString() ??
          'store_${DateTime.now().millisecondsSinceEpoch}';

      // تحديث الجلسة وحفظ التغييرات بالجهاز
      final updatedUser =
          (currentUser ??
                  AuthUser(
                    id: 'usr_${DateTime.now().millisecondsSinceEpoch}',
                    phoneNumber: phone,
                    fullName: storeName,
                    role: 'SELLER',
                  ))
              .copyWith(
                role: 'SELLER',
                storeId: storeId,
                storeName: storeName,
                marketName: _selectedMarket,
                stallLocation: stallLocation,
                governorate: _selectedGov,
                district: _selectedDistrict,
              );

      await AuthSession.instance.updateUser(updatedUser);

      if (!mounted) return;

      ScaffoldMessenger.of(context).showSnackBar(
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
                child: Text('تم توثيق $storeName في $_selectedMarket بنجاح!'),
              ),
            ],
          ),
        ),
      );

      widget.onComplete?.call();

      // التوجيه إلى شاشة النشر السريع لتمكينه من نشر أول قطفة فوراً
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => QuickPublishScreen(
            storeName: storeName,
            sellerPhoneNumber: phone,
          ),
        ),
      );
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = 'حدث خطأ أثناء الحفظ، يرجى إعادة المحاولة';
          _isSaving = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    final bgLight = isDark ? const Color(0xFF0F172A) : const Color(0xFFF6F8F6);
    final cardBg = isDark ? const Color(0xFF1E293B) : Colors.white;
    final textPrimary = isDark ? Colors.white : const Color(0xFF0F172A);
    final textSecondary = isDark
        ? const Color(0xFF94A3B8)
        : const Color(0xFF64748B);
    final inputBg = isDark ? const Color(0xFF0F172A) : const Color(0xFFF8FAF8);
    final borderCol = isDark
        ? const Color(0xFF334155)
        : const Color(0xFFE2E8F0);

    final availableDistricts = StoresService.yemeniGeoData[_selectedGov]!.keys
        .toList();
    final availableMarkets =
        StoresService.yemeniGeoData[_selectedGov]![_selectedDistrict]!;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: bgLight,
        body: TextScalerBoundary(
          child: SingleChildScrollView(
            child: Column(
              children: [
                // 1. هيدر ترحيبي عريق باللون الأخضر والعقيق
                Container(
                  width: double.infinity,
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      colors: [
                        Color(0xFF06210A),
                        Color(0xFF0E3813),
                        Color(0xFF854D0E), // عقيق عنبري يماني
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
                        AppSpacing.s16,
                        AppSpacing.s20,
                        AppSpacing.s32,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 6,
                                ),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.15),
                                  borderRadius: BorderRadius.circular(20),
                                  border: Border.all(
                                    color: Colors.white.withValues(alpha: 0.25),
                                  ),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: const [
                                    Icon(
                                      Icons.storefront_rounded,
                                      size: 16,
                                      color: Color(0xFFFBBF24),
                                    ),
                                    SizedBox(width: 6),
                                    Text(
                                      'حساب مقاوِتي / بائع',
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.bold,
                                        color: Colors.white,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              IconButton(
                                onPressed: () =>
                                    Navigator.of(context).maybePop(),
                                icon: const Icon(
                                  Icons.close_rounded,
                                  color: Colors.white70,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.s16),
                          const Text(
                            'وثّق موقع مفرشك وسوقك 🌿',
                            style: TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.bold,
                              color: Colors.white,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.s6),
                          Text(
                            'حدد موقع تواجدك ليتمكن الزبائن والمشترون من العثور على قطفاتك والوصول لمفرشك بسهولة',
                            style: TextStyle(
                              fontSize: 13,
                              height: 1.4,
                              color: Colors.white.withValues(alpha: 0.85),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

                // 2. بطاقة إدخال البيانات الجغرافية وتفاصيل المفرش
                Transform.translate(
                  offset: const Offset(0, -20),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpacing.s16,
                    ),
                    child: Container(
                      padding: const EdgeInsets.all(AppSpacing.s20),
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: borderCol),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.05),
                            blurRadius: 20,
                            offset: const Offset(0, 8),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          // رسالة الخطأ إن وجدت
                          if (_errorMessage != null) ...[
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: AppColors.statusDanger.withValues(
                                  alpha: 0.1,
                                ),
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color: AppColors.statusDanger.withValues(
                                    alpha: 0.3,
                                  ),
                                ),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.error_outline_rounded,
                                    color: AppColors.statusDanger,
                                    size: 20,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _errorMessage!,
                                      style: const TextStyle(
                                        color: AppColors.statusDanger,
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: AppSpacing.s16),
                          ],

                          // عنوان القسم الأول
                          _sectionHeader(
                            'الموقع الجغرافي والسوق',
                            Icons.location_on_rounded,
                            textPrimary,
                          ),
                          const SizedBox(height: AppSpacing.s12),

                          // المحافظة
                          _fieldLabel('المحافظة', textPrimary),
                          const SizedBox(height: 6),
                          DropdownButtonFormField<String>(
                            value: _selectedGov,
                            items: StoresService.yemeniGeoData.keys.map((gov) {
                              return DropdownMenuItem(
                                value: gov,
                                child: Text(
                                  gov,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    color: textPrimary,
                                  ),
                                ),
                              );
                            }).toList(),
                            onChanged: _onGovChanged,
                            decoration: _dropdownDecoration(inputBg, borderCol),
                          ),
                          const SizedBox(height: AppSpacing.s12),

                          // المديرية
                          _fieldLabel('المديرية', textPrimary),
                          const SizedBox(height: 6),
                          DropdownButtonFormField<String>(
                            value: _selectedDistrict,
                            items: availableDistricts.map((dist) {
                              return DropdownMenuItem(
                                value: dist,
                                child: Text(
                                  dist,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    color: textPrimary,
                                  ),
                                ),
                              );
                            }).toList(),
                            onChanged: _onDistrictChanged,
                            decoration: _dropdownDecoration(inputBg, borderCol),
                          ),
                          const SizedBox(height: AppSpacing.s12),

                          // السوق
                          _fieldLabel(
                            'السوق الذي يتواجد فيه مفرشك',
                            textPrimary,
                          ),
                          const SizedBox(height: 6),
                          DropdownButtonFormField<String>(
                            value: _selectedMarket,
                            items: availableMarkets.map((mkt) {
                              return DropdownMenuItem(
                                value: mkt,
                                child: Text(
                                  mkt,
                                  style: TextStyle(
                                    fontSize: 13.5,
                                    color: textPrimary,
                                  ),
                                ),
                              );
                            }).toList(),
                            onChanged: (newMkt) {
                              if (newMkt != null) {
                                setState(() => _selectedMarket = newMkt);
                              }
                            },
                            decoration: _dropdownDecoration(inputBg, borderCol),
                          ),
                          const SizedBox(height: AppSpacing.s20),

                          // خط فاصل ناعم
                          Divider(color: borderCol, height: 1),
                          const SizedBox(height: AppSpacing.s16),

                          // عنوان القسم الثاني
                          _sectionHeader(
                            'بيانات وهوية المفرش',
                            Icons.badge_rounded,
                            textPrimary,
                          ),
                          const SizedBox(height: AppSpacing.s12),

                          // اسم المفرش التجاري
                          _fieldLabel('اسم المفرش التجاري', textPrimary),
                          const SizedBox(height: 6),
                          TextField(
                            controller: _storeNameController,
                            decoration: _inputDecoration(
                              hint: 'مثال: مفرش أبو صالح للقات الهمداني الفاخر',
                              icon: Icons.storefront_rounded,
                              inputBg: inputBg,
                              borderCol: borderCol,
                              textSecondary: textSecondary,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.s12),

                          OutlinedButton.icon(
                            onPressed: () async {
                              final result = await Navigator.push<Map<String, dynamic>>(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => StallPinningScreen(
                                    initialCity: _selectedGov,
                                    initialMarketName: _selectedMarket,
                                  ),
                                ),
                              );
                              if (result != null && mounted) {
                                setState(() {
                                  _stallLocationController.text =
                                      'مفرش ${result['stallNumber']} - ${result['stallLandmark']}';
                                });
                              }
                            },
                            icon: const Icon(Icons.map_rounded, color: AppColors.primaryGreen),
                            label: const Text(
                              'تحديد موقع المفرش على الخريطة التفاعلية 📍',
                              style: TextStyle(color: AppColors.primaryGreen, fontWeight: FontWeight.bold),
                            ),
                          ),
                          const SizedBox(height: AppSpacing.s12),
                          // رقم أو موقع المفرش داخل السوق
                          _fieldLabel(
                            'رقم أو موقع المفرش داخل السوق',
                            textPrimary,
                          ),
                          const SizedBox(height: 6),
                          TextField(
                            controller: _stallLocationController,
                            decoration: _inputDecoration(
                              hint: 'مثال: مفرش رقم 14 - الجناح الأوسط بجوار البوابة الجنوبية',
                              icon: Icons.pin_drop_outlined,
                              inputBg: inputBg,
                              borderCol: borderCol,
                              textSecondary: textSecondary,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.s12),

                          // رقم الواتساب للتواصل
                          _fieldLabel(
                            'رقم الواتساب لاستقبال الحجوزات',
                            textPrimary,
                          ),
                          const SizedBox(height: 6),
                          TextField(
                            controller: _whatsappController,
                            keyboardType: TextInputType.phone,
                            decoration: _inputDecoration(
                              hint: 'مثال: 771234567',
                              icon: Icons.chat_bubble_outline_rounded,
                              inputBg: inputBg,
                              borderCol: borderCol,
                              textSecondary: textSecondary,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.s24),

                          // زر الحفظ والتفعيل
                          QatfaPrimaryButton(
                            key: const Key('save_seller_store_button'),
                            label: 'حفظ وتفعيل مفرشي والبدء بالنشر 🌿',
                            isLoading: _isSaving,
                            onPressed: _handleSaveStore,
                            height: 52,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: AppSpacing.s32),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _sectionHeader(String title, IconData icon, Color color) {
    return Row(
      children: [
        Icon(icon, size: 18, color: const Color(0xFFD97706)),
        const SizedBox(width: 8),
        Text(
          title,
          style: TextStyle(
            fontSize: 14.5,
            fontWeight: FontWeight.bold,
            color: color,
          ),
        ),
      ],
    );
  }

  Widget _fieldLabel(String label, Color color) {
    return Text(
      label,
      style: TextStyle(
        fontSize: 12.5,
        fontWeight: FontWeight.w700,
        color: color,
      ),
    );
  }

  InputDecoration _dropdownDecoration(Color bg, Color border) {
    return InputDecoration(
      filled: true,
      fillColor: bg,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: border),
      ),
    );
  }

  InputDecoration _inputDecoration({
    required String hint,
    required IconData icon,
    required Color inputBg,
    required Color borderCol,
    required Color textSecondary,
  }) {
    return InputDecoration(
      hintText: hint,
      hintStyle: TextStyle(fontSize: 12, color: textSecondary),
      prefixIcon: Icon(icon, color: AppColors.primaryGreen, size: 20),
      filled: true,
      fillColor: inputBg,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: borderCol),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: borderCol),
      ),
    );
  }
}
