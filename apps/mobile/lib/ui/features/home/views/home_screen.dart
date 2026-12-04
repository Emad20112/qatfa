import 'package:flutter/material.dart';

import '../../../../core/constants/qatfa_constants.dart';
import '../../../../core/network/widgets/qatfa_state_views.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/cards/drop_grid_card.dart';
import '../../../../core/widgets/chips/qatfa_choice_chip.dart';
import '../../../../core/widgets/feedback/qatfa_shimmer_box.dart';
import '../../../../core/widgets/feedback/qatfa_trust_badge_bar.dart';
import '../../../../core/widgets/inputs/qatfa_search_field.dart';
import '../../../../core/widgets/navigation/qatfa_app_bar_header.dart';
import '../../../../core/widgets/navigation/qatfa_bottom_nav_bar.dart';
import '../../../../data/models/qatfa_models.dart';
import '../../../../data/repositories/offers_repository.dart';
import '../../../../data/repositories/qatfa_repositories_impl.dart';
import '../../../../domain/models/offer_models.dart';
import '../../drop_detail/views/drop_detail_screen.dart';
import '../../notifications/views/notifications_sheet.dart';
import '../../offers/views/offer_detail_screen.dart';
import '../../offers/views/offers_screen.dart';
import '../../offers/widgets/vip_offer_surfaces.dart';
import '../../search/views/smart_budget_search_modal.dart';
import '../view_models/drops_feed_view_model.dart';
import '../view_models/vip_offers_view_model.dart';
import '../widgets/hero_drop_banner.dart';

/// الشاشة الرئيسية وموجز قطفات اليوم المتجددة (HomeScreen / DropsFeedView)
/// تعتمد على نمط MVVM النظيف حيث تفصل العمليات المتغيرة في DropsFeedViewModel
class HomeScreen extends StatefulWidget {
  final ValueChanged<DropItem>? onDropSelected;
  final VoidCallback? onOpenMarkets;
  final DropsFeedViewModel? viewModel;
  final VipOffersViewModel? vipOffersViewModel;

  const HomeScreen({
    super.key,
    this.onDropSelected,
    this.onOpenMarkets,
    this.viewModel,
    this.vipOffersViewModel,
  });

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  static const List<String> _homeFilterChips = [
    'الكل',
    'همداني ممتاز',
    'أرحبي قطفة أولى',
    'شامي غيلاني',
    'خولاني طري',
  ];

  late final DropsFeedViewModel _viewModel;

  /// أسطح VIP تُدار في [VipOffersViewModel] ولا تُخزَّن داخل الشاشة.
  late final VipOffersViewModel _vipViewModel;
  final OffersRepository _offersRepository = OffersRepository();
  final TextEditingController _searchController = TextEditingController();
  final ScrollController _scrollController = ScrollController();

  /// معرفات القطفات المفضلة محلياً
  final Set<String> _favoriteIds = <String>{};

  @override
  void initState() {
    super.initState();
    _viewModel =
        widget.viewModel ??
        DropsFeedViewModel(dropsRepository: DropsRepositoryImpl());
    _scrollController.addListener(_onScroll);
    _vipViewModel =
        widget.vipOffersViewModel ??
        (VipOffersViewModel(repository: _offersRepository)..load());
  }

