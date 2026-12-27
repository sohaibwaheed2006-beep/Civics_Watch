// The administrator's first page: the numbers of all reports, and the open
// reports that matter most. Each number opens the reports it counted.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../models/analytics.dart';
import '../../models/report.dart';
import '../../models/report_view.dart';
import '../../services/report_service.dart';
import '../../services/services.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/report_tile.dart';
import '../emergency/alert_parts.dart';

class _AdminHomeData {
  const _AdminHomeData({required this.analytics, required this.unassigned, required this.priority});
  final AnalyticsSummary analytics;

  /// Open reports nobody has been given. Null when the count did not load.
  final int? unassigned;
  final List<Report> priority;
}

class AdminHomeScreen extends StatefulWidget {
  const AdminHomeScreen({super.key});

  @override
  State<AdminHomeScreen> createState() => _AdminHomeScreenState();
}

class _AdminHomeScreenState extends State<AdminHomeScreen> {
  final _loader = GlobalKey<AsyncLoaderState<_AdminHomeData>>();

  Future<_AdminHomeData> _load() async {
    final s = context.read<Services>();
    // Analytics is the point of the page; the rest degrades to empty.
    final results = await Future.wait<Object?>([
      s.analytics.summary(),
      s.reports
          .list(const ReportQuery(pageSize: 1, view: ReportView.unassigned))
          .then<Object?>((p) => p.totalItems, onError: (_) => null),
      s.reports
          .list(const ReportQuery(pageSize: 5, view: ReportView.unfinished, sortBy: 'priority'))
          .then<Object?>((p) => p.items, onError: (_) => const <Report>[]),
    ]);
    return _AdminHomeData(
      analytics: results[0]! as AnalyticsSummary,
      unassigned: results[1] as int?,
      priority: results[2]! as List<Report>,
    );
  }

  Future<void> _open(String location) async {
    await context.push(location);
    _loader.currentState?.reload();
  }

  void _openReports([ReportView? view]) =>
      context.go(view == null ? '/admin/reports' : '/admin/reports?view=${view.value}');

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Operations dashboard')),
      body: AsyncLoader<_AdminHomeData>(
        key: _loader,
        load: _load,
        errorTitle: 'Could not load the dashboard',
        builder: (context, data, reload) {
          final a = data.analytics;
          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
              children: [
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  clipBehavior: Clip.none,
                  child: Row(
                    children: [
                      for (final (label, icon, path) in const [
                        ('Review reports', Icons.assignment_outlined, '/admin/reports'),
                        ('Dispatch', Icons.local_shipping_outlined, '/admin/more/assignments'),
                        ('Departments', Icons.apartment_outlined, '/admin/more/departments'),
                        ('Users', Icons.group_outlined, '/admin/more/users'),
                        ('Analytics', Icons.analytics_outlined, '/admin/more/analytics'),
                      ]) ...[
                        ActionChip(avatar: Icon(icon, size: 18), label: Text(label), onPressed: () => context.go(path)),
                        const SizedBox(width: 8),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                const SosLine(),
                const SizedBox(height: 14),
                KpiGrid(
                  children: [
                    KpiTile(
                      label: 'Total reports',
                      value: '${a.totalReports}',
                      icon: Icons.description_outlined,
                      color: AppColors.slate,
                      onTap: _openReports,
                    ),
                    KpiTile(
                      label: 'Awaiting review',
                      value: '${a.count(ReportView.waiting)}',
                      icon: Icons.schedule,
                      color: AppColors.amber,
                      onTap: () => _openReports(ReportView.waiting),
                    ),
                    KpiTile(
                      label: 'Needs a worker',
                      value: '${data.unassigned ?? '–'}',
                      icon: Icons.person_add_alt,
                      color: AppColors.indigo,
                      onTap: () => _openReports(ReportView.unassigned),
                    ),
                    KpiTile(
                      label: 'With a worker',
                      value: '${a.count(ReportView.working)}',
                      icon: Icons.construction,
                      color: AppColors.blue,
                      onTap: () => _openReports(ReportView.working),
                    ),
                    KpiTile(
                      label: 'Past deadline',
                      value: '${a.overdueReports}',
                      icon: Icons.alarm,
                      color: AppColors.rose,
                      onTap: () => _openReports(ReportView.overdue),
                    ),
                    KpiTile(
                      label: 'Resolved',
                      value: '${a.count(ReportView.resolved)}',
                      icon: Icons.check_circle_outline,
                      color: AppColors.emerald,
                      onTap: () => _openReports(ReportView.resolved),
                    ),
                  ],
                ),
                SectionHeader('Priority issues', action: 'View all', onAction: _openReports),
                if (data.priority.isEmpty)
                  const Card(
                    child: EmptyState(
                      icon: Icons.task_alt,
                      title: 'No open reports',
                      message: 'New reports show up here as citizens send them in.',
                    ),
                  )
                else
                  for (final r in data.priority) ...[
                    ReportTile(
                      report: r,
                      showWorker: true,
                      showDeadline: true,
                      onTap: () => _open('/admin/report/${r.id}'),
                    ),
                    const SizedBox(height: 10),
                  ],
              ],
            ),
          );
        },
      ),
    );
  }
}
