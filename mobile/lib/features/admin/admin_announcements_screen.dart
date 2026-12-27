import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/api_error.dart';
import '../../core/formatters.dart';
import '../../models/announcement.dart';
import '../../services/services.dart';
import '../../state/emergency_state.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';
import '../../ui/widgets/skeleton.dart';
import '../../ui/widgets/squash_switch.dart';
import '../emergency/alert_parts.dart';
import '../emergency/live_list.dart';
import 'admin_parts.dart';

/// News an administrator sends by hand. Disasters have their own page.
class AdminAnnouncementsScreen extends StatefulWidget {
  const AdminAnnouncementsScreen({super.key});

  @override
  State<AdminAnnouncementsScreen> createState() => _AdminAnnouncementsScreenState();
}

class _AdminAnnouncementsScreenState extends State<AdminAnnouncementsScreen> {
  AnnouncementSetup? _setup;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (_error != null) setState(() => _error = null);
    try {
      final setup = await context.read<Services>().announcements.setup();
      if (mounted) setState(() => _setup = setup);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final setup = _setup;
    final locked = setup?.needsOwnPassword ?? true;
    return EmergencyPage(
      title: 'Announcements',
      onRefresh: _load,
      children: [
        Text(
          'Tell people about something in the community: an event, a closed road, no water tomorrow.',
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(height: 1.4),
        ),
        if (setup != null) ...[
          if (locked)
            const AdminLocked(
              demo: 'Look at everything here. Sending an announcement to real people needs a real administrator.',
              examplePassword: 'Until then, you cannot send announcements.',
            ),
          _AnnouncementForm(setup),
        ] else if (_error != null)
          ErrorView(title: 'The form did not load', error: _error!, onRetry: _load)
        else
          const SkeletonPulse(child: SkeletonBox(height: 420, radius: AppRadius.card)),
        Semantics(header: true, child: Text('Sent so far', style: Theme.of(context).textTheme.titleMedium)),
        LiveList<Announcement>(
          fetch: (count) => context.read<Services>().announcements.list(count: count),
          every: (page) =>
              page.items.any((a) => a.emails.isSending) ? const Duration(seconds: 4) : const Duration(seconds: 30),
          errorTitle: 'The announcements did not load',
          builder: (context, page, more) => page.items.isEmpty
              ? const Card(
                  child: EmptyState(
                    icon: Icons.campaign_outlined,
                    title: 'No announcement so far',
                    message: 'What you send shows up here, with how far its emails are.',
                  ),
                )
              : Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: 10,
                  children: [
                    for (final item in page.items) _SentCard(item, key: ValueKey(item.id), locked: locked),
                    ?more,
                  ],
                ),
        ),
      ],
    );
  }
}

class _AnnouncementForm extends StatefulWidget {
  const _AnnouncementForm(this.setup);
  final AnnouncementSetup setup;

  @override
  State<_AnnouncementForm> createState() => _AnnouncementFormState();
}

