import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../../../../data/services/feedback_service.dart';

/// نافذة الإبلاغ عن بائع أو قطفة (Report BottomSheet)
/// تمنع التكرار بصرامة (البلاغ لمرة واحدة فقط) وفق متطلبات الأمان
class ReportBottomSheet extends StatefulWidget {
  final String targetType; // 'SELLER' | 'PRODUCT' | 'STORE'
  final String targetId;
  final String targetTitle;
  final FeedbackService? feedbackService;

  const ReportBottomSheet({
    super.key,
    required this.targetType,
    required this.targetId,
    required this.targetTitle,
    this.feedbackService,
  });

  static Future<bool?> show(
    BuildContext context, {
    required String targetType,
    required String targetId,
    required String targetTitle,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => ReportBottomSheet(
        targetType: targetType,
        targetId: targetId,
        targetTitle: targetTitle,
      ),
    );
  }

  @override
  State<ReportBottomSheet> createState() => _ReportBottomSheetState();
}

class _ReportBottomSheetState extends State<ReportBottomSheet> {
  late final FeedbackService _service;
  final TextEditingController _commentController = TextEditingController();

  final List<String> _reasons = [
    'معلومات القطفة أو الصور مضللة وغير مطابقة',
    'السعر غير حقيقي أو مبالغ فيه عن أسعار السوق',
    'بضاعة رديئة أو غير طازجة تخالف الضمان',
    'المفرش غير متواجد أو مغلق في السوق',
    'سلوك غير مهني أو تعامل غير لائق',
    'سبب آخر',
  ];

  String _selectedReason = 'معلومات القطفة أو الصور مضللة وغير مطابقة';
  bool _isLoading = false;
  bool _isCheckingStatus = true;
  bool _alreadyReported = false;
  String? _statusMessage;

  @override
  void initState() {
    super.initState();
    _service = widget.feedbackService ?? FeedbackService();
    _checkInitialStatus();
  }

