import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/emergency.dart';
import '../../services/services.dart';
import '../../state/emergency_state.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/maps.dart';
import 'hospital_parts.dart';

/// Who looks at a call. The names are the ones the server gives to writers.
enum SosViewer { citizen, hospital, admin }

/// One call for help: who, where, how bad, who has it, and the talk about it.
class SosDetails extends StatelessWidget {
  const SosDetails({super.key, required this.call, required this.viewer, required this.actions});
  final SosCall call;
  final SosViewer viewer;

  /// What this viewer can do about it.
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final helper = viewer != SosViewer.citizen;
    final hospital = call.hospital;
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 14,
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 8,
          children: [
            Wrap(
              spacing: 6,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                if (helper) Pill(label: call.urgency.label, color: call.urgency.color, dense: true),
                Pill(label: call.status.label, color: call.status.color, dense: true),
                Text(formatRelative(call.createdAt), style: muted),
              ],
            ),
            Semantics(header: true, child: Text(call.inShort, style: theme.textTheme.titleLarge)),
            if (helper && call.summary != null)
              Text('In short: ${call.summary}', style: theme.textTheme.bodyMedium?.copyWith(height: 1.4)),
          ],
        ),
        ...actions,
        if (helper && call.status == SosStatus.sent)
          InfoBanner(
            kind: BannerKind.warning,
            icon: Icons.schedule,
            message: call.passesOnAt != null
                ? 'If nobody answers by ${formatClock(call.passesOnAt!)}, the next hospital gets this call by itself.'
                : 'Every hospital nearby that answers here was asked. Phone the caller, or call 1122 for them.',
          ),
        if (helper || call.note != null)
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (helper) ...[
                InfoRow(icon: Icons.person_outline, label: 'Caller', value: call.citizenName),
                InfoRow(icon: Icons.phone_outlined, label: 'Phone', value: call.phone),
              ],
              if (call.note != null)
                InfoRow(
                  icon: Icons.chat_bubble_outline,
                  label: helper ? 'In their own words' : 'Your note',
                  value: call.note!,
                ),
              if (viewer == SosViewer.admin)
                InfoRow(
                  icon: Icons.local_hospital_outlined,
                  label: 'Hospital',
                  value: hospital == null ? 'None' : '${hospital.name}, ${formatDistance(hospital.distanceKm)} away',
                ),
              if (helper && call.workerName != null)
                InfoRow(
                  icon: Icons.medical_services_outlined,
                  label: call.acceptedAt == null ? 'Given to' : 'Answered by',
                  value: call.workerName!,
                ),
            ],
          ),
        if (helper) ...[
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              CallButton(call.phone, label: 'Call the caller'),
              DirectionsButton(call.latitude, call.longitude, label: 'Directions to the caller'),
            ],
          ),
          MiniMap(lat: call.latitude, lng: call.longitude, color: AppColors.rose, icon: Icons.sos, height: 190),
        ],
        const Divider(),
        _Thread(call.events, viewer),
        if (call.isOpen && (helper || hospital != null)) _MessageField(call: call, viewer: viewer),
      ],
    );
  }
}

/// Everything that happened with a call, and the messages in between.
class _Thread extends StatelessWidget {
  const _Thread(this.events, this.viewer);
  final List<SosEvent> events;
  final SosViewer viewer;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 11,
      children: [
        for (final event in events)
          if (event.isMessage)
            _Message(event, mine: event.by == viewer.name)
          else
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 10,
              children: [
                Container(
                  width: 8,
                  height: 8,
                  margin: const EdgeInsets.only(top: 5),
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: switch (event.kind) {
                      'unanswered' => AppColors.rose,
                      'accepted' || 'completed' => AppColors.emerald,
                      _ => AppColors.teal,
                    },
                  ),
                ),
                Expanded(child: Text(event.body, style: theme.textTheme.bodySmall?.copyWith(height: 1.4))),
                Text(formatClock(event.createdAt), style: theme.textTheme.labelSmall?.copyWith(color: muted)),
              ],
            ),
      ],
    );
  }
}

class _Message extends StatelessWidget {
  const _Message(this.event, {required this.mine});
  final SosEvent event;
  final bool mine;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final ink = mine ? Colors.white : scheme.onSurface;
    const round = Radius.circular(16);
    const corner = Radius.circular(5);
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: FractionallySizedBox(
        widthFactor: 0.86,
        child: Align(
          alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
            decoration: BoxDecoration(
              color: mine ? AppColors.tealDark : scheme.surfaceContainerHigh,
              borderRadius: BorderRadius.only(
                topLeft: round,
                topRight: round,
                bottomLeft: mine ? round : corner,
                bottomRight: mine ? corner : round,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 2,
              children: [
                Text(
                  '${mine ? 'You' : event.name ?? 'Hospital'}, ${formatClock(event.createdAt)}',
                  style: theme.textTheme.labelSmall?.copyWith(color: ink.withValues(alpha: 0.85)),
                ),
                Text(event.body, style: theme.textTheme.bodyMedium?.copyWith(color: ink, height: 1.4)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _MessageField extends StatefulWidget {
  const _MessageField({required this.call, required this.viewer});
  final SosCall call;
  final SosViewer viewer;

  @override
  State<_MessageField> createState() => _MessageFieldState();
}

class _MessageFieldState extends State<_MessageField> {
  final _text = TextEditingController();
  bool _sending = false;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _text.text.trim();
    if (text.isEmpty || _sending) return;
    final state = context.read<EmergencyState>();
    setState(() => _sending = true);
    try {
      await context.read<Services>().emergency.writeMessage(widget.call.id, text);
      _text.clear();
      await state.changed();
    } catch (e) {
      if (mounted) showError(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => TextField(
    controller: _text,
    minLines: 1,
    maxLines: 4,
    maxLength: 500,
    textCapitalization: TextCapitalization.sentences,
    textInputAction: TextInputAction.send,
    onSubmitted: (_) => _send(),
    decoration: InputDecoration(
      counterText: '',
      hintText: widget.viewer == SosViewer.citizen ? 'Write to the hospital' : 'Write to the caller',
      suffixIcon: IconButton(
        tooltip: 'Send the message',
        onPressed: _sending ? null : _send,
        icon: _sending
            ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.2))
            : const Icon(Icons.send),
      ),
    ),
  );
}
