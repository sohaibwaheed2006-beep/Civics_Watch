import 'package:flutter_map/flutter_map.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/formatters.dart';
import '../../core/settings.dart';
import '../../models/report.dart';
import '../../models/user.dart';
import '../../services/services.dart';
import '../../state/auth_controller.dart';
import '../../ui/device.dart';
import '../../ui/meta.dart';
import '../../ui/theme.dart';
import '../../ui/widgets/common.dart';
import '../../ui/widgets/filters.dart';
import '../../ui/widgets/maps.dart';
import '../../ui/widgets/net_image.dart';

/// Every report in the city on one map, for every role.
class MapScreen extends StatefulWidget {
  const MapScreen({super.key});

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  final _map = MapController();
  bool _mapReady = false;
  List<Report>? _reports;
  Object? _error;
  bool _loading = false;
  bool _fitted = false;
  ReportStatus? _status;
  ReportCategory? _category;
  bool _onlyMine = false;
  LatLng? _me;
  bool _locating = false;
  // Drops the answer to an older filter that arrives late.
  int _request = 0;
  // True while the automatic "where am I?" check runs on opening; fitting the
  // map to the reports waits for it so the camera doesn't jump twice.
  bool _autoLocating = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final request = ++_request;
    setState(() => _loading = true);
    try {
      final reports = await context.read<Services>().reports.map(status: _status, category: _category);
      if (!mounted || request != _request) return;
      setState(() {
        _reports = reports;
        _error = null;
      });
      _fitToReports();
    } catch (e) {
      if (!mounted || request != _request) return;
      if (_reports == null) {
        setState(() => _error = e);
      } else {
        showError(context, e);
      }
    } finally {
      if (mounted && request == _request) setState(() => _loading = false);
    }
  }

  void _fitToReports() {
    final reports = _reports;
    if (_fitted || _autoLocating || !_mapReady || reports == null || reports.isEmpty) return;
    _fitted = true;
    _show(reports);
  }

  void _show(List<Report> reports) {
    final points = [for (final r in reports) LatLng(r.latitude, r.longitude)];
    if (points.toSet().length == 1) {
      _map.move(points.first, 17);
    } else {
      _map.fitCamera(
        CameraFit.coordinates(coordinates: points, padding: const EdgeInsets.fromLTRB(44, 90, 72, 60), maxZoom: 17),
      );
    }
  }

  /// On opening, centre the map on the user. If location is off, denied or
  /// too slow, quietly fall back to showing all the reports.
  Future<void> _autoLocate() async {
    _autoLocating = true;
    final here = await currentLocation();
    if (!mounted) return;
    _autoLocating = false;
    if (here == null) {
      _fitToReports();
      return;
    }
    _fitted = true;
    setState(() => _me = here);
    _map.move(here, 14);
  }

  Future<void> _locate() async {
    setState(() => _locating = true);
    final here = await currentLocation();
    if (!mounted) return;
    setState(() {
      _locating = false;
      if (here != null) _me = here;
    });
    if (here == null) {
      showSnack(context, 'Your location could not be read. Check that it is on and allowed.', error: true);
    } else {
      _map.move(here, 15);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthController>().user;
    final settings = context.read<AppSettings>();
    final isWorker = user?.role == Role.worker;
    bool isMine(Report r) => isWorker && r.assignedWorkerId == user!.id;
    final all = _reports ?? const <Report>[];
    final visible = _onlyMine ? all.where(isMine).toList() : all;
    final failed = _reports == null && _error != null;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Community map'),
        actions: [
          if (_reports != null)
            Center(
              child: Pill(label: plural(visible.length, 'report'), color: AppColors.teal),
            ),
          IconButton(
            tooltip: 'Refresh',
            onPressed: _loading ? null : _load,
            icon: _loading
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.refresh),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: failed
          ? ErrorView(title: 'Could not load the map', error: _error!, onRetry: _load)
          : Stack(
              children: [
                FlutterMap(
                  mapController: _map,
                  options: MapOptions(
                    initialCenter: LatLng(settings.mapLat, settings.mapLng),
                    initialZoom: settings.mapZoom,
                    onMapReady: () {
                      _mapReady = true;
                      _autoLocate();
                    },
                    interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
                  ),
                  children: [
                    osmTileLayer(),
                    _ReportLayer(reports: visible, isMine: isMine, onReport: _openPreview, onCluster: _openCluster),
                    if (_me != null)
                      MarkerLayer(
                        markers: [
                          Marker(
                            point: _me!,
                            width: 22,
                            height: 22,
                            child: Container(
                              decoration: BoxDecoration(
                                color: AppColors.blue,
                                shape: BoxShape.circle,
                                border: Border.all(color: Colors.white, width: 3.5),
                                boxShadow: const [BoxShadow(color: Color(0x6600140F), blurRadius: 5)],
                              ),
                            ),
                          ),
                        ],
                      ),
                    osmAttribution(),
                  ],
                ),
                Positioned(
                  left: 0,
                  right: 0,
                  top: 10,
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: Row(
                      children: [
                        if (isWorker) ...[
                          FilterMenuChip<bool>(
                            label: 'All reports',
                            allLabel: 'All reports',
                            value: _onlyMine ? true : null,
                            options: const [true],
                            optionLabel: (_) => 'My orders (${all.where(isMine).length})',
                            onChanged: (v) => setState(() => _onlyMine = v ?? false),
                          ),
                          const SizedBox(width: 8),
                        ],
                        FilterMenuChip<ReportStatus>(
                          label: 'Status',
                          allLabel: 'All statuses',
                          value: _status,
                          options: ReportStatus.values,
                          optionLabel: (s) => s.label,
                          onChanged: (s) {
                            setState(() => _status = s);
                            _load();
                          },
                        ),
                        const SizedBox(width: 8),
                        FilterMenuChip<ReportCategory>(
                          label: 'Category',
                          allLabel: 'All categories',
                          value: _category,
                          options: ReportCategory.values,
                          optionLabel: (c) => c.label,
                          onChanged: (c) {
                            setState(() => _category = c);
                            _load();
                          },
                        ),
                      ],
                    ),
                  ),
                ),
                Positioned(
                  right: 12,
                  bottom: 34,
                  child: Column(
                    children: [
                      MapZoomButtons(controller: _map),
                      const SizedBox(height: 10),
                      MapButton(
                        icon: Icons.my_location,
                        tooltip: 'Go to my location',
                        busy: _locating,
                        onPressed: _locate,
                      ),
                    ],
                  ),
                ),
              ],
            ),
    );
  }

  void _openCluster(List<Report> reports) {
    final first = LatLng(reports.first.latitude, reports.first.longitude);
    final sameSpot = reports.every((r) => LatLng(r.latitude, r.longitude) == first);
    if (sameSpot || _map.camera.zoom >= 18) {
      // Zooming in will never pull these apart: list them instead.
      _openList(reports);
    } else {
      _show(reports);
    }
  }

  void _openList(List<Report> reports) {
    showModalBottomSheet<void>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.fromLTRB(8, 0, 8, 12),
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
              child: Text(
                '${plural(reports.length, 'report')} here',
                style: Theme.of(sheetContext).textTheme.titleLarge,
              ),
            ),
            for (final r in reports)
              ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 12),
                leading: CategoryIconTile(r.category, size: 40),
                title: Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                subtitle: Text(r.category.label),
                trailing: StatusBadge(r.status, dense: true),
                onTap: () {
                  Navigator.pop(sheetContext);
                  _openPreview(r);
                },
              ),
          ],
        ),
      ),
    );
  }

  void _openPreview(Report r) {
    final user = context.read<AuthController>().user;
    // Workers may open only their own jobs (the API refuses others).
    final canOpen = user != null && (user.role != Role.worker || r.assignedWorkerId == user.id);
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) {
        final theme = Theme.of(sheetContext);
        final muted = theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant);
        return SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    ReportThumb(r),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            r.title,
                            maxLines: 3,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleMedium,
                          ),
                          const SizedBox(height: 3),
                          Text('${r.category.label} · ${formatRelative(r.createdAt)}', style: muted),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [StatusBadge(r.status), PriorityBadge(r.priority)],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Icon(Icons.place_outlined, size: 17, color: theme.colorScheme.onSurfaceVariant),
                    const SizedBox(width: 5),
                    Expanded(
                      child: Text(r.place, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                    ),
                  ],
                ),
                if (r.description.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(r.description, maxLines: 4, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodyMedium),
                ],
                const SizedBox(height: 18),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => openInMaps(context, r.latitude, r.longitude, directions: true),
                        icon: const Icon(Icons.directions_outlined, size: 18),
                        label: const Text('Directions'),
                      ),
                    ),
                    if (canOpen) ...[
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton(
                          onPressed: () {
                            Navigator.pop(sheetContext);
                            context.push(user.role.reportPath(r.id));
                          },
                          child: Text(user.role == Role.worker ? 'Open order' : 'View report'),
                        ),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

/// Pins, grouped into numbered circles where they would overlap. Lives inside
/// the map so it regroups on every zoom.
class _ReportLayer extends StatelessWidget {
  const _ReportLayer({required this.reports, required this.isMine, required this.onReport, required this.onCluster});

  final List<Report> reports;
  final bool Function(Report) isMine;
  final ValueChanged<Report> onReport;
  final ValueChanged<List<Report>> onCluster;

  @override
  Widget build(BuildContext context) {
    // Whole zoom steps, so groups do not flicker during a pinch.
    final zoom = MapCamera.of(context).zoom.roundToDouble();
    final clusters = clusterPoints(reports, (r) => LatLng(r.latitude, r.longitude), zoom, cell: 52);
    return MarkerLayer(markers: [for (final cluster in clusters) _marker(cluster)]);
  }

  Marker _marker(MapCluster<Report> cluster) {
    if (cluster.items.length > 1) {
      final size = ClusterPin.sizeFor(cluster.items.length);
      return Marker(
        point: cluster.point,
        width: size,
        height: size,
        child: Semantics(
          button: true,
          label: '${plural(cluster.items.length, 'report')} close together',
          excludeSemantics: true,
          child: GestureDetector(onTap: () => onCluster(cluster.items), child: ClusterPin(cluster.items.length)),
        ),
      );
    }
    final report = cluster.items.single;
    final mine = isMine(report);
    // The touch target is larger than what is drawn.
    return Marker(
      point: cluster.point,
      width: 48,
      height: 48,
      child: Semantics(
        button: true,
        label: '${report.title}, ${report.status.label}',
        excludeSemantics: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => onReport(report),
          child: Center(
            child: SizedBox.square(
              dimension: mine ? 38 : 32,
              child: MapPin(color: markerColor(report), icon: report.category.icon, highlighted: mine),
            ),
          ),
        ),
      ),
    );
  }
}
