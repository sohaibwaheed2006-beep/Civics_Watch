import 'package:material_ui/material_ui.dart';

import '../../core/formatters.dart';
import '../../models/report.dart';
import '../theme.dart';
import 'common.dart';
import 'net_image.dart';

/// One report in a list.
class ReportTile extends StatelessWidget {
  const ReportTile({
    super.key,
    required this.report,
    required this.onTap,
    this.showWorker = false,
    this.showDeadline = false,
  });

  final Report report;
  final VoidCallback onTap;

  /// Admin lists show who it is assigned to.
  final bool showWorker;

  /// Lists of open work show when it is due. Overdue always shows.
  final bool showDeadline;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    final open = report.status.isOpen;

    Widget fact(IconData icon, String text) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 14, color: theme.colorScheme.onSurfaceVariant),
        const SizedBox(width: 4),
        Flexible(
          child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: muted),
        ),
      ],
    );

    return Card(
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        button: true,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ReportThumb(report),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Text(
                              report.title,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.titleSmall?.copyWith(height: 1.3),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(
                              '#${report.id}',
                              style: muted?.copyWith(fontFeatures: const [FontFeature.tabularFigures()]),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(
                        report.locationText ?? report.category.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: muted,
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          StatusBadge(report.status, dense: true),
                          PriorityBadge(report.priority, dense: true),
                          if (report.isOverdue)
                            Pill(
                              label: formatDeadline(report.deadlineAt),
                              color: AppColors.rose,
                              icon: Icons.alarm,
                              dense: true,
                            ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 12,
                        runSpacing: 4,
                        children: [
                          fact(Icons.schedule, formatRelative(report.createdAt)),
                          if (showWorker && (open || report.assignedWorkerName != null))
                            fact(Icons.engineering_outlined, report.assignedWorkerName ?? 'Unassigned'),
                          if (showDeadline && open && report.deadlineAt != null && !report.isOverdue)
                            fact(Icons.alarm, formatDeadline(report.deadlineAt)),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
