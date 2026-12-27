// Maps: the background, the pins and groups of pins, the zoom buttons, and
// choosing a place.

import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../core/config.dart';
import '../device.dart';
import '../theme.dart';
import 'common.dart';

/// OpenStreetMap tiles, the same source the website's map uses.
TileLayer osmTileLayer() => TileLayer(
  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  userAgentPackageName: AppConfig.osmUserAgentPackage,
  maxZoom: 19,
);

/// OSM's licence requires visible attribution. flutter_map's built-in
/// attribution row cannot shrink and overflows small maps, so this compact
/// version ellipsises instead.
Widget osmAttribution() => const _OsmAttribution();

class _OsmAttribution extends StatelessWidget {
  const _OsmAttribution();

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Align(
      alignment: Alignment.bottomRight,
      child: GestureDetector(
        onTap: () =>
            launchUrl(Uri.parse('https://www.openstreetmap.org/copyright'), mode: LaunchMode.externalApplication),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
          color: theme.colorScheme.surface.withValues(alpha: 0.88),
          child: Text(
            '© OpenStreetMap contributors',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(fontSize: 11, color: theme.colorScheme.onSurfaceVariant),
          ),
        ),
      ),
    );
  }
}

/// Open a location in the device's maps app (Google Maps, or the browser).
Future<void> openInMaps(BuildContext context, double lat, double lng, {bool directions = false}) async {
  final uri = directions
      ? Uri.parse('https://www.google.com/maps/dir/?api=1&destination=$lat,$lng')
      : Uri.parse('https://www.google.com/maps/search/?api=1&query=$lat,$lng');
  final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) showSnack(context, 'No maps app could be opened.', error: true);
}

/// A round map marker with the icon of the kind of problem. One of the
/// viewer's own orders gets a ring around it.
class MapPin extends StatelessWidget {
  const MapPin({super.key, required this.color, this.icon = Icons.priority_high, this.highlighted = false});

  final Color color;
  final IconData icon;
  final bool highlighted;

  @override
  Widget build(BuildContext context) => Container(
    decoration: BoxDecoration(
      color: color,
      shape: BoxShape.circle,
      border: Border.all(color: Colors.white, width: 2),
      boxShadow: [
        if (highlighted) const BoxShadow(color: Color(0xFFA5B4FC), spreadRadius: 4),
        BoxShadow(color: Colors.black.withValues(alpha: 0.3), blurRadius: 4, offset: const Offset(0, 2)),
      ],
    ),
    child: Icon(icon, color: Colors.white, size: highlighted ? 20 : 16),
  );
}

/// Round count marker for several reports too close together to tell apart.
class ClusterPin extends StatelessWidget {
  const ClusterPin(this.count, {super.key});
  final int count;

  static double sizeFor(int count) => count < 10 ? 38 : (count < 50 ? 44 : 52);

  @override
  Widget build(BuildContext context) => Container(
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: AppColors.tealDark,
      shape: BoxShape.circle,
      border: Border.all(color: Colors.white, width: 3),
      boxShadow: const [BoxShadow(color: Color(0x6600140F), blurRadius: 6, offset: Offset(0, 2))],
    ),
    child: Text(
      '$count',
      textScaler: TextScaler.noScaling,
      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14, color: Colors.white),
    ),
  );
}

class MapCluster<T> {
  MapCluster(this.point, this.items);
  LatLng point;
  final List<T> items;
}

/// Groups points that would land in the same [cell]-pixel square at this zoom.
/// Plain grid grouping: cheap enough to redo on every zoom for a few hundred
/// points, and it keeps a country-wide view readable.
List<MapCluster<T>> clusterPoints<T>(Iterable<T> items, LatLng Function(T) pointOf, double zoom, {double cell = 60}) {
  const crs = Epsg3857();
  final cells = <(int, int), MapCluster<T>>{};
  for (final item in items) {
    final at = pointOf(item);
    final pixel = crs.latLngToOffset(at, zoom);
    final key = ((pixel.dx / cell).floor(), (pixel.dy / cell).floor());
    final cluster = cells[key];
    if (cluster == null) {
      cells[key] = MapCluster(at, [item]);
    } else {
      cluster.items.add(item);
      final n = cluster.items.length;
      cluster.point = LatLng(
        cluster.point.latitude + (at.latitude - cluster.point.latitude) / n,
        cluster.point.longitude + (at.longitude - cluster.point.longitude) / n,
      );
    }
  }
  return cells.values.toList();
}

/// A square button that floats on a map.
class MapButton extends StatelessWidget {
  const MapButton({super.key, required this.icon, required this.tooltip, required this.onPressed, this.busy = false});
  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;
  final bool busy;

  @override
  Widget build(BuildContext context) => _MapPanel(
    child: IconButton(
      tooltip: tooltip,
      onPressed: busy ? null : onPressed,
      icon: busy
          ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.2))
          : Icon(icon),
    ),
  );
}

class _MapPanel extends StatelessWidget {
  const _MapPanel({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surface,
      elevation: 3,
      shadowColor: const Color(0x99002018),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.control),
        side: BorderSide(color: theme.colorScheme.outlineVariant),
      ),
      clipBehavior: Clip.antiAlias,
      child: child,
    );
  }
}