class _AnnouncementFormState extends State<_AnnouncementForm> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _message = TextEditingController();
  Audience _audience = Audience.everyone;
  bool _byEmail = false;
  bool _sending = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _message.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final state = context.read<EmergencyState>();
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final sent = await context.read<Services>().announcements.send(
        title: _title.text.trim(),
        message: _message.text.trim(),
        audience: _audience,
        byEmail: _byEmail,
      );
      if (!mounted) return;
      showSnack(context, '${plural(sent.notified, 'person', 'people')} got it in the app.');
      _form.currentState!.reset();
      setState(() {
        _title.clear();
        _message.clear();
        _audience = Audience.everyone;
        _byEmail = false;
      });
      await state.changed();
    } catch (e) {
      if (mounted) setState(() => _error = ApiException.from(e).message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  // Same rules as the server (app/schemas/announcement.py).
  static String? _atLeast(int letters, String? value) =>
      (value?.trim().length ?? 0) < letters ? 'Write at least $letters letters' : null;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final setup = widget.setup;
    final muted = theme.textTheme.bodySmall?.copyWith(height: 1.4, color: theme.colorScheme.onSurfaceVariant);
    return SectionCard(
      title: 'Write an announcement',
      icon: Icons.campaign_outlined,
      subtitle: 'It shows under Alerts, and pops up on phones and computers where pop-ups are switched on.',
      child: Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextFormField(
              controller: _title,
              maxLength: 100,
              textCapitalization: TextCapitalization.sentences,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(labelText: 'Title', hintText: 'Clean-up day on Sunday'),
              validator: (v) => _atLeast(3, v),
            ),
            const SizedBox(height: 6),
            TextFormField(
              controller: _message,
              maxLength: 1000,
              minLines: 4,
              maxLines: 10,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                labelText: 'Message',
                hintText: 'What happens, where and when, and what people should do.',
                alignLabelWithHint: true,
              ),
              validator: (v) => _atLeast(10, v),
            ),
            const SizedBox(height: 6),
            DropdownButtonFormField<Audience>(
              initialValue: Audience.everyone,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Who gets it'),
              items: [
                for (final audience in Audience.values)
                  DropdownMenuItem(
                    value: audience,
                    child: Text('${audience.label} (${setup.peopleIn(audience)})', overflow: TextOverflow.ellipsis),
                  ),
              ],
              onChanged: (audience) => setState(() => _audience = audience ?? _audience),
            ),
            const SizedBox(height: 10),
            SwitchRow(
              title: 'Also send it by email',
              subtitle: setup.emailsReady
                  ? 'To ${plural(setup.emailsIn(_audience), 'email address', 'email addresses')}.'
                  : 'Emails are not set up on this server.',
              value: _byEmail,
              onChanged: setup.emailsReady ? (on) => setState(() => _byEmail = on) : null,
            ),
            if (_byEmail)
              Text(
                'Gmail allows about 500 emails a day, and disaster alerts need them too. Use it for what everybody '
                'must know.',
                style: muted,
              ),
            const SizedBox(height: 14),
            if (_error != null) ...[InfoBanner(kind: BannerKind.error, message: _error!), const SizedBox(height: 14)],
            HoldButton(
              label: 'Hold to send to ${plural(setup.peopleIn(_audience), 'person', 'people')}',
              icon: Icons.send,
              tone: HoldTone.primary,
              busy: _sending,
              canStart: () => _form.currentState!.validate(),
              onConfirm: setup.needsOwnPassword ? null : _send,
            ),
            const SizedBox(height: 12),
            Text('A flood, an earthquake or another disaster?', style: muted),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                style: TextButton.styleFrom(padding: EdgeInsets.zero),
                onPressed: () => context.go('/admin/more/emergency'),
                child: const Text('Use Emergency Control'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SentCard extends StatefulWidget {
  const _SentCard(this.item, {super.key, required this.locked});
  final Announcement item;
  final bool locked;

  @override
  State<_SentCard> createState() => _SentCardState();
}

class _SentCardState extends State<_SentCard> with SentChange {
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final item = widget.item;
    final isBack = item.withdrawnAt != null;
    final hasEmails = item.emails.status != 'off';
    final muted = theme.textTheme.bodySmall?.copyWith(height: 1.4, color: theme.colorScheme.onSurfaceVariant);
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 10,
        children: [
          Text(item.title, style: theme.textTheme.titleMedium),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              Pill(label: item.audience.label, color: AppColors.teal, dense: true),
              if (isBack) const Pill(label: 'Taken back', color: AppColors.slate, dense: true),
            ],
          ),
          Text(item.message, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45)),
          Text(
            'Sent ${formatDateTime(item.createdAt)} to ${plural(item.notified, 'person', 'people')} in the app'
            '${hasEmails ? '' : ', without email'}.',
            style: muted,
          ),
          if (hasEmails)
            EmailProgressView(
              item.emails,
              canGoOn: !isBack,
              onResume: busy || widget.locked
                  ? null
                  : () => change((s) => s.announcements.resumeEmails(item.id), 'The remaining emails go out now.'),
            ),
          if (!isBack) ...[
            HoldButton(
              label: 'Hold to take it back',
              icon: Icons.undo,
              busy: busy,
              onConfirm: widget.locked
                  ? null
                  : () =>
                        change((s) => s.announcements.withdraw(item.id), 'It is gone from everybody’s notifications.'),
            ),
            Text('Removes it from the app.${hasEmails ? ' Emails that have left stay.' : ''}', style: muted),
          ],
        ],
      ),
    );
  }
}
