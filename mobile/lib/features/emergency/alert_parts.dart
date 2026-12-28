// Parts that the emergency pages of all roles share: the emergency numbers,
// the running alerts, what to do in each disaster, and the last alerts. Also
// the one small SOS line on the home screens.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/formatters.dart';
import '../../models/emergency.dart';
import '../../models/user.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../state/emergency_state.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import 'live_list.dart';

const _helpTitle = 'Injured, trapped or in any difficulty? Call now';

/// Opens the phone's dialler with [phone] filled in.
Future<void> callNumber(BuildContext context, String phone) async {
  bool ok;
  try {
    ok = await launchUrl(telUri(phone));
  } catch (_) {
    ok = false;
  }
  if (!ok && context.mounted) showSnack(context, 'This device cannot make calls. The number is $phone.', error: true);
}

Future<void> openLink(BuildContext context, String url) async {
  bool ok;
  try {
    ok = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  } catch (_) {
    ok = false;
  }
  if (!ok && context.mounted) showSnack(context, 'The page could not be opened.', error: true);
}

/// The frame of every emergency page. Not a lazy list: a half-filled SOS form
/// must survive scrolling.
class EmergencyPage extends StatelessWidget {
  const EmergencyPage({super.key, required this.title, required this.children, this.onRefresh, this.controller});

  final String title;
  final List<Widget> children;

  /// On top of asking for the alerts and the calls again.
  final Future<void> Function()? onRefresh;
  final ScrollController? controller;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: RefreshIndicator(
      onRefresh: () async {
        await Future.wait([context.read<EmergencyState>().changed(), ?onRefresh?.call()]);
      },
      child: SingleChildScrollView(
        controller: controller,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 14, children: children),
      ),
    ),
  );
}

/// The one small emergency line on a home screen. Everything else is in the
/// section it opens.
class SosLine extends StatelessWidget {
  const SosLine({super.key});

