import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/buttons/qatfa_icon_button.dart';
import '../../../../core/widgets/buttons/qatfa_phone_button.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../../../../core/widgets/buttons/qatfa_whatsapp_button.dart';
import '../../../../core/widgets/cards/drop_grid_card.dart';
import '../../../../core/widgets/chips/qatfa_status_badge.dart';
import '../../../../core/widgets/dialogs/auth_required_bottom_sheet.dart';
import '../../../../core/widgets/feedback/qatfa_shimmer_box.dart';
import '../../../../data/models/qatfa_models.dart';
import '../../../../data/services/auth_session.dart';
import '../../../../domain/models/store_profile_models.dart';
import '../../drop_detail/views/drop_detail_screen.dart';
import '../view_models/store_profile_view_model.dart';

/// شاشة الملف التعريفي للمتجر/المفرش (Store Profile Screen)
class StoreProfileScreen extends StatefulWidget {
  final String storeIdOrSlug;
  final StoreProfileViewModel? viewModel;

  const StoreProfileScreen({
    super.key,
    required this.storeIdOrSlug,
    this.viewModel,
  });

  @override
  State<StoreProfileScreen> createState() => _StoreProfileScreenState();
}

class _StoreProfileScreenState extends State<StoreProfileScreen> {
  late final StoreProfileViewModel _viewModel;
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _viewModel = widget.viewModel ?? StoreProfileViewModel();
    if (_viewModel.profile == null) {
      _viewModel.loadProfile(widget.storeIdOrSlug);
    }
    _scrollController.addListener(_onScroll);
  }

  @override
  void dispose() {
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    if (widget.viewModel == null) {
      _viewModel.dispose();
    }
    super.dispose();
  }

  void _onScroll() {
    if (_scrollController.position.pixels >=
        _scrollController.position.maxScrollExtent - 200) {
      _viewModel.loadMoreProducts();
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        body: ListenableBuilder(
          listenable: _viewModel,
          builder: (context, _) {
            if (_viewModel.isLoading && _viewModel.profile == null) {
              return _buildLoadingState(colors);
            }

            if (_viewModel.errorMessage != null && _viewModel.profile == null) {
              return _buildErrorState(colors);
            }

            final profile = _viewModel.profile;
            if (profile == null) {
              return const SizedBox.shrink();
            }

            return RefreshIndicator(
              color: colors.primary,
              backgroundColor: colors.surface,
              onRefresh: () => _viewModel.loadProfile(widget.storeIdOrSlug),
              child: CustomScrollView(
                controller: _scrollController,
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  _buildSliverAppBar(profile, colors, isDark),
                  SliverToBoxAdapter(
                    child: _buildStoreDetailsCard(profile, colors, isDark),
                  ),
                  SliverToBoxAdapter(child: _buildSectionHeader(colors)),
                  _buildProductsGrid(colors),
                  if (_viewModel.isLoadingMore)
                    const SliverToBoxAdapter(
                      child: Padding(
                        padding: EdgeInsets.symmetric(vertical: AppSpacing.s16),
                        child: Center(
                          child: CircularProgressIndicator(strokeWidth: 2.5),
                        ),
                      ),
                    ),
                  const SliverToBoxAdapter(
                    child: SizedBox(height: AppSpacing.s40),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildSliverAppBar(
    StoreProfile profile,
    QatfaColors colors,
    bool isDark,
  ) {
    return SliverAppBar(
      expandedHeight: 180.0,
      pinned: true,
      elevation: 0,
      backgroundColor: colors.surface,
      leading: Padding(
        padding: const EdgeInsets.all(AppSpacing.s8),
        child: CircleAvatar(
          backgroundColor: colors.surface.withAlpha(220),
          child: QatfaIconButton(
            icon: Icons.arrow_forward_rounded,
            onPressed: () => Navigator.of(context).maybePop(),
          ),
        ),
      ),
      actions: [
        Padding(
          padding: const EdgeInsets.only(left: AppSpacing.s8),
          child: CircleAvatar(
            backgroundColor: colors.surface.withAlpha(220),
            child: QatfaIconButton(
              icon: profile.isFavorite
                  ? Icons.favorite_rounded
                  : Icons.favorite_outline_rounded,
              iconColor: profile.isFavorite
                  ? Colors.redAccent
                  : colors.textPrimary,
              onPressed: () {
                if (AuthSession.instance.isGuest) {
                  AuthRequiredBottomSheet.show(
                    context,
                    actionTitle: 'إضافة المتجر للمفضلة',
                  );
                  return;
                }
                _viewModel.toggleFavorite();
              },
            ),
          ),
        ),
      ],
      flexibleSpace: FlexibleSpaceBar(
        background: Stack(
          fit: StackFit.expand,
          children: [
            Container(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [
                    colors.primary.withAlpha(200),
                    colors.secondary.withAlpha(230),
                  ],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
              ),
              child: const Icon(
                Icons.storefront_rounded,
                size: 80,
                color: Colors.white24,
              ),
            ),
            Container(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [
                    Colors.black.withAlpha(120),
                    Colors.transparent,
                    Theme.of(context).scaffoldBackgroundColor,
                  ],
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildStoreDetailsCard(
    StoreProfile profile,
    QatfaColors colors,
    bool isDark,
  ) {
    return Container(
      margin: const EdgeInsets.fromLTRB(
        AppSpacing.s16,
        0,
        AppSpacing.s16,
        AppSpacing.s16,
      ),
      padding: const EdgeInsets.all(AppSpacing.s16),
      decoration: BoxDecoration(
        color: colors.surface,
        borderRadius: BorderRadius.circular(16),
        boxShadow: isDark ? AppShadows.darkCard : AppShadows.lightCard,
        border: Border.all(color: colors.border.withAlpha(120)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              CircleAvatar(
                radius: 34,
                backgroundColor: colors.primaryContainer,
                child: Text(
                  profile.storeName.isNotEmpty ? profile.storeName[0] : 'م',
                  style: const TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontSize: 24,
                    fontWeight: FontWeight.bold,
                  ).copyWith(color: colors.primary),
                ),
              ),
              const SizedBox(width: AppSpacing.s12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            profile.storeName,
                            style: TextStyle(
                              fontFamily: AppTypography.fontFamily,
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              color: colors.textPrimary,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        const SizedBox(width: AppSpacing.s4),
                        Icon(
                          Icons.verified_rounded,
                          size: 20,
                          color: colors.primary,
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.s4),
                    Text(
                      '${profile.marketName} • ${profile.governorate}',
                      style: TextStyle(
                        fontFamily: AppTypography.fontFamily,
                        fontSize: 12,
                        color: colors.textSecondary,
                      ),
                    ),
                    if (profile.stallNumber != null) ...[
                      const SizedBox(height: AppSpacing.s2),
                      Text(
                        'مفرش: ${profile.stallNumber}',
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 11,
                          color: colors.textMuted,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              QatfaStatusBadge(
                label: profile.isOpenNow ? 'مفتوح الآن' : 'مغلق',
                statusType: profile.isOpenNow
                    ? QatfaStatusType.fresh
                    : QatfaStatusType.soldOut,
              ),
            ],
          ),
          if (profile.bio != null && profile.bio!.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.s12),
            Text(
              profile.bio!,
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontSize: 13,
                color: colors.textSecondary,
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.s16),
          // مؤشرات المتجر (تقييم + متابعين)
          Container(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.s12,
              vertical: AppSpacing.s8,
            ),
            decoration: BoxDecoration(
              color: colors.surfaceElevated,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _buildStatItem(
                  'التقييم العام',
                  '⭐ ${profile.averageRating.toStringAsFixed(1)} (${profile.ratingsCount})',
                  colors,
                ),
                Container(height: 24, width: 1, color: colors.border),
                _buildStatItem(
                  'المتابعون',
                  '${profile.followersCount} متابع',
                  colors,
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.s16),
          // أزرار الإجراءات (متابعة + اتصال + واتساب)
          Row(
            children: [
              Expanded(
                flex: 3,
                child: QatfaPrimaryButton(
                  label: profile.isFollowing ? 'مُتابَع ✓' : '+ متابعة المتجر',
                  backgroundColor: profile.isFollowing
                      ? colors.surfaceElevated
                      : colors.primary,
                  foregroundColor: profile.isFollowing
                      ? colors.textPrimary
                      : Colors.white,
                  isLoading: _viewModel.isFollowLoading,
                  height: 44,
                  onPressed: () {
                    if (AuthSession.instance.isGuest) {
                      AuthRequiredBottomSheet.show(
                        context,
                        actionTitle: 'متابعة المتجر',
                      );
                      return;
                    }
                    _viewModel.toggleFollow();
                  },
                ),
              ),
              if (profile.phoneWhatsapp != null &&
                  profile.phoneWhatsapp!.isNotEmpty) ...[
                const SizedBox(width: AppSpacing.s8),
                Expanded(
                  flex: 2,
                  child: QatfaWhatsAppButton(
                    phoneNumber: profile.phoneWhatsapp!,
                    sellerName: profile.storeName,
                    marketName: profile.marketName,
                    isCompact: true,
                    height: 44,
                  ),
                ),
              ],
              const SizedBox(width: AppSpacing.s8),
              QatfaPhoneButton(
                phoneNumber: profile.phoneCall,
                isCircle: true,
                size: 44,
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildStatItem(String label, String value, QatfaColors colors) {
    return Column(
      children: [
        Text(
          value,
          style: TextStyle(
            fontFamily: AppTypography.fontFamily,
            fontSize: 14,
            fontWeight: FontWeight.bold,
            color: colors.textPrimary,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          style: TextStyle(
            fontFamily: AppTypography.fontFamily,
            fontSize: 11,
            color: colors.textSecondary,
          ),
        ),
      ],
    );
  }

  Widget _buildSectionHeader(QatfaColors colors) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.s16,
        AppSpacing.s8,
        AppSpacing.s16,
        AppSpacing.s12,
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            'قطفات المفرش المعروضة اليوم 🌿',
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 16,
              fontWeight: FontWeight.bold,
              color: colors.textPrimary,
            ),
          ),
          Text(
            '${_viewModel.products.length} قطفة',
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: colors.primary,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildProductsGrid(QatfaColors colors) {
    if (_viewModel.products.isEmpty) {
      return SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.s32),
          child: Center(
            child: Column(
              children: [
                Icon(
                  Icons.inventory_2_outlined,
                  size: 48,
                  color: colors.textMuted,
                ),
                const SizedBox(height: AppSpacing.s12),
                Text(
                  'لا توجد قطفات معروضة حالياً لهذا المفرش',
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontSize: 13,
                    color: colors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return SliverPadding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s16),
      sliver: SliverGrid(
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 2,
          mainAxisSpacing: AppSpacing.s12,
          crossAxisSpacing: AppSpacing.s12,
          childAspectRatio: 0.68,
        ),
        delegate: SliverChildBuilderDelegate((context, index) {
          final product = _viewModel.products[index];
          final dropItem = DropItem(
            id: product.id,
            title: product.title,
            qatType: product.qatType,
            qualityGrade: product.qualityGrade,
            sellerName: _viewModel.profile?.storeName ?? 'مقاوتي معتمد',
            sellerPhone: _viewModel.profile?.phoneCall ?? '',
            marketName: _viewModel.profile?.marketName ?? 'السوق المركزي',
            city: _viewModel.profile?.governorate ?? 'صنعاء',
            stallLocation: _viewModel.profile?.stallNumber != null
                ? 'مفرش رقم ${_viewModel.profile!.stallNumber}'
                : 'المفرش المركزي',
            price: product.price.toInt(),
            unit: product.priceUnit,
            imageUrl: product.images.isNotEmpty ? product.images.first : null,
            galleryImages: product.images,
            updatedAtText: 'الآن',
            harvestTimeText: product.harvestTime ?? 'اليوم فجراً',
          );

          return DropGridCard(
            title: product.title,
            sellerName: _viewModel.profile?.storeName ?? 'مقاوتي معتمد',
            price: product.price.toInt().toString(),
            phoneNumber: _viewModel.profile?.phoneCall ?? '',
            imageUrl: product.images.isNotEmpty ? product.images.first : null,
            unit: product.priceUnit,
            isFresh: true,
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (context) => DropDetailScreen(drop: dropItem),
                ),
              );
            },
          );
        }, childCount: _viewModel.products.length),
      ),
    );
  }

  Widget _buildLoadingState(QatfaColors colors) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.s16),
        child: Column(
          children: [
            QatfaShimmerBox(
              width: double.infinity,
              height: 160,
              borderRadius: BorderRadius.circular(16),
            ),
            const SizedBox(height: AppSpacing.s16),
            QatfaShimmerBox(
              width: double.infinity,
              height: 140,
              borderRadius: BorderRadius.circular(16),
            ),
            const SizedBox(height: AppSpacing.s20),
            Expanded(
              child: GridView.count(
                crossAxisCount: 2,
                crossAxisSpacing: AppSpacing.s12,
                mainAxisSpacing: AppSpacing.s12,
                children: List.generate(
                  4,
                  (_) => QatfaShimmerBox(
                    width: double.infinity,
                    height: 200,
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildErrorState(QatfaColors colors) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.s24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              Icons.error_outline_rounded,
              size: 56,
              color: colors.statusSoldOut,
            ),
            const SizedBox(height: AppSpacing.s16),
            Text(
              _viewModel.errorMessage ?? 'حدث خطأ في جلب البيانات',
              style: TextStyle(
                fontFamily: AppTypography.fontFamily,
                fontSize: 16,
                fontWeight: FontWeight.bold,
                color: colors.textPrimary,
              ),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: AppSpacing.s16),
            QatfaPrimaryButton(
              label: 'إعادة المحاولة',
              onPressed: () => _viewModel.loadProfile(widget.storeIdOrSlug),
            ),
          ],
        ),
      ),
    );
  }
}
