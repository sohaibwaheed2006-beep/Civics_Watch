import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../state/emergency_state.dart';
import '../../state/phone_alerts.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/skeleton.dart';
import '../common/phone_alerts_card.dart';
import 'alert_parts.dart';

/// What a field worker needs to know. Calls for help are not theirs to answer.
class WorkerEmergencyScreen extends StatelessWidget {
  const WorkerEmergencyScreen({super.key});

  @override
  Widget build(BuildContext context) => EmergencyPage(
    title: 'Emergency',
    children: [
      const Text('Your own safety comes before any repair.'),
      const EmergencyNumbers(),
      const RunningAlerts(),
      if (context.select((PhoneAlerts a) => a.isMissing)) const PhoneAlertsCard(),
      const AlertHistory(),
      const SafetyAdvice(),
    ],
  );
}

/// The alerts of this moment, while they load and when they do not.
class RunningAlerts extends StatelessWidget {
  const RunningAlerts({super.key, this.compact = false});
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final state = context.watch<EmergencyState>();
    final now = state.now;
    if (now != null) return ActiveAlerts(now.alerts, compact: compact);
    if (state.error == null) return const SkeletonPulse(child: ReportTileSkeleton());
    return InfoBanner(
      kind: BannerKind.error,
      message: 'The alerts did not load. Check your connection and try again.',
      actions: [
        FilledButton.tonalIcon(
          onPressed: state.refresh,
          icon: const Icon(Icons.refresh, size: 18),
          label: const Text('Try again'),
        ),
      ],
    );
  }
}
