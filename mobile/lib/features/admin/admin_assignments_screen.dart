// Dispatch: how much each field worker has to do, and all open work orders
// with the nearest deadline first.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../models/paged.dart';
import '../../models/report.dart';
import '../../models/report_view.dart';
import '../../models/user.dart';
import '../../services/report_service.dart';
import '../../services/services.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../../ui/widgets/report_tile.dart';

class _JobsData {
  const _JobsData(this.jobs, this.workers);

  /// Open jobs that have a worker, nearest deadline first.
  final List<Report> jobs;
  final List<User> workers;
}

/// Who is working on what, and how much each worker has on.
class AdminAssignmentsScreen extends StatefulWidget {
  const AdminAssignmentsScreen({super.key});

  @override
  State<AdminAssignmentsScreen> createState() => _AdminAssignmentsScreenState();
}

class _AdminAssignmentsScreenState extends State<AdminAssignmentsScreen> {
  final _loader = GlobalKey<AsyncLoaderState<_JobsData>>();
  int? _workerId;

  Future<_JobsData> _load() async {
    final s = context.read<Services>();
    final results = await Future.wait<Object>([
      s.reports.list(
        const ReportQuery(pageSize: 100, view: ReportView.unfinished, sortBy: 'deadline_at', descending: false),
      ),
      s.users.workers().catchError((_) => <User>[]),
    ]);
    final reports = (results[0] as Paged<Report>).items;
    return _JobsData(
      reports.where((r) => r.assignedWorkerId != null && r.status.isOpen).toList(),
      results[1] as List<User>,
    );
  }

  Future<void> _open(int id) async {
    await context.push('/admin/report/$id');
    _loader.currentState?.reload();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Dispatch & assignments')),
      body: AsyncLoader<_JobsData>(
        key: _loader,
        load: _load,
        errorTitle: 'Could not load the work orders',
        builder: (context, data, reload) {
          final open = <int, int>{};
          final late = <int, int>{};
          for (final r in data.jobs) {
            final id = r.assignedWorkerId!;
            open[id] = (open[id] ?? 0) + 1;
            if (r.isOverdue) late[id] = (late[id] ?? 0) + 1;
          }
          final workers = [...data.workers]..sort((a, b) => (open[b.id] ?? 0).compareTo(open[a.id] ?? 0));
          final busiest = open.values.fold(1, (m, n) => n > m ? n : m);
          final jobs = _workerId == null ? data.jobs : data.jobs.where((r) => r.assignedWorkerId == _workerId).toList();

          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
              children: [
                if (workers.isNotEmpty)
                  SectionCard(
                    title: 'Crew workload',
                    icon: Icons.engineering_outlined,
                    subtitle: 'Open work orders for each field worker.',
                    child: Column(
                      children: [
                        for (final w in workers)
                          _Load(name: w.fullName, open: open[w.id] ?? 0, late: late[w.id] ?? 0, max: busiest),
                      ],
                    ),
                  ),
                SectionHeader('Work orders (${data.jobs.length})'),
                if (workers.length > 1) ...[
                  PillTabs<int?>(
                    tabs: [
                      PillTab<int?>(null, 'All', count: data.jobs.length),
                      for (final w in workers)
                        if ((open[w.id] ?? 0) > 0) PillTab<int?>(w.id, w.fullName.split(' ').first, count: open[w.id]),
                    ],
                    selected: (id) => id == _workerId,
                    onChanged: (id) => setState(() => _workerId = id),
                    minSlot: 92,
                  ),
                  const SizedBox(height: 12),
                ],
                if (jobs.isEmpty)
                  Card(
                    child: EmptyState(
                      icon: Icons.local_shipping_outlined,
                      title: 'No open work orders',
                      message: _workerId == null
                          ? 'Assign a report to a field worker and it shows up here.'
                          : 'This field worker has nothing open.',
                    ),
                  )
                else
                  for (final r in jobs) ...[
                    ReportTile(report: r, showWorker: true, showDeadline: true, onTap: () => _open(r.id)),
                    const SizedBox(height: 10),
                  ],
                if (data.jobs.length >= 100)
                  Text(
                    'Only the 100 nearest deadlines are listed.',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// One worker's open orders as a bar, with overdue ones in red at the start.
class _Load extends StatelessWidget {
  const _Load({required this.name, required this.open, required this.late, required this.max});
  final String name;
  final int open;
  final int late;
  final int max;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    return MergeSemantics(
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          children: [
            UserAvatar(name: name, role: Role.worker, radius: 18),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(name, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        late == 0 ? '$open active' : '$open active, $late overdue',
                        style: theme.textTheme.labelMedium?.copyWith(
                          color: late == 0 ? scheme.onSurfaceVariant : Tone.of(context, AppColors.rose).text,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Container(
                    height: 8,
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: scheme.surfaceContainerHigh,
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: FractionallySizedBox(
                      alignment: Alignment.centerLeft,
                      widthFactor: max == 0 ? 0 : open / max,
                      child: Row(
                        children: [
                          if (late > 0) ...[
                            Expanded(
                              flex: late,
                              child: const ColoredBox(color: AppColors.rose, child: SizedBox.expand()),
                            ),
                            SizedBox(
                              width: 2,
                              child: ColoredBox(color: scheme.surface, child: const SizedBox.expand()),
                            ),
                          ],
                          if (open > late)
                            Expanded(
                              flex: open - late,
                              child: ColoredBox(color: scheme.primary, child: const SizedBox.expand()),
                            ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
