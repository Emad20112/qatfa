import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../../../../core/widgets/buttons/qatfa_whatsapp_button.dart';
import '../../../../core/widgets/chips/qatfa_choice_chip.dart';
import '../../../../core/widgets/dialogs/auth_required_bottom_sheet.dart';
import '../../../../data/models/qatfa_models.dart';
import '../../../../data/services/auth_session.dart';
import '../../../../domain/models/booking_request_models.dart';
import '../view_models/booking_request_sheet_view_model.dart';

/// نافذة تقديم طلب الحجز السريعة للقطفة (Booking Request Sheet)
/// مصممة وفق القاعدة الصارمة D1: خالية تماماً من حقل الكمية.
class BookingRequestSheet extends StatefulWidget {
  final DropItem drop;
  final BookingRequestSheetViewModel? viewModel;

  const BookingRequestSheet({super.key, required this.drop, this.viewModel});

  /// دالة إظهار النافذة المنبثقة من الأسفل
  static Future<BookingRequest?> show(
    BuildContext context, {
    required DropItem drop,
    BookingRequestSheetViewModel? viewModel,
  }) {
    if (AuthSession.instance.isGuest) {
      AuthRequiredBottomSheet.show(context, actionTitle: 'طلب حجز القطفة');
      return Future.value(null);
    }

    return showModalBottomSheet<BookingRequest>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) =>
          BookingRequestSheet(drop: drop, viewModel: viewModel),
    );
  }

  @override
  State<BookingRequestSheet> createState() => _BookingRequestSheetState();
}

