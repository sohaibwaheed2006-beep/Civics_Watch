// The first page of hospital staff: who they are here and what is new. Calls
// for help are at the SOS Desk, one tap away on the small SOS line.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../models/app_notification.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../state/emergency_state.dart';
import '../../state/unread_notifications.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hero_card.dart';
import '../common/profile_screen.dart';
import '../common/recent_updates.dart';
import 'alert_parts.dart';

class HospitalHomeScreen extends StatefulWidget {
  const HospitalHomeScreen({super.key});

  @override
  State<HospitalHomeScreen> createState() => _HospitalHomeScreenState();
}

class _HospitalHomeScreenState extends State<HospitalHomeScreen> {
  late final UnreadNotifications _unread = context.read<UnreadNotifications>();

  /// Null until the first answer. The way to the SOS Desk does not wait for it.
  List<AppNotification>? _messages;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    // Something new came in, or something was read on another tab.
    _unread.addListener(_load);
    _load();
  }

  @override
  void dispose() {
    _unread.removeListener(_load);
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final messages = await context.read<Services>().notifications.list();
      if (mounted) setState(() => _messages = messages);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    // Null only for the moment between signing out and leaving this page.
    if (user == null) return const Scaffold();
    final messages = _messages;
    return Scaffold(
      appBar: AppBar(title: const BrandTitle()),
      body: RefreshIndicator(
        onRefresh: () => Future.wait([_load(), context.read<EmergencyState>().refresh()]),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
          children: [
            HeroCard(
              photo: 'assets/photos/hero/citizen-hero.webp',
              colors: const (Color(0xFF115E59), AppColors.forest),
              accent: const Color(0xFF99F6E4),
              chip: 'Hospital portal · ${user.hospitalName ?? 'Your hospital'}',
              title: 'Welcome, ${user.fullName}!',
              message:
                  'Your messages and your account are here. People near your hospital '
                  'who need help reach you at the SOS Desk.',
              actions: [
                FilledButton.icon(
                  style: HeroCard.filled(AppColors.forest),
                  onPressed: () => context.go(user.alertsPath),
                  icon: const Icon(Icons.notifications_none, size: 18),
                  label: const Text('Notifications'),
                ),
                OutlinedButton.icon(
                  style: HeroCard.outlined(),
                  onPressed: () => context.go('/hospital/profile'),
                  icon: const Icon(Icons.person_outline, size: 18),
                  label: const Text('My profile'),
                ),
              ],
            ),
            const SizedBox(height: 12),
            const SosLine(),
            const SizedBox(height: 14),
            ProfileHeaderCard(user: user),
            SectionHeader('Recent updates', action: 'See all', onAction: () => context.go(user.alertsPath)),
            RecentUpdates(
              // Emergencies have their own section.
              items: [...?messages?.where((n) => !n.isRead && !n.isEmergency).take(3)],
              empty: messages != null
                  ? 'No news from the city right now. Messages about calls for help are in your notifications.'
                  : _failed
                  ? 'Your messages did not load. Pull down to try again.'
                  : 'Loading your messages…',
              onOpen: (_) => context.go(user.alertsPath),
            ),
            const SizedBox(height: 16),
            const InfoBanner(
              kind: BannerKind.info,
              icon: Icons.volume_up_outlined,
              title: 'During your shift',
              message: 'Keep the app open. When somebody near you needs help, it rings on every page.',
            ),
          ],
        ),
      ),
    );
  }
}
