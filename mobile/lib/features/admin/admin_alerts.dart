import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/formatters.dart';
import '../../models/emergency.dart';
import '../../services/emergency_service.dart';
import '../../services/services.dart';
import '../../state/emergency_state.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import '../common/note_sheet.dart';
import '../emergency/alert_parts.dart';
import '../emergency/live_list.dart';

/// Runs one change to an alert, says how it went, and loads everything again.
mixin _AlertChange<T extends StatefulWidget> on State<T> {
  bool busy = false;

  Future<void> change(Future<void> Function(EmergencyService service) action, String done) async {
    final state = context.read<EmergencyState>();
    // Outlives the card, which goes away when its alert is sent or dropped.
    final page = Navigator.of(context).context;
    setState(() => busy = true);
    try {
      await action(context.read<Services>().emergency);
      if (page.mounted) showSnack(page, done);
    } catch (e) {
      if (page.mounted) showError(page, e);
    }
    await state.changed();
    if (mounted) setState(() => busy = false);
  }
}

/// An alert the rules held back. The one thing here that waits for a person.
class WaitingAlertCard extends StatefulWidget {
  const WaitingAlertCard(this.alert, {super.key, required this.locked});
  final AdminAlert alert;
  final bool locked;

  @override
  State<WaitingAlertCard> createState() => _WaitingAlertCardState();
}

