// The cards that make up the page of a report. Citizens, workers and
// administrators see the same ones and get their own buttons below.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/formatters.dart';
import '../../models/report.dart';
import '../../models/user.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/maps.dart';
import '../../ui/widgets/photo_gallery.dart';
import '../../ui/widgets/status_timeline.dart';

/// The way back for a report opened straight from a link, when there is no
/// page behind it. Null leaves the normal back arrow.
Widget? backTo(BuildContext context, String location) => context.canPop()
    ? null
    : IconButton(
        icon: const Icon(Icons.arrow_back),
        tooltip: MaterialLocalizations.of(context).backButtonTooltip,
        onPressed: () => context.go(location),
      );

/// The page every role opens for one report: heading, sections, and the
/// things you can do kept in reach at the bottom.
class ReportPage extends StatelessWidget {
  const ReportPage({
    super.key,
    required this.detail,
    required this.onRefresh,
    required this.sections,
    this.actions = const [],
    this.showReporter = false,
  });

  final ReportDetail detail;
  final Future<void> Function() onRefresh;
  final List<Widget> sections;
  final List<Widget> actions;
  final bool showReporter;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Expanded(
        child: RefreshIndicator(
          onRefresh: onRefresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
            children: [
              ReportHeaderCard(report: detail.report, showReporter: showReporter),
              for (final section in sections) ...[const SizedBox(height: 14), section],
            ],
          ),
        ),
      ),
      if (actions.isNotEmpty) ActionBar(children: actions),
    ],
  );
}

/// Buttons fixed to the bottom of a page, where a thumb can reach them.
class ActionBar extends StatelessWidget {
  const ActionBar({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: scheme.surface,
        border: Border(top: BorderSide(color: scheme.outlineVariant)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
          child: Row(
            children: [
              for (final (i, child) in children.indexed) ...[
                if (i > 0) const SizedBox(width: 10),
                Expanded(child: child),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Title, badges and description of a report.
class ReportHeaderCard extends StatelessWidget {
  const ReportHeaderCard({super.key, required this.report, this.showReporter = false});
  final Report report;
  final bool showReporter;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
    return SectionCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: 6,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              Pill(label: '#${report.id}', color: AppColors.slate),
              CategoryPill(report.category),
              StatusBadge(report.status),
              PriorityBadge(report.priority),
              if (report.isOverdue)
                Pill(label: formatDeadline(report.deadlineAt), color: AppColors.rose, icon: Icons.alarm),
            ],
          ),
          const SizedBox(height: 14),
          Semantics(header: true, child: Text(report.title, style: theme.textTheme.titleLarge?.copyWith(height: 1.25))),
          if (report.description.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(report.description, style: theme.textTheme.bodyMedium?.copyWith(height: 1.45)),
          ],
          const SizedBox(height: 12),
          Row(
            children: [
              Icon(Icons.schedule, size: 15, color: theme.colorScheme.onSurfaceVariant),
              const SizedBox(width: 5),
              Expanded(child: Text('Reported ${formatDateTime(report.createdAt)}', style: muted)),
            ],
          ),
          if (showReporter && (report.citizenName != null || report.citizenEmail != null)) ...[
            const SizedBox(height: 12),
            const Divider(),
            const SizedBox(height: 12),
            Row(
              children: [
                UserAvatar(name: report.citizenName, radius: 18),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        report.citizenName ?? 'Citizen',
                        style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      if (report.citizenEmail != null) Text(report.citizenEmail!, style: muted),
                    ],
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class PhotosCard extends StatelessWidget {
  const PhotosCard({super.key, required this.photos, required this.category, this.title = 'Photos'});
  final List<ReportPhoto> photos;
  final ReportCategory category;
  final String title;

  @override
  Widget build(BuildContext context) => SectionCard(
    title: photos.isEmpty ? title : '$title (${photos.length})',
    icon: Icons.photo_library_outlined,
    child: PhotoGallery(photos: photos, category: category),
  );
}

class LocationCard extends StatelessWidget {
  const LocationCard({super.key, required this.report, this.title = 'Location', this.showDirections = true});
  final Report report;
  final String title;

  /// Off where the page already offers directions at the bottom.
  final bool showDirections;

  @override
  Widget build(BuildContext context) => SectionCard(
    title: title,
    icon: Icons.place_outlined,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        MiniMap(lat: report.latitude, lng: report.longitude, color: markerColor(report), icon: report.category.icon),
        const SizedBox(height: 10),
        InfoRow(label: 'Address / landmark', value: report.locationText ?? 'GPS pin (no address given)'),
        InfoRow(label: 'Coordinates', value: report.coordinates),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: OutlinedButton.icon(
                onPressed: () => openInMaps(context, report.latitude, report.longitude),
                icon: const Icon(Icons.map_outlined, size: 18),
                label: const Text('Open in Maps'),
              ),
            ),
            if (showDirections) ...[
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => openInMaps(context, report.latitude, report.longitude, directions: true),
                  icon: const Icon(Icons.directions_outlined, size: 18),
                  label: const Text('Directions'),
                ),
              ),
            ],
          ],
        ),
      ],
    ),
  );
}

/// Department, worker and deadline.
class ResponseCard extends StatelessWidget {
  const ResponseCard({super.key, required this.report, this.title = 'Municipal response'});
  final Report report;
  final String title;

  @override
  Widget build(BuildContext context) {
    final worker = report.assignedWorkerName;
    final deadline = report.deadlineAt;
    // How late or early it is only matters while the work is still open.
    final countdown = report.status.isOpen ? ' (${formatDeadline(deadline)})' : '';
    return SectionCard(
      title: title,
      icon: Icons.engineering_outlined,
      child: Column(
        children: [
          InfoRow(
            leading: const IconTile(Icons.apartment_outlined, color: AppColors.indigo),
            label: 'Department',
            value: report.departmentName ?? 'Under initial assessment',
          ),
          InfoRow(
            leading: worker == null
                ? const IconTile(Icons.engineering_outlined, color: AppColors.slate)
                : UserAvatar(name: worker, role: Role.worker),
            label: 'Field worker',
            value: worker ?? 'Pending dispatch',
          ),
          InfoRow(
            leading: IconTile(Icons.alarm, color: report.isOverdue ? AppColors.rose : AppColors.amber),
            label: 'Target deadline',
            value: deadline == null ? 'Not set yet' : '${formatDateTime(deadline)}$countdown',
            color: report.isOverdue ? Tone.of(context, AppColors.rose).text : null,
          ),
        ],
      ),
    );
  }
}

class TimelineCard extends StatelessWidget {
  const TimelineCard({super.key, required this.detail});
  final ReportDetail detail;

  @override
  Widget build(BuildContext context) => SectionCard(
    title: 'Progress',
    icon: Icons.timeline,
    child: StatusTimeline(report: detail.report, history: detail.history),
  );
}

/// Shown when the report is resolved.
class ResolvedBanner extends StatelessWidget {
  const ResolvedBanner({super.key, required this.report});
  final Report report;

  @override
  Widget build(BuildContext context) => InfoBanner(
    kind: BannerKind.success,
    title: 'Issue resolved',
    message: report.resolvedAt == null
        ? 'Work was completed by municipal field workers.'
        : 'Work was completed on ${formatDateTime(report.resolvedAt)}.',
  );
}

/// Simple "not found / no access" page for a bad id.
class ReportNotFound extends StatelessWidget {
  const ReportNotFound({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(leading: backTo(context, '/splash')),
    body: const EmptyState(
      icon: Icons.search_off,
      title: 'Report not found',
      message: 'This report does not exist, or you do not have access to it.',
    ),
  );
}
