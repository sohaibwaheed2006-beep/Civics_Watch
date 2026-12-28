// The frame around the main pages of each role: the tabs at the bottom and
// their numbers.

import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../models/user.dart';
import '../../state/emergency_state.dart';
import '../../state/unread_notifications.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/motion.dart';

/// What the number on a tab counts.
enum TabBadge { none, unread, emergency }

class ShellTab {
  const ShellTab(this.label, this.icon, this.selectedIcon, {this.badge = TabBadge.none, this.isSos = false});
  final String label;
  final IconData icon;
  final IconData selectedIcon;
  final TabBadge badge;

  /// Always red, to find it in a hurry.
  final bool isSos;
}

const _alerts = ShellTab('Alerts', Icons.notifications_none, Icons.notifications, badge: TabBadge.unread);
const _sos = ShellTab('SOS', Icons.sos_outlined, Icons.sos, badge: TabBadge.emergency, isSos: true);

const Map<Role, List<ShellTab>> kShellTabs = {
  Role.citizen: [
    ShellTab('Home', Icons.home_outlined, Icons.home),
    ShellTab('Reports', Icons.assignment_outlined, Icons.assignment),
    ShellTab('Map', Icons.map_outlined, Icons.map),
    _sos,
    _alerts,
    ShellTab('Profile', Icons.person_outline, Icons.person),
  ],
  Role.worker: [
    ShellTab('Home', Icons.home_outlined, Icons.home),
    ShellTab('Orders', Icons.handyman_outlined, Icons.handyman),
    ShellTab('Map', Icons.map_outlined, Icons.map),
    _sos,
    _alerts,
    ShellTab('Profile', Icons.person_outline, Icons.person),
  ],
  Role.admin: [
    ShellTab('Home', Icons.space_dashboard_outlined, Icons.space_dashboard),
    ShellTab('Reports', Icons.assignment_outlined, Icons.assignment),
    ShellTab('Map', Icons.map_outlined, Icons.map),
    _alerts,
    // Emergency Control is in here.
    ShellTab('More', Icons.menu, Icons.menu_open, badge: TabBadge.emergency),
  ],
};

/// Hospital staff answer calls for help and repair nothing.
const kHospitalTabs = [
  ShellTab('Home', Icons.home_outlined, Icons.home),
  ShellTab('SOS Desk', Icons.sos_outlined, Icons.sos, badge: TabBadge.emergency, isSos: true),
  _alerts,
  ShellTab('Profile', Icons.person_outline, Icons.person),
];

/// Bottom-navigation frame around a role's tabs.
class RoleShell extends StatelessWidget {
  const RoleShell({super.key, required this.shell, required this.tabs});

  final StatefulNavigationShell shell;
  final List<ShellTab> tabs;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: shell,
    bottomNavigationBar: ShellNavBar(
      tabs: tabs,
      selected: shell.currentIndex,
      unread: context.watch<UnreadNotifications>().count,
      emergency: context.select((EmergencyState e) => e.waiting),
      onSelect: (index) {
        context.read<UnreadNotifications>().refresh();
        // Tapping the current tab again returns to its first screen.
        shell.goBranch(index, initialLocation: index == shell.currentIndex);
      },
    ),
  );
}

/// Bottom bar whose pill glides between tabs.
class ShellNavBar extends StatelessWidget {
  const ShellNavBar({
    super.key,
    required this.tabs,
    required this.selected,
    required this.unread,
    this.emergency = 0,
    required this.onSelect,
  });

  final List<ShellTab> tabs;
  final int selected;
  final int unread;
  final int emergency;
  final ValueChanged<int> onSelect;

  static const _pillHeight = 32.0;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: scheme.surface,
        border: Border(top: BorderSide(color: scheme.outlineVariant)),
      ),
      child: SafeArea(
        top: false,
        child: Stack(
          children: [
            Positioned(
              left: 0,
              right: 0,
              top: 9,
              height: _pillHeight,
              child: GlidingSlot(
                count: tabs.length,
                index: selected,
                indicator: Center(
                  child: FractionallySizedBox(
                    widthFactor: 0.8,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        color: scheme.primary.withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(_pillHeight / 2),
                      ),
                      child: const SizedBox(height: _pillHeight, width: double.infinity),
                    ),
                  ),
                ),
              ),
            ),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final (i, tab) in tabs.indexed)
                  Expanded(
                    child: _NavItem(
                      tab: tab,
                      selected: i == selected,
                      badge: switch (tab.badge) {
                        TabBadge.none => 0,
                        TabBadge.unread => unread,
                        TabBadge.emergency => emergency,
                      },
                      onTap: () {
                        if (i != selected) HapticFeedback.selectionClick();
                        onSelect(i);
                      },
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  const _NavItem({required this.tab, required this.selected, required this.badge, required this.onTap});
  final ShellTab tab;
  final bool selected;
  final int badge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final icon = Icon(
      selected ? tab.selectedIcon : tab.icon,
      size: 24,
      color: tab.isSos
          ? scheme.error
          : selected
          ? scheme.primary
          : scheme.onSurfaceVariant,
    );
    return Semantics(
      button: true,
      selected: selected,
      label: badge > 0 ? '${tab.label}, $badge ${tab.badge == TabBadge.unread ? 'unread' : 'waiting'}' : tab.label,
      excludeSemantics: true,
      onTap: onTap,
      child: InkResponse(
        onTap: onTap,
        radius: 42,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(2, 9, 2, 10),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              SizedBox(
                height: ShellNavBar._pillHeight,
                child: Center(
                  child: badge > 0
                      ? Badge(
                          label: Text(badge > 99 ? '99+' : '$badge'),
                          // The letters fill their icon, so the number goes beside them.
                          offset: tab.isSos ? const Offset(12, -7) : null,
                          child: icon,
                        )
                      : icon,
                ),
              ),
              const SizedBox(height: 4),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  tab.label,
                  maxLines: 1,
                  style: theme.textTheme.labelMedium?.copyWith(
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                    color: selected ? scheme.onSurface : scheme.onSurfaceVariant,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Shown while the saved session is checked.
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) => const Scaffold(
    body: Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          BrandMark(size: 72),
          SizedBox(height: 28),
          SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 2.6)),
          SizedBox(height: 14),
          Text('Checking your session…'),
        ],
      ),
    ),
  );
}
