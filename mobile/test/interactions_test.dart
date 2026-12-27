// The moving parts: hold to confirm, switch, tabs, menu, search, loading.

import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';
import 'package:neighborhood_reporter/core/formatters.dart';
import 'package:neighborhood_reporter/ui/theme.dart';
import 'package:neighborhood_reporter/ui/widgets/filters.dart';
import 'package:neighborhood_reporter/ui/widgets/hold_button.dart';
import 'package:neighborhood_reporter/ui/widgets/maps.dart';
import 'package:neighborhood_reporter/ui/widgets/motion.dart';
import 'package:neighborhood_reporter/ui/widgets/origin_menu.dart';
import 'package:neighborhood_reporter/ui/widgets/pill_tabs.dart';
import 'package:neighborhood_reporter/ui/widgets/skeleton.dart';
import 'package:neighborhood_reporter/ui/widgets/squash_switch.dart';

Future<void> show(WidgetTester tester, Widget child, {bool still = false}) => tester.pumpWidget(
  MaterialApp(
    theme: buildTheme(Brightness.light),
    home: MediaQuery(
      data: MediaQueryData(size: const Size(400, 800), disableAnimations: still),
      child: Scaffold(
        body: Center(child: SizedBox(width: 340, child: child)),
      ),
    ),
  ),
);

