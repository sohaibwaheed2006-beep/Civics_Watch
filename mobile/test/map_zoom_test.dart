// The + and - buttons on a map.

import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:neighborhood_reporter/ui/widgets/maps.dart';

void main() {
  testWidgets('the + and - buttons zoom the map in and out', (tester) async {
    final controller = MapController();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Stack(
            children: [
              FlutterMap(
                mapController: controller,
                options: const MapOptions(initialCenter: LatLng(30.3753, 69.3451), initialZoom: 5),
                children: const [],
              ),
              Positioned(right: 8, top: 8, child: MapZoomButtons(controller: controller)),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(controller.camera.zoom, 5);

    await tester.tap(find.byTooltip('Zoom in'));
    await tester.pump();
    expect(controller.camera.zoom, 6);

    await tester.tap(find.byTooltip('Zoom out'));
    await tester.tap(find.byTooltip('Zoom out'));
    await tester.pump();
    expect(controller.camera.zoom, 4);
  });

  testWidgets('zoom stops at the minimum and maximum', (tester) async {
    final controller = MapController();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Stack(
            children: [
              FlutterMap(
                mapController: controller,
                options: const MapOptions(initialCenter: LatLng(30.3753, 69.3451), initialZoom: 18.5),
                children: const [],
              ),
              Positioned(right: 8, top: 8, child: MapZoomButtons(controller: controller, minZoom: 3, maxZoom: 19)),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Zoom in'));
    await tester.pump();
    expect(controller.camera.zoom, 19);
  });
}
