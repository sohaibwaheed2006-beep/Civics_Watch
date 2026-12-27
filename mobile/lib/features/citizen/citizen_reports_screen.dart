// The citizen's own reports, with a search and a filter for the status.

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

class CitizenReportsScreen extends StatefulWidget {
  const CitizenReportsScreen({super.key, this.view});

  /// What the list is narrowed to, from its address. Null shows everything.
  final ReportView? view;

  @override
  State<CitizenReportsScreen> createState() => _CitizenReportsScreenState();
}

class _CitizenReportsScreenState extends State<CitizenReportsScreen> {
  String _search = '';
  int _version = 0;

  static const _views = [
    ReportView.waiting,
    ReportView.working,
    ReportView.reopened,
    ReportView.resolved,
    ReportView.rejected,
  ];

  Future<void> _open(String location) async {
    await context.push(location);
    if (mounted) setState(() => _version++);
  }

  @override
  Widget build(BuildContext context) {
    final service = context.read<Services>().reports;
    final view = widget.view;
    final unfiltered = _search.isEmpty && view == null;
    return Scaffold(
      appBar: AppBar(title: const Text('My reports')),
      floatingActionButton: FloatingActionButton.extended(
        // Tabs stay alive in an IndexedStack, so two FABs can coexist; a
        // shared default hero tag would clash on navigation.
        heroTag: null,
        onPressed: () => _open('/citizen/new-report'),
        icon: const Icon(Icons.add_a_photo_outlined),
        label: const Text('Report issue'),
      ),
      body: Column(
        children: [
          SearchFilterBar(
            hint: 'Search my reports',
            onSearch: (v) => setState(() => _search = v),
            filters: [
              FilterMenuChip<ReportView>(
                label: 'Status',
                allLabel: 'All statuses',
                value: view,
                options: _views,
                optionLabel: (v) => v.label,
                onChanged: (v) => context.go(v == null ? '/citizen/reports' : '/citizen/reports?view=${v.value}'),
              ),
            ],
          ),
          Expanded(
            child: PagedList<Report>(
              key: ValueKey('$_search|${view?.value}|$_version'),
              fetch: (page) => service.list(ReportQuery(page: page, search: _search, view: view)),
              itemBuilder: (context, r) => ReportTile(report: r, onTap: () => _open('/citizen/report/${r.id}')),
              empty: EmptyState(
                icon: unfiltered ? Icons.assignment_outlined : Icons.search_off,
                title: unfiltered ? 'No reports yet' : 'No matching reports',
                message: unfiltered
                    ? 'Reports you submit appear here so you can follow their progress.'
                    : 'Try a different search or status.',
              ),
            ),
          ),
        ],
      ),
    );
  }
}
