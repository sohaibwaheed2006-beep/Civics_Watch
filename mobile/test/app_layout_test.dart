// Does every page of every role fit on a phone with large text, in the dark
// look?

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'app_harness.dart';

void main() {
  // Every tab of every role, on a phone with larger text and in the dark
  // theme: any overflow or build error fails the test.
  const tabs = {
    'citizen': [
      '/citizen/home',
      '/citizen/reports',
      '/citizen/map',
      '/citizen/emergency',
      '/citizen/alerts',
      '/citizen/profile',
      '/citizen/new-report',
    ],
    'worker': [
      '/worker/home',
      '/worker/orders',
      '/worker/map',
      '/worker/emergency',
      '/worker/alerts',
      '/worker/profile',
      '/worker/order/11',
    ],
    'hospital': ['/hospital/home', '/hospital/desk', '/hospital/alerts', '/hospital/profile'],
    'admin': [
      '/admin/home',
      '/admin/reports',
      '/admin/map',
      '/admin/alerts',
      '/admin/more',
      '/admin/more/emergency',
      '/admin/more/announcements',
      '/admin/more/assignments',
      '/admin/more/departments',
      '/admin/more/users',
      '/admin/more/analytics',
      '/admin/more/settings',
      '/admin/report/11',
      '/admin/report/13',
    ],
  };
  for (final MapEntry(key: role, value: paths) in tabs.entries) {
    testWidgets('every $role page fits with large text, in the dark theme', (tester) async {
      // Half of them hide the pop-ups, the others switched them off: both cards.
      final phone = FakePhone(wanted: role == 'citizen' || role == 'hospital', saysYes: false);
      await pumpApp(tester, loginRole: role, textScale: 1.4, dark: true, phone: phone);
      await signIn(tester, '$role@example.com');
      for (final path in paths) {
        await openPath(tester, path);
        expect(tester.takeException(), isNull, reason: path);
        expect(find.text('Try again'), findsNothing, reason: path);
        // Scroll through, so parts below the fold are laid out too.
        final lists = find.byWidgetPredicate((w) => w is Scrollable && w.axisDirection == AxisDirection.down);
        for (var i = 0; i < 8 && lists.evaluate().isNotEmpty; i++) {
          await tester.drag(lists.first, const Offset(0, -500), warnIfMissed: false);
          await tester.pump(const Duration(milliseconds: 100));
          expect(tester.takeException(), isNull, reason: '$path, scrolled');
        }
      }
    });
  }
}