void main() {
  group('hold to confirm', () {
    testWidgets('fires after a full hold, once', (tester) async {
      var confirmed = 0;
      await show(tester, HoldButton(label: 'Hold to delete', onConfirm: () => confirmed++));
      final hold = await tester.startGesture(tester.getCenter(find.byType(HoldButton)));
      // A press is recognised after a short delay; then the fill runs.
      await tester.pump(const Duration(milliseconds: 150));
      expect(find.text('Keep holding…'), findsWidgets);
      await tester.pump(const Duration(milliseconds: 500));
      expect(confirmed, 0);
      await tester.pump(const Duration(milliseconds: 700));
      await tester.pump();
      expect(confirmed, 1);
      await hold.up();
      await tester.pump(const Duration(seconds: 3));
      expect(confirmed, 1);
    });

    testWidgets('letting go early cancels and explains', (tester) async {
      var confirmed = 0;
      await show(tester, HoldButton(label: 'Hold to delete', onConfirm: () => confirmed++));
      final hold = await tester.startGesture(tester.getCenter(find.byType(HoldButton)));
      await tester.pump(const Duration(milliseconds: 600));
      await hold.up();
      await tester.pump();
      expect(find.text('Press and hold to confirm'), findsWidgets);
      await tester.pump(const Duration(seconds: 3));
      expect(confirmed, 0);
      expect(find.text('Hold to delete'), findsWidgets);
    });

    testWidgets('a screen reader confirms with a second activation', (tester) async {
      final semantics = tester.ensureSemantics();
      var confirmed = 0;
      await show(tester, HoldButton(label: 'Hold to delete', onConfirm: () => confirmed++));
      tester.semantics.tap(find.semantics.byLabel('Hold to delete'));
      await tester.pump();
      expect(confirmed, 0);
      tester.semantics.tap(find.semantics.byLabel('Activate again to confirm'));
      await tester.pump();
      expect(confirmed, 1);
      semantics.dispose();
    });
  });

  testWidgets('switch squashes: the thumb is wider mid-flight than at rest', (tester) async {
    var on = false;
    await show(
      tester,
      StatefulBuilder(
        builder: (context, setState) =>
            SwitchRow(title: 'Takes new reports', value: on, onChanged: (v) => setState(() => on = v)),
      ),
    );
    Size thumb() =>
        tester.getSize(find.descendant(of: find.byType(SquashSwitch), matching: find.byType(DecoratedBox)).last);
    final rest = thumb();
    await tester.tap(find.byType(SquashSwitch));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 130));
    expect(on, isTrue);
    expect(thumb().width, greaterThan(rest.width));
    expect(thumb().height, lessThan(rest.height));
    await tester.pumpAndSettle();
    expect(thumb(), rest);
  });

  testWidgets('tab marker glides between tabs instead of jumping', (tester) async {
    var tab = 0;
    await show(
      tester,
      StatefulBuilder(
        builder: (context, setState) => PillTabs<int>(
          tabs: const [PillTab(0, 'One'), PillTab(1, 'Two'), PillTab(2, 'Three')],
          selected: (v) => v == tab,
          onChanged: (v) => setState(() => tab = v),
        ),
      ),
    );
    final marker = find.descendant(of: find.byType(GlidingSlot), matching: find.byType(DecoratedBox));
    double left() => tester.getTopLeft(marker).dx;
    final start = left();
    await tester.tap(find.text('Three'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 160));
    final middle = left();
    await tester.pumpAndSettle();
    final end = left();
    expect(middle, greaterThan(start));
    expect(middle, lessThan(end));
  });

  testWidgets('menu opens next to its button and returns the choice', (tester) async {
    String? picked;
    await show(
      tester,
      Builder(
        builder: (context) => TextButton(
          onPressed: () async {
            picked = await showOriginMenu<String>(
              context,
              choices: const [MenuChoice('a', 'First'), MenuChoice('b', 'Second')],
            );
          },
          child: const Text('Open'),
        ),
      ),
    );
    final button = tester.getRect(find.byType(TextButton));
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    final first = tester.getRect(find.text('First'));
    expect(first.top, greaterThan(button.bottom));
    expect(first.top - button.bottom, lessThan(40));
    await tester.tap(find.text('Second'));
    await tester.pumpAndSettle();
    expect(picked, 'b');
    expect(find.text('First'), findsNothing);
  });

  testWidgets('search grows out of its button, searches, and folds away', (tester) async {
    final searches = <String>[];
    await show(
      tester,
      SearchFilterBar(
        hint: 'Search reports',
        onSearch: searches.add,
        filters: [
          FilterMenuChip<int>(
            label: 'Status',
            value: null,
            options: const [1],
            optionLabel: (_) => 'Open',
            onChanged: (_) {},
          ),
        ],
      ),
    );
    expect(find.byType(TextField), findsNothing);
    await tester.tap(find.byTooltip('Search reports'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'pothole');
    await tester.pump(const Duration(milliseconds: 500));
    expect(searches, ['pothole']);
    await tester.tap(find.byTooltip('Close search'));
    await tester.pumpAndSettle();
    expect(searches, ['pothole', '']);
    expect(find.byType(TextField), findsNothing);
    expect(find.text('Status'), findsOneWidget);
  });

  testWidgets('magnetic button follows the finger and springs back', (tester) async {
    await show(
      tester,
      Magnetic(
        child: FilledButton(onPressed: () {}, child: const Text('Report')),
      ),
    );
    final state = tester.state<MagneticState>(find.byType(Magnetic));
    final rect = tester.getRect(find.byType(FilledButton));
    final finger = await tester.startGesture(rect.center);
    await finger.moveTo(rect.centerRight - const Offset(4, 0));
    await tester.pump();
    expect(state.offset.dx, greaterThan(3));
    await finger.up();
    await tester.pumpAndSettle();
    expect(state.offset, Offset.zero);
  });

  testWidgets('skeleton and content cross-fade in the same place', (tester) async {
    await show(
      tester,
      const SkeletonHandoff(
        skeleton: SizedBox(key: Key('bones'), height: 80),
        child: SizedBox(height: 80, child: Text('Ready')),
      ),
    );
    await tester.pump(const Duration(milliseconds: 80));
    expect(find.byKey(const Key('bones')), findsOneWidget);
    expect(tester.getTopLeft(find.byKey(const Key('bones'))), tester.getTopLeft(find.text('Ready')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('bones')), findsNothing);
  });

  testWidgets('less motion: content is there at once', (tester) async {
    await show(tester, const SkeletonHandoff(skeleton: Text('Bones'), child: Text('Ready')), still: true);
    await tester.pump();
    expect(find.text('Bones'), findsNothing);
    expect(find.text('Ready'), findsOneWidget);
  });

  test('map points group when zoomed out and split when zoomed in', () {
    const points = [LatLng(31.5204, 74.3587), LatLng(31.5210, 74.3590), LatLng(24.8607, 67.0011)];
    final far = clusterPoints(points, (p) => p, 6);
    expect(far.map((c) => c.items.length).toList()..sort(), [1, 2]);
    expect(clusterPoints(points, (p) => p, 18), hasLength(3));
  });

  test('deadlines and durations read as plain words', () {
    final now = DateTime(2026, 5, 10, 12);
    expect(formatDeadline(now.add(const Duration(hours: 5)), now: now), 'Due in 5 hours');
    expect(formatDeadline(now.subtract(const Duration(days: 3)), now: now), '3 days overdue');
    expect(formatDeadline(null), 'No deadline');
    expect(formatHours(30), '30 hours');
    expect(formatHours(100.8), '4.2 days');
    expect(formatHours(null), 'No data');
    expect(formatAllowance(72), '3 days');
    expect(formatAllowance(24), '24 hours');
    expect(plural(1, 'report'), '1 report');
    expect(plural(3, 'report'), '3 reports');
  });
}