  /// For hospital staff: how many calls wait for an answer.
  static String _waiting(int calls) => switch (calls) {
    0 => 'Calls for help near you',
    1 => '1 call is waiting for your answer',
    _ => '$calls calls are waiting for your answer',
  };

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    if (user == null) return const SizedBox.shrink();
    // Says only what the section behind it really offers this role.
    final text = switch (user.role) {
      Role.citizen => 'Injured or in danger? Get help',
      Role.worker when user.isHospitalStaff => _waiting(context.select((EmergencyState e) => e.now?.openCalls ?? 0)),
      Role.worker => 'In danger? See who to call',
      Role.admin => 'Alerts and calls for help',
    };
    final tone = Tone.of(context, AppColors.rose);
    final style = Theme.of(context).textTheme.bodyMedium?.copyWith(color: tone.text);
    return Material(
      color: tone.background,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.control),
        side: BorderSide(color: tone.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.go(user.emergencyPath),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: Row(
              children: [
                Icon(Icons.emergency_share_outlined, size: 21, color: tone.text),
                const SizedBox(width: 10),
                Expanded(
                  child: Text.rich(
                    TextSpan(
                      children: [
                        const TextSpan(
                          text: 'SOS  ',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                        TextSpan(text: text),
                      ],
                    ),
                    style: style,
                  ),
                ),
                const SizedBox(width: 8),
                Icon(Icons.arrow_forward, size: 18, color: tone.text),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The emergency numbers, one tap to call.
class EmergencyNumbers extends StatelessWidget {
  const EmergencyNumbers({super.key});

  @override
  Widget build(BuildContext context) {
    final [first, ...others] = emergencyNumbers;
    // Two side by side stop fitting when text is turned up.
    final stacked = MediaQuery.textScalerOf(context).scale(10) > 12.5;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        Semantics(header: true, child: Text(_helpTitle, style: Theme.of(context).textTheme.titleSmall)),
        _NumberButton(first, isMain: true),
        if (stacked)
          for (final number in others) _NumberButton(number)
        else
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 8,
              children: [for (final number in others) Expanded(child: _NumberButton(number))],
            ),
          ),
      ],
    );
  }
}

class _NumberButton extends StatelessWidget {
  const _NumberButton(this.number, {this.isMain = false});
  final EmergencyNumber number;
  final bool isMain;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    return Material(
      color: isMain ? const Color(0xFFC8193F) : scheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.control),
        side: isMain ? BorderSide.none : BorderSide(color: scheme.outlineVariant),
      ),
      clipBehavior: Clip.antiAlias,
      child: MergeSemantics(
        child: Semantics(
          button: true,
          child: InkWell(
            onTap: () => callNumber(context, number.number),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
              child: Row(
                spacing: 12,
                children: [
                  Icon(Icons.phone_in_talk, size: 21, color: isMain ? Colors.white : scheme.primary),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'Call ${number.number}',
                          style: theme.textTheme.titleMedium?.copyWith(color: isMain ? Colors.white : null),
                        ),
                        Text(
                          '${number.name}. ${number.text}',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: isMain ? Colors.white.withValues(alpha: 0.92) : scheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Numbered lines: what to do, in this order.
class NumberedLines extends StatelessWidget {
  const NumberedLines(this.lines, {super.key, this.color});
  final List<String> lines;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme.bodyMedium?.copyWith(height: 1.45, color: color);
    return Column(
      spacing: 6,
      children: [
        for (final (i, line) in lines.indexed)
          MergeSemantics(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ConstrainedBox(
                  constraints: const BoxConstraints(minWidth: 22),
                  child: Text('${i + 1}.', style: style?.copyWith(fontWeight: FontWeight.w700)),
                ),
                Expanded(child: Text(line, style: style)),
              ],
            ),
          ),
      ],
    );
  }
}

/// Where an alert comes from and how long it lasts.
class AlertFacts extends StatelessWidget {
  const AlertFacts(this.alert, {super.key, this.color});
  final EmergencyAlert alert;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final style = Theme.of(context).textTheme.bodySmall?.copyWith(height: 1.4, color: color);
    final url = alert.sourceUrl;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Source: ${alert.source?.label ?? 'official warning'}. '
          'Since ${formatClock(alert.startedAt)}, until ${formatClock(alert.expiresAt)}.',
          style: style,
        ),
        if (url != null)
          InkWell(
            onTap: () => openLink(context, url),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                spacing: 5,
                children: [
                  Flexible(
                    child: Text('Open the official warning', style: style?.copyWith(fontWeight: FontWeight.w700)),
                  ),
                  Icon(Icons.open_in_new, size: 14, color: style?.color),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

/// The running alerts, or one quiet line when there is none. The newest is open
/// and the others are folded; [compact] folds all of them, for a page where other
/// work comes first.
class ActiveAlerts extends StatelessWidget {
  const ActiveAlerts(this.alerts, {super.key, this.compact = false});
  final List<EmergencyAlert> alerts;
  final bool compact;

  @override
  Widget build(BuildContext context) => alerts.isEmpty
      ? const InfoBanner(
          kind: BannerKind.success,
          icon: Icons.verified_user_outlined,
          message: 'There is no disaster alert right now.',
        )
      : Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 10,
          children: [
            for (final (i, alert) in alerts.indexed)
              _AlertCard(alert, key: ValueKey(alert.id), compact: compact || i > 0),
          ],
        );
}

class _AlertCard extends StatefulWidget {
  const _AlertCard(this.alert, {super.key, required this.compact});
  final EmergencyAlert alert;
  final bool compact;

  @override
  State<_AlertCard> createState() => _AlertCardState();
}

class _AlertCardState extends State<_AlertCard> {
  late bool _open = !widget.compact;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final alert = widget.alert;
    final tone = Tone.of(context, AppColors.rose);
    final strong = theme.textTheme.titleSmall?.copyWith(color: tone.text);
    final head = Padding(
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 12,
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(color: const Color(0xFFC8193F), borderRadius: BorderRadius.circular(10)),
            child: Icon(alert.kind.icon, size: 22, color: Colors.white),
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 6,
              children: [
                Semantics(
                  header: true,
                  child: Text(alert.title, style: theme.textTheme.titleMedium?.copyWith(color: tone.text)),
                ),
                if (alert.isPractice) const Pill(label: 'Practice, not real', color: AppColors.slate, dense: true),
              ],
            ),
          ),
          if (widget.compact) Icon(_open ? Icons.expand_less : Icons.expand_more, color: tone.text),
        ],
      ),
    );
    return Card(
      color: Color.alphaBlend(tone.background, theme.colorScheme.surface),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.card),
        side: BorderSide(color: tone.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (widget.compact) InkWell(onTap: () => setState(() => _open = !_open), child: head) else head,
          if (_open)
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(alert.message, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45, color: tone.text)),
                  if (alert.kind != null) ...[
                    const SizedBox(height: 14),
                    Text('What to do now', style: strong),
                    const SizedBox(height: 6),
                    NumberedLines(alert.kind!.precautions, color: tone.text),
                  ],
                  const SizedBox(height: 14),
                  AlertFacts(alert, color: tone.text),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// The precautions for every disaster, to read before anything happens. Part
/// of the app, so it is there without a connection.
class SafetyAdvice extends StatefulWidget {
  const SafetyAdvice({super.key});

