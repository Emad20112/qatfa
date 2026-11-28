import 'package:flutter/material.dart';

import '../../../../core/constants/qatfa_constants.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/widgets/cards/drop_grid_card.dart';
import '../../../../core/widgets/chips/qatfa_choice_chip.dart';
import '../../../../core/widgets/feedback/qatfa_shimmer_box.dart';
import '../../../../core/widgets/feedback/qatfa_trust_badge_bar.dart';
import '../../../../core/widgets/inputs/qatfa_search_field.dart';
import '../../../../core/widgets/navigation/qatfa_app_bar_header.dart';
import '../../../../core/widgets/navigation/qatfa_bottom_nav_bar.dart';
import '../../../../core/widgets/navigation/qatfa_section_header.dart';
import '../../../../data/models/qatfa_models.dart';
import '../../../../data/repositories/qatfa_repositories_impl.dart';
import '../../drop_detail/views/drop_detail_screen.dart';
import '../../search/views/smart_budget_search_modal.dart';
import '../view_models/drops_feed_view_model.dart';
import '../widgets/hero_drop_banner.dart';

/// الشاشة الرئيسية وموجز قطفات اليوم المتجددة (HomeScreen / DropsFeedView)
/// تعتمد على نمط MVVM النظيف حيث تفصل العمليات المتغيرة في DropsFeedViewModel
class HomeScreen extends StatefulWidget {
  final ValueChanged<DropItem>? onDropSelected;
  final VoidCallback? onOpenMarkets;
  final DropsFeedViewModel? viewModel;

  const HomeScreen({
    super.key,
    this.onDropSelected,
    this.onOpenMarkets,
    this.viewModel,
  });

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late final DropsFeedViewModel _viewModel;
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
  }

  @override
  void dispose() {
    _searchController.dispose();
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    if (widget.viewModel == null) {
      _viewModel.dispose();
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
              // الترويسة التراثية العلوية (شعار كبير في المنتصف)
              QatfaAppBarHeader(
                locationText: state.selectedCity,
                notificationCount: 3,
                logoHeight: 66,
                onLocationTap: _openCitySelector,
                onNotificationTap: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('وصلت للتو قطفة أرحبي جديدة في سوق الملح!'),
                      duration: Duration(seconds: 2),
                    ),
                  );
                },
              ),

              // المحتوى القابل للتمرير والسحب للتحديث
              Expanded(
                child: RefreshIndicator(
                  onRefresh: _viewModel.loadInitialDrops,
                  color: colors.primary,
                  child: CustomScrollView(
                    controller: _scrollController,
                    physics: const AlwaysScrollableScrollPhysics(),
                    slivers: [
                      // شريط البحث المدمج والفلترة بالميزانية
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.s16,
                            AppSpacing.s12,
                            AppSpacing.s16,
                            AppSpacing.s10,
                          ),
                          child: QatfaSearchField(
                            controller: _searchController,
                            hintText: 'ابحث عن نوع القات أو اسم المقاوتي...',
                            onChanged: _viewModel.updateSearchQuery,
                            onFilterTap: _openSmartBudgetSearch,
                          ),
                        ),
                      ),

                      // شريط رقاقات أنواع القات القابل للتمرير الأفقي
                      SliverToBoxAdapter(
                        child: SizedBox(
                          height: 44,
                          child: ListView.separated(
                            scrollDirection: Axis.horizontal,
                            padding: AppSpacing.ph16,
                            itemCount:
                                QatfaClassificationConstants.qatTypes.length,
                            separatorBuilder: (context, index) =>
                                const SizedBox(width: AppSpacing.s8),
                            itemBuilder: (context, index) {
                              final type =
                                  QatfaClassificationConstants.qatTypes[index];
                              final isSelected = type == state.selectedQatType;
                              return Center(
                                child: QatfaChoiceChip(
                                  label: type,
                                  isSelected: isSelected,
                                  onSelected: (_) =>
                                      _viewModel.updateQatType(type),
                                ),
                              );
                            },
                          ),
                        ),
                      ),

                      // عنوان القسم الرئيسي مع الرابط النصي (قبل البانر طبقاً للصورة)
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.s16,
                            AppSpacing.s14,
                            AppSpacing.s16,
                            AppSpacing.s10,
                          ),
                          child: QatfaSectionHeader(
                            title: 'قطفات اليوم المتجددة',
                            subtitle:
                                '${state.drops.length} عرض متوفر الآن في ${state.selectedCity}',
                            icon: Icons.spa_rounded,
                            onActionTap: () => _viewModel.updateQatType(
                              QatfaClassificationConstants.allFilter,
                            ),
                          ),
                        ),
                      ),

                      // بانر العرض المميز البطل (Hero Drop Banner)
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.s16,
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

                      // شريط ركائز الثقة
                      const SliverToBoxAdapter(
                        child: Padding(
                          padding: EdgeInsets.fromLTRB(
                            AppSpacing.s16,
                            AppSpacing.s12,
                            AppSpacing.s16,
                            0,
                          ),
                          child: QatfaTrustBadgeBar(),
                        ),
                      ),

                      // عنوان قسم البطاقات
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.s16,
                            AppSpacing.s16,
                            AppSpacing.s16,
                            AppSpacing.s10,
                          ),
                          child: QatfaSectionHeader(
                            title: 'أحدث القطفات القريبة منك',
                            subtitle:
                                'مختارة بعناية من مفرشي ${state.selectedCity}',
                            icon: Icons.eco_rounded,
                            onActionTap: () => _viewModel.updateQatType(
                              QatfaClassificationConstants.allFilter,
                            ),
                          ),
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
                      else if (state.drops.isEmpty)
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              vertical: 40,
                              horizontal: 20,
                            ),
                            child: Center(
                              child: Column(
                                children: [
                                  Icon(
                                    Icons.search_off_rounded,
                                    size: 52,
                                    color: colors.textMuted,
                                  ),
                                  const SizedBox(height: AppSpacing.s12),
                                  Text(
                                    'لا توجد قطفات مطابقة لبحثك في ${state.selectedCity} حالياً',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      fontSize: 14,
                                      color: colors.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        )
                      else
                        SliverPadding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.s16,
                          ),
                          sliver: SliverGrid(
                            gridDelegate: _gridDelegate(context),
                            delegate: SliverChildBuilderDelegate(
                              (context, index) {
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
                              },
                              childCount: state.drops.length,
                            ),
                          ),
                        ),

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
