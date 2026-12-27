// The menu behind the last tab: every administrator page without a tab of its
// own.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../state/auth_controller.dart';
import '../../state/emergency_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';

class AdminMoreScreen extends StatelessWidget {
  const AdminMoreScreen({super.key});

  static const _entries = [
    ('Emergency Control', 'Disaster alerts, SOS calls and hospitals', Icons.sos, AppColors.rose, 'emergency'),
    (
      'Announcements',
      'Tell people about an event or a closed road',
      Icons.campaign_outlined,
      AppColors.teal,
      'announcements',
    ),
    (
      'Dispatch & assignments',
      'Active work orders, workload and deadlines',
      Icons.local_shipping_outlined,
      AppColors.blue,
      'assignments',
    ),
    (
      'Departments',
      'Municipal departments and their response times',
      Icons.apartment_outlined,
      AppColors.indigo,
      'departments',
    ),
    ('Users', 'Citizens, workers, hospital staff and administrators', Icons.group_outlined, AppColors.teal, 'users'),
    (
      'Analytics',
      'Volumes, resolution times and on-time repairs',
      Icons.analytics_outlined,
      AppColors.purple,
      'analytics',
    ),
    ('Settings', 'Your account, map defaults and appearance', Icons.settings_outlined, AppColors.slate, 'settings'),
  ];

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    final waiting = context.select((EmergencyState e) => e.waiting);
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Administration')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        children: [
          if (user != null) ...[
            Card(
              child: ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                leading: UserAvatar(name: user.fullName, role: user.role, radius: 22),
                title: Text(user.fullName),
                subtitle: Text(user.email, maxLines: 1, overflow: TextOverflow.ellipsis),
                trailing: RoleBadge(user, dense: true),
              ),
            ),
            const SizedBox(height: 14),
          ],
          for (final (title, subtitle, icon, color, path) in _entries) ...[
            Card(
              clipBehavior: Clip.antiAlias,
              child: ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                leading: IconTile(icon, color: color),
                title: Text(title),
                subtitle: Text(subtitle, style: theme.textTheme.bodySmall),
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: 6,
                  children: [
                    if (path == 'emergency' && waiting > 0) Badge(label: Text('$waiting')),
                    const Icon(Icons.chevron_right),
                  ],
                ),
                onTap: () => context.go('/admin/more/$path'),
              ),
            ),
            const SizedBox(height: 10),
          ],
        ],
      ),
    );
  }
}
