import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/app_notification.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../state/unread_notifications.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../../ui/widgets/skeleton.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  static const _skeleton = SingleChildScrollView(
    physics: NeverScrollableScrollPhysics(),
    padding: EdgeInsets.fromLTRB(16, 4, 16, 16),
    child: Column(
      children: [
        SkeletonPulse(child: SkeletonBox(height: 46, radius: AppRadius.control)),
        SizedBox(height: 14),
        ReportTileSkeleton(),
        SizedBox(height: 8),
        ReportTileSkeleton(),
        SizedBox(height: 8),
        ReportTileSkeleton(),
        SizedBox(height: 8),
        ReportTileSkeleton(),
      ],
    ),
  );

  List<AppNotification>? _items;
  Object? _error;
  bool _unreadOnly = false;
  bool _markingAll = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (_error != null) setState(() => _error = null);
    try {
      final items = await context.read<Services>().notifications.list();
      if (!mounted) return;
      setState(() {
        _items = items;
        _error = null;
      });
      context.read<UnreadNotifications>().set(items.where((n) => !n.isRead).length);
    } catch (e) {
      if (!mounted) return;
      if (_items == null) {
        setState(() => _error = e);
      } else {
        showError(context, e);
      }
    }
  }

  Future<void> _markRead(AppNotification n) async {
    if (n.isRead) return;
    setState(() => _items = [for (final i in _items!) i.id == n.id ? i.copyWith(isRead: true) : i]);
    context.read<UnreadNotifications>().set(_items!.where((i) => !i.isRead).length);
    try {
      await context.read<Services>().notifications.markRead(n.id);
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  Future<void> _markAll() async {
    setState(() => _markingAll = true);
    try {
      await context.read<Services>().notifications.markAllRead();
      if (!mounted) return;
      setState(() => _items = [for (final i in _items!) i.copyWith(isRead: true)]);
      context.read<UnreadNotifications>().set(0);
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _markingAll = false);
    }
  }

  void _open(AppNotification n) {
    _markRead(n);
    final role = context.read<AuthController>().user?.role;
    if (n.reportId != null && role != null) context.push(role.reportPath(n.reportId!));
  }

  @override
  Widget build(BuildContext context) {
    final items = _items;
    final unread = items?.where((n) => !n.isRead).length ?? 0;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          if (unread > 0)
            TextButton.icon(
              onPressed: _markingAll ? null : _markAll,
              icon: const Icon(Icons.done_all, size: 18),
              label: const Text('Mark all read'),
            ),
          const SizedBox(width: 8),
        ],
      ),
      body: items == null && _error != null
          ? ErrorView(title: 'Could not load your notifications', error: _error!, onRetry: _load)
          : items == null
          ? _skeleton
          : SkeletonHandoff(skeleton: _skeleton, child: _buildList(items, unread)),
    );
  }

  Widget _buildList(List<AppNotification> items, int unread) {
    final visible = _unreadOnly ? items.where((n) => !n.isRead).toList() : items;
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          PillTabs<bool>(
            tabs: [
              PillTab(false, 'All', count: items.length),
              PillTab(true, 'Unread', count: unread),
            ],
            selected: (v) => v == _unreadOnly,
            onChanged: (v) => setState(() => _unreadOnly = v),
          ),
          const SizedBox(height: 14),
          if (visible.isEmpty)
            EmptyState(
              icon: Icons.notifications_none,
              title: _unreadOnly ? 'No unread notifications' : 'No notifications yet',
              message: 'Updates about reports and assignments will appear here.',
            )
          else
            for (final n in visible) ...[
              _NotificationTile(notification: n, onTap: () => _open(n)),
              const SizedBox(height: 8),
            ],
        ],
      ),
    );
  }
}

class _NotificationTile extends StatelessWidget {
  const _NotificationTile({required this.notification, required this.onTap});
  final AppNotification notification;
  final VoidCallback onTap;

  IconData get _icon => switch (notification.type) {
    'assignment' || 'reassignment' => Icons.assignment_ind_outlined,
    'resolved' => Icons.check_circle_outline,
    'rejected' => Icons.cancel_outlined,
    'reopened' => Icons.replay,
    'deadline_warning' || 'overdue' => Icons.alarm,
    'report_submitted' => Icons.add_task,
    _ => Icons.sync_alt,
  };

  Color get _color => switch (notification.type) {
    'resolved' => AppColors.emerald,
    'rejected' || 'overdue' => AppColors.rose,
    'deadline_warning' => AppColors.amber,
    'reopened' => AppColors.purple,
    _ => AppColors.teal,
  };

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final unread = !notification.isRead;
    return Card(
      color: unread ? Color.alphaBlend(scheme.primary.withValues(alpha: 0.06), scheme.surface) : null,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              IconTile(_icon, color: _color, size: 38),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            notification.title,
                            style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: unread ? FontWeight.w800 : FontWeight.w600,
                            ),
                          ),
                        ),
                        if (unread) ...[
                          const SizedBox(width: 8),
                          Semantics(
                            label: 'Unread',
                            child: Container(
                              width: 9,
                              height: 9,
                              decoration: BoxDecoration(color: scheme.primary, shape: BoxShape.circle),
                            ),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 3),
                    Text(notification.message, style: theme.textTheme.bodySmall?.copyWith(height: 1.4)),
                    const SizedBox(height: 7),
                    Row(
                      children: [
                        Text(
                          formatRelative(notification.createdAt),
                          style: theme.textTheme.labelSmall?.copyWith(color: scheme.onSurfaceVariant),
                        ),
                        if (notification.reportId != null)
                          Expanded(
                            child: Text(
                              'View report #${notification.reportId}',
                              textAlign: TextAlign.end,
                              style: theme.textTheme.labelMedium?.copyWith(
                                color: scheme.primary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
