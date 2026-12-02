import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../domain/models/offer_models.dart';
import '../constants/offer_constants.dart';
import 'offer_badges.dart';

/// بطاقة طلب/عرض في سجل البائع، مع سبب الرفض وإجراء الإيقاف.
class SellerOfferTile extends StatelessWidget {
  final SellerOffer offer;
  final VoidCallback onCancel;

  const SellerOfferTile({
    super.key,
    required this.offer,
    required this.onCancel,
  });

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      padding: AppSpacing.p12,
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: AppSpacing.radius16,
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              OfferTypeBadge(isVip: offer.isVip, compact: true),
              const SizedBox(width: AppSpacing.s6),
              OfferStatusBadge(status: offer.status, compact: true),
              const Spacer(),
              if (offer.submittedAt != null)
                Text(
                  formatOfferDate(offer.submittedAt!),
                  style: TextStyle(fontSize: 10.5, color: colors.textMuted),
                ),
            ],
          ),
          const SizedBox(height: AppSpacing.s8),
          Text(
            offer.productTitle ?? offer.offerText,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w800,
              color: colors.textPrimary,
            ),
          ),
          const SizedBox(height: AppSpacing.s4),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Text(
                '${offer.offerPrice} ريال',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w900,
                  color: colors.agate,
                ),
              ),
              const SizedBox(width: AppSpacing.s6),
              Text(
                'بدلاً من ${offer.originalPrice}',
                style: TextStyle(
                  fontSize: 11,
                  color: colors.textMuted,
                  decoration: TextDecoration.lineThrough,
                ),
              ),
            ],
          ),
          if (offer.isApproved && offer.expiresAt != null) ...[
            const SizedBox(height: AppSpacing.s6),
            OfferCountdownChip(
              label:
                  'ينتهي: ${formatOfferDate(offer.expiresAt!)}'
                  '${offer.isVip ? " • 48 ساعة من الاعتماد" : ""}',
            ),
          ],
          if (offer.isRejected && offer.adminNotes != null) ...[
            const SizedBox(height: AppSpacing.s8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(AppSpacing.s8),
              decoration: BoxDecoration(
                color: colors.statusSoldOut.withValues(alpha: 0.08),
                borderRadius: AppSpacing.radius8,
              ),
              child: Text(
                'سبب الرفض: ${offer.adminNotes}',
                style: TextStyle(fontSize: 11.5, color: colors.statusSoldOut),
              ),
            ),
          ],
          if (offer.isCancellable) ...[
            const SizedBox(height: AppSpacing.s8),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: TextButton.icon(
                onPressed: onCancel,
                icon: const Icon(Icons.stop_circle_outlined, size: 16),
                label: Text(
                  offer.isApproved ? 'إيقاف العرض' : 'إلغاء الطلب',
                  style: const TextStyle(fontSize: 12),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// تنسيق تاريخ موحّد لعناصر العروض (لا يحسب أي صلاحية).
String formatOfferDate(DateTime date) =>
    '${date.year}/${date.month.toString().padLeft(2, '0')}/'
    '${date.day.toString().padLeft(2, '0')}';

/// عنوان قسم داخل النماذج.
class OfferFormSectionTitle extends StatelessWidget {
  final String title;

  const OfferFormSectionTitle({super.key, required this.title});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.s8),
      child: Text(
        title,
        style: TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w800,
          color: context.colors.textPrimary,
        ),
      ),
    );
  }
}

/// خيار «منتج قائم / منتج جديد» مع توضيح أثر كل خيار.
class OfferTargetSelector extends StatelessWidget {
  final bool isNewProduct;
  final ValueChanged<bool> onChanged;

  const OfferTargetSelector({
    super.key,
    required this.isNewProduct,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return SegmentedButton<bool>(
      segments: const [
        ButtonSegment(value: false, label: Text('منتج قائم')),
        ButtonSegment(value: true, label: Text('منتج جديد')),
      ],
      selected: {isNewProduct},
      showSelectedIcon: false,
      onSelectionChanged: (value) => onChanged(value.first),
    );
  }
}

/// خيار نوع العرض مع ملاحظة أقصر مدة/مواضع الظهور.
class OfferTypeSelector extends StatelessWidget {
  final String value;
  final ValueChanged<String> onChanged;

  const OfferTypeSelector({
    super.key,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(
              value: OfferConstants.typeStandard,
              label: Text('عادي'),
            ),
            ButtonSegment(
              value: OfferConstants.typeVip,
              label: Text('VIP'),
              icon: Icon(Icons.workspace_premium_rounded, size: 16),
            ),
          ],
          selected: {value},
          showSelectedIcon: false,
          onSelectionChanged: (selection) => onChanged(selection.first),
        ),
        const SizedBox(height: AppSpacing.s8),
        Text(
          value == OfferConstants.typeVip
              ? OfferConstants.vipDurationNotice
              : OfferConstants.standardPlacementNotice,
          style: TextStyle(fontSize: 11.5, color: context.colors.textSecondary),
        ),
      ],
    );
  }
}