  @override
  State<SafetyAdvice> createState() => _SafetyAdviceState();
}

class _SafetyAdviceState extends State<SafetyAdvice> {
  EmergencyKind _kind = EmergencyKind.flood;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SectionCard(
      title: 'What to do in a disaster',
      icon: Icons.verified_user_outlined,
      subtitle: 'Read it before you need it. It works without internet.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          KindChips(selected: _kind, onSelect: (kind) => setState(() => _kind = kind)),
          const SizedBox(height: 14),
          Text(_kind.label, style: theme.textTheme.titleMedium),
          const SizedBox(height: 8),
          NumberedLines(_kind.precautions),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              style: TextButton.styleFrom(padding: EdgeInsets.zero),
              onPressed: () => openLink(context, _kind.guideUrl),
              icon: const Icon(Icons.open_in_new, size: 16),
              label: const Text('Public guide: Ready.gov'),
            ),
          ),
        ],
      ),
    );
  }
}

/// One button for each disaster.
class KindChips extends StatelessWidget {
  const KindChips({super.key, this.selected, required this.onSelect});
  final EmergencyKind? selected;

  /// Null disables the buttons.
  final ValueChanged<EmergencyKind>? onSelect;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Wrap(
      spacing: 8,
      runSpacing: 2,
      children: [
        for (final kind in EmergencyKind.values)
          ChoiceChip(
            selected: kind == selected,
            showCheckmark: false,
            selectedColor: scheme.primary,
            avatar: Icon(kind.icon, size: 18, color: kind == selected ? scheme.onPrimary : scheme.primary),
            label: Text(kind.label),
            labelStyle: Theme.of(context).textTheme.labelLarge
                ?.copyWith(color: kind == selected ? scheme.onPrimary : scheme.onSurface),
            onSelected: onSelect == null ? null : (_) => onSelect!(kind),
          ),
      ],
    );
  }
}

/// The last alerts, so people see that the system works and what it said.
class AlertHistory extends StatelessWidget {
  const AlertHistory({super.key});

  @override
  Widget build(BuildContext context) => LiveList<EmergencyAlert>(
    quiet: true,
    fetch: (count) => context.read<Services>().emergency.alerts(count: count),
    builder: (context, page, more) => page.items.isEmpty
        ? const SizedBox.shrink()
        : SectionCard(
            title: 'Alerts so far',
            icon: Icons.history,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final (i, alert) in page.items.indexed) ...[
                  if (i > 0) const Divider(),
                  HistoryRow(
                    icon: alert.kind.icon,
                    title: alert.title,
                    subtitle: formatDateTime(alert.announcedAt ?? alert.startedAt),
                    badge: alert.isActive
                        ? const Pill(label: 'Active', color: AppColors.rose, dense: true)
                        : const Pill(label: 'Over', color: AppColors.slate, dense: true),
                  ),
                ],
                if (more != null) ...[const SizedBox(height: 8), more],
              ],
            ),
          ),
  );
}

/// One past thing in a card: what, when, and how it ended.
class HistoryRow extends StatelessWidget {
  const HistoryRow({super.key, required this.icon, required this.title, required this.subtitle, required this.badge});
  final IconData icon;
  final String title;
  final String subtitle;
  final Widget badge;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 11),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 10,
        children: [
          Icon(icon, size: 19, color: muted),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 3,
              children: [
                Text(title, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                Text(subtitle, style: theme.textTheme.bodySmall?.copyWith(color: muted)),
              ],
            ),
          ),
          badge,
        ],
      ),
    );
  }
}
