// The citizen's first page: report a problem, the numbers of their own
// reports, the latest ones, and what is new.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../models/app_notification.dart';
import '../../models/paged.dart';
import '../../models/report.dart';
import '../../models/report_view.dart';
import '../../services/report_service.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/async_loader.dart';
import '../../ui/widgets/brand.dart';
import '../../ui/widgets/category_grid.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/hero_card.dart';
import '../../ui/widgets/motion.dart';
import '../../ui/widgets/report_tile.dart';
import '../../ui/widgets/skeleton.dart';
import '../emergency/alert_parts.dart';

class _HomeData {
  const _HomeData(this.reports, this.notifications);
  final Paged<Report> reports;
  final List<AppNotification> notifications;
}

class CitizenHomeScreen extends StatefulWidget {
  const CitizenHomeScreen({super.key});

  @override
  State<CitizenHomeScreen> createState() => _CitizenHomeScreenState();
}

class _CitizenHomeScreenState extends State<CitizenHomeScreen> {
  final _loader = GlobalKey<AsyncLoaderState<_HomeData>>();

  Future<_HomeData> _load() async {
    final services = context.read<Services>();
    final results = await Future.wait<Object>([
      services.reports.list(const ReportQuery(pageSize: 100)),
      services.notifications.list(pageSize: 20).catchError((_) => <AppNotification>[]),
    ]);
    return _HomeData(results[0] as Paged<Report>, results[1] as List<AppNotification>);
  }

  Future<void> _open(String location) async {
    await context.push(location);
    _loader.currentState?.reload();
  }

  void _openReports([ReportView? view]) =>
      context.go(view == null ? '/citizen/reports' : '/citizen/reports?view=${view.value}');

  @override
  Widget build(BuildContext context) {
    final name = context.watch<AuthController>().user?.fullName ?? 'Resident';
    return Scaffold(
      appBar: AppBar(title: const BrandTitle()),
      floatingActionButton: FloatingActionButton.extended(
        // Tabs stay alive in an IndexedStack, so two FABs can coexist; a
        // shared default hero tag would clash on navigation.
        heroTag: null,
        onPressed: () => _open('/citizen/new-report'),
        icon: const Icon(Icons.add_a_photo_outlined),
        label: const Text('Report issue'),
      ),
      body: AsyncLoader<_HomeData>(
        key: _loader,
        load: _load,
        skeleton: const PageSkeleton(hero: true),
        builder: (context, data, reload) {
          final reports = data.reports.items;
          int count(ReportView view) => reports.where(view.matches).length;
          // Emergencies have their own section.
          final unread = data.notifications.where((n) => !n.isRead && !n.isEmergency).take(3).toList();

          return RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
              children: [
                HeroCard(
                  photo: 'assets/photos/hero/citizen-hero.webp',
                  colors: const (Color(0xFF115E59), AppColors.forest),
                  accent: const Color(0xFF99F6E4),
                  chip: 'Citizen community portal',
                  title: 'Hello, $name!',
                  message:
                      'Spot a hazard or broken infrastructure? Snap a photo, mark the spot, '
                      'and follow the repair.',
                  actions: [
                    Magnetic(
                      child: SubmitButton(
                        style: HeroCard.filled(AppColors.forest),
                        label: 'Report issue',
                        icon: Icons.add_a_photo_outlined,
                        onPressed: () => _open('/citizen/new-report'),
                      ),
                    ),
                    OutlinedButton.icon(
                      style: HeroCard.outlined(),
                      onPressed: () => context.go('/citizen/map'),
                      icon: const Icon(Icons.map_outlined, size: 18),
                      label: const Text('Issue map'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                const SosLine(),
                const SectionHeader('Report by category'),
                CategoryPhotoGrid(
                  // Anything else starts from the button above.
                  categories: ReportCategory.values.where((c) => c != ReportCategory.other).toList(),
                  onTap: (c) => _open('/citizen/new-report?category=${c.value}'),
                ),
                const SizedBox(height: 20),
                KpiGrid(
                  children: [
                    KpiTile(
                      label: 'Total submitted',
                      value: '${data.reports.totalItems}',
                      icon: Icons.description_outlined,
                      color: AppColors.slate,
                      onTap: _openReports,
                    ),
                    KpiTile(
                      label: 'Awaiting review',
                      value: '${count(ReportView.waiting)}',
                      icon: Icons.schedule,
                      color: AppColors.amber,
                      onTap: () => _openReports(ReportView.waiting),
                    ),
                    KpiTile(
                      label: 'In progress',
                      value: '${count(ReportView.working)}',
                      icon: Icons.construction,
                      color: AppColors.teal,
                      onTap: () => _openReports(ReportView.working),
                    ),
                    KpiTile(
                      label: 'Resolved',
                      value: '${count(ReportView.resolved)}',
                      icon: Icons.check_circle_outline,
                      color: AppColors.emerald,
                      onTap: () => _openReports(ReportView.resolved),
                    ),
                  ],
                ),
                SectionHeader(
                  'My recent reports',
                  action: reports.isEmpty ? null : 'View all (${data.reports.totalItems})',
                  onAction: _openReports,
                ),
                if (reports.isEmpty)
                  Card(
                    child: EmptyState(
                      icon: Icons.add_a_photo_outlined,
                      title: 'No reports yet',
                      message:
                          'Spotted a pothole, a broken light or a pile of garbage? '
                          'Snap a photo and follow the repair here.',
                      action: FilledButton(
                        onPressed: () => _open('/citizen/new-report'),
                        child: const Text('File your first report'),
                      ),
                    ),
                  )
                else
                  for (final r in reports.take(3)) ...[
                    ReportTile(report: r, onTap: () => _open('/citizen/report/${r.id}')),
                    const SizedBox(height: 10),
                  ],
                SectionHeader('Recent updates', action: 'See all', onAction: () => context.go('/citizen/alerts')),
                _Updates(
                  items: unread,
                  onOpen: (n) =>
                      n.reportId == null ? context.go('/citizen/alerts') : _open('/citizen/report/${n.reportId}'),
                ),
                const SizedBox(height: 16),
                const InfoBanner(
                  kind: BannerKind.info,
                  icon: Icons.lightbulb_outline,
                  title: 'Civic tip',
                  message: 'Clear photos and an accurate pin help field crews find and fix problems faster.',
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _Updates extends StatelessWidget {
  const _Updates({required this.items, required this.onOpen});
  final List<AppNotification> items;
  final ValueChanged<AppNotification> onOpen;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: items.isEmpty
          ? Padding(
              padding: const EdgeInsets.all(20),
              child: Text(
                "You're all caught up. No unread notifications.",
                textAlign: TextAlign.center,
                style: theme.textTheme.bodyMedium?.copyWith(color: muted),
              ),
            )
          : Column(
              children: [
                for (final (i, n) in items.indexed) ...[
                  if (i > 0) const Divider(),
                  ListTile(
                    leading: const IconTile(Icons.notifications_active_outlined, color: AppColors.teal, size: 38),
                    title: Text(n.title),
                    subtitle: Text(n.message, maxLines: 2, overflow: TextOverflow.ellipsis),
                    trailing: Text(
                      formatRelative(n.createdAt),
                      style: theme.textTheme.labelSmall?.copyWith(color: muted),
                    ),
                    onTap: () => onOpen(n),
                  ),
                ],
              ],
            ),
    );
  }
}
