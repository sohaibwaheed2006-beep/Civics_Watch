// The main paths through the app: sign in, report a problem, follow it,
// assign it, repair it.

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:neighborhood_reporter/ui/widgets/hold_button.dart';

import 'app_harness.dart';

void main() {
  testWidgets('signed out: opens on the sign-in screen and validates the form', (tester) async {
    await pumpApp(tester);
    expect(find.text('Just looking? Try a demo account'), findsOneWidget);
    for (final role in ['Citizen', 'Admin', 'Worker', 'Hospital']) {
      expect(find.widgetWithText(OutlinedButton, role), findsOneWidget);
    }
    await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await tester.pump();
    expect(find.text('Enter your email address.'), findsOneWidget);
    expect(find.text('Enter your password.'), findsOneWidget);
  });

  testWidgets('a demo account signs in with one tap', (tester) async {
    await pumpApp(tester, loginRole: 'worker');
    final demo = find.widgetWithText(OutlinedButton, 'Worker');
    await tester.ensureVisible(demo);
    await tester.pump();
    await tester.tap(demo);
    await settle(tester);
    expect(find.text('Welcome, Dave Miller!'), findsOneWidget);
  });

  testWidgets('a citizen signs in and lands on their home with their reports', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'citizen@example.com');

    expect(find.text('Hello, Carl Citizen!'), findsOneWidget);
    expect(find.text('Report issue'), findsWidgets);
    // Unread badge from /notifications/unread-count.
    expect(find.text('1'), findsWidgets);
    expect(find.text('Report by category'), findsOneWidget);
    await scrollTo(tester, find.text('Overflowing bin on Elm St'));
  });

  testWidgets('citizen report: progress, history, and rating a finished repair', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/report/11');

    expect(find.text('Report #11'), findsOneWidget);
    expect(find.text('Hold to withdraw'), findsNothing); // Already assigned.
    await scrollTo(tester, find.text('Activity'));
    await scrollTo(tester, find.text('Looks valid.'));
    await scrollTo(tester, find.text('Municipal response'));
    expect(find.text('Dave Miller'), findsWidgets);

    await openPath(tester, '/citizen/report/12');
    expect(find.text('Not fixed? Reopen'), findsOneWidget);
    await scrollTo(tester, find.text('Submit rating'));
    final send = find.widgetWithText(FilledButton, 'Submit rating');
    expect(tester.widget<FilledButton>(send).onPressed, isNull);
    await tester.tap(find.text('Good'));
    await settle(tester);
    expect(tester.widget<FilledButton>(send).onPressed, isNotNull);
  });

  testWidgets('withdrawing a report needs a full hold, not a tap', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/report/13');
    bool withdrawn() => server.requests.any((r) => r.method == 'DELETE' && r.path == '/reports/13');

    await tester.tap(find.text('Hold to withdraw'));
    await tester.pump();
    expect(find.text('Press and hold to confirm'), findsOneWidget);
    await settle(tester);
    expect(withdrawn(), isFalse);

    final hold = await tester.startGesture(tester.getCenter(find.byType(HoldButton)));
    await settle(tester);
    await tester.pump(const Duration(milliseconds: 100));
    await hold.up();
    await settle(tester);
    expect(withdrawn(), isTrue);
    // The report was opened straight from a link, so there is no page to go
    // back to: the list opens instead.
    expect(find.textContaining('GoError'), findsNothing);
    expect(find.text('Hold to withdraw'), findsNothing);
  });

  testWidgets('an admin sees what needs a decision and the real totals', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    await signIn(tester, 'admin@example.com');

    expect(find.text('Needs a worker'), findsOneWidget);
    expect(find.text('42'), findsOneWidget); // All reports.
    // The box opens the list with the same filter, and the server is asked for
    // open reports without a worker.
    await tester.tap(find.text('Needs a worker'));
    await settle(tester);
    final asked = server.requests.lastWhere((r) => r.path == '/reports').queryParameters;
    expect(asked['unassigned'], true);
    expect(asked['status'], isNot(contains('resolved')));
    expect(asked['status'], contains('submitted'));
  });

  testWidgets('admin report: a menu with only the changes the server allows', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    await signIn(tester, 'admin@example.com');
    await openPath(tester, '/admin/report/11');

    expect(find.text('Reassign'), findsOneWidget);
    await tester.tap(find.text('Change status'));
    await settle(tester);
    // Assigned: start the work, or send it back to review.
    expect(find.text('Start work'), findsOneWidget);
    expect(find.text('Send to review'), findsOneWidget);
    expect(find.text('Reject'), findsNothing);
  });

  testWidgets('admin report without a worker offers the suggested one', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    await signIn(tester, 'admin@example.com');
    await openPath(tester, '/admin/report/13');

    expect(find.text('Assign worker'), findsOneWidget);
    await tester.tap(find.text('Change status'));
    await settle(tester);
    expect(find.text('Reject'), findsOneWidget);
    // Assigning without a worker means nothing.
    expect(find.text('Mark as assigned'), findsNothing);
  });

  testWidgets('admin numbers show the on-time share the server reports', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    await signIn(tester, 'admin@example.com');
    await openPath(tester, '/admin/more/analytics');

    expect(find.text('Reports over time'), findsOneWidget);
    expect(find.text('90%'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('8 of 10'), 300, scrollable: find.byType(Scrollable).last);
    expect(find.text('75%'), findsOneWidget);
    // The period goes to the server.
    expect(
      server.requests.where((r) => r.path == '/analytics/overview' && r.queryParameters['date_from'] != null),
      isNotEmpty,
    );
  });

  testWidgets('a worker starts a job from the bottom of the page', (tester) async {
    await pumpApp(tester, loginRole: 'worker');
    await signIn(tester, 'worker@example.com');
    expect(find.text('Immediate action orders'), findsOneWidget);

    await openPath(tester, '/worker/order/11');
    expect(find.text('Order #11'), findsOneWidget);
    expect(find.byTooltip('Back'), findsOneWidget); // Even without a page behind it.
    expect(find.text('Mark completed'), findsNothing);
    await tester.tap(find.text('Start work'));
    await settle(tester);
    expect(server.requests.any((r) => r.path == '/reports/11/status' && r.method == 'POST'), isTrue);
  });

  testWidgets('the report form asks for the kind of problem and the place', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/new-report');

    expect(find.text('Take a photo'), findsOneWidget);
    expect(find.text('Choose from gallery'), findsOneWidget);
    expect(find.textContaining('AI'), findsNothing);
  });
}
