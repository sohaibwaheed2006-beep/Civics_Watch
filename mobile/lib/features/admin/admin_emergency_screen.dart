import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/emergency.dart';
import '../../models/user.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../state/emergency_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import '../../ui/widgets/motion.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../../ui/widgets/skeleton.dart';
import '../../ui/widgets/squash_switch.dart';
import '../common/note_sheet.dart';
import '../emergency/alert_parts.dart';
import '../emergency/sos_board.dart';
import '../emergency/sos_details.dart';
import 'admin_alerts.dart';
import 'admin_hospitals.dart';

enum _Tab { alerts, sos, hospitals }

/// The system runs by itself. An administrator steps in only when something is
/// wrong.
class AdminEmergencyScreen extends StatefulWidget {
  const AdminEmergencyScreen({super.key});

  @override
  State<AdminEmergencyScreen> createState() => _AdminEmergencyScreenState();
}

class _AdminEmergencyScreenState extends State<AdminEmergencyScreen> {
  static const _every = Duration(seconds: 30);

  final _tabs = GlobalKey();
  late final EmergencyState _state = context.read<EmergencyState>();
  late int _version;
  _Tab _tab = _Tab.alerts;
  EmergencyStatus? _status;
  Object? _error;
  bool _busy = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _version = _state.version;
    _state.addListener(_onState);
    _load();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _state.removeListener(_onState);
    super.dispose();
  }

  void _onState() {
    if (_state.version == _version) return;
    _version = _state.version;
    _load();
  }

  Future<void> _load() async {
    try {
      final status = await context.read<Services>().emergency.status();
      if (!mounted) return;
      setState(() {
        _status = status;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e);
    }
    _timer?.cancel();
    _timer = Timer(_every, _load);
  }

  void _open(_Tab tab) {
    setState(() => _tab = tab);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final tabs = _tabs.currentContext;
      if (tabs == null || !tabs.mounted) return;
      Scrollable.ensureVisible(
        tabs,
        duration: reduceMotion(tabs) ? Duration.zero : const Duration(milliseconds: 380),
        curve: Curves.easeOutCubic,
      );
    });
  }

  Future<void> _setAutomatic(bool on) async {
    if (!on) {
      final sure = await showModalBottomSheet<bool>(context: context, builder: (_) => const _StopSheet());
      if (sure != true || !mounted) return;
    }
    setState(() => _busy = true);
    try {
      final status = await context.read<Services>().emergency.setAutoAlerts(on);
      if (!mounted) return;
      setState(() => _status = status);
      showSnack(context, on ? 'Alerts go out by themselves again.' : 'New alerts now wait for you.');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _practice(EmergencyKind kind) async {
    setState(() => _busy = true);
    try {
      await context.read<Services>().emergency.practice(kind);
      if (mounted) showSnack(context, 'The practice alert runs exactly like a real one.');
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _busy = false);
      await _state.changed();
    }
  }

  @override
  Widget build(BuildContext context) {
    final now = context.watch<EmergencyState>().now;
    final user = context.watch<AuthController>().user;
    final status = _status;
    final locked = status?.needsOwnPassword ?? false;
    return EmergencyPage(
      title: 'Emergency Control',
      children: [
        if (status == null && _error != null)
          ErrorView(title: 'The emergency system did not load', error: _error!, onRetry: _load)
        else if (status == null)
          const SkeletonPulse(
            child: Column(spacing: 12, children: [ReportTileSkeleton(), ReportTileSkeleton(), ReportTileSkeleton()]),
          )
        else ...[
          if (locked) _LockedNote(user: user),
          for (final alert in status.waiting) WaitingAlertCard(alert, key: ValueKey(alert.id), locked: locked),
          KpiGrid(
            children: [
              KpiTile(
                label: 'Active alerts',
                value: '${now?.alerts.length ?? '–'}',
                icon: Icons.campaign_outlined,
                color: (now?.alerts.length ?? 0) > 0 ? AppColors.rose : AppColors.slate,
                onTap: () => _open(_Tab.alerts),
              ),
              KpiTile(
                label: 'SOS without an answer',
                value: '${now?.openCalls ?? '–'}',
                icon: Icons.sos,
                color: (now?.openCalls ?? 0) > 0 ? AppColors.rose : AppColors.slate,
                onTap: () => _open(_Tab.sos),
              ),
              KpiTile(
                label: 'Hospitals that answer',
                value: '${status.connectedHospitals}',
                icon: Icons.local_hospital_outlined,
                color: AppColors.teal,
                onTap: () => _open(_Tab.hospitals),
              ),
              KpiTile(
                label: 'Accounts that get emails',
                value: '${status.emailAccounts}',
                icon: Icons.mail_outline,
                color: AppColors.blue,
              ),
            ],
          ),
          _AutomaticCard(status, onChanged: locked || _busy ? null : _setAutomatic),
          if (status.practiceAllowed)
            SectionCard(
              title: 'Practice',
              icon: Icons.campaign_outlined,
              subtitle:
                  'This is a test database, so you can see the whole thing happen. No real person gets anything. '
                  'Pretend there is one of these:',
              child: KindChips(onSelect: _busy ? null : _practice),
            ),
          OutlinedButton.icon(
            onPressed: locked ? null : () => showStartAlertSheet(context, accounts: status.emailAccounts),
            icon: const Icon(Icons.campaign_outlined, size: 19),
            label: const Text('Warn everybody by hand'),
          ),
        ],
        PillTabs<_Tab>(
          key: _tabs,
          tabs: [
            const PillTab(_Tab.alerts, 'Alerts'),
            PillTab(_Tab.sos, 'SOS calls', count: (now?.openCalls ?? 0) > 0 ? now!.openCalls : null),
            const PillTab(_Tab.hospitals, 'Hospitals'),
          ],
          selected: (tab) => tab == _tab,
          onChanged: (tab) => setState(() => _tab = tab),
          minSlot: 96,
        ),
        switch (_tab) {
          _Tab.alerts => AdminAlertList(locked: locked),
          _Tab.sos => const SosBoard(viewer: SosViewer.admin),
          _Tab.hospitals => AdminHospitalList(locked: locked),
        },
        const SafetyAdvice(),
      ],
    );
  }
}

