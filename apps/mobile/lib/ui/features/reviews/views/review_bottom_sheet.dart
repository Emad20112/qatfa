import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../../../../data/services/feedback_service.dart';

/// نافذة تقييم المقاوتي أو المفرش (Review BottomSheet)
/// تتيح تقييماً تفاعلياً بالنجوم والوسوم السريعة والتعليق
class ReviewBottomSheet extends StatefulWidget {
  final String storeId;
  final String sellerName;
  final String marketName;
  final FeedbackService? feedbackService;

  const ReviewBottomSheet({
    super.key,
    required this.storeId,
    required this.sellerName,
    required this.marketName,
    this.feedbackService,
  });

  static Future<bool?> show(
    BuildContext context, {
    required String storeId,
    required String sellerName,
    required String marketName,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => ReviewBottomSheet(
        storeId: storeId,
        sellerName: sellerName,
        marketName: marketName,
      ),
    );
  }

  @override
  State<ReviewBottomSheet> createState() => _ReviewBottomSheetState();
}

class _ReviewBottomSheetState extends State<ReviewBottomSheet> {
  late final FeedbackService _service;
  final TextEditingController _commentController = TextEditingController();

  int _selectedRating = 5;
  final Set<String> _selectedTags = {};
  bool _isLoading = false;

  final List<String> _quickTags = [
    '🌿 طازج وندي',
    '✨ نعومة ممتازة',
    '💰 سعر عادل ومناسب',
    '🤝 تعامل صادق وأمين',
    '⚡ سرعة استجابة',
    '🛡️ مطابق للوصف تماماً',
  ];

  @override
  void initState() {
    super.initState();
    _service = widget.feedbackService ?? FeedbackService();
  }

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  String _getRatingText(int rating) {
    switch (rating) {
      case 5:
        return 'ممتاز ونخب أول ⭐⭐⭐⭐⭐';
      case 4:
        return 'جيد جداً ومطابق للمواصفات ⭐⭐⭐⭐';
      case 3:
        return 'متوسط ومقبول ⭐⭐⭐';
      case 2:
        return 'أقل من المتوقع ⭐⭐';
      case 1:
        return 'غير راضي تماماً ⭐';
      default:
        return '';
    }
  }

  Future<void> _handleSubmit() async {
    setState(() {
      _isLoading = true;
    });

    final res = await _service.submitReview(
      storeId: widget.storeId,
      rating: _selectedRating,
      comment: _commentController.text,
      tags: _selectedTags.toList(),
    );

    if (!mounted) return;

    setState(() {
      _isLoading = false;
    });

    if (res['success'] == true) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(res['message'] ?? 'تم تسجيل تقييمك بنجاح'),
          backgroundColor: AppColors.primaryGreen,
          behavior: SnackBarBehavior.floating,
        ),
      );
      Navigator.of(context).pop(true);
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(res['message'] ?? 'تعذر إضافة التقييم حالياً'),
          backgroundColor: AppColors.statusDanger,
          behavior: SnackBarBehavior.floating,
        ),
      );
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

                  // ترويسة التقييم
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF59E0B)
                              .withValues(alpha: 0.12),
                          borderRadius: AppSpacing.radius12,
                        ),
                        child: const Icon(
                          Icons.star_rounded,
                          color: Color(0xFFF59E0B),
                          size: 26,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.s12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'تقييم المقاوتي',
                              style: TextStyle(
                                fontSize: 16,
                                color: textPrimary,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${widget.sellerName} • ${widget.marketName}',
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
                  const SizedBox(height: AppSpacing.s20),

                  // النجوم الخمسة التفاعلية
                  Center(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(5, (index) {
                        final starValue = index + 1;
                        final isFilled = starValue <= _selectedRating;
                        return IconButton(
                          onPressed: () {
                            setState(() => _selectedRating = starValue);
                          },
                          icon: Icon(
                            isFilled
                                ? Icons.star_rounded
                                : Icons.star_outline_rounded,
                            size: 38,
                            color: isFilled
                                ? const Color(0xFFF59E0B)
                                : borderCol,
                          ),
                          splashRadius: 24,
                        );
                      }),
                    ),
                  ),

                  // التسمية التوضيحية للتقييم
                  Text(
                    _getRatingText(_selectedRating),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.bold,
                      color: Color(0xFFD97706),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.s16),

                  // الوسوم السريعة (Quick Tags)
                  Text(
                    'مزايا أعجبتك (اختر ما يناسب)',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: textPrimary,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.s8),

                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: _quickTags.map((tag) {
                      final isSelected = _selectedTags.contains(tag);
                      return FilterChip(
                        label: Text(
                          tag,
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: isSelected
                                ? FontWeight.bold
                                : FontWeight.normal,
                            color: isSelected ? Colors.white : textPrimary,
                          ),
                        ),
                        selected: isSelected,
                        selectedColor: AppColors.primaryGreen,
                        backgroundColor: isDark
                            ? const Color(0xFF0F172A)
                            : const Color(0xFFF1F5F9),
                        showCheckmark: false,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(20),
                          side: BorderSide(
                            color: isSelected
                                ? AppColors.primaryGreen
                                : borderCol,
                          ),
                        ),
                        onSelected: (selected) {
                          setState(() {
                            if (selected) {
                              _selectedTags.add(tag);
                            } else {
                              _selectedTags.remove(tag);
                            }
                          });
                        },
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: AppSpacing.s16),

                  // تعليق وتجربة العميل
                  Text(
                    'تعليقك وتجربتك (اختياري)',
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
                    maxLength: 250,
                    decoration: InputDecoration(
                      hintText: 'اكتب رأيك الصادق في جودة القات والتعامل مع المقاوتي...',
                      hintStyle: TextStyle(fontSize: 12, color: textSecondary),
                      border: OutlineInputBorder(
                        borderRadius: AppSpacing.radius12,
                        borderSide: BorderSide(color: borderCol),
                      ),
                      contentPadding: AppSpacing.p12,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.s16),

                  QatfaPrimaryButton(
                    label: _isLoading ? 'جارٍ الحفظ...' : 'إرسال التقييم',
                    leadingIcon: const Icon(
                      Icons.check_circle_rounded,
                      color: Colors.white,
                      size: 18,
                    ),
                    onPressed: _isLoading ? () {} : _handleSubmit,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
