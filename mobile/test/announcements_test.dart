import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:neighborhood_reporter/ui/widgets/hold_button.dart';
import 'package:neighborhood_reporter/ui/widgets/squash_switch.dart';

import 'app_harness.dart';

/// News an administrator sends by hand.
void main() {
  Future<void> openAsAdmin(WidgetTester tester, {bool emailsReady = true}) async {
    await pumpApp(tester, loginRole: 'admin');
    answer('POST /auth/login', realAdmin);
    answer('GET /announcements/setup', announcementSetupJson(emailsReady: emailsReady));
    await signIn(tester, 'adam@city.test');
    await openPath(tester, '/admin/more');
    await tapOn(tester, find.text('Announcements'));
  }

  Finder field(String label) => find.widgetWithText(TextFormField, label);

  Future<void> fill(WidgetTester tester, String label, String text) async {
    await show(tester, field(label));
    await tester.enterText(field(label), text);
  }

  testWidgets('an announcement: what is missing, who gets it, and a full hold', (tester) async {
    await openAsAdmin(tester);
    expect(find.text('Choose your own password first'), findsNothing);
    await hold(tester, 'Hold to send to 16 people');
    expect(find.text('Write at least 3 letters'), findsOneWidget);
    expect(find.text('Write at least 10 letters'), findsOneWidget);
    expect(sent('POST', '/announcements'), isNull);

    await fill(tester, 'Title', ' Clean-up day on Sunday ');
    await fill(tester, 'Message', 'We meet at the park gate at 9.');
    await tapOn(tester, find.text('Everybody (16)'));
    await tester.tap(find.text('All citizens (12)').last);
    await settle(tester);
    expect(find.text('To 7 email addresses.'), findsOneWidget);
    final byEmail = find.byWidgetPredicate((w) => w is SquashSwitch && w.label.startsWith('Also send it by email'));
    await tapOn(tester, byEmail);
    expect(find.textContaining('about 500 emails a day'), findsOneWidget);

    answer('POST /announcements', announcementJson(emailStatus: 'sending'), status: 201);
    await hold(tester, 'Hold to send to 12 people');
    expect(bodyOf('POST', '/announcements'), {
      'title': 'Clean-up day on Sunday',
      'message': 'We meet at the park gate at 9.',
      'audience': 'citizens',
      'by_email': true,
    });
    expect(find.text('12 people got it in the app.'), findsOneWidget);
    // Empty again, and for everybody.
    expect(tester.widget<TextFormField>(field('Title')).controller!.text, isEmpty);
    expect(find.text('Everybody (16)'), findsOneWidget);
    expect(find.text('Hold to send to 16 people'), findsOneWidget);
    expect(find.text('Write at least 3 letters'), findsNothing);
  });

  testWidgets('what the server says stays on the form, with the text', (tester) async {
    await openAsAdmin(tester, emailsReady: false);
    expect(find.text('Emails are not set up on this server.'), findsOneWidget);
    await fill(tester, 'Title', 'No water');
    await fill(tester, 'Message', 'No water in Model Town tomorrow.');
    answer('POST /announcements', {
      'error': {'code': 'conflict', 'message': 'You just sent exactly this.', 'details': <Object>[]},
    }, status: 409);
    await hold(tester, 'Hold to send to 16 people');
    expect(find.text('You just sent exactly this.'), findsOneWidget);
    expect(tester.widget<TextFormField>(field('Title')).controller!.text, 'No water');
  });

  testWidgets('one can be taken back, and stopped emails go on', (tester) async {
    await openAsAdmin(tester);
    expect(find.text('7 of 12 emails sent. Stopped.'), findsOneWidget);
    expect(find.text('Taken back'), findsOneWidget);
    // Only the one that is still there.
    expect(find.text('Hold to take it back'), findsOneWidget);

    answer('POST /announcements/61/resume-emails', announcementJson(emailStatus: 'sending'));
    await tapOn(tester, find.text('Send the rest now'));
    expect(sent('POST', '/announcements/61/resume-emails'), isNotNull);

    answer('POST /announcements/61/withdraw', announcementJson(takenBack: true));
    answer('GET /announcements', page([announcementJson(takenBack: true)]));
    await hold(tester, 'Hold to take it back');
    expect(sent('POST', '/announcements/61/withdraw'), isNotNull);
    expect(find.text('Hold to take it back'), findsNothing);
  });

  testWidgets('the demo administrator looks, but cannot send', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    await signIn(tester, 'admin@example.com');
    await openPath(tester, '/admin/more/announcements');
    expect(find.text('You are the demo administrator'), findsOneWidget);
    for (final label in ['Hold to send to 16 people', 'Hold to take it back']) {
      expect(tester.widget<HoldButton>(find.widgetWithText(HoldButton, label)).onConfirm, isNull, reason: label);
    }
  });
}
