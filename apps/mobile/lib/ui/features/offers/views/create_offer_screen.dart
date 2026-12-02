import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../../../../data/repositories/offers_repository.dart';
import '../constants/offer_constants.dart';
import '../view_models/seller_offers_view_model.dart';
import '../widgets/offer_form_fields.dart';
import '../widgets/offer_states.dart';
import '../widgets/seller_offer_tile.dart';

/// نموذج إرسال طلب عرض (منتج قائم أو منتج جديد).
///
/// الحالة في [CreateOfferViewModel]، والحقول في [OfferPricingFields]،
/// [ExistingProductPicker] و[NewProductFields]. لا يرسل العميل أي معرّف متجر
/// أو حالة أو تواريخ — الخادم يستخرجها ويتحقق منها.
class CreateOfferScreen extends StatefulWidget {
  final OffersRepository? repository;

  const CreateOfferScreen({super.key, this.repository});

  @override
  State<CreateOfferScreen> createState() => _CreateOfferScreenState();
}

class _CreateOfferScreenState extends State<CreateOfferScreen> {
  late final CreateOfferViewModel _viewModel;
  final _formKey = GlobalKey<FormState>();
  final _offerTextController = TextEditingController();
  final _offerPriceController = TextEditingController();
  final _titleController = TextEditingController();
  final _qatTypeController = TextEditingController();
  final _priceController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _viewModel = CreateOfferViewModel(repository: widget.repository);
    _viewModel.loadProducts();
  }

  @override
  void dispose() {
    _offerTextController.dispose();
    _offerPriceController.dispose();
    _titleController.dispose();
    _qatTypeController.dispose();
    _priceController.dispose();
    _viewModel.dispose();
    super.dispose();
  }

  num? get _originalPrice => _viewModel.state.isNewProduct
      ? num.tryParse(_priceController.text.trim())
      : _viewModel.state.expectedOriginalPrice;

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final submitted = await _viewModel.submit(
      offerText: _offerTextController.text.trim(),
      offerPrice: num.tryParse(_offerPriceController.text.trim()) ?? 0,
      newProductTitle: _titleController.text.trim(),
      newProductQatType: _qatTypeController.text.trim(),
      newProductPrice: num.tryParse(_priceController.text.trim()),
    );
    if (!mounted) return;
    if (submitted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: colors.surfaceElevated,
        appBar: AppBar(
          backgroundColor: colors.surface,
          elevation: 0,
          title: Text(
            OfferConstants.createOfferTitle,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w900,
              color: colors.textPrimary,
            ),
          ),
          iconTheme: IconThemeData(color: colors.textPrimary),
        ),
        body: ListenableBuilder(
          listenable: _viewModel,
          builder: (context, _) {
            final state = _viewModel.state;
            return Form(
              key: _formKey,
              child: ListView(
                padding: AppSpacing.p16,
                children: [
                  const OfferFormSectionTitle(title: 'نوع الهدف'),
                  OfferTargetSelector(
                    isNewProduct: state.isNewProduct,
                    onChanged: _viewModel.setNewProduct,
                  ),
                  const SizedBox(height: AppSpacing.s16),
                  if (state.isNewProduct)
                    NewProductFields(
                      titleController: _titleController,
                      qatTypeController: _qatTypeController,
                      priceController: _priceController,
                      onPriceChanged: (_) => setState(() {}),
                    )
                  else
                    ExistingProductPicker(
                      products: state.products,
                      isLoading: state.isLoadingProducts,
                      selectedProductId: state.selectedProductId,
                      onChanged: _viewModel.selectProduct,
                    ),
                  const SizedBox(height: AppSpacing.s16),
                  const OfferFormSectionTitle(title: 'نوع العرض'),
                  OfferTypeSelector(
                    value: state.offerType,
                    onChanged: _viewModel.setOfferType,
                  ),
                  const SizedBox(height: AppSpacing.s16),
                  const OfferFormSectionTitle(title: 'تفاصيل العرض'),
                  OfferPricingFields(
                    offerTextController: _offerTextController,
                    offerPriceController: _offerPriceController,
                    originalPrice: _originalPrice,
                  ),
                  const SizedBox(height: AppSpacing.s16),
                  const OfferNoticeBox(
                    message: OfferConstants.notPublishedNotice,
                    warning: true,
                  ),
                  if (state.isNewProduct) ...[
                    const SizedBox(height: AppSpacing.s8),
                    const OfferNoticeBox(
                      message: OfferConstants.newProductPublishNotice,
                    ),
                  ],
                  if (state.errorMessage != null) ...[
                    const SizedBox(height: AppSpacing.s12),
                    Text(
                      state.errorMessage!,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: colors.statusSoldOut,
                      ),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.s20),
                  QatfaPrimaryButton(
                    label: 'إرسال طلب العرض',
                    isLoading: state.isSubmitting,
                    onPressed: state.isSubmitting ? null : _submit,
                  ),
                  const SizedBox(height: AppSpacing.s24),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}
