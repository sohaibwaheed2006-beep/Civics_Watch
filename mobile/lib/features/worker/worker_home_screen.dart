// The field worker's first page: their open work, the most urgent first, and
// their numbers.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/department.dart';
import '../../models/paged.dart';
import '../../models/report.dart';
import '../../models/report_view.dart';
import '../../services/report_service.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hero_card.dart';
import '../../ui/widgets/maps.dart';
import '../../ui/widgets/net_image.dart';
import '../../ui/widgets/skeleton.dart';
import '../emergency/alert_parts.dart';

class _WorkerHomeData {
  const _WorkerHomeData(this.orders, this.departmentName);
  final Paged<Report> orders;
  final String? departmentName;
}

/// Most pressing first: overdue, then priority, then nearest deadline.
List<Report> sortByUrgency(Iterable<Report> reports) {
  final list = reports.toList();
  list.sort((a, b) {
    if (a.isOverdue != b.isOverdue) return a.isOverdue ? -1 : 1;
    final p = b.priority.index.compareTo(a.priority.index);
    if (p != 0) return p;
    final ad = a.deadlineAt, bd = b.deadlineAt;
    if (ad != null && bd != null) return ad.compareTo(bd);
    if (ad != null) return -1;
    if (bd != null) return 1;
    return b.createdAt.compareTo(a.createdAt);
  });
  return list;
}

class WorkerHomeScreen extends StatefulWidget {
  const WorkerHomeScreen({super.key});

  @override
  State<WorkerHomeScreen> createState() => _WorkerHomeScreenState();
}

class _WorkerHomeScreenState extends State<WorkerHomeScreen> {
  final _loader = GlobalKey<AsyncLoaderState<_WorkerHomeData>>();

  Future<_WorkerHomeData> _load() async {
    final services = context.read<Services>();
    final deptId = context.read<AuthController>().user?.departmentId;
    final results = await Future.wait<Object?>([
      // GET /reports is scoped to the worker's own orders for a worker token.
      services.reports.list(const ReportQuery(pageSize: 100)),
      deptId == null
          ? Future<Object?>.value(null)
          : services.departments.list(includeInactive: true).then<Object?>((v) => v, onError: (_) => null),
    ]);
    final departments = results[1] as List<Department>?;
    return _WorkerHomeData(results[0] as Paged<Report>, departments?.where((d) => d.id == deptId).firstOrNull?.name);
  }

  Future<void> _open(int id) async {
    await context.push('/worker/order/$id');
    _loader.currentState?.reload();
  }

  void _openOrders([ReportView? view]) =>
      context.go(view == null ? '/worker/orders' : '/worker/orders?view=${view.value}');

  @override
  Widget build(BuildContext context) {
    final name = context.watch<AuthController>().user?.fullName ?? 'Technician';
    return Scaffold(
      appBar: AppBar(title: const BrandTitle()),
      body: AsyncLoader<_WorkerHomeData>(
        key: _loader,
        load: _load,
        skeleton: const PageSkeleton(hero: true),
        builder: (context, data, reload) {
          final orders = data.orders.items;
          int count(ReportView view) => orders.where(view.matches).length;
          final open = sortByUrgency(orders.where((r) => r.status.isOpen));

          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 32),
              children: [
                HeroCard(
                  photo: 'assets/photos/hero/worker-hero.webp',
                  colors: const (Color(0xFF78350F), Color(0xFF1C1208)),
                  accent: const Color(0xFFFDE68A),
                  chip: 'Field technician · ${data.departmentName ?? 'Field operations'}',
                  title: 'Welcome, $name!',
                  message:
                      'Your dispatched work orders. Check the details, get directions, '
                      'and log your fix from the field.',
                  actions: [
                    FilledButton.icon(
                      style: HeroCard.filled(const Color(0xFF78350F)),
                      onPressed: _openOrders,
                      icon: const Icon(Icons.handyman_outlined, size: 18),
                      label: Text('Orders (${data.orders.totalItems})'),
                    ),
                    OutlinedButton.icon(
                      style: HeroCard.outlined(),
                      onPressed: () => context.go('/worker/map'),
                      icon: const Icon(Icons.map_outlined, size: 18),
                      label: const Text('Field map'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                const SosLine(),
                const SizedBox(height: 14),
                KpiGrid(
                  children: [
                    KpiTile(
                      label: 'Awaiting action',
                      value: '${count(ReportView.toStart)}',
                      icon: Icons.schedule,
                      color: AppColors.amber,
                      onTap: () => _openOrders(ReportView.toStart),
                    ),
                    KpiTile(
                      label: 'In progress',
                      value: '${count(ReportView.inProgress)}',
                      icon: Icons.construction,
                      color: AppColors.teal,
                      onTap: () => _openOrders(ReportView.inProgress),
                    ),
                    KpiTile(
                      label: 'Completed',
                      value: '${count(ReportView.resolved)}',
                      icon: Icons.check_circle_outline,
                      color: AppColors.emerald,
                      onTap: () => _openOrders(ReportView.resolved),
                    ),
                    KpiTile(
                      label: 'Overdue',
                      value: '${count(ReportView.overdue)}',
                      icon: Icons.alarm,
                      color: AppColors.rose,
                      onTap: () => _openOrders(ReportView.overdue),
                    ),
                  ],
                ),
                SectionHeader(
                  'Immediate action orders',
                  action: orders.isEmpty ? null : 'All orders',
                  onAction: _openOrders,
                ),
                if (open.isEmpty)
                  const Card(
                    child: EmptyState(
                      icon: Icons.task_alt,
                      title: 'All work orders are done',
                      message: 'New jobs will appear here as soon as an administrator assigns them to you.',
                    ),
                  )
                else
                  for (final r in open.take(3)) ...[
                    _OrderCard(report: r, onOpen: () => _open(r.id)),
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

class _OrderCard extends StatelessWidget {
  const _OrderCard({required this.report, required this.onOpen});
  final Report report;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  ReportThumb(report, size: 56),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          report.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.titleSmall,
                        ),
                        const SizedBox(height: 2),
                        Text(report.category.label, style: muted),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  StatusBadge(report.status, dense: true),
                  PriorityBadge(report.priority, dense: true),
                  if (report.deadlineAt != null)
                    Pill(
                      label: formatDeadline(report.deadlineAt),
                      color: report.isOverdue ? AppColors.rose : AppColors.amber,
                      icon: Icons.alarm,
                      dense: true,
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Icon(Icons.place_outlined, size: 15, color: theme.colorScheme.onSurfaceVariant),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(report.place, maxLines: 1, overflow: TextOverflow.ellipsis, style: muted),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => openInMaps(context, report.latitude, report.longitude, directions: true),
                      icon: const Icon(Icons.navigation_outlined, size: 18),
                      label: const Text('Navigate'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(onPressed: onOpen, child: const Text('Open order')),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
