import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../domain/models/offer_models.dart';

/// حقول بيانات العرض (النص + السعر) مع التحقق المبكر من أن السعر أقل
/// من السعر الأساسي. الخادم يعيد التحقق دائماً.
class OfferPricingFields extends StatelessWidget {
  final TextEditingController offerTextController;
  final TextEditingController offerPriceController;
  final num? originalPrice;

  const OfferPricingFields({
    super.key,
    required this.offerTextController,
    required this.offerPriceController,
    required this.originalPrice,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextFormField(
          controller: offerTextController,
          maxLength: 500,
          decoration: const InputDecoration(
            labelText: 'نص العرض',
            hintText: 'مثال: خصم اليوم على القطفة الصباحية',
            border: OutlineInputBorder(),
          ),
          validator: (value) =>
              (value == null || value.trim().isEmpty) ? 'نص العرض مطلوب' : null,
        ),
        const SizedBox(height: AppSpacing.s8),
        TextFormField(
          controller: offerPriceController,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: InputDecoration(
            labelText: 'سعر العرض',
            helperText: originalPrice != null
                ? 'السعر الحالي: $originalPrice — يجب أن يكون سعر العرض أقل منه'
                : 'يجب أن يكون أقل من السعر الأساسي',
            border: const OutlineInputBorder(),
          ),
          validator: (value) {
            final parsed = num.tryParse(value?.trim() ?? '');
            if (parsed == null || parsed <= 0) {
              return 'أدخل سعراً صحيحاً';
            }
            if (originalPrice != null && parsed >= originalPrice!) {
              return 'يجب أن يكون سعر العرض أقل من السعر الأساسي';
            }
            return null;
          },
        ),
      ],
    );
  }
}

/// اختيار منتج قائم من منتجات البائع فقط.
class ExistingProductPicker extends StatelessWidget {
  final List<SellerOfferProduct> products;
  final bool isLoading;
  final String? selectedProductId;
  final ValueChanged<String?> onChanged;

  const ExistingProductPicker({
    super.key,
    required this.products,
    required this.isLoading,
    required this.selectedProductId,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    if (isLoading) {
      return const LinearProgressIndicator(minHeight: 3);
    }
    if (products.isEmpty) {
      return Text(
        'لا توجد منتجات منشورة في متجرك. اختر «منتج جديد» لإرسال منتج مع عرض.',
        style: TextStyle(fontSize: 12, color: colors.textSecondary),
      );
    }
    return DropdownButtonFormField<String>(
      initialValue: selectedProductId,
      isExpanded: true,
      decoration: const InputDecoration(
        labelText: 'المنتج',
        border: OutlineInputBorder(),
      ),
      items: products
          .map(
            (product) => DropdownMenuItem(
              value: product.id,
              enabled: !product.isBlocked,
              child: Text(
                '${product.title} — ${product.price} ${product.priceUnit}'
                '${product.isBlocked ? " (عرض سارٍ)" : ""}',
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12.5,
                  color: product.isBlocked ? colors.textMuted : null,
                ),
              ),
            ),
          )
          .toList(),
      onChanged: onChanged,
      validator: (value) => value == null ? 'اختر منتجاً' : null,
    );
  }
}

/// حقول المنتج الجديد (تبقى كطلب غير منشور حتى الاعتماد).
class NewProductFields extends StatelessWidget {
  final TextEditingController titleController;
  final TextEditingController qatTypeController;
  final TextEditingController priceController;
  final ValueChanged<String> onPriceChanged;

  const NewProductFields({
    super.key,
    required this.titleController,
    required this.qatTypeController,
    required this.priceController,
    required this.onPriceChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextFormField(
          controller: titleController,
          maxLength: 120,
          decoration: const InputDecoration(
            labelText: 'اسم المنتج',
            border: OutlineInputBorder(),
          ),
          validator: (value) => (value == null || value.trim().isEmpty)
              ? 'اسم المنتج مطلوب'
              : null,
        ),
        const SizedBox(height: AppSpacing.s8),
        TextFormField(
          controller: qatTypeController,
          decoration: const InputDecoration(
            labelText: 'نوع القات',
            hintText: 'همداني، شامي، أرحبي…',
            border: OutlineInputBorder(),
          ),
          validator: (value) => (value == null || value.trim().isEmpty)
              ? 'نوع القات مطلوب'
              : null,
        ),
        const SizedBox(height: AppSpacing.s12),
        TextFormField(
          controller: priceController,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          onChanged: onPriceChanged,
          decoration: const InputDecoration(
            labelText: 'السعر الأساسي للمنتج',
            border: OutlineInputBorder(),
          ),
          validator: (value) {
            final parsed = num.tryParse(value?.trim() ?? '');
            if (parsed == null || parsed <= 0) return 'أدخل سعراً صحيحاً';
            return null;
          },
        ),
      ],
    );
  }
}