class _WaitingAlertCardState extends State<WaitingAlertCard> with _AlertChange {
  @override
  Widget build(BuildContext context) {
    final alert = widget.alert;
    final closed = busy || widget.locked;
    final theme = Theme.of(context);
    final tone = Tone.of(context, AppColors.amber);
    final text = theme.textTheme.bodyMedium?.copyWith(color: tone.text, height: 1.4);
    return SectionCard(
      color: Color.alphaBlend(tone.background, theme.colorScheme.surface),
      borderColor: tone.border,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 9,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 10,
            children: [
              Icon(Icons.shield_outlined, size: 22, color: tone.text),
              Expanded(
                child: Text(
                  'Not sent yet: ${alert.title}',
                  style: theme.textTheme.titleMedium?.copyWith(color: tone.text),
                ),
              ),
            ],
          ),
          if (alert.heldBecause != null) Text(alert.heldBecause!, style: text?.copyWith(fontWeight: FontWeight.w700)),
          Text('“${alert.message}”', style: text),
          AlertFacts(alert, color: tone.text),
          HoldButton(
            label: 'Hold to send it to all accounts',
            icon: Icons.send,
            busy: busy,
            onConfirm: widget.locked
                ? null
                : () => change((s) => s.sendAlert(alert.id), 'Everybody is being warned now.'),
          ),
          Row(
            spacing: 8,
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: closed
                      ? null
                      : () => change((s) => s.endAlert(alert.id), 'The alert was dropped. Nobody was warned.'),
                  child: const Text('Do not send it', textAlign: TextAlign.center),
                ),
              ),
              Expanded(
                child: OutlinedButton(
                  onPressed: closed ? null : () => showEditAlertSheet(context, alert),
                  child: const Text('Correct it', textAlign: TextAlign.center),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// What was sent, how far the emails are, and a way to correct or end it,
/// unless [locked].
class AdminAlertList extends StatelessWidget {
  const AdminAlertList({super.key, required this.locked});
  final bool locked;

  @override
  Widget build(BuildContext context) => LiveList<AdminAlert>(
    fetch: (count) => context.read<Services>().emergency.adminAlerts(count: count),
    every: (page) =>
        page.items.any((a) => a.emailStatus == 'sending') ? const Duration(seconds: 4) : const Duration(seconds: 30),
    errorTitle: 'The alerts did not load',
    builder: (context, page, more) => page.items.isEmpty
        ? const Card(
            child: EmptyState(
              icon: Icons.verified_user_outlined,
              title: 'No alert so far',
              message: 'When an official source reports a disaster, the alert goes out by itself and shows up here.',
            ),
          )
        : Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 10,
            children: [
              for (final alert in page.items) _SentAlertCard(alert, key: ValueKey(alert.id), locked: locked),
              ?more,
            ],
          ),
  );
}

class _SentAlertCard extends StatefulWidget {
  const _SentAlertCard(this.alert, {super.key, required this.locked});
  final AdminAlert alert;
  final bool locked;

  @override
  State<_SentAlertCard> createState() => _SentAlertCardState();
}

class _SentAlertCardState extends State<_SentAlertCard> with _AlertChange {
  bool get _closed => busy || widget.locked;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final alert = widget.alert;
    final muted = theme.colorScheme.onSurfaceVariant;
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 10,
            children: [
              Icon(alert.kind.icon, size: 21, color: theme.colorScheme.primary),
              Expanded(child: Text(alert.title, style: theme.textTheme.titleMedium)),
            ],
          ),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              alert.isActive
                  ? const Pill(label: 'Active', color: AppColors.rose, dense: true)
                  : const Pill(label: 'Over', color: AppColors.slate, dense: true),
              if (alert.isPractice) const Pill(label: 'Practice', color: AppColors.slate, dense: true),
              Pill(label: alert.writtenByAi ? 'Written by AI' : 'Standard text', color: AppColors.slate, dense: true),
            ],
          ),
          Text(alert.message, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45)),
          Text('Sent ${formatDateTime(alert.announcedAt)}.', style: theme.textTheme.bodySmall?.copyWith(color: muted)),
          AlertFacts(alert, color: muted),
          _emails(context),
          if (alert.isActive) ...[
            OutlinedButton.icon(
              onPressed: _closed ? null : () => showEditAlertSheet(context, alert),
              icon: const Icon(Icons.edit_outlined, size: 18),
              label: const Text('Correct it'),
            ),
            HoldButton(
              label: 'Hold to end the alert',
              icon: Icons.stop_circle_outlined,
              busy: busy,
              onConfirm: widget.locked
                  ? null
                  : () => change((s) => s.endAlert(alert.id), 'The alert has ended. Everybody gets a notice.'),
            ),
          ],
        ],
      ),
    );
  }

  Widget _emails(BuildContext context) {
    final theme = Theme.of(context);
    final alert = widget.alert;
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    if (alert.emailStatus == 'off') return Text('No emails. They are not set up on this server.', style: muted);
    final next = alert.emailNextAt;
    final state = switch (alert.emailStatus) {
      'done' => 'Finished',
      'stopped' => 'Stopped',
      _ when next != null && next.isAfter(DateTime.now()) => 'Goes on at ${formatClock(next)}',
      _ => 'Sending…',
    };
    final share = alert.emailTotal > 0 ? (alert.emailSent + alert.emailFailed) / alert.emailTotal : 1.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 7,
      children: [
        Text(
          '${alert.emailSent} of ${alert.emailTotal} emails sent'
          '${alert.emailFailed > 0 ? ', ${alert.emailFailed} not possible' : ''}. $state.',
          style: theme.textTheme.bodySmall?.copyWith(fontWeight: FontWeight.w600),
        ),
        LinearProgressIndicator(
          value: share.clamp(0, 1).toDouble(),
          minHeight: 6,
          borderRadius: BorderRadius.circular(3),
          semanticsLabel: 'Emails sent',
        ),
        if (alert.emailProblem != null)
          Text(
            alert.emailProblem!,
            style: theme.textTheme.bodySmall?.copyWith(color: Tone.of(context, AppColors.amber).text),
          ),
        if (alert.isActive &&
            alert.emailStatus != 'done' &&
            (alert.emailStatus == 'stopped' || alert.emailProblem != null))
          OutlinedButton(
            onPressed: _closed
                ? null
                : () => change((s) => s.resumeEmails(alert.id), 'The remaining emails go out now.'),
            child: const Text('Send the rest now'),
          ),
      ],
    );
  }
}

/// Correct the words or the end of a running alert.
Future<void> showEditAlertSheet(BuildContext context, AdminAlert alert) => _showForm(context, _AlertForm(alert: alert));

/// An alert no official source has reported yet.
Future<void> showStartAlertSheet(BuildContext context, {required int accounts}) =>
    _showForm(context, _AlertForm(accounts: accounts));

Future<void> _showForm(BuildContext context, Widget form) async {
  final state = context.read<EmergencyState>();
  final done = await showModalBottomSheet<String>(context: context, isScrollControlled: true, builder: (_) => form);
  if (done == null) return;
  if (context.mounted) showSnack(context, done);
  await state.changed();
}

class _AlertForm extends StatefulWidget {
  const _AlertForm({this.alert, this.accounts = 0});

  /// Null for a new alert.
  final AdminAlert? alert;
  final int accounts;

  @override
  State<_AlertForm> createState() => _AlertFormState();
}

class _AlertFormState extends State<_AlertForm> {
  final _form = GlobalKey<FormState>();
  final _area = TextEditingController();
  late final _message = TextEditingController(text: widget.alert?.message ?? '');
  late final _hours = TextEditingController(text: _isNew ? '24' : '');
  EmergencyKind _kind = EmergencyKind.flood;
  bool _saving = false;
  String? _error;

