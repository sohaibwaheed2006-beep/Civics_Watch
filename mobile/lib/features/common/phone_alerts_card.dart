import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../state/phone_alerts.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/squash_switch.dart';

/// The switch for pop-ups on this phone. Only for a phone that can show them.
class PhoneAlertsCard extends StatefulWidget {
  const PhoneAlertsCard({super.key});

  @override
  State<PhoneAlertsCard> createState() => _PhoneAlertsCardState();
}

class _PhoneAlertsCardState extends State<PhoneAlertsCard> {
  bool _busy = false;

  Future<void> _change(Future<void> Function() action) async {
    setState(() => _busy = true);
    try {
      await action();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final alerts = context.watch<PhoneAlerts>();
    final isOn = alerts.state == PopupState.on;
    if (alerts.state == PopupState.blocked) {
      return InfoBanner(
        kind: BannerKind.warning,
        icon: Icons.notifications_off_outlined,
        title: 'This phone hides our notifications',
        message: 'A disaster alert or an announcement then only reaches you by email, or when you open the app.',
        actions: [
          FilledButton.tonal(
            onPressed: _busy ? null : () => _change(alerts.turnOn),
            child: const Text('Allow notifications'),
          ),
        ],
      );
    }
    return SectionCard(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      child: SwitchRow(
        title: 'Pop-ups on this phone',
        subtitle: isOn
            ? 'For disaster alerts, SOS messages and announcements. While the app is closed, it looks for news about '
                  'every 15 minutes, and less often when the phone saves battery.'
            : 'Disaster alerts, SOS messages and announcements can pop up here, also while the app is closed.',
        value: isOn,
        onChanged: _busy ? null : (on) => _change(on ? alerts.turnOn : alerts.turnOff),
      ),
    );
  }
}
