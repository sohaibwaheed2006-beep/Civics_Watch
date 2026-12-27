// Parts that the emergency page and the announcements page share: running a
// change, why something is locked, and how far the emails are.

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/email_progress.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../state/emergency_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';

/// Runs one change to an alert or an announcement, says how it went, and loads
/// the lists again.
mixin SentChange<T extends StatefulWidget> on State<T> {
  bool busy = false;

  Future<void> change(Future<void> Function(Services services) action, String done) async {
    final state = context.read<EmergencyState>();
    // Outlives the card, which goes away when its alert is sent or dropped.
    final page = Navigator.of(context).context;
    setState(() => busy = true);
    try {
      await action(context.read<Services>());
      if (page.mounted) showSnack(page, done);
    } catch (e) {
      if (page.mounted) showError(page, e);
    }
    await state.changed();
    if (mounted) setState(() => busy = false);
  }
}

/// Why changes are closed to this administrator: the account is [demo], or it
/// still has the [examplePassword].
class AdminLocked extends StatelessWidget {
  const AdminLocked({super.key, required this.demo, required this.examplePassword});
  final String demo;
  final String examplePassword;

  @override
  Widget build(BuildContext context) => context.watch<AuthController>().user?.isDemo ?? false
      ? InfoBanner(
          kind: BannerKind.warning,
          icon: Icons.shield_outlined,
          title: 'You are the demo administrator',
          message: demo,
        )
      : InfoBanner(
          kind: BannerKind.warning,
          icon: Icons.key_outlined,
          title: 'Choose your own password first',
          message:
              'You still have the example password, which anybody can look up. You can change it under More, Settings. '
              '$examplePassword',
        );
}

/// How far the emails are, and a way to go on when they stopped.
class EmailProgressView extends StatelessWidget {
  const EmailProgressView(this.emails, {super.key, this.canGoOn = true, required this.onResume});
  final EmailProgress emails;

  /// False when no more emails should go.
  final bool canGoOn;

  /// Null disables the button.
  final VoidCallback? onResume;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final next = emails.nextAt;
    final state = switch (emails.status) {
      'done' => 'Finished',
      'stopped' => 'Stopped',
      _ when next != null && next.isAfter(DateTime.now()) => 'Goes on at ${formatClock(next)}',
      _ => 'Sending…',
    };
    final share = emails.total > 0 ? (emails.sent + emails.failed) / emails.total : 1.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 7,
      children: [
        Text(
          '${emails.sent} of ${emails.total} emails sent'
          '${emails.failed > 0 ? ', ${emails.failed} not possible' : ''}. $state.',
          style: theme.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600),
        ),
        LinearProgressIndicator(
          value: share.clamp(0, 1).toDouble(),
          minHeight: 6,
          borderRadius: BorderRadius.circular(3),
          semanticsLabel: 'Emails sent',
        ),
        if (emails.problem != null)
          Text(
            emails.problem!,
            style: theme.textTheme.bodySmall?.copyWith(color: Tone.of(context, AppColors.amber).text),
          ),
        if (canGoOn && emails.isStuck) OutlinedButton(onPressed: onResume, child: const Text('Send the rest now')),
      ],
    );
  }
}
