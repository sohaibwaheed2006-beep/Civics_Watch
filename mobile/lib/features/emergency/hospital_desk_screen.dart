import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/settings.dart';
import '../../state/auth_controller.dart';
import '../../state/phone_alerts.dart';
import '../../ui/call_sound.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/squash_switch.dart';
import '../common/phone_alerts_card.dart';
import 'alert_parts.dart';
import 'sos_board.dart';
import 'sos_details.dart';
import 'worker_emergency_screen.dart';

/// Where hospital staff answer calls for help.
class HospitalDeskScreen extends StatelessWidget {
  const HospitalDeskScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final hospital = context.watch<AuthController>().user?.hospitalName ?? 'Your hospital';
    final settings = context.watch<AppSettings>();
    final theme = Theme.of(context);
    return EmergencyPage(
      title: 'SOS Desk',
      children: [
        Text.rich(
          TextSpan(
            children: [
              TextSpan(
                text: '$hospital. ',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              const TextSpan(
                text: 'Calls for help from people near you come here by themselves, the most urgent first.',
              ),
            ],
          ),
          style: theme.textTheme.bodyMedium?.copyWith(height: 1.4),
        ),
        const RunningAlerts(compact: true),
        const SosBoard(viewer: SosViewer.hospital),
        if (context.select((PhoneAlerts a) => a.isMissing)) const PhoneAlertsCard(),
        SectionCard(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          child: SwitchRow(
            title: 'Sound for new calls',
            // Android stops an app that was closed.
            subtitle: 'It rings while the app is open. Keep it open during your shift.',
            value: settings.sosSound,
            onChanged: (on) {
              settings.setSosSound(on);
              // So the volume can be checked.
              if (on) playCallSound();
            },
          ),
        ),
        const AlertHistory(),
        const SafetyAdvice(),
      ],
    );
  }
}
