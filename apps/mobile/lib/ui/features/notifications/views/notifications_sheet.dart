import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/feedback/qatfa_shimmer_box.dart';
import '../../../../domain/models/notification_models.dart';
import '../view_models/notifications_view_model.dart';

/// نافذة الإشعارات المنبثقة داخل التطبيق (Notifications Sheet)
class NotificationsSheet extends StatefulWidget {
  final NotificationsViewModel? viewModel;

  const NotificationsSheet({super.key, this.viewModel});

  static Future<void> show(
    BuildContext context, {
    NotificationsViewModel? viewModel,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => NotificationsSheet(viewModel: viewModel),
    );
  }

  @override
  State<NotificationsSheet> createState() => _NotificationsSheetState();
}

class _NotificationsSheetState extends State<NotificationsSheet> {
  late final NotificationsViewModel _viewModel;

  @override
  void initState() {
    super.initState();
    _viewModel = widget.viewModel ?? NotificationsViewModel();
    _viewModel.loadNotifications();
  }

  @override
  void dispose() {
    if (widget.viewModel == null) {
      _viewModel.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;

    return Directionality(
      textDirection: TextDirection.rtl,
      child: Container(
        height: MediaQuery.of(context).size.height * 0.75,
        margin: const EdgeInsets.only(top: 60),
        decoration: BoxDecoration(
          color: colors.surface,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        ),
        child: Column(
          children: [
            // مقبض النافذة
            const SizedBox(height: AppSpacing.s12),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: colors.border,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: AppSpacing.s12),

            // ترويسة الإشعارات
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s20),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    children: [
                      Text(
                        'الإشعارات 🔔',
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 18,
                          fontWeight: FontWeight.bold,
                          color: colors.textPrimary,
                        ),
                      ),
                      ListenableBuilder(
                        listenable: _viewModel,
                        builder: (context, _) {
                          if (_viewModel.unreadCount == 0) {
                            return const SizedBox.shrink();
                          }
                          return Container(
                            margin: const EdgeInsets.only(right: AppSpacing.s8),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: colors.statusSoldOut,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              '${_viewModel.unreadCount}',
                              style: const TextStyle(
                                fontFamily: AppTypography.fontFamily,
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            ),
                          );
                        },
                      ),
                    ],
                  ),
                  Row(
                    children: [
                      TextButton(
                        onPressed: () => _viewModel.markAllAsRead(),
                        child: Text(
                          'تعليم الكل كمقروء',
                          style: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontSize: 12,
                            color: colors.primary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close_rounded),
                        onPressed: () => Navigator.of(context).pop(),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Divider(color: colors.border.withAlpha(80)),

            // قائمة الإشعارات
            Expanded(
              child: ListenableBuilder(
                listenable: _viewModel,
                builder: (context, _) {
                  if (_viewModel.isLoading &&
                      _viewModel.notifications.isEmpty) {
                    return _buildLoading(colors);
                  }

                  if (_viewModel.notifications.isEmpty) {
                    return _buildEmpty(colors);
                  }

                  return ListView.separated(
                    padding: const EdgeInsets.all(AppSpacing.s16),
                    itemCount: _viewModel.notifications.length,
                    separatorBuilder: (context, index) =>
                        const SizedBox(height: AppSpacing.s10),
                    itemBuilder: (context, index) {
                      final item = _viewModel.notifications[index];
                      return _buildNotificationCard(item, colors);
                    },
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildNotificationCard(AppNotificationItem item, QatfaColors colors) {
    IconData getIcon() {
      switch (item.type) {
        case 'NEW_BOOKING_REQUEST':
          return Icons.bookmark_add_rounded;
        case 'REQUEST_SEEN':
          return Icons.visibility_rounded;
        case 'NEW_FOLLOWER':
          return Icons.person_add_rounded;
        case 'NEW_REVIEW':
          return Icons.star_rounded;
        case 'SELLER_OFFER':
          return Icons.local_offer_rounded;
        default:
          return Icons.notifications_rounded;
      }
    }

    Color getIconColor() {
      switch (item.type) {
        case 'NEW_BOOKING_REQUEST':
          return colors.primary;
        case 'REQUEST_SEEN':
          return Colors.teal;
        case 'NEW_FOLLOWER':
          return Colors.blueAccent;
        case 'NEW_REVIEW':
          return Colors.amber;
        default:
          return colors.secondary;
      }
    }

    return InkWell(
      onTap: () => _viewModel.markAsRead(item.id),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.s12),
        decoration: BoxDecoration(
          color: item.isRead
              ? colors.surface
              : colors.primaryContainer.withAlpha(70),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: item.isRead
                ? colors.border.withAlpha(80)
                : colors.primary.withAlpha(120),
          ),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: getIconColor().withAlpha(30),
                shape: BoxShape.circle,
              ),
              child: Icon(getIcon(), color: getIconColor(), size: 20),
            ),
            const SizedBox(width: AppSpacing.s12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Flexible(
                        child: Text(
                          item.title,
                          style: TextStyle(
                            fontFamily: AppTypography.fontFamily,
                            fontSize: 14,
                            color: colors.textPrimary,
                            fontWeight: item.isRead
                                ? FontWeight.normal
                                : FontWeight.bold,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      Text(
                        '${item.createdAt.hour}:${item.createdAt.minute.toString().padLeft(2, '0')}',
                        style: TextStyle(
                          fontFamily: AppTypography.fontFamily,
                          fontSize: 11,
                          color: colors.textMuted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.s4),
                  Text(
                    item.body,
                    style: TextStyle(
                      fontFamily: AppTypography.fontFamily,
                      fontSize: 12,
                      color: colors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
            if (!item.isRead) ...[
              const SizedBox(width: AppSpacing.s8),
              Container(
                width: 8,
                height: 8,
                decoration: BoxDecoration(
                  color: colors.primary,
                  shape: BoxShape.circle,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildEmpty(QatfaColors colors) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            Icons.notifications_off_outlined,
            size: 56,
            color: colors.textMuted,
          ),
          const SizedBox(height: AppSpacing.s12),
          Text(
            'لا توجد إشعارات جديدة حالياً',
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 16,
              fontWeight: FontWeight.bold,
              color: colors.textSecondary,
            ),
          ),
          const SizedBox(height: AppSpacing.s4),
          Text(
            'ستظهر هنا إشعارات الحجز والتحديثات المباشرة',
            style: TextStyle(
              fontFamily: AppTypography.fontFamily,
              fontSize: 11,
              color: colors.textMuted,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLoading(QatfaColors colors) {
    return Padding(
      padding: const EdgeInsets.all(AppSpacing.s16),
      child: Column(
        children: List.generate(
          4,
          (_) => Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.s10),
            child: QatfaShimmerBox(
              width: double.infinity,
              height: 72,
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ),
      ),
    );
  }
}