  Future<void> _checkInitialStatus() async {
    final reported = await _service.checkReportStatus(
      targetType: widget.targetType,
      targetId: widget.targetId,
    );
    if (mounted) {
      setState(() {
        _alreadyReported = reported;
        _isCheckingStatus = false;
        if (reported) {
          _statusMessage = 'لقد قمت بتقديم بلاغ مسبقاً، وهو قيد المراجعة والمتابعة لدى الإدارة.';
        }
      });
    }
  }

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  Future<void> _handleSubmit() async {
    if (_alreadyReported) return;

    setState(() {
      _isLoading = true;
      _statusMessage = null;
    });

    final res = await _service.submitReport(
      targetType: widget.targetType,
      targetId: widget.targetId,
      reason: _selectedReason,
      comment: _commentController.text,
    );

    if (!mounted) return;

    setState(() {
      _isLoading = false;
    });

    final isSuccess = res['success'] == true;
    final isDup = res['isDuplicate'] == true;

    if (isDup ||
        (!isSuccess && res['message']?.toString().contains('مسبقاً') == true)) {
      setState(() {
        _alreadyReported = true;
        _statusMessage =
            'لقد قمت بتقديم بلاغ مسبقاً عن هذا الهدف، ولا يمكن تكرار البلاغ.';
      });
    } else if (isSuccess) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(res['message'] ?? 'تم إرسال بلاغك بنجاح للمراجعة'),
          backgroundColor: AppColors.primaryGreen,
          behavior: SnackBarBehavior.floating,
        ),
      );
      Navigator.of(context).pop(true);
    } else {
      setState(() {
        _statusMessage = res['message'] ?? 'حدث خطأ أثناء إرسال البلاغ';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;

    final sheetBg = isDark ? const Color(0xFF1E293B) : Colors.white;
    final textPrimary = isDark ? Colors.white : const Color(0xFF0F172A);
    final textSecondary = isDark
        ? const Color(0xFF94A3B8)
        : const Color(0xFF64748B);
    final borderCol = isDark
        ? const Color(0xFF334155)
        : const Color(0xFFE2E8F0);

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Container(
        decoration: BoxDecoration(
          color: sheetBg,
          borderRadius: const BorderRadius.vertical(
            top: Radius.circular(AppSpacing.r28),
          ),
          boxShadow: const [
            BoxShadow(
              color: Color(0x33000000),
              blurRadius: 32,
              offset: Offset(0, -8),
            ),
          ],
        ),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: EdgeInsets.only(
              left: AppSpacing.s20,
              right: AppSpacing.s20,
              top: AppSpacing.s12,
              bottom: MediaQuery.viewInsetsOf(context).bottom + AppSpacing.s20,
            ),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // مقبض السحب
                  Center(
                    child: Container(
                      width: 44,
                      height: 4,
                      decoration: BoxDecoration(
                        color: borderCol,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.s16),

                  // ترويسة البلاغ
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppColors.statusDanger.withValues(alpha: 0.12),
                          borderRadius: AppSpacing.radius12,
                        ),
                        child: const Icon(
                          Icons.report_problem_rounded,
                          color: AppColors.statusDanger,
                          size: 24,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.s12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'إرسال بلاغ للإدارة',
                              style: TextStyle(
                                fontSize: 16,
                                color: textPrimary,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              widget.targetTitle,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 12,
                                color: textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded, size: 20),
                        onPressed: () => Navigator.of(context).pop(),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.s16),

                  if (_isCheckingStatus) ...[
                    const Center(
                      child: Padding(
                        padding: EdgeInsets.all(24.0),
                        child: CircularProgressIndicator(),
                      ),
                    ),
                  ] else if (_alreadyReported) ...[
                    // تنبيه عند تقديم بلاغ مسبق
                    Container(
                      padding: AppSpacing.p16,
                      decoration: BoxDecoration(
                        color: AppColors.statusDanger.withValues(alpha: 0.08),
                        borderRadius: AppSpacing.radius16,
                        border: Border.all(
                          color: AppColors.statusDanger.withValues(alpha: 0.3),
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.check_circle_outline_rounded,
                            color: AppColors.statusDanger,
                            size: 28,
                          ),
                          const SizedBox(width: AppSpacing.s12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                const Text(
                                  'تم تقديم بلاغ سابق',
                                  style: TextStyle(
                                    fontWeight: FontWeight.bold,
                                    fontSize: 14,
                                    color: AppColors.statusDanger,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  _statusMessage ?? 'لقد قمت بتقديم بلاغ مسبقاً، ولا يمكنك تكرار البلاغ لنفس الهدف. البلاغ قيد التحقق من إدارة المنصة.',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: textSecondary,
                                    height: 1.4,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.s20),
                    OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: const RoundedRectangleBorder(
                          borderRadius: AppSpacing.radius12,
                        ),
                      ),
                      onPressed: () => Navigator.of(context).pop(),
                      child: const Text('إغلاق'),
                    ),
                  ] else ...[
                    // اختيار سبب البلاغ
                    Text(
                      'ما سبب البلاغ؟',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.bold,
                        color: textPrimary,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.s8),

                    ..._reasons.map((reason) {
                      final isSelected = _selectedReason == reason;
                      return InkWell(
                        onTap: () => setState(() => _selectedReason = reason),
                        borderRadius: AppSpacing.radius12,
                        child: Container(
                          margin: const EdgeInsets.only(bottom: AppSpacing.s6),
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.s12,
                            vertical: AppSpacing.s10,
                          ),
                          decoration: BoxDecoration(
                            color: isSelected
                                ? AppColors.statusDanger.withValues(alpha: 0.08)
                                : Colors.transparent,
                            borderRadius: AppSpacing.radius12,
                            border: Border.all(
                              color: isSelected
                                  ? AppColors.statusDanger
                                  : borderCol,
                              width: isSelected ? 1.5 : 1.0,
                            ),
                          ),
                          child: Row(
                            children: [
                              Icon(
                                isSelected
                                    ? Icons.radio_button_checked_rounded
                                    : Icons.radio_button_unchecked_rounded,
                                size: 18,
                                color: isSelected
                                    ? AppColors.statusDanger
                                    : textSecondary,
                              ),
                              const SizedBox(width: AppSpacing.s10),
                              Expanded(
                                child: Text(
                                  reason,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: isSelected
                                        ? FontWeight.bold
                                        : FontWeight.normal,
                                    color: isSelected
                                        ? AppColors.statusDanger
                                        : textPrimary,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    }),

                    const SizedBox(height: AppSpacing.s12),

                    // حقل الملاحظات الإضافية
                    Text(
                      'تفاصيل إضافية (اختياري)',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        color: textPrimary,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.s6),
                    TextField(
                      controller: _commentController,
                      maxLines: 3,
                      maxLength: 300,
                      decoration: InputDecoration(
                        hintText: 'وضّح ما حدث معك للمساعدة في اتخاذ الإجراء اللازم...',
                        hintStyle: TextStyle(
                          fontSize: 12,
                          color: textSecondary,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: AppSpacing.radius12,
                          borderSide: BorderSide(color: borderCol),
                        ),
                        contentPadding: AppSpacing.p12,
                      ),
                    ),

                    if (_statusMessage != null) ...[
                      const SizedBox(height: AppSpacing.s8),
                      Text(
                        _statusMessage!,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.statusDanger,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],

                    const SizedBox(height: AppSpacing.s16),

                    QatfaPrimaryButton(
                      label: _isLoading
                          ? 'جارٍ الإرسال...'
                          : 'إرسال البلاغ للإدارة',
                      leadingIcon: const Icon(
                        Icons.send_rounded,
                        color: Colors.white,
                        size: 18,
                      ),
                      onPressed: _isLoading ? () {} : _handleSubmit,
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