  void _openVipOffer(PublicOffer offer) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => OfferDetailScreen(
          offerId: offer.id,
          initialOffer: offer,
          repository: _offersRepository,
        ),
      ),
    );
  }

  void _openAllOffers() {
    Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => const OffersScreen()));
  }

  @override
  void dispose() {
    _searchController.dispose();
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    if (widget.viewModel == null) {
      _viewModel.dispose();
    }
    if (widget.vipOffersViewModel == null) {
      _vipViewModel.dispose();
    }
    super.dispose();
  }

  /// مراقبة موضع التمرير لتنفيذ التحميل اللانهائي عند بلوغ 85%
  void _onScroll() {
    if (!_scrollController.hasClients) return;
    final maxScroll = _scrollController.position.maxScrollExtent;
    final currentScroll = _scrollController.position.pixels;

    if (currentScroll >=
        (maxScroll * QatfaPerformanceConstants.paginationScrollThreshold)) {
      _viewModel.loadMore();
    }
  }

  /// فتح نافذة الفلترة والبحث الذكي بالميزانية
  void _openSmartBudgetSearch() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => SmartBudgetSearchModal(
        initialCity: _viewModel.state.selectedCity,
        onApplyFilter: (results, budgetInfo) {
          _viewModel.applyCustomResults(results);
        },
      ),
    );
  }

  /// نافذة اختيار المحافظة السريعة
  void _openCitySelector() {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: Padding(
            padding: AppSpacing.p16,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'اختر المحافظة أو المدينة',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close_rounded),
                      onPressed: () => Navigator.pop(ctx),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.s12),
                Wrap(
                  spacing: AppSpacing.s8,
                  runSpacing: AppSpacing.s8,
                  children: QatfaGeoConstants.supportedCities.map((city) {
                    final isSel = city == _viewModel.state.selectedCity;
                    return QatfaChoiceChip(
                      label: city,
                      isSelected: isSel,
                      onSelected: (_) {
                        _viewModel.updateCity(city);
                        Navigator.pop(ctx);
                      },
                    );
                  }).toList(),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  void _navigateToDropDetail(DropItem drop) {
    if (widget.onDropSelected != null) {
      widget.onDropSelected!(drop);
      return;
    }
    Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => DropDetailScreen(drop: drop)));
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;

    return ListenableBuilder(
      listenable: _viewModel,
      builder: (context, _) {
        final state = _viewModel.state;

        return Scaffold(
          backgroundColor: colors.surfaceElevated,
          body: Column(
            children: [
              // الترويسة التراثية العلوية المدمجة مع شريط البحث (مطابقة لفيجما)
              QatfaAppBarHeader(
                locationText: state.selectedCity.isNotEmpty
                    ? state.selectedCity
                    : 'سوق الملح',
                notificationCount: 0,
                logoHeight: 64,
                onLocationTap: _openCitySelector,
                onNotificationTap: () => NotificationsSheet.show(context),
                bottom: QatfaSearchField(
                  controller: _searchController,
                  hintText: 'ابحث عن نوع القات (همداني، أرحبي، شامي...) أو المقاوتي...',
                  onChanged: _viewModel.updateSearchQuery,
                  onFilterTap: _openSmartBudgetSearch,
                ),
                bottomHeight: 52,
              ),

              // المحتوى القابل للتمرير والسحب للتحديث
              Expanded(
                child: RefreshIndicator(
                  onRefresh: () async {
                    await Future.wait([
                      _viewModel.loadInitialDrops(),
                      _vipViewModel.load(),
                    ]);
                  },
                  color: colors.primary,
                  child: CustomScrollView(
                    controller: _scrollController,
                    physics: const AlwaysScrollableScrollPhysics(),
                    slivers: [
                      // 1) شريط رقاقات أنواع القات القابل للتمرير الأفقي (مطابق لفيجما)
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.only(top: 12, bottom: 8),
                          child: SizedBox(
                            height: 40,
                            child: ListView.separated(
                              scrollDirection: Axis.horizontal,
                              padding: AppSpacing.ph16,
                              itemCount: _homeFilterChips.length,
                              separatorBuilder: (context, index) =>
                                  const SizedBox(width: AppSpacing.s8),
                              itemBuilder: (context, index) {
                                final type = _homeFilterChips[index];
                                final isSelected =
                                    (type == 'الكل' &&
                                        state.selectedQatType ==
                                            QatfaClassificationConstants
                                                .allFilter) ||
                                    type.startsWith(state.selectedQatType);
                                return Center(
                                  child: QatfaChoiceChip(
                                    label: type,
                                    isSelected: isSelected,
                                    onSelected: (_) {
                                      final rawType = type == 'الكل'
                                          ? QatfaClassificationConstants
                                                .allFilter
                                          : type.split(' ').first;
                                      _viewModel.updateQatType(rawType);
                                    },
                                  ),
                                );
                              },
                            ),
                          ),
                        ),
                      ),

                      // 2) بانر VIP الشريطي (يظهر فقط عند وجود عرض VIP نشط)
                      SliverToBoxAdapter(
                        child: ListenableBuilder(
                          listenable: _vipViewModel,
                          builder: (context, _) => _vipViewModel.state.hasOffers
                              ? VipOfferBanner(
                                  offers: _vipViewModel.state.offers,
                                  onOfferTap: _openVipOffer,
                                  onSeeAllTap: _openAllOffers,
                                )
                              : const SizedBox.shrink(),
                        ),
                      ),

                      // 3) شريط اقتراحات VIP الأفقي (VIP فقط)
                      SliverToBoxAdapter(
                        child: ListenableBuilder(
                          listenable: _vipViewModel,
                          builder: (context, _) => _vipViewModel.state.hasOffers
                              ? VipOffersStrip(
                                  offers: _vipViewModel.state.offers,
                                  onOfferTap: _openVipOffer,
                                  onSeeAllTap: _openAllOffers,
                                )
                              : const SizedBox.shrink(),
                        ),
                      ),

                      // 4) بانر العرض المميز البطل (Hero Drop Banner) للقطفات اليومية
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.s16,
                            AppSpacing.s4,
                            AppSpacing.s16,
                            AppSpacing.s8,
                          ),
                          child: HeroDropBanner(
                            onActionTap: () {
                              if (state.drops.isNotEmpty) {
                                _navigateToDropDetail(state.drops.first);
                              }
                            },
                          ),
                        ),
                      ),

                      // 3) شريط ركائز الثقة الثلاثي (Trust Badges Bar)
                      const SliverToBoxAdapter(
                        child: Padding(
                          padding: EdgeInsets.fromLTRB(
                            AppSpacing.s16,
                            2,
                            AppSpacing.s16,
                            AppSpacing.s12,
                          ),
                          child: QatfaTrustBadgeBar(),
                        ),
                      ),

                      // محتوى الشبكة أو التحميل الشبحي
                      if (state.isLoading)
                        SliverPadding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.s16,
                          ),
                          sliver: SliverGrid(
                            gridDelegate: _gridDelegate(context),
                            delegate: SliverChildBuilderDelegate(
                              (context, index) => const QatfaShimmerBox(),
                              childCount: 4,
                            ),
                          ),
                        )
                      else if (state.errorMessage != null &&
                          state.drops.isEmpty)
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 24),
                            child: QatfaErrorView(
                              message: state.errorMessage!,
                              category: state.errorCategory,
                              onRetry: _viewModel.loadInitialDrops,
                            ),
                          ),
                        )
                      else if (state.drops.isEmpty)
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 24),
                            child: QatfaEmptyView(
                              title: 'لا توجد قطفات مطابقة حالياً',
                              subtitle:
                                  'لا توجد قطفات مطابقة لبحثك في ${state.selectedCity} حالياً',
                              icon: Icons.search_off_rounded,
                              actionLabel: 'تحديث',
                              onAction: _viewModel.loadInitialDrops,
                            ),
                          ),
                        )
                      else ...[
                        if (state.errorMessage != null)
                          SliverToBoxAdapter(
                            child: QatfaInlineErrorBanner(
                              message: state.errorMessage!,
                              onRetry: _viewModel.loadInitialDrops,
                            ),
                          ),
                        SliverPadding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.s16,
                          ),
                          sliver: SliverGrid(
                            gridDelegate: _gridDelegate(context),
                            delegate: SliverChildBuilderDelegate((
                              context,
                              index,
                            ) {
                              final drop = state.drops[index];
                              final isFav = _favoriteIds.contains(drop.id);
                              return DropGridCard(
                                title: drop.title,
                                sellerName: drop.sellerName,
                                price: '${drop.price}',
                                oldPrice: drop.oldPrice != null
                                    ? '${drop.oldPrice}'
                                    : null,
                                imageUrl: drop.imageUrl,
                                phoneNumber: drop.sellerPhone,
                                isFresh: drop.isFresh,
                                marketName: drop.marketName,
                                city: drop.city,
                                rating: drop.rating,
                                reviewsCount: drop.reviewsCount,
                                unit: drop.unit,
                                isFavorite: isFav,
                                onFavoriteTap: () => setState(() {
                                  if (isFav) {
                                    _favoriteIds.remove(drop.id);
                                  } else {
                                    _favoriteIds.add(drop.id);
                                  }
                                }),
                                onTap: () => _navigateToDropDetail(drop),
                              );
                            }, childCount: state.drops.length),
                          ),
                        ),
                      ],

                      // مؤشر التحميل الإضافي في الأسفل (Pagination Loader)
                      if (state.isLoadingMore)
                        const SliverToBoxAdapter(
                          child: Padding(
                            padding: EdgeInsets.symmetric(vertical: 20),
                            child: Center(
                              child: CircularProgressIndicator(strokeWidth: 2),
                            ),
                          ),
                        ),

                      // مساحة سفلية تمنع تغطية آخر البطاقات بالشريط العائم
                      SliverToBoxAdapter(
                        child: SizedBox(
                          height: QatfaBottomNavBar.totalExtent(context) + 16,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  /// هندسة الشبكة الموحدة بين الهاتف واللوحي (أعمدة وأبعاد البطاقة)
  SliverGridDelegateWithFixedCrossAxisCount _gridDelegate(
    BuildContext context,
  ) {
    final isTablet = MediaQuery.sizeOf(context).width >= 600;
    return SliverGridDelegateWithFixedCrossAxisCount(
      crossAxisCount: isTablet ? 3 : 2,
      childAspectRatio: isTablet ? 0.62 : 0.60,
      crossAxisSpacing: isTablet ? AppSpacing.s16 : AppSpacing.s12,
      mainAxisSpacing: isTablet ? AppSpacing.s16 : AppSpacing.s12,
    );
  }
}
