import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/utils/whatsapp_helper.dart';
import '../../../../core/widgets/buttons/qatfa_primary_button.dart';
import '../../../../core/widgets/cards/stat_counter_card.dart';
import '../../../../core/widgets/chips/qatfa_status_badge.dart';
import '../../../../domain/models/booking_request_models.dart';
import '../view_models/seller_interactions_view_model.dart';

/// شاشة مركز تفاعلات البائع والمقاوتي (Seller Interactions Center)
/// تعرض طلبات الحجز الواردة، المشاهدات، التقييمات، البلاغات، والمتابعين.
class SellerInteractionsScreen extends StatefulWidget {
  final SellerInteractionsViewModel? viewModel;

  const SellerInteractionsScreen({super.key, this.viewModel});

  @override
  State<SellerInteractionsScreen> createState() =>
      _SellerInteractionsScreenState();
}

class _SellerInteractionsScreenState extends State<SellerInteractionsScreen>
    with AutomaticKeepAliveClientMixin, SingleTickerProviderStateMixin {
  late final SellerInteractionsViewModel _viewModel;
  late final TabController _tabController;

  @override
  bool get wantKeepAlive => true;

  @override
  void initState() {
    super.initState();
    _viewModel = widget.viewModel ?? SellerInteractionsViewModel();
    _tabController = TabController(length: 5, vsync: this);
    _tabController.addListener(() {
      if (!_tabController.indexIsChanging) {
        _viewModel.setTab(_tabController.index);
      }
    });
    _viewModel.loadInteractions();
  }

  @override
  void dispose() {
    _tabController.dispose();
    if (widget.viewModel == null) {
      _viewModel.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final colors = context.colors;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
        appBar: AppBar(
          title: Text(
            'مركز تفاعلات المفرش 🌿',
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: colors.textPrimary,
            ),
          ),
          backgroundColor: colors.surface,
          elevation: 0,
          actions: [
            IconButton(
              icon: Icon(Icons.refresh_rounded, color: colors.primary),
              onPressed: () => _viewModel.loadInteractions(),
            ),
          ],
        ),
        body: ListenableBuilder(
          listenable: _viewModel,
          builder: (context, _) {
            if (_viewModel.isLoading && _viewModel.inboxRequests.isEmpty) {
              return Center(
                child: CircularProgressIndicator(color: colors.primary),
              );
            }

            if (_viewModel.errorMessage != null &&
                _viewModel.inboxRequests.isEmpty) {
              return Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.s24),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        Icons.error_outline_rounded,
                        size: 48,
                        color: colors.statusSoldOut,
                      ),
                      const SizedBox(height: AppSpacing.s12),
                      Text(
                        _viewModel.errorMessage!,
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 14,
                          color: colors.textPrimary,
                        ),
                        textAlign: TextAlign.center,
                      ),
                      const SizedBox(height: AppSpacing.s16),
                      QatfaPrimaryButton(
                        label: 'إعادة المحاولة',
                        onPressed: () => _viewModel.loadInteractions(),
                      ),
                    ],
                  ),
                ),
              );
            }

            return RefreshIndicator(
              color: colors.primary,
              backgroundColor: colors.surface,
              onRefresh: () => _viewModel.loadInteractions(),
              child: NestedScrollView(
                headerSliverBuilder: (context, innerBoxIsScrolled) {
                  return [
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.all(AppSpacing.s16),
                        child: _buildKPIHeader(colors),
                      ),
                    ),
                    SliverPersistentHeader(
                      pinned: true,
                      delegate: _TabBarHeaderDelegate(
                        tabBar: TabBar(
                          controller: _tabController,
                          isScrollable: true,
                          labelColor: colors.primary,
                          unselectedLabelColor: colors.textSecondary,
                          indicatorColor: colors.primary,
                          indicatorWeight: 3,
                          labelStyle: const TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontWeight: FontWeight.bold,
                            fontSize: 13,
                          ),
                          unselectedLabelStyle: const TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontWeight: FontWeight.normal,
                            fontSize: 13,
                          ),
                          tabs: [
                            Tab(
                              text:
                                  'الطلبات (${_viewModel.inboxRequests.length})',
                            ),
                            Tab(text: 'المشاهدات (${_viewModel.views.length})'),
                            Tab(
                              text: 'التقييمات (${_viewModel.reviews.length})',
                            ),
                            Tab(
                              text:
                                  'المتابعون (${_viewModel.followers.length})',
                            ),
                            Tab(
                              text: 'البلاغات (${_viewModel.reports.length})',
                            ),
                          ],
                        ),
                        backgroundColor: colors.surface,
                      ),
                    ),
                  ];
                },
                body: TabBarView(
                  controller: _tabController,
                  children: [
                    _buildRequestsTab(colors),
                    _buildViewsTab(colors),
                    _buildReviewsTab(colors),
                    _buildFollowersTab(colors),
                    _buildReportsTab(colors),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildKPIHeader(QatfaColors colors) {
    final s = _viewModel.summary;

    return Column(
      children: [
        StatCounterCard(
          items: [
            StatItem(
              label: 'طلبات جديدة',
              value: '${s.requestsNew}',
              icon: Icons.bookmark_added_rounded,
              iconColor: colors.primary,
            ),
            StatItem(
              label: 'مشاهدات أسبوعية',
              value: '${s.productViews7d}',
              icon: Icons.remove_red_eye_rounded,
              iconColor: Colors.blueAccent,
            ),
            StatItem(
              label: 'متابعون',
              value: '${s.followers}',
              icon: Icons.people_rounded,
              iconColor: Colors.teal,
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.s10),
        StatCounterCard(
          items: [
            StatItem(
              label: 'المفضلة',
              value: '${s.favorites}',
              icon: Icons.favorite_rounded,
              iconColor: Colors.redAccent,
            ),
            StatItem(
              label: 'التقييم العام',
              value: s.avgRating.toStringAsFixed(1),
              icon: Icons.star_rounded,
              iconColor: Colors.amber,
            ),
            StatItem(
              label: 'بلاغات مفتوحة',
              value: '${s.reportsOpen}',
              icon: Icons.report_problem_rounded,
              iconColor: colors.statusSoldOut,
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildRequestsTab(QatfaColors colors) {
    final list = _viewModel.inboxRequests;
    if (list.isEmpty) {
      return _buildEmptyTab(
        'لا توجد طلبات حجز واردة حالياً 🌿',
        Icons.inbox_rounded,
        colors,
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppSpacing.s16),
      itemCount: list.length,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.s12),
      itemBuilder: (context, index) {
        final req = list[index];
        final isSent = req.status == BookingRequestStatus.sent;

        return Container(
          padding: const EdgeInsets.all(AppSpacing.s14),
          decoration: BoxDecoration(
            color: colors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: isSent
                  ? colors.primary.withAlpha(120)
                  : colors.border.withAlpha(80),
              width: isSent ? 1.5 : 1,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      req.productTitle,
                      style: TextStyle(
                        fontFamily: AppTypography.fontFamily,
                        fontSize: 15,
                        fontWeight: FontWeight.bold,
                        color: colors.textPrimary,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  QatfaStatusBadge(
                    label: req.status.label,
                    statusType: _mapStatusToBadge(req.status),
                  ),
                ],
              ),
              const SizedBox(height: AppSpacing.s6),
              Row(
                children: [
                  Text(
                    'كود الحجز: ',
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontSize: 12,
                      color: colors.textSecondary,
                    ),
                  ),
                  SelectableText(
                    req.referenceCode,
                    style: TextStyle(
                      fontFamily: 'monospace',
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: colors.primary,
                    ),
                  ),
                  const Spacer(),
                  Text(
                    '${req.agreedPrice.toInt()} ريال / ${req.priceUnit}',
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: colors.textPrimary,
                    ),
                  ),
                ],
              ),
              if (req.note != null && req.note!.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.s8),
                Container(
                  padding: const EdgeInsets.all(AppSpacing.s8),
                  decoration: BoxDecoration(
                    color: colors.surfaceElevated,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        Icons.notes_rounded,
                        size: 16,
                        color: colors.textSecondary,
                      ),
                      const SizedBox(width: AppSpacing.s6),
                      Expanded(
                        child: Text(
                          req.note!,
                          style: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontSize: 12,
                            color: colors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: AppSpacing.s10),
              Row(
                children: [
                  Text(
                    'المشتري: ${req.buyerName ?? "مشتري معتمد"}',
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontSize: 12,
                      color: colors.textSecondary,
                    ),
                  ),
                  const Spacer(),
                  if (req.buyerPhone != null && req.buyerPhone!.isNotEmpty)
                    IconButton(
                      icon: const Icon(
                        Icons.chat_bubble_outline_rounded,
                        color: Color(0xFF25D366),
                        size: 22,
                      ),
                      tooltip: 'مراسلة عبر واتساب',
                      onPressed: () {
                        WhatsAppBookingHelper.launchWhatsApp(
                          phoneNumber: req.buyerPhone!,
                          message:
                              'السلام عليكم يا غالي بخصوص طلبك للقطفة «${req.productTitle}» بكود: ${req.referenceCode}',
                        );
                      },
                    ),
                  if (isSent) ...[
                    const SizedBox(width: AppSpacing.s4),
                    ElevatedButton.icon(
                      icon: const Icon(Icons.visibility_rounded, size: 16),
                      label: const Text('تعليم كـ شوهد'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: colors.primary,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        textStyle: const TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(8),
                        ),
                      ),
                      onPressed: () => _viewModel.markSeen(req.id),
                    ),
                  ],
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildViewsTab(QatfaColors colors) {
    final list = _viewModel.views;
    if (list.isEmpty) {
      return _buildEmptyTab(
        'لا توجد إحصائيات مشاهدات حالياً',
        Icons.visibility_off_rounded,
        colors,
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppSpacing.s16),
      itemCount: list.length,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.s8),
      itemBuilder: (context, index) {
        final item = list[index];
        return Container(
          padding: const EdgeInsets.all(AppSpacing.s12),
          decoration: BoxDecoration(
            color: colors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: colors.border.withAlpha(80)),
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: Colors.blueAccent.withAlpha(30),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Icon(
                  Icons.eco_rounded,
                  color: Colors.blueAccent,
                  size: 22,
                ),
              ),
              const SizedBox(width: AppSpacing.s12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.productTitle,
                      style: TextStyle(
                        fontFamily: AppTypography.fontFamily,
                        fontSize: 14,
                        fontWeight: FontWeight.bold,
                        color: colors.textPrimary,
                      ),
                    ),
                    if (item.qatType != null)
                      Text(
                        item.qatType!,
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 12,
                          color: colors.textSecondary,
                        ),
                      ),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: colors.surfaceElevated,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Row(
                  children: [
                    const Icon(
                      Icons.remove_red_eye_rounded,
                      size: 16,
                      color: Colors.blueAccent,
                    ),
                    const SizedBox(width: AppSpacing.s4),
                    Text(
                      '${item.viewsCount}',
                      style: TextStyle(
                        fontFamily: AppTypography.fontFamily,
                        fontSize: 13,
                        fontWeight: FontWeight.bold,
                        color: colors.textPrimary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildReviewsTab(QatfaColors colors) {
    final list = _viewModel.reviews;
    if (list.isEmpty) {
      return _buildEmptyTab(
        'لا توجد تقييمات مسجلة بعد',
        Icons.rate_review_outlined,
        colors,
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppSpacing.s16),
      itemCount: list.length,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.s10),
      itemBuilder: (context, index) {
        final item = list[index];
        return Container(
          padding: const EdgeInsets.all(AppSpacing.s12),
          decoration: BoxDecoration(
            color: colors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: colors.border.withAlpha(80)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    item.reviewerName,
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      color: colors.textPrimary,
                    ),
                  ),
                  Row(
                    children: List.generate(
                      5,
                      (i) => Icon(
                        i < item.rating
                            ? Icons.star_rounded
                            : Icons.star_border_rounded,
                        size: 16,
                        color: Colors.amber,
                      ),
                    ),
                  ),
                ],
              ),
              if (item.comment != null && item.comment!.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.s6),
                Text(
                  item.comment!,
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontSize: 12,
                    color: colors.textSecondary,
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }

  Widget _buildFollowersTab(QatfaColors colors) {
    final list = _viewModel.followers;
    if (list.isEmpty) {
      return _buildEmptyTab(
        'لا يوجد متابعون حالياً',
        Icons.person_outline_rounded,
        colors,
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppSpacing.s16),
      itemCount: list.length,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.s8),
      itemBuilder: (context, index) {
        final item = list[index];
        return Container(
          padding: const EdgeInsets.all(AppSpacing.s12),
          decoration: BoxDecoration(
            color: colors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: colors.border.withAlpha(80)),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 18,
                backgroundColor: colors.primaryContainer,
                child: Text(
                  item.followerName.isNotEmpty ? item.followerName[0] : 'م',
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontWeight: FontWeight.bold,
                    color: colors.primary,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.s12),
              Expanded(
                child: Text(
                  item.followerName,
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontSize: 14,
                    fontWeight: FontWeight.w600,
                    color: colors.textPrimary,
                  ),
                ),
              ),
              Text(
                '${item.createdAt.year}/${item.createdAt.month}/${item.createdAt.day}',
                style: TextStyle(
                  fontFamily: AppTypography.fontFamily,
                  fontSize: 11,
                  color: colors.textMuted,
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildReportsTab(QatfaColors colors) {
    final list = _viewModel.reports;
    if (list.isEmpty) {
      return _buildEmptyTab(
        'سجلك نظيف! لا توجد أي بلاغات واردة 🌿',
        Icons.verified_user_rounded,
        colors,
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(AppSpacing.s16),
      itemCount: list.length,
      separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.s10),
      itemBuilder: (context, index) {
        final item = list[index];
        return Container(
          padding: const EdgeInsets.all(AppSpacing.s12),
          decoration: BoxDecoration(
            color: colors.surface,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: colors.statusSoldOut.withAlpha(100)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'سبب البلاغ: ${item.reason}',
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      color: colors.statusSoldOut,
                    ),
                  ),
                  QatfaStatusBadge(
                    label: item.status,
                    statusType: QatfaStatusType.pending,
                  ),
                ],
              ),
              if (item.comment != null && item.comment!.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.s6),
                Text(
                  item.comment!,
                  style: TextStyle(
                    fontFamily: AppTypography.fontFamily,
                    fontSize: 12,
                    color: colors.textSecondary,
                  ),
                ),
              ],
            ],
          ),
        );
      },
    );
  }

  Widget _buildEmptyTab(String text, IconData icon, QatfaColors colors) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 54, color: colors.textMuted),
          const SizedBox(height: AppSpacing.s12),
          Text(
            text,
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 14,
              color: colors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }

  QatfaStatusType _mapStatusToBadge(BookingRequestStatus status) {
    switch (status) {
      case BookingRequestStatus.sent:
        return QatfaStatusType.pending;
      case BookingRequestStatus.seen:
        return QatfaStatusType.confirmed;
      case BookingRequestStatus.withdrawn:
      case BookingRequestStatus.expired:
        return QatfaStatusType.soldOut;
    }
  }
}

class _TabBarHeaderDelegate extends SliverPersistentHeaderDelegate {
  final TabBar tabBar;
  final Color backgroundColor;

  _TabBarHeaderDelegate({required this.tabBar, required this.backgroundColor});

  @override
  double get minExtent => tabBar.preferredSize.height;

  @override
  double get maxExtent => tabBar.preferredSize.height;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) {
    return Container(color: backgroundColor, child: tabBar);
  }

  @override
  bool shouldRebuild(_TabBarHeaderDelegate oldDelegate) {
    return tabBar != oldDelegate.tabBar ||
        backgroundColor != oldDelegate.backgroundColor;
  }
}