class _BookingRequestSheetState extends State<BookingRequestSheet> {
  late final BookingRequestSheetViewModel _viewModel;
  final _formKey = GlobalKey<FormState>();
  final TextEditingController _noteController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _viewModel = widget.viewModel ?? BookingRequestSheetViewModel();
  }

  @override
  void dispose() {
    _noteController.dispose();
    if (widget.viewModel == null) {
      _viewModel.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Container(
        margin: EdgeInsets.only(top: 60, bottom: bottomInset),
        decoration: BoxDecoration(
          color: colors.surface,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: ListenableBuilder(
          listenable: _viewModel,
          builder: (context, _) {
            if (_viewModel.createdRequest != null) {
              return _buildSuccessConfirmation(colors);
            }

            return Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.s20,
                AppSpacing.s12,
                AppSpacing.s20,
                AppSpacing.s24,
              ),
              child: SingleChildScrollView(
                child: Form(
                  key: _formKey,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // مقبض النافذة العلوي
                      Center(
                        child: Container(
                          width: 40,
                          height: 4,
                          decoration: BoxDecoration(
                            color: colors.border,
                            borderRadius: BorderRadius.circular(2),
                          ),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.s16),

                      // ترويسة النافذة
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            'طلب حجز قطفة 🌿',
                            style: TextStyle(
                              fontFamily: AppTypography.fontFamily,
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              color: colors.textPrimary,
                            ),
                          ),
                          IconButton(
                            icon: const Icon(Icons.close_rounded),
                            onPressed: () => Navigator.of(context).pop(),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.s12),

                      // بطاقة ملخص القطفة (لقطة العرض Snapshot)
                      _buildDropSnapshotCard(colors),
                      const SizedBox(height: AppSpacing.s16),

                      // شريط التنبيه الإرشادي
                      _buildNoticeBanner(colors),
                      const SizedBox(height: AppSpacing.s16),

                      // محدد قناة التواصل المفضلة
                      Text(
                        'قناة التواصل المفضلة للمتابعة:',
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: colors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.s8),
                      Row(
                        children: [
                          QatfaChoiceChip(
                            label: 'داخل التطبيق',
                            isSelected:
                                _viewModel.selectedContactPref ==
                                BookingContactPref.app,
                            onSelected: (_) => _viewModel.setContactPref(
                              BookingContactPref.app,
                            ),
                          ),
                          const SizedBox(width: AppSpacing.s8),
                          QatfaChoiceChip(
                            label: 'واتساب',
                            isSelected:
                                _viewModel.selectedContactPref ==
                                BookingContactPref.whatsapp,
                            onSelected: (_) => _viewModel.setContactPref(
                              BookingContactPref.whatsapp,
                            ),
                          ),
                          const SizedBox(width: AppSpacing.s8),
                          QatfaChoiceChip(
                            label: 'رسائل نصية',
                            isSelected:
                                _viewModel.selectedContactPref ==
                                BookingContactPref.sms,
                            onSelected: (_) => _viewModel.setContactPref(
                              BookingContactPref.sms,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.s16),

                      // حقل الملاحظة الاختيارية
                      Text(
                        'ملاحظة للبائع (اختياري):',
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: colors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.s8),
                      TextFormField(
                        controller: _noteController,
                        maxLength: 300,
                        maxLines: 3,
                        decoration: InputDecoration(
                          hintText: 'مثال: سأمر لاستلامها بعد صلاة العصر مباشرة، أو نرجو تجهيزها...',
                          hintStyle: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontSize: 12,
                            color: colors.textMuted,
                          ),
                          filled: true,
                          fillColor: colors.surfaceElevated,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          counterStyle: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontSize: 11,
                            color: colors.textMuted,
                          ),
                        ),
                        onChanged: (val) => _viewModel.setNote(val),
                      ),

                      if (_viewModel.errorMessage != null) ...[
                        const SizedBox(height: AppSpacing.s8),
                        Text(
                          _viewModel.errorMessage!,
                          style: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontSize: 12,
                            color: colors.statusSoldOut,
                          ),
                        ),
                      ],
                      const SizedBox(height: AppSpacing.s20),

                      // زر الإرسال الموثق
                      SizedBox(
                        width: double.infinity,
                        child: QatfaPrimaryButton(
                          label: 'تأكيد وإرسال طلب الحجز',
                          isLoading: _viewModel.isSubmitting,
                          onPressed: () async {
                            if (_formKey.currentState?.validate() ?? true) {
                              final success = await _viewModel
                                  .submitBookingRequest(
                                    productId: widget.drop.id,
                                  );
                              if (success &&
                                  mounted &&
                                  _viewModel.createdRequest != null) {
                                // يعرض النجاح مباشرة في النافذة المنبثقة
                              }
                            }
                          },
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildDropSnapshotCard(QatfaColors colors) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.s12),
      decoration: BoxDecoration(
        color: colors.surfaceElevated,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: colors.border.withAlpha(120)),
      ),
      child: Row(
        children: [
          Container(
            width: 50,
            height: 50,
            decoration: BoxDecoration(
              color: colors.primaryContainer,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(Icons.eco_rounded, color: colors.primary, size: 28),
          ),
          const SizedBox(width: AppSpacing.s12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  widget.drop.title,
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                    color: colors.textPrimary,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 2),
                Text(
                  '${widget.drop.qatType} • ${widget.drop.qualityGrade}',
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontSize: 12,
                    color: colors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                '${widget.drop.price} ريال',
                style: TextStyle(
                  fontFamily: AppTypography.fontFamily,
                  fontSize: 14,
                  fontWeight: FontWeight.bold,
                  color: colors.primary,
                ),
              ),
              Text(
                '/ ${widget.drop.unit}',
                style: TextStyle(
                  fontFamily: AppTypography.fontFamily,
                  fontSize: 11,
                  color: colors.textMuted,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildNoticeBanner(QatfaColors colors) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.s12),
      decoration: BoxDecoration(
        color: colors.statusPending.withAlpha(25),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: colors.statusPending.withAlpha(80)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.info_outline_rounded,
            color: colors.statusPending,
            size: 20,
          ),
          const SizedBox(width: AppSpacing.s8),
          Expanded(
            child: Text(
              'طلب الحجز هو نيّة شراء موثقة تُرسل للبائع، ويتم الاستلام ودفع القيمة يداً بيد في مفرش المقاوتي بالسوق.',
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontSize: 12,
                color: colors.textPrimary,
                height: 1.4,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildSuccessConfirmation(QatfaColors colors) {
    final req = _viewModel.createdRequest!;

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.s24,
        AppSpacing.s20,
        AppSpacing.s24,
        AppSpacing.s32,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.all(AppSpacing.s16),
            decoration: BoxDecoration(
              color: colors.primaryContainer,
              shape: BoxShape.circle,
            ),
            child: Icon(
              Icons.check_circle_rounded,
              color: colors.primary,
              size: 54,
            ),
          ),
          const SizedBox(height: AppSpacing.s16),
          Text(
            'تم إرسال طلب الحجز بنجاح! 🌿',
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: colors.textPrimary,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: AppSpacing.s8),
          Text(
            'كود الحجز الموثق من النظام:',
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 12,
              color: colors.textSecondary,
            ),
          ),
          const SizedBox(height: AppSpacing.s6),
          Container(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.s16,
              vertical: AppSpacing.s8,
            ),
            decoration: BoxDecoration(
              color: colors.surfaceElevated,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: colors.primary.withAlpha(80)),
            ),
            child: SelectableText(
              req.referenceCode,
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
                color: colors.primary,
                letterSpacing: 1.2,
                fontFamily: 'monospace',
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.s16),
          Text(
            'حالة الطلب الحالية: «${req.status.label}» (${req.status.description})',
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 12,
              color: colors.textSecondary,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: AppSpacing.s24),
          if (widget.drop.sellerPhone.isNotEmpty) ...[
            QatfaWhatsAppButton(
              phoneNumber: widget.drop.sellerPhone,
              bookingCode: req.referenceCode,
              dropTitle: req.productTitle,
              qatType: req.qatType,
              qualityGrade: req.qualityGrade,
              price: '${req.agreedPrice.toInt()} ريال يمني / ${req.priceUnit}',
              sellerName: widget.drop.sellerName,
              marketName: widget.drop.marketName,
              stallLocation: widget.drop.stallLocation,
              label: 'تأكيد مع المقاوتي عبر واتساب',
              width: double.infinity,
              height: 46,
            ),
            const SizedBox(height: AppSpacing.s12),
          ],
          SizedBox(
            width: double.infinity,
            child: QatfaPrimaryButton(
              label: 'إغلاق ومتابعة التسوق',
              backgroundColor: colors.surfaceElevated,
              foregroundColor: colors.textPrimary,
              height: 44,
              onPressed: () => Navigator.of(context).pop(req),
            ),
          ),
        ],
      ),
    );
  }
}