/// "+" and "−" buttons for a map, for people who don't pinch to zoom.
class MapZoomButtons extends StatelessWidget {
  const MapZoomButtons({super.key, required this.controller, this.minZoom = 3, this.maxZoom = 19});

  final MapController controller;
  final double minZoom;
  final double maxZoom;

  void _zoomBy(double delta) {
    final camera = controller.camera;
    controller.move(camera.center, (camera.zoom + delta).clamp(minZoom, maxZoom).toDouble());
  }

  @override
  Widget build(BuildContext context) => _MapPanel(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton(tooltip: 'Zoom in', icon: const Icon(Icons.add), onPressed: () => _zoomBy(1)),
        Container(height: 1, width: 48, color: Theme.of(context).colorScheme.outlineVariant),
        IconButton(tooltip: 'Zoom out', icon: const Icon(Icons.remove), onPressed: () => _zoomBy(-1)),
      ],
    ),
  );
}

/// A small, non-interactive map showing one point.
class MiniMap extends StatelessWidget {
  const MiniMap({
    super.key,
    required this.lat,
    required this.lng,
    required this.color,
    this.icon = Icons.place,
    this.height = 170,
  });

  final double lat;
  final double lng;
  final Color color;
  final IconData icon;
  final double height;

  @override
  Widget build(BuildContext context) {
    final point = LatLng(lat, lng);
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppRadius.control),
      child: SizedBox(
        height: height,
        child: FlutterMap(
          options: MapOptions(
            initialCenter: point,
            initialZoom: 16,
            interactionOptions: const InteractionOptions(flags: InteractiveFlag.none),
          ),
          children: [
            osmTileLayer(),
            MarkerLayer(
              markers: [
                Marker(
                  point: point,
                  width: 34,
                  height: 34,
                  child: MapPin(color: color, icon: icon),
                ),
              ],
            ),
            osmAttribution(),
          ],
        ),
      ),
    );
  }
}

/// Tap the map to place the pin, or use the phone's position. When [value]
/// changes from outside (e.g. an address search), the map recentres on it.
class LocationPicker extends StatefulWidget {
  const LocationPicker({
    super.key,
    required this.value,
    required this.onChanged,
    required this.fallbackCenter,
    this.fallbackZoom = 13,
    this.height = 280,
    this.pins = const [],
  });

  /// More to see on the map, under the person's own pin.
  final List<Marker> pins;
  final LatLng? value;
  final ValueChanged<LatLng> onChanged;
  final LatLng fallbackCenter;
  final double fallbackZoom;
  final double height;

  @override
  State<LocationPicker> createState() => _LocationPickerState();
}

class _LocationPickerState extends State<LocationPicker> {
  final _controller = MapController();
  bool _ready = false;
  bool _locating = false;

  @override
  void didUpdateWidget(covariant LocationPicker oldWidget) {
    super.didUpdateWidget(oldWidget);
    final value = widget.value;
    if (_ready && value != null && value != oldWidget.value) {
      final zoom = _controller.camera.zoom < 15 ? 16.0 : _controller.camera.zoom;
      _controller.move(value, zoom);
    }
  }

  Future<void> _useMyLocation() async {
    setState(() => _locating = true);
    final here = await currentLocation();
    if (!mounted) return;
    setState(() => _locating = false);
    if (here == null) {
      showSnack(context, 'Could not get your location. Tap the map to place the pin.', error: true);
    } else {
      widget.onChanged(here);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final value = widget.value;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(AppRadius.control),
          child: SizedBox(
            height: widget.height,
            child: Stack(
              children: [
                FlutterMap(
                  mapController: _controller,
                  options: MapOptions(
                    initialCenter: value ?? widget.fallbackCenter,
                    initialZoom: value == null ? widget.fallbackZoom : 16,
                    onMapReady: () => _ready = true,
                    onTap: (_, point) => widget.onChanged(point),
                    interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
                  ),
                  children: [
                    osmTileLayer(),
                    if (widget.pins.isNotEmpty) MarkerLayer(markers: widget.pins),
                    if (value != null)
                      MarkerLayer(
                        markers: [
                          Marker(
                            point: value,
                            width: 44,
                            height: 44,
                            alignment: Alignment.topCenter,
                            child: const Icon(
                              Icons.location_on,
                              size: 44,
                              color: AppColors.tealDark,
                              shadows: [Shadow(color: Colors.white, blurRadius: 5)],
                            ),
                          ),
                        ],
                      ),
                    osmAttribution(),
                  ],
                ),
                Positioned(
                  left: 8,
                  top: 8,
                  right: 72,
                  child: Align(
                    alignment: Alignment.topLeft,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                      decoration: BoxDecoration(
                        color: theme.colorScheme.surface.withValues(alpha: 0.95),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        value == null ? 'Tap the map to place the pin' : 'Tap to move the pin',
                        style: theme.textTheme.labelMedium,
                      ),
                    ),
                  ),
                ),
                Positioned(right: 8, top: 8, child: MapZoomButtons(controller: _controller)),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: _locating ? null : _useMyLocation,
          icon: _locating
              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2))
              : const Icon(Icons.my_location, size: 20),
          label: Text(_locating ? 'Finding your location…' : 'Use my current location'),
        ),
      ],
    );
  }
}
