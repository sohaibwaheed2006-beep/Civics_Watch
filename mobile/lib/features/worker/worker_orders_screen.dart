// All work orders of the signed-in worker, with tabs for how far they are.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../models/report.dart';
import '../../models/report_view.dart';
import '../../services/report_service.dart';
import '../../services/services.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/paged_list.dart';
import '../../ui/widgets/pill_tabs.dart';
import '../../ui/widgets/report_tile.dart';

class WorkerOrdersScreen extends StatefulWidget {
  const WorkerOrdersScreen({super.key, this.view});

  /// What the list is narrowed to, from its address. Null shows everything.
  final ReportView? view;

  @override
  State<WorkerOrdersScreen> createState() => _WorkerOrdersScreenState();
}

class _WorkerOrdersScreenState extends State<WorkerOrdersScreen> {
  int _version = 0;

  static const _tabs = [
    PillTab<ReportView?>(null, 'All'),
    PillTab<ReportView?>(ReportView.toStart, 'To do'),
    PillTab<ReportView?>(ReportView.inProgress, 'In progress'),
    PillTab<ReportView?>(ReportView.overdue, 'Overdue'),
    PillTab<ReportView?>(ReportView.resolved, 'Completed'),
  ];

  Future<void> _open(int id) async {
    await context.push('/worker/order/$id');
    if (mounted) setState(() => _version++);
  }

  @override
  Widget build(BuildContext context) {
    final service = context.read<Services>().reports;
    final view = widget.view;
    return Scaffold(
      appBar: AppBar(title: const Text('Work orders')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
            child: PillTabs<ReportView?>(
              tabs: _tabs,
              selected: (v) => v == view,
              onChanged: (v) => context.go(v == null ? '/worker/orders' : '/worker/orders?view=${v.value}'),
              minSlot: 96,
            ),
          ),
          Expanded(
            child: PagedList<Report>(
              key: ValueKey('${view?.value}|$_version'),
              // Most urgent first; the backend scopes the list to this worker.
              fetch: (page) => service.list(ReportQuery(page: page, view: view, sortBy: 'priority')),
              itemBuilder: (context, r) => ReportTile(report: r, showDeadline: true, onTap: () => _open(r.id)),
              empty: EmptyState(
                icon: view == ReportView.overdue ? Icons.task_alt : Icons.handyman_outlined,
                title: switch (view) {
                  null => 'No work orders yet',
                  ReportView.toStart => 'Nothing is waiting for you',
                  ReportView.inProgress => 'No orders in progress',
                  ReportView.overdue => 'Nothing is overdue',
                  _ => 'No completed orders yet',
                },
                message: view == ReportView.overdue
                    ? 'Every open order is still inside its deadline.'
                    : 'Orders dispatched to you will appear here.',
              ),
            ),
          ),
        ],
      ),
    );
  }
}
