import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/emergency.dart';
import '../../services/services.dart';
import '../../state/emergency_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import 'alert_parts.dart';
import 'hospital_parts.dart';
import 'sos_details.dart';

/// The citizen's open call, live.
class MySos extends StatefulWidget {
  const MySos(this.call, {super.key});
  final SosCall call;

  @override
  State<MySos> createState() => _MySosState();
}

class _MySosState extends State<MySos> {
  bool _cancelling = false;

  Future<void> _cancel() async {
    final state = context.read<EmergencyState>();
    // Outlives this card, which goes away with the call.
    final page = Navigator.of(context).context;
    setState(() => _cancelling = true);
    try {
      await context.read<Services>().emergency.cancel(widget.call.id);
      if (page.mounted) showSnack(page, 'Your SOS is cancelled. The hospital has been told.');
    } catch (e) {
      if (page.mounted) showError(page, e);
    }
    await state.changed();
    if (mounted) setState(() => _cancelling = false);
  }

  @override
  Widget build(BuildContext context) {
    final call = widget.call;
    final hospital = call.hospital;
    return SectionCard(
      title: 'Your SOS',
      icon: Icons.sos,
      subtitle: 'This page updates by itself. You can close it and come back.',
      child: SosDetails(
        call: call,
        viewer: SosViewer.citizen,
        actions: [
          _Steps(call),
          _Now(call),
          if (hospital != null)
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (hospital.phone != null) CallButton(hospital.phone!, label: 'Call the hospital'),
                DirectionsButton(
                  hospital.latitude,
                  hospital.longitude,
                  label: 'Directions (${formatDistance(hospital.distanceKm)})',
                ),
              ],
            ),
          HoldButton(label: 'Hold to cancel the SOS', icon: Icons.close, busy: _cancelling, onConfirm: _cancel),
        ],
      ),
    );
  }
}

/// Sent, given to a hospital, answered.
class _Steps extends StatelessWidget {
  const _Steps(this.call);
  final SosCall call;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final steps = [
      ('Sent', true),
      ('With a hospital', call.hospital != null),
      ('Answered', call.status == SosStatus.accepted),
    ];
    final line = theme.colorScheme.outlineVariant;
    Widget bar(Color color) => Expanded(child: Container(height: 2, color: color));
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final (i, (label, done)) in steps.indexed)
          Expanded(
            child: Semantics(
              label: '$label, ${done ? 'done' : 'not yet'}',
              excludeSemantics: true,
              child: Column(
                spacing: 6,
                children: [
                  Row(
                    children: [
                      bar(i == 0 ? Colors.transparent : (done ? AppColors.emerald : line)),
                      Container(
                        width: 28,
                        height: 28,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: done ? AppColors.emerald : theme.colorScheme.surfaceContainer,
                          border: Border.all(color: done ? AppColors.emerald : line),
                        ),
                        child: done
                            ? const Icon(Icons.check, size: 17, color: Colors.white)
                            : Text(
                                '${i + 1}',
                                textScaler: TextScaler.noScaling,
                                style: theme.textTheme.labelMedium?.copyWith(fontWeight: FontWeight.w700),
                              ),
                      ),
                      bar(i == steps.length - 1 ? Colors.transparent : (steps[i + 1].$2 ? AppColors.emerald : line)),
                    ],
                  ),
                  Text(
                    label,
                    textAlign: TextAlign.center,
                    style: theme.textTheme.labelMedium?.copyWith(
                      fontWeight: done ? FontWeight.w700 : FontWeight.w500,
                      color: done ? null : theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

/// What the citizen should know this very moment.
class _Now extends StatelessWidget {
  const _Now(this.call);
  final SosCall call;

  @override
  Widget build(BuildContext context) {
    final hospital = call.hospital;
    if (call.status == SosStatus.accepted) {
      return InfoBanner(
        kind: BannerKind.success,
        title: '${hospital?.name ?? 'A hospital'} is helping you.',
        message: '${call.workerName ?? 'Somebody'} answered. Keep your phone free and stay where you are safe.',
      );
    }
    if (hospital != null && call.escalatedAt == null) {
      return InfoBanner(
        kind: BannerKind.warning,
        icon: Icons.schedule,
        title: '${hospital.name} has your SOS.',
        message: [
          'Waiting for an answer.',
          if (call.passesOnAt != null)
            'If nobody answers by ${formatClock(call.passesOnAt!)}, the next hospital gets it by itself.',
          'If it is life or death, also phone 1122 now.',
        ].join(' '),
      );
    }
    return InfoBanner(
      kind: BannerKind.error,
      title: 'No hospital has answered. Phone 1122 now.',
      message: 'Do not wait for this page. The administrators have been told too.',
      actions: [
        FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: const Color(0xFFC8193F), foregroundColor: Colors.white),
          onPressed: () => callNumber(context, '1122'),
          icon: const Icon(Icons.phone_in_talk, size: 18),
          label: const Text('Call 1122'),
        ),
      ],
    );
  }
}