/// Why changes are closed to this administrator.
class _LockedNote extends StatelessWidget {
  const _LockedNote({required this.user});
  final User? user;

  @override
  Widget build(BuildContext context) => user?.isDemo ?? false
      ? const InfoBanner(
          kind: BannerKind.warning,
          icon: Icons.shield_outlined,
          title: 'You are the demo administrator',
          message:
              'Look at everything, and handle the SOS calls of demo accounts. Alerts to everybody, hospitals and '
              'the switch below need a real administrator.',
        )
      : const InfoBanner(
          kind: BannerKind.warning,
          icon: Icons.key_outlined,
          title: 'Choose your own password first',
          message:
              'You still have the example password, which anybody can look up. Until you change it under '
              'More, Settings, the SOS calls, alerts by hand and hospital accounts are locked. '
              'Automatic alerts go out anyway.',
        );
}

/// What the system does by itself, whether its sources answer, and the switch.
class _AutomaticCard extends StatefulWidget {
  const _AutomaticCard(this.status, {required this.onChanged});
  final EmergencyStatus status;
  final ValueChanged<bool>? onChanged;

  @override
  State<_AutomaticCard> createState() => _AutomaticCardState();
}

class _AutomaticCardState extends State<_AutomaticCard> {
  bool _explain = false;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final status = widget.status;
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    return SectionCard(
      title: 'Automatic system',
      icon: Icons.settings_input_antenna,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SwitchRow(
            title: status.autoAlerts ? 'Alerts go out by themselves' : 'Alerts wait for you',
            subtitle: 'Also at night, to every account.',
            value: status.autoAlerts,
            onChanged: widget.onChanged,
          ),
          const SizedBox(height: 10),
          if (status.isWatching) ...[
            Text('Official sources', style: theme.textTheme.titleSmall),
            const SizedBox(height: 4),
            for (final source in status.sources)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 7),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 10,
                  children: [
                    Container(
                      width: 10,
                      height: 10,
                      margin: const EdgeInsets.only(top: 5),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: switch (source.isWorking) {
                          null => AppColors.slate,
                          true => AppColors.emerald,
                          false => AppColors.rose,
                        },
                      ),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(source.source?.label ?? 'Official source', style: theme.textTheme.bodyMedium),
                          Text(switch (source.isWorking) {
                            null => 'Not asked yet',
                            true => 'Answered ${formatRelative(source.answeredAt)}',
                            false when source.answeredAt == null => 'No answer',
                            false => 'No answer, last one ${formatRelative(source.answeredAt)}',
                          }, style: muted),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
          ] else
            const InfoBanner(
              kind: BannerKind.warning,
              message: 'This server does not watch the sources. Alerts and passing on calls only work by hand.',
            ),
          if (!status.emailsReady) ...[
            const SizedBox(height: 8),
            const InfoBanner(
              kind: BannerKind.warning,
              message: 'Emails are not set up on this server. Alerts only show in the app.',
            ),
          ],
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              style: TextButton.styleFrom(padding: EdgeInsets.zero),
              onPressed: () => setState(() => _explain = !_explain),
              icon: Icon(_explain ? Icons.expand_less : Icons.expand_more, size: 20),
              label: const Text('How it works'),
            ),
          ),
          if (_explain)
            NumberedLines([
              'It reads the official sources day and night. Only they can start an alert, the AI never does.',
              'The AI writes the message from the facts. Every account gets it by email and in the app, with the '
                  'precautions and the emergency numbers.',
              'Hospitals are told to get ready. Each SOS is rated and given to the nearest one that is not too busy.',
              'Nobody answers in ${status.answerMinutes} minutes? The next hospital gets it. If none is left, the '
                  'caller is told to phone 1122 and you get a notice.',
            ]),
        ],
      ),
    );
  }
}

class _StopSheet extends StatelessWidget {
  const _StopSheet();

  @override
  Widget build(BuildContext context) => SheetBody(
    title: 'Stop automatic alerts?',
    message: 'A disaster alert would then wait for you, also at night. SOS calls keep working by themselves.',
    children: [
      HoldButton(label: 'Hold to stop them', onConfirm: () => Navigator.pop(context, true)),
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Keep them on')),
    ],
  );
}
