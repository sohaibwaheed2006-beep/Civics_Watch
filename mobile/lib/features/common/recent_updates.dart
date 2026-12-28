import 'package:material_ui/material_ui.dart';

import '../../core/formatters.dart';
import '../../models/app_notification.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';

/// The newest unread messages on a home screen.
class RecentUpdates extends StatelessWidget {
  const RecentUpdates({super.key, required this.items, required this.empty, required this.onOpen});
  final List<AppNotification> items;

  /// Shown while there is nothing new.
  final String empty;
  final ValueChanged<AppNotification> onOpen;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: items.isEmpty
          ? Padding(
              padding: const EdgeInsets.all(20),
              child: Text(
                empty,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(color: muted),
              ),
            )
          : Column(
              children: [
                for (final (i, n) in items.indexed) ...[
                  if (i > 0) const Divider(),
                  ListTile(
                    leading: const IconTile(Icons.notifications_active_outlined, color: AppColors.teal, size: 38),
                    title: Text(n.title),
                    subtitle: Text(n.message, maxLines: 2, overflow: TextOverflow.ellipsis),
                    trailing: Text(
                      formatRelative(n.createdAt),
                      style: theme.textTheme.labelSmall?.copyWith(color: muted),
                    ),
                    onTap: () => onOpen(n),
                  ),
                ],
              ],
            ),
    );
  }
}
