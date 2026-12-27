// All reports, with a search and filters for status, category and priority.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../models/report.dart';
import '../../models/report_view.dart';
import '../../services/report_service.dart';
import '../../services/services.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/filters.dart';
import '../../ui/widgets/paged_list.dart';
import '../../ui/widgets/report_tile.dart';

class AdminReportsScreen extends StatefulWidget {
  const AdminReportsScreen({super.key, this.view});

  /// What the list is narrowed to, from its address. Null shows everything.
  final ReportView? view;

  @override
  State<AdminReportsScreen> createState() => _AdminReportsScreenState();
}

class _AdminReportsScreenState extends State<AdminReportsScreen> {
  String _search = '';
  ReportCategory? _category;
  ReportPriority? _priority;
  bool _urgentFirst = false;
  int _version = 0;
  int? _total;

  static const _views = [
    ReportView.waiting,
    ReportView.unassigned,
    ReportView.working,
    ReportView.overdue,
    ReportView.submitted,
    ReportView.underReview,
    ReportView.assigned,
    ReportView.inProgress,
    ReportView.reopened,
    ReportView.resolved,
    ReportView.rejected,
  ];

  Future<void> _open(int id) async {
    await context.push('/admin/report/$id');
    if (mounted) setState(() => _version++);
  }

  @override
  Widget build(BuildContext context) {
    final service = context.read<Services>().reports;
    final view = widget.view;
    final unfiltered = _search.isEmpty && view == null && _category == null && _priority == null;
    final key = '$_search|${view?.value}|${_category?.value}|${_priority?.value}|$_urgentFirst|$_version';
    return Scaffold(
      appBar: AppBar(title: Text(_total == null ? 'Reports' : 'Reports ($_total)')),
      body: Column(
        children: [
          SearchFilterBar(
            hint: 'Search title, description, address or number',
            onSearch: (v) => setState(() => _search = v),
            filters: [
              FilterMenuChip<ReportView>(
                label: 'Status',
                allLabel: 'All statuses',
                value: view,
                options: _views,
                optionLabel: (v) => v.label,
                onChanged: (v) => context.go(v == null ? '/admin/reports' : '/admin/reports?view=${v.value}'),
              ),
              FilterMenuChip<ReportCategory>(
                label: 'Category',
                allLabel: 'All categories',
                value: _category,
                options: ReportCategory.values,
                optionLabel: (c) => c.label,
                onChanged: (v) => setState(() => _category = v),
              ),
              FilterMenuChip<ReportPriority>(
                label: 'Priority',
                allLabel: 'All priorities',
                value: _priority,
                options: ReportPriority.values,
                optionLabel: (p) => p.label,
                onChanged: (v) => setState(() => _priority = v),
              ),
              FilterMenuChip<bool>(
                label: 'Newest first',
                allLabel: 'Newest first',
                value: _urgentFirst ? true : null,
                options: const [true],
                optionLabel: (_) => 'Most urgent first',
                onChanged: (v) => setState(() => _urgentFirst = v ?? false),
              ),
            ],
          ),
          Expanded(
            child: PagedList<Report>(
              key: ValueKey(key),
              fetch: (page) => service.list(
                ReportQuery(
                  page: page,
                  search: _search,
                  view: view,
                  category: _category,
                  priority: _priority,
                  sortBy: _urgentFirst ? 'priority' : 'created_at',
                ),
              ),
              onLoaded: (total) => setState(() => _total = total),
              itemBuilder: (context, r) => ReportTile(
                report: r,
                showWorker: true,
                showDeadline: view == ReportView.overdue,
                onTap: () => _open(r.id),
              ),
              empty: EmptyState(
                icon: unfiltered ? Icons.assignment_outlined : Icons.search_off,
                title: unfiltered ? 'No reports yet' : 'No matching reports',
                message: unfiltered
                    ? 'Reports from citizens show up here as they come in.'
                    : 'Try a different search, or clear a filter.',
              ),
            ),
          ),
        ],
      ),
    );
  }
}