  bool get _isNew => widget.alert == null;

  @override
  void dispose() {
    _area.dispose();
    _message.dispose();
    _hours.dispose();
    super.dispose();
  }

  // Same rules as the server (app/schemas/emergency.py).
  String? _checkMessage(String? value) {
    final text = value?.trim() ?? '';
    if (text.length >= 20 || (_isNew && text.isEmpty)) return null;
    return _isNew ? 'Write at least 20 letters, or leave it empty' : 'Write at least 20 letters';
  }

  String? _checkHours(String? value) {
    if (!_isNew && (value ?? '').isEmpty) return null;
    final hours = int.tryParse(value ?? '');
    return hours == null || hours < 1 || hours > 168 ? 'From 1 to 168 hours (7 days)' : null;
  }

  Future<void> _save() async {
    final message = _message.text.trim();
    final hours = int.tryParse(_hours.text);
    final isChanged = message != widget.alert?.message;
    if (!_isNew && !isChanged && hours == null) return Navigator.pop(context);
    final service = context.read<Services>().emergency;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      if (_isNew) {
        await service.startAlert(
          kind: _kind,
          area: _area.text.trim(),
          message: message.isEmpty ? null : message,
          hours: hours!,
        );
      } else {
        await service.editAlert(widget.alert!.id, message: isChanged ? message : null, hours: hours);
      }
      if (!mounted) return;
      Navigator.pop(
        context,
        _isNew ? 'Everybody has a notice in the app. The emails are on their way.' : 'The alert has been corrected.',
      );
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = ApiException.from(e).message;
          _saving = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Form(
    key: _form,
    child: SheetBody(
      title: _isNew ? 'Warn everybody by hand' : 'Correct the alert',
      message: _isNew
          ? 'Only for something the official sources have not reported yet. It goes out at once.'
          : widget.alert!.announcedAt == null
          ? widget.alert!.title
          : 'The app and the website change at once. Emails already sent stay as they are.',
      children: [
        if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 14)],
        if (_isNew) ...[
          DropdownButtonFormField<EmergencyKind>(
            initialValue: _kind,
            isExpanded: true,
            decoration: const InputDecoration(
              labelText: 'Disaster',
              helperText: 'Its precautions and the emergency numbers are added for you.',
            ),
            items: [for (final kind in EmergencyKind.values) DropdownMenuItem(value: kind, child: Text(kind.label))],
            onChanged: (kind) => setState(() => _kind = kind ?? _kind),
          ),
          const SizedBox(height: 14),
          TextFormField(
            controller: _area,
            maxLength: 100,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Area', hintText: 'For example: Lahore and Sheikhupura'),
            validator: (v) => (v?.trim().length ?? 0) < 2 ? 'Name the area' : null,
          ),
          const SizedBox(height: 6),
        ],
        TextFormField(
          controller: _message,
          maxLength: 700,
          minLines: 3,
          maxLines: 7,
          textCapitalization: TextCapitalization.sentences,
          decoration: InputDecoration(
            labelText: _isNew ? 'Message (optional)' : 'Message',
            helperText: _isNew ? 'Leave it empty for the standard message with the disaster and the area.' : null,
            alignLabelWithHint: true,
          ),
          validator: _checkMessage,
        ),
        const SizedBox(height: 6),
        TextFormField(
          controller: _hours,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)],
          decoration: InputDecoration(
            labelText: _isNew ? 'Hours it lasts' : 'Let it last this many hours from now (optional)',
            helperText: _isNew ? null : 'Leave it empty to keep the end as it is.',
          ),
          validator: _checkHours,
        ),
        const SizedBox(height: 16),
        if (_isNew) ...[
          InfoBanner(
            kind: BannerKind.error,
            icon: Icons.campaign_outlined,
            message:
                'All accounts get a notice in the app, and ${plural(widget.accounts, 'account')} an email. '
                'It cannot be called back, only ended.',
          ),
          const SizedBox(height: 14),
          HoldButton(
            label: 'Hold to warn everybody',
            icon: Icons.campaign_outlined,
            busy: _saving,
            canStart: () => _form.currentState!.validate(),
            onConfirm: _save,
          ),
        ] else
          SubmitButton(
            label: 'Save changes',
            busy: _saving,
            onPressed: () {
              if (_form.currentState!.validate()) _save();
            },
          ),
      ],
    ),
  );
}
