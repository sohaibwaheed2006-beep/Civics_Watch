import 'package:material_ui/material_ui.dart';

import '../../core/formatters.dart';
import '../../models/report.dart';
import '../meta.dart';
import '../theme.dart';
import 'common.dart';
import 'motion.dart';

/// The lifecycle stepper plus the server's status history (with notes).
class StatusTimeline extends StatefulWidget {
  const StatusTimeline({super.key, required this.report, this.history = const []});

  final Report report;
  final List<StatusHistoryEntry> history;

  @override
  State<StatusTimeline> createState() => _StatusTimelineState();
}

class _StatusTimelineState extends State<StatusTimeline> {
  /// Longer histories start folded to the latest entries.
  static const _short = 4;
  bool _all = false;

  // A reopened report is back with the city for another look.
  int get _current => switch (widget.report.status) {
    ReportStatus.submitted => 0,
    ReportStatus.underReview || ReportStatus.reopened => 1,
    ReportStatus.assigned => 2,
    ReportStatus.inProgress => 3,
    ReportStatus.resolved => 4,
    ReportStatus.rejected => -1,
  };

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    final report = widget.report;
    final latest = widget.history.reversed.toList();
    final shown = _all ? latest : latest.take(_short).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (report.status == ReportStatus.rejected)
          const InfoBanner(
            kind: BannerKind.error,
            title: 'Report closed without a repair',
            message: 'It was a duplicate, could not be verified, or is not something the city is responsible for.',
          )
        else ...[
          if (report.status == ReportStatus.reopened)
            const Padding(
              padding: EdgeInsets.only(bottom: 14),
              child: InfoBanner(
                kind: BannerKind.warning,
                title: 'Reopened',
                message: 'The problem came back or was not fully fixed, so the city is looking at it again.',
              ),
            ),
          _Stepper(current: _current, reopened: report.status == ReportStatus.reopened),
        ],
        const SizedBox(height: 16),
        Wrap(
          spacing: 16,
          runSpacing: 6,
          children: [
            Text('Created ${formatDateTime(report.createdAt)}', style: muted),
            Text('Updated ${formatDateTime(report.updatedAt)}', style: muted),
            if (report.deadlineAt != null)
              Text(
                'Target ${formatDateTime(report.deadlineAt)}'
                '${report.status.isOpen ? ' (${formatDeadline(report.deadlineAt).toLowerCase()})' : ''}',
                style: muted?.copyWith(
                  color: report.status.isOpen
                      ? Tone.of(context, report.isOverdue ? AppColors.rose : AppColors.amber).text
                      : null,
                  fontWeight: FontWeight.w600,
                ),
              ),
          ],
        ),
        if (latest.isNotEmpty) ...[
          const SizedBox(height: 16),
          const Divider(),
          const SizedBox(height: 14),
          Text('Activity', style: theme.textTheme.titleSmall),
          const SizedBox(height: 10),
          AnimatedSize(
            duration: reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 220),
            curve: Curves.easeOutCubic,
            alignment: Alignment.topCenter,
            child: Column(
              children: [
                for (final (i, entry) in shown.indexed) _HistoryRow(entry: entry, last: i == shown.length - 1),
              ],
            ),
          ),
          if (latest.length > _short)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                style: TextButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 4)),
                onPressed: () => setState(() => _all = !_all),
                icon: Icon(_all ? Icons.expand_less : Icons.expand_more, size: 20),
                label: Text(_all ? 'Show less' : 'Show all ${latest.length} updates'),
              ),
            ),
        ],
      ],
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({required this.current, required this.reopened});
  final int current;
  final bool reopened;

  static const _steps = [
    ReportStatus.submitted,
    ReportStatus.underReview,
    ReportStatus.assigned,
    ReportStatus.inProgress,
    ReportStatus.resolved,
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final primary = scheme.primary;
    final inactive = scheme.surfaceContainerHighest;
    final last = _steps.length - 1;
    final status = _steps[current];
    return Semantics(
      label: 'Step ${current + 1} of ${_steps.length}: ${reopened ? ReportStatus.reopened.label : status.label}',
      excludeSemantics: true,
      child: MediaQuery(
        // Five labels share the width: the status badge above has full-size text.
        data: MediaQuery.of(context).copyWith(textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.15)),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final (i, step) in _steps.indexed)
              Expanded(
                child: Builder(
                  builder: (context) {
                    final here = i == current;
                    // The last step is an end, not something still going on.
                    final done = i < current || (here && i == last);
                    final shown = here && reopened ? ReportStatus.reopened : step;
                    return Column(
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Container(
                                height: 2.5,
                                color: i == 0 ? Colors.transparent : (i <= current ? primary : inactive),
                              ),
                            ),
                            Container(
                              width: 32,
                              height: 32,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: done
                                    ? primary
                                    : here
                                    ? primary.withValues(alpha: 0.1)
                                    : scheme.surface,
                                border: Border.all(color: i <= current ? primary : inactive, width: 2),
                              ),
                              child: Icon(
                                done ? Icons.check : shown.icon,
                                size: 16,
                                color: done ? scheme.onPrimary : (here ? primary : scheme.outline),
                              ),
                            ),
                            Expanded(
                              child: Container(
                                height: 2.5,
                                color: i == last ? Colors.transparent : (i < current ? primary : inactive),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(
                          shown.label,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 11,
                            height: 1.2,
                            fontWeight: here ? FontWeight.w800 : FontWeight.w500,
                            color: i <= current ? scheme.onSurface : scheme.onSurfaceVariant,
                          ),
                        ),
                      ],
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _HistoryRow extends StatelessWidget {
  const _HistoryRow({required this.entry, required this.last});
  final StatusHistoryEntry entry;
  final bool last;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final dark = theme.brightness == Brightness.dark;
    final color = dark ? Color.lerp(entry.newStatus.color, Colors.white, 0.25)! : entry.newStatus.color;
    // Notes and reassignments are recorded without a change of stage.
    final from = entry.oldStatus == entry.newStatus ? null : entry.oldStatus;
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 10,
            child: Column(
              children: [
                const SizedBox(height: 5),
                Container(
                  width: 10,
                  height: 10,
                  decoration: BoxDecoration(color: color, shape: BoxShape.circle),
                ),
                if (!last)
                  Expanded(
                    child: Container(width: 1.5, margin: const EdgeInsets.only(top: 3), color: scheme.outlineVariant),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: last ? 0 : 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text.rich(
                    TextSpan(
                      children: [
                        if (from != null) ...[
                          TextSpan(text: from.label),
                          // An icon rather than "→": not every device font has the glyph.
                          const WidgetSpan(
                            alignment: PlaceholderAlignment.middle,
                            child: Padding(
                              padding: EdgeInsets.symmetric(horizontal: 4),
                              child: Icon(Icons.arrow_forward, size: 14),
                            ),
                          ),
                        ],
                        TextSpan(text: entry.newStatus.label),
                      ],
                    ),
                    semanticsLabel: from == null ? entry.newStatus.label : '${from.label} to ${entry.newStatus.label}',
                    style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600),
                  ),
                  if (entry.note != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(entry.note!, style: theme.textTheme.bodySmall?.copyWith(height: 1.4)),
                    ),
                  const SizedBox(height: 1),
                  Text(
                    formatDateTime(entry.createdAt),
                    style: theme.textTheme.labelSmall?.copyWith(color: scheme.onSurfaceVariant),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
