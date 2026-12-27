import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:neighborhood_reporter/ui/widgets/hold_button.dart';
import 'package:neighborhood_reporter/ui/widgets/squash_switch.dart';

import 'app_harness.dart';

/// Pop-ups on this phone. Android itself is a stand-in here (FakePhone).
void main() {
  const blocked = 'This phone hides our notifications';
  final popupSwitch = find.byWidgetPredicate((w) => w is SquashSwitch && w.label.startsWith('Pop-ups on this phone'));

  Iterable<Object> registrations() => server.requests.where((r) => r.path == '/devices/phone');

  Future<void> expireSession(WidgetTester tester) async {
    answer('GET /notifications/unread-count', null, status: 401);
    await tester.pump(const Duration(minutes: 1));
    await settle(tester);
    expect(find.text('Sign in'), findsWidgets);
    answers.clear();
  }

  /// What Android does when a pop-up is tapped while the app runs.
  Future<void> tapPopup(WidgetTester tester, {required bool urgent}) async {
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
      popupChannel.name,
      const StandardMethodCodec().encodeMethodCall(MethodCall('opened', urgent)),
      (_) {},
    );
    await settle(tester);
  }

  testWidgets('the first sign-in asks Android once and adds this phone', (tester) async {
    final phone = FakePhone();
    await pumpApp(tester, phone: phone);
    expect(phone.asked, isFalse);
    await signIn(tester, 'citizen@example.com');
    expect(phone.calls.where((c) => c == 'ask'), hasLength(1));
    expect(phone.running, {'url': 'https://api.test/api/v1', 'key': 'the-key-of-this-phone', 'after': 40, 'user': 2});
    await openPath(tester, '/citizen/alerts');
    expect(popupSwitch, findsNothing);
    await openPath(tester, '/citizen/profile');
    expect(tester.widget<SquashSwitch>(popupSwitch).value, isTrue);
  });

  testWidgets('a no is accepted, and the pages say what is missing', (tester) async {
    final phone = FakePhone(saysYes: false);
    await pumpApp(tester, phone: phone);
    await signIn(tester, 'citizen@example.com');
    expect(registrations(), isEmpty);
    for (final path in ['/citizen/emergency', '/citizen/alerts']) {
      await openPath(tester, path);
      expect(find.text(blocked), findsOneWidget, reason: path);
    }
    expect(phone.calls.where((c) => c == 'ask'), hasLength(1));

    phone.saysYes = true;
    await tapOn(tester, find.text('Allow notifications'));
    expect(phone.running, containsPair('user', 2));
    expect(find.text(blocked), findsNothing);
  });

  testWidgets('switched off stays off, also for the next sign-in', (tester) async {
    final phone = FakePhone();
    await pumpApp(tester, phone: phone);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/profile');
    await tapOn(tester, popupSwitch);
    expect(phone.running, isNull);
    expect(phone.wanted, isFalse);
    expect(tester.widget<SquashSwitch>(popupSwitch).value, isFalse);

    await expireSession(tester);
    await signIn(tester, 'citizen@example.com');
    expect(phone.running, isNull);
    await openPath(tester, '/citizen/alerts');
    await tapOn(tester, popupSwitch);
    expect(phone.running, containsPair('user', 2));
  });

  testWidgets('they outlive a session, but not a sign-out', (tester) async {
    final phone = FakePhone();
    await pumpApp(tester, phone: phone);
    await signIn(tester, 'citizen@example.com');
    await expireSession(tester);
    expect(phone.running, isNotNull);

    // The same person again: the phone is known already.
    final before = registrations().length;
    await signIn(tester, 'citizen@example.com');
    expect(registrations(), hasLength(before));

    await openPath(tester, '/citizen/profile');
    // At the very end of the page.
    for (var i = 0; i < 4; i++) {
      await tester.dragFrom(const Offset(195, 420), const Offset(0, -400));
      await settle(tester);
    }
    await hold(tester, 'Hold to sign out');
    expect(phone.running, isNull);
    expect(phone.wanted, isTrue);
    expect(find.byType(HoldButton), findsNothing);
  });

  testWidgets('somebody else on this phone gets their own pop-ups', (tester) async {
    final phone = FakePhone(allowed: true)..running = {'user': 77, 'url': 'https://api.test/api/v1'};
    await pumpApp(tester, phone: phone);
    await signIn(tester, 'citizen@example.com');
    expect(phone.running, containsPair('user', 2));
    expect(registrations(), hasLength(1));
  });

  testWidgets('a tap on a pop-up opens its page, after signing in if needed', (tester) async {
    await pumpApp(tester, phone: FakePhone(opened: true));
    await signIn(tester, 'citizen@example.com');
    expect(find.text('Emergency & SOS'), findsOneWidget);

    await tapPopup(tester, urgent: false);
    expect(find.text('Notifications'), findsOneWidget);
    await tapPopup(tester, urgent: true);
    expect(find.text('Emergency & SOS'), findsOneWidget);
  });

  testWidgets('something new while the app is open pops up now, and is in the list', (tester) async {
    final phone = FakePhone();
    await pumpApp(tester, phone: phone);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/alerts');
    expect(find.text('Clean-up day on Sunday'), findsNothing);
    phone.calls.clear();

    answer('GET /notifications/unread-count', {'unread': 2});
    answer(
      'GET /notifications',
      page([
        for (final id in [2, 1])
          {
            'id': id,
            'notification_type': 'announcement',
            'title': id == 2 ? 'Clean-up day on Sunday' : 'No water tomorrow',
            'message': 'We meet at the park gate. ' * 12,
            'is_read': false,
            'created_at': '2026-12-27T08:00:00Z',
          },
      ]),
    );
    await tester.pump(const Duration(minutes: 1));
    await settle(tester);
    expect(phone.calls, ['check']);
    expect(find.text('Clean-up day on Sunday'), findsOneWidget);
    // An announcement is short enough to be shown whole.
    expect(find.text('Show all of it'), findsNothing);
  });

  testWidgets('when the server cannot be reached, the switch says so', (tester) async {
    final phone = FakePhone();
    await pumpApp(tester, phone: phone);
    answer('POST /devices/phone', {
      'error': {'code': 'server_error', 'message': 'The server is busy.', 'details': <Object>[]},
    }, status: 503);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/alerts');
    await tapOn(tester, popupSwitch);
    expect(find.text('The server is busy.'), findsOneWidget);
    expect(tester.widget<SquashSwitch>(popupSwitch).value, isFalse);
    expect(phone.running, isNull);
  });

  testWidgets('where there is no Android, there is no switch', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/profile');
    expect(popupSwitch, findsNothing);
    expect(registrations(), isEmpty);
  });
}
