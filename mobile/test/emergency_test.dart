// The emergency section of every role: numbers, alerts, calls for help and
// hospitals.

import 'dart:convert';
import 'dart:io';

import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:neighborhood_reporter/features/emergency/sos_form.dart';
import 'package:neighborhood_reporter/models/emergency.dart';
import 'package:neighborhood_reporter/ui/widgets/hold_button.dart';
import 'package:neighborhood_reporter/ui/widgets/squash_switch.dart';

import 'app_harness.dart';

void main() {
  test('numbers and precautions are the ones of the website and the emails', () {
    final guide = jsonDecode(File('../shared/emergency-guide.json').readAsStringSync()) as Map<String, dynamic>;
    expect([
      for (final n in emergencyNumbers) {'number': n.number, 'name': n.name, 'text': n.text},
    ], guide['numbers']);
    final kinds = guide['kinds'] as Map<String, dynamic>;
    expect([for (final kind in EmergencyKind.values) kind.name], kinds.keys);
    for (final kind in EmergencyKind.values) {
      final expected = kinds[kind.name] as Map<String, dynamic>;
      expect(kind.label, expected['name']);
      expect(kind.guideUrl, expected['guide']);
      expect(kind.precautions, expected['precautions']);
    }
  });

  test('phone numbers: what can be dialled and what the server takes', () {
    expect(telUri('042-111 222 333; 042 999').toString(), 'tel:042111222333');
    expect(telUri('+92 (42) 1234567').toString(), 'tel:+92421234567');
    expect(sosPhoneError('0300 1234567'), isNull);
    expect(sosPhoneError('+92 300 1234567'), isNull);
    expect(sosPhoneError('12'), isNotNull);
    expect(sosPhoneError('call my son'), isNotNull);
  });

  test('a kind of alert this version does not know yet still opens', () {
    final alert = EmergencyAlert.fromJson({...alertJson(), 'kind': 'volcano', 'source': 'new'});
    expect(alert.kind, isNull);
    expect(alert.source, isNull);
    expect(alert.isActive, isTrue);
  });

  testWidgets('the home screen has one small SOS line, which opens the section', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'citizen@example.com');
    final line = find.textContaining('Injured or in danger? Get help', findRichText: true);
    expect(line, findsOneWidget);
    expect(find.text('Flood alert: Lahore'), findsNothing);
    await tester.tap(line);
    await settle(tester);
    expect(find.text('Emergency & SOS'), findsOneWidget);
    expect(find.text('Call 1122'), findsOneWidget);
    expect(find.text('Flood alert: Lahore'), findsWidgets);
    expect(find.text('What to do now'), findsOneWidget);
    expect(find.text(EmergencyKind.flood.precautions.first), findsWidgets);

    // The form is far below the precautions, but one tap away.
    expect(tester.getTopLeft(find.byType(SosForm)).dy, greaterThan(800));
    await tapOn(tester, find.text('Send an SOS'));
    expect(tester.getTopLeft(find.byType(SosForm)).dy, inInclusiveRange(0, 200));
  });

  testWidgets('an SOS says what is missing, and needs a full hold', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/emergency');
    expect(find.text('This is a demo account'), findsOneWidget);

    await hold(tester, 'Hold to send the SOS');
    expect(find.text('Choose what happened'), findsOneWidget);
    expect(find.text('Show where you are'), findsOneWidget);
    expect(find.text('Type a phone number the hospital can call'), findsOneWidget);
    expect(sent('POST', '/emergency/sos'), isNull);

    await tapOn(tester, find.text('Injured'));
    await tapOn(tester, find.byTooltip('One person more'));
    await show(tester, find.widgetWithText(TextField, 'Your phone number'));
    await tester.enterText(find.widgetWithText(TextField, 'Your phone number'), '0300 1234567');
    // A tap on the map waits a moment, in case it becomes a double tap.
    await tapOn(tester, find.byType(FlutterMap));
    expect(find.text('Fill in what is marked in red first.'), findsNothing);
    expect(find.textContaining('nearest hospital that answers here is Demo Hospital, 1.4 km'), findsOneWidget);

    // A tap alone sends nothing.
    await tapOn(tester, find.widgetWithText(HoldButton, 'Hold to send the SOS'));
    expect(sent('POST', '/emergency/sos'), isNull);
    await tester.pump(const Duration(seconds: 3));

    answer('POST /emergency/sos', sosJson(), status: 201);
    answer('GET /emergency/now', nowJson(mySos: sosJson()));
    await hold(tester, 'Hold to send the SOS');
    expect(bodyOf('POST', '/emergency/sos'), containsPair('need', 'injured'));
    expect(bodyOf('POST', '/emergency/sos'), containsPair('people_count', 2));
    expect(bodyOf('POST', '/emergency/sos'), containsPair('phone', '0300 1234567'));
    expect(find.text('Your SOS'), findsOneWidget);
    expect(find.text('Demo Hospital has your SOS.'), findsOneWidget);
    expect(find.text('Send an SOS to a hospital'), findsNothing);
  });

  testWidgets('an SOS that did not go out says so and points to 1122', (tester) async {
    await pumpApp(tester);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/emergency');
    await tapOn(tester, find.text('Trapped'));
    await tester.enterText(find.widgetWithText(TextField, 'Your phone number'), '0300 1234567');
    await tapOn(tester, find.byType(FlutterMap));
    answer('POST /emergency/sos', {
      'error': {'code': 'server_error', 'message': 'The server is busy.', 'details': []},
    }, status: 500);
    await hold(tester, 'Hold to send the SOS');
    expect(find.text('Your SOS was not sent. Phone 1122 now.'), findsOneWidget);
    // Everything typed is still there.
    expect(find.text('0300 1234567'), findsOneWidget);
  });

  testWidgets('an open SOS: who helps, a message, and cancelling it', (tester) async {
    await pumpApp(tester);
    answer('GET /emergency/now', nowJson(mySos: sosJson(status: 'accepted')));
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/emergency');
    expect(find.text('Demo Hospital is helping you.'), findsOneWidget);
    expect(find.text('We are on the roof.'), findsOneWidget);
    // What the hospital reads about them is not for the caller.
    expect(find.textContaining('In short'), findsNothing);

    answer('POST /emergency/sos/31/messages', sosJson(status: 'accepted'));
    final field = find.widgetWithText(TextField, 'Write to the hospital');
    await show(tester, field);
    await tester.enterText(field, 'Please hurry');
    await tapOn(tester, find.byTooltip('Send the message'));
    expect(bodyOf('POST', '/emergency/sos/31/messages'), {'body': 'Please hurry'});

    answer('POST /emergency/sos/31/cancel', sosJson(status: 'cancelled'));
    answer('GET /emergency/now', nowJson());
    await hold(tester, 'Hold to cancel the SOS');
    expect(sent('POST', '/emergency/sos/31/cancel'), isNotNull);
    expect(find.text('Your SOS is cancelled. The hospital has been told.'), findsOneWidget);
    expect(find.text('Send an SOS to a hospital'), findsOneWidget);
    expect(find.text('There is no disaster alert right now.'), findsOneWidget);
  });

  testWidgets('when no hospital answered, the caller is told to phone 1122', (tester) async {
    await pumpApp(tester);
    answer('GET /emergency/now', nowJson(mySos: sosJson(withHospital: false, escalated: true)));
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/emergency');
    expect(find.text('No hospital has answered. Phone 1122 now.'), findsOneWidget);
    expect(find.widgetWithText(TextField, 'Write to the hospital'), findsNothing);
  });

  testWidgets('without a connection the numbers and the advice are still there', (tester) async {
    await pumpApp(tester);
    answer('GET /emergency/now', {
      'error': {'code': 'server_error', 'message': 'Down.', 'details': []},
    }, status: 500);
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/emergency');
    expect(find.text('Call 1122'), findsOneWidget);
    expect(find.text('The SOS page did not load'), findsOneWidget);
    expect(find.text('What to do in a disaster'), findsOneWidget);
    answers.clear();
    await tester.tap(find.text('Try again'));
    await settle(tester);
    expect(find.text('Send an SOS to a hospital'), findsOneWidget);
  });

  testWidgets('a field worker sees alerts and numbers, but no calls', (tester) async {
    await pumpApp(tester, loginRole: 'worker');
    await signIn(tester, 'worker@example.com');
    await openPath(tester, '/worker/emergency');
    expect(find.text('Call 1122'), findsOneWidget);
    expect(find.text('Flood alert: Lahore'), findsWidgets);
    expect(find.text('Send an SOS to a hospital'), findsNothing);
    expect(sent('GET', '/emergency/sos'), isNull);
  });

  testWidgets('hospital staff land on their home screen, open the desk and answer a call', (tester) async {
    await pumpApp(tester, loginRole: 'hospital');
    final demo = find.widgetWithText(OutlinedButton, 'Hospital');
    await tester.ensureVisible(demo);
    await tester.pump();
    await tester.tap(demo);
    await settle(tester);
    expect(find.text('Welcome, Dr. Kamran Yousaf!'), findsOneWidget);
    expect(find.text('Orders'), findsNothing);
    // One small line about emergencies, and nothing else.
    expect(find.text('3 people injured'), findsNothing);
    expect(find.text('Flood alert: Lahore'), findsNothing);
    await tapOn(tester, find.textContaining('1 call is waiting for your answer', findRichText: true));
    expect(find.textContaining('Demo Hospital.', findRichText: true), findsOneWidget);

    await tapOn(tester, find.text('3 people injured'));
    expect(find.text('SOS #31'), findsOneWidget);
    expect(find.text('0300 1234567'), findsOneWidget);
    expect(find.text('In short: Three people hurt by a fallen wall.'), findsOneWidget);
    expect(find.textContaining('the next hospital gets this call by itself'), findsOneWidget);

    answer('POST /emergency/sos/31/accept', sosJson(status: 'accepted'));
    answer('GET /emergency/sos/31', sosJson(status: 'accepted'));
    await tapOn(tester, find.text('We will help'));
    expect(sent('POST', '/emergency/sos/31/accept'), isNotNull);
    expect(find.text('Hospital is helping'), findsOneWidget);
    expect(find.text('Help was given'), findsOneWidget);
    // Sends the profile's place of work, not a department.
    await tester.pageBack();
    await settle(tester);
    await openPath(tester, '/hospital/profile');
    expect(find.text('Demo Hospital'), findsOneWidget);
    expect(find.text('Department'), findsNothing);
  });

  testWidgets('the messages on the home screen of a hospital leave out emergencies', (tester) async {
    await pumpApp(tester, loginRole: 'hospital');
    Map<String, dynamic> message(int id, String title, String type) => {
      'id': id,
      'user_id': 5,
      'report_id': null,
      'notification_type': type,
      'title': title,
      'message': 'More about it.',
      'is_read': false,
      'created_at': '2026-11-03T08:00:00Z',
    };
    answer(
      'GET /notifications',
      page([message(1, 'Meeting on Sunday', 'announcement'), message(2, 'A new SOS', 'sos')]),
    );
    await signIn(tester, 'hospital@example.com');
    await scrollTo(tester, find.text('Meeting on Sunday'));
    expect(find.text('A new SOS'), findsNothing);
    await tapOn(tester, find.text('Meeting on Sunday'));
    expect(find.text('Mark all read'), findsOneWidget);
    expect(find.text('A new SOS'), findsOneWidget);
  });

  testWidgets('a hospital is told when its messages do not load', (tester) async {
    await pumpApp(tester, loginRole: 'hospital');
    answer('GET /notifications', {
      'error': {'code': 'broken', 'message': 'Broken.', 'details': []},
    }, status: 500);
    await signIn(tester, 'hospital@example.com');
    await tester.pump(const Duration(seconds: 5));
    expect(find.textContaining('1 call is waiting for your answer', findRichText: true), findsOneWidget);
    await scrollTo(tester, find.text('Your messages did not load. Pull down to try again.'));
  });

  testWidgets('a call that is passed on closes its page', (tester) async {
    await pumpApp(tester, loginRole: 'hospital');
    await signIn(tester, 'hospital@example.com');
    await openPath(tester, '/hospital/desk');
    await tapOn(tester, find.text('3 people injured'));
    answer('POST /emergency/sos/31/pass-on', {'message': 'City Clinic has the call now.'});
    answer('GET /emergency/sos', page([]));
    answer('GET /emergency/sos/31', {
      'error': {'code': 'not_found', 'message': 'Not found.', 'details': []},
    }, status: 404);
    await hold(tester, 'Hold to pass it on');
    expect(find.text('SOS #31'), findsNothing);
    expect(find.text('City Clinic has the call now.'), findsOneWidget);
    expect(find.text('Nobody is waiting for help'), findsOneWidget);
  });

  testWidgets('a call taken over by another hospital closes by itself', (tester) async {
    await pumpApp(tester, loginRole: 'hospital');
    await signIn(tester, 'hospital@example.com');
    await openPath(tester, '/hospital/desk');
    await tapOn(tester, find.text('3 people injured'));
    answer('GET /emergency/sos/31', {
      'error': {'code': 'not_found', 'message': 'Not found.', 'details': []},
    }, status: 404);
    await tester.pump(const Duration(seconds: 9));
    await settle(tester);
    expect(find.text('SOS #31'), findsNothing);
    expect(find.text('This call is with another hospital now.'), findsOneWidget);
  });

  testWidgets('the demo administrator looks around, but cannot warn everybody', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    await signIn(tester, 'admin@example.com');
    await openPath(tester, '/admin/more');
    await tester.tap(find.text('Emergency Control'));
    await settle(tester);
    expect(find.text('You are the demo administrator'), findsOneWidget);
    final byHand = find.widgetWithText(OutlinedButton, 'Warn everybody by hand');
    expect(tester.widget<OutlinedButton>(byHand).onPressed, isNull);
    final automatic = find.byWidgetPredicate((w) => w is SquashSwitch && w.value);
    expect(tester.widget<SquashSwitch>(automatic.first).onChanged, isNull);
    for (final label in ['Hold to send it to all accounts', 'Hold to end the alert']) {
      expect(tester.widget<HoldButton>(find.widgetWithText(HoldButton, label)).onConfirm, isNull, reason: label);
    }
    await tapOn(tester, find.text('Hospitals'));
    for (final label in ['Add hospital', 'Edit', 'Add staff']) {
      final button = find.widgetWithText(OutlinedButton, label).first;
      expect(tester.widget<OutlinedButton>(button).onPressed, isNull, reason: label);
    }
  });

  testWidgets('an administrator decides about a held alert', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    answer('POST /auth/login', realAdmin);
    answer(
      'GET /emergency/status',
      statusJson(
        waiting: [adminAlertJson(id: 22, title: 'Earthquake: Quetta', heldBecause: 'Two sources disagree.')],
      ),
    );
    await signIn(tester, 'adam@city.test');
    await openPath(tester, '/admin/more/emergency');
    expect(find.text('Not sent yet: Earthquake: Quetta'), findsOneWidget);
    expect(find.text('Two sources disagree.'), findsOneWidget);
    expect(find.text('You are the demo administrator'), findsNothing);

    answer('POST /emergency/alerts/22/send', adminAlertJson(id: 22));
    answer('GET /emergency/status', statusJson());
    await hold(tester, 'Hold to send it to all accounts');
    expect(sent('POST', '/emergency/alerts/22/send'), isNotNull);
    expect(find.text('Not sent yet: Earthquake: Quetta'), findsNothing);
    expect(find.text('Everybody is being warned now.'), findsOneWidget);
  });

  testWidgets('warning by hand checks the form and needs a full hold', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    answer('POST /auth/login', realAdmin);
    answer('GET /emergency/status', statusJson());
    await signIn(tester, 'adam@city.test');
    await openPath(tester, '/admin/more/emergency');
    await tapOn(tester, find.text('Warn everybody by hand'));
    expect(find.textContaining('40 accounts an email'), findsOneWidget);
    await hold(tester, 'Hold to warn everybody');
    expect(find.text('Name the area'), findsOneWidget);
    expect(sent('POST', '/emergency/alerts'), isNull);

    answer('POST /emergency/alerts', adminAlertJson(), status: 201);
    await show(tester, find.widgetWithText(TextFormField, 'Area'));
    await tester.enterText(find.widgetWithText(TextFormField, 'Area'), 'Lahore');
    await hold(tester, 'Hold to warn everybody');
    expect(bodyOf('POST', '/emergency/alerts'), {'kind': 'flood', 'area': 'Lahore', 'hours': 24});
    expect(find.textContaining('Everybody has a notice in the app'), findsOneWidget);
  });

  testWidgets('stopped emails go on, and an alert ends with a hold', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    answer('POST /auth/login', realAdmin);
    answer('GET /emergency/status', statusJson());
    await signIn(tester, 'adam@city.test');
    await openPath(tester, '/admin/more/emergency');
    expect(find.text('25 of 40 emails sent, 1 not possible. Stopped.'), findsOneWidget);
    answer('POST /emergency/alerts/21/resume-emails', adminAlertJson(emailStatus: 'sending'));
    await tapOn(tester, find.text('Send the rest now'));
    expect(sent('POST', '/emergency/alerts/21/resume-emails'), isNotNull);
    answer('POST /emergency/alerts/21/end', adminAlertJson());
    await hold(tester, 'Hold to end the alert');
    expect(sent('POST', '/emergency/alerts/21/end'), isNotNull);
  });

  testWidgets('hospitals: hide one, and give one a staff account', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    answer('POST /auth/login', realAdmin);
    answer('GET /emergency/status', statusJson());
    answer('GET /emergency/hospitals', page([hospitalJson()]));
    await signIn(tester, 'adam@city.test');
    await openPath(tester, '/admin/more/emergency');
    await tapOn(tester, find.text('Hospitals'));
    expect(find.text('1 account'), findsOneWidget);

    answer('PATCH /emergency/hospitals/1', hospitalJson(active: false));
    final shown = find.byWidgetPredicate(
      (w) => w is SquashSwitch && w.label == 'Demo Hospital is shown and can get calls',
    );
    await tapOn(tester, shown);
    expect(bodyOf('PATCH', '/emergency/hospitals/1'), {'is_active': false});

    // The notice about the change lies over the sheet for a moment.
    await tester.pump(const Duration(seconds: 5));
    await settle(tester);
    await tapOn(tester, find.text('Add staff'));
    expect(find.text('New hospital staff'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextFormField, 'Full name'), 'Dr. Imran Shah');
    await tester.enterText(find.widgetWithText(TextFormField, 'Email'), 'imran@hospital.test');
    await tester.enterText(find.widgetWithText(TextFormField, 'Temporary password'), 'Welcome-2026!');
    answer('POST /users/workers', {...hospitalUserJson, 'id': 8, 'full_name': 'Dr. Imran Shah'}, status: 201);
    await tapOn(tester, find.text('Create account'));
    final request = server.requests.lastWhere((r) => r.method == 'POST' && r.path.startsWith('/users'));
    expect(request.data, containsPair('hospital_id', 1));
    expect(request.data as Map, isNot(contains('department_id')));
    expect(find.textContaining('Dr. Imran Shah can sign in now.'), findsOneWidget);
  });

  testWidgets('a new hospital needs a name and a place', (tester) async {
    await pumpApp(tester, loginRole: 'admin');
    answer('POST /auth/login', realAdmin);
    answer('GET /emergency/status', statusJson());
    await signIn(tester, 'adam@city.test');
    await openPath(tester, '/admin/more/emergency');
    await tapOn(tester, find.text('Hospitals'));
    await tapOn(tester, find.text('Add hospital'));
    final save = find.widgetWithText(FilledButton, 'Add hospital');
    await tapOn(tester, save);
    expect(find.text('At least 3 letters'), findsOneWidget);
    expect(find.text('Place the pin on the map'), findsOneWidget);

    await show(tester, find.widgetWithText(TextFormField, 'Name'));
    await tester.enterText(find.widgetWithText(TextFormField, 'Name'), 'New Hospital');
    await tapOn(tester, find.byType(FlutterMap));
    answer('POST /emergency/hospitals', hospitalJson(id: 9, name: 'New Hospital'), status: 201);
    await tapOn(tester, save);
    expect(bodyOf('POST', '/emergency/hospitals'), containsPair('name', 'New Hospital'));
    expect(bodyOf('POST', '/emergency/hospitals'), containsPair('phone', null));
    expect(find.text('New Hospital is on the map now.'), findsOneWidget);
  });

  testWidgets('a long emergency notice is folded and opens the section', (tester) async {
    await pumpApp(tester);
    answer(
      'GET /notifications',
      page([
        {
          'id': 5,
          'user_id': 2,
          'report_id': null,
          'notification_type': 'emergency_alert',
          'title': 'Flood alert: Lahore',
          'message': 'Leave low places near the river now. ' * 12,
          'is_read': true,
          'created_at': '2026-12-27T08:00:00Z',
        },
      ]),
    );
    await signIn(tester, 'citizen@example.com');
    await openPath(tester, '/citizen/alerts');
    expect(find.text('Show all of it'), findsOneWidget);
    await tester.tap(find.text('Show all of it'));
    await settle(tester);
    expect(find.text('Show less'), findsOneWidget);
    await tester.tap(find.text('Flood alert: Lahore'));
    await settle(tester);
    expect(find.text('Emergency & SOS'), findsOneWidget);
  });
}
