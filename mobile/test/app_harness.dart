import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:neighborhood_reporter/app.dart';
import 'package:neighborhood_reporter/core/api_client.dart';
import 'package:neighborhood_reporter/core/settings.dart';
import 'package:neighborhood_reporter/core/token_store.dart';
import 'package:neighborhood_reporter/services/services.dart';
import 'package:neighborhood_reporter/state/auth_controller.dart';
import 'package:neighborhood_reporter/ui/widgets/hold_button.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers.dart';

const popupChannel = MethodChannel('civicwatch/popups');

Map<String, dynamic> page(List<Object> items) => {
  'items': items,
  'meta': {'page': 1, 'page_size': 20, 'total_items': items.length, 'total_pages': 1},
};

Map<String, dynamic> userJson(int id, String name, String role) => {
  'id': id,
  'full_name': name,
  'email': '$role@example.com',
  'role': role,
  'is_active': true,
  'is_verified': true,
  'department_id': role == 'worker' ? 3 : null,
  'created_at': '2026-10-10T12:00:00Z',
  'updated_at': '2026-10-10T12:00:00Z',
};

/// Dr. Kamran Yousaf, who answers SOS calls at the demo hospital.
final hospitalUserJson = {
  ...userJson(5, 'Dr. Kamran Yousaf', 'worker'),
  'email': 'hospital@example.com',
  'department_id': null,
  'hospital_id': 1,
  'hospital_name': 'Demo Hospital',
};

String _fromNow(Duration time) => DateTime.now().add(time).toUtc().toIso8601String();

Map<String, dynamic> alertJson({int id = 21, String title = 'Flood alert: Lahore', bool over = false}) => {
  'id': id,
  'kind': 'flood',
  'title': title,
  'area': 'Lahore',
  'message': 'The river Ravi is rising fast. Leave low places near the river now.',
  'source': 'pmd',
  'source_url': 'https://example.org/warning',
  'started_at': _fromNow(const Duration(hours: -2)),
  'announced_at': _fromNow(const Duration(hours: -2)),
  'expires_at': _fromNow(const Duration(hours: 20)),
  'ended_at': over ? _fromNow(const Duration(hours: -1)) : null,
};

Map<String, dynamic> adminAlertJson({
  int id = 21,
  String title = 'Flood alert: Lahore',
  String? heldBecause,
  String emailStatus = 'stopped',
}) => {
  ...alertJson(id: id, title: title),
  if (heldBecause != null) 'announced_at': null,
  'written_by_ai': true,
  'held_because': heldBecause,
  'email_status': emailStatus,
  'email_total': 40,
  'email_sent': 25,
  'email_failed': 1,
  'email_next_at': null,
  'email_problem': emailStatus == 'stopped' ? 'The email service did not answer.' : null,
};

Map<String, dynamic> nearHospitalJson({int id = 1, String name = 'Demo Hospital', bool answersHere = true}) => {
  'id': id,
  'name': name,
  'city': 'Lahore',
  'address': 'Mall Road, Lahore',
  'phone': '042 111 222 333',
  'latitude': 31.53,
  'longitude': 74.35,
  'distance_km': 1.42,
  'answers_here': answersHere,
};

Map<String, dynamic> hospitalJson({int id = 1, String name = 'Demo Hospital', int staff = 1, bool active = true}) => {
  'id': id,
  'name': name,
  'city': 'Lahore',
  'address': 'Mall Road, Lahore',
  'phone': '042 111 222 333',
  'latitude': 31.53,
  'longitude': 74.35,
  'is_active': active,
  'staff_count': staff,
};

/// A call for help as the server sends it.
Map<String, dynamic> sosJson({int id = 31, String status = 'sent', bool withHospital = true, bool escalated = false}) =>
    {
      'id': id,
      'need': 'injured',
      'people_count': 3,
      'phone': '0300 1234567',
      'note': 'A wall fell on us.',
      'latitude': 31.52,
      'longitude': 74.35,
      'urgency': 'critical',
      'summary': 'Three people hurt by a fallen wall.',
      'status': status,
      'citizen_name': 'Carl Citizen',
      'worker_name': status == 'accepted' ? 'Dr. Kamran Yousaf' : null,
      'hospital': withHospital ? nearHospitalJson() : null,
      'created_at': _fromNow(const Duration(minutes: -2)),
      'passes_on_at': status == 'sent' && !escalated ? _fromNow(const Duration(minutes: 3)) : null,
      'escalated_at': escalated ? _fromNow(const Duration(minutes: -1)) : null,
      'accepted_at': status == 'accepted' ? _fromNow(const Duration(minutes: -1)) : null,
      'events': [
        {
          'id': 1,
          'kind': 'sent',
          'body': 'SOS sent.',
          'created_at': _fromNow(const Duration(minutes: -2)),
          'by': 'citizen',
          'name': 'Carl Citizen',
        },
        {
          'id': 2,
          'kind': 'message',
          'body': 'We are on the roof.',
          'created_at': _fromNow(const Duration(minutes: -1)),
          'by': 'citizen',
          'name': 'Carl Citizen',
        },
      ],
    };

Map<String, dynamic> nowJson({List<Object> alerts = const [], Object? mySos, int openCalls = 0, int waiting = 0}) => {
  'alerts': alerts,
  'my_sos': mySos,
  'open_calls': openCalls,
  'waiting_alerts': waiting,
};

Map<String, dynamic> statusJson({bool locked = false, List<Object> waiting = const []}) => {
  'auto_alerts': true,
  'is_watching': true,
  'emails_ready': true,
  'email_accounts': 40,
  'connected_hospitals': 1,
  'practice_allowed': true,
  'needs_own_password': locked,
  'answer_minutes': 5,
  'sources': [
    {'source': 'usgs', 'answered_at': _fromNow(const Duration(minutes: -1)), 'is_working': true},
    {'source': 'pmd', 'answered_at': _fromNow(const Duration(hours: -3)), 'is_working': false},
    {'source': 'gdacs', 'answered_at': null, 'is_working': null},
  ],
  'waiting': waiting,
};

Map<String, dynamic> announcementJson({
  int id = 61,
  String title = 'Clean-up day on Sunday',
  String emailStatus = 'off',
  bool takenBack = false,
}) => {
  'id': id,
  'title': title,
  'message': 'We meet at the park gate at 9 in the morning. Bring gloves.',
  'audience': 'citizens',
  'notified': 12,
  'created_at': _fromNow(const Duration(hours: -3)),
  'withdrawn_at': takenBack ? _fromNow(const Duration(hours: -1)) : null,
  'email_status': emailStatus,
  'email_total': emailStatus == 'off' ? 0 : 12,
  'email_sent': emailStatus == 'off' ? 0 : 7,
  'email_failed': 0,
  'email_next_at': null,
  'email_problem': emailStatus == 'stopped' ? 'The email service did not answer.' : null,
};

Map<String, dynamic> announcementSetupJson({bool locked = false, bool emailsReady = true}) => {
  'emails_ready': emailsReady,
  'needs_own_password': locked,
  'audiences': [
    {'audience': 'everyone', 'people': 16, 'emails': 9},
    {'audience': 'citizens', 'people': 12, 'emails': 7},
    {'audience': 'workers', 'people': 1, 'emails': 1},
  ],
};

/// What a test wants the server to say, like 'GET /emergency/now'. Set it after
/// [pumpApp]; it comes before the answers below.
final answers = <String, FakeResponse>{};

/// The emergency part of the fake server: one running flood alert, no calls.
FakeResponse? _emergency(String loginRole, RequestOptions options) =>
    switch ('${options.method} ${options.uri.path.replaceFirst('/api/v1/emergency', '')}') {
      'GET /now' => FakeResponse(
        200,
        nowJson(alerts: [alertJson()], openCalls: loginRole == 'hospital' || loginRole == 'admin' ? 1 : 0),
      ),
      'GET /alerts' => FakeResponse(200, page([alertJson(), alertJson(id: 20, title: 'Heatwave: Multan', over: true)])),
      'GET /admin/alerts' => FakeResponse(200, page([adminAlertJson()])),
      'GET /status' => FakeResponse(
        200,
        statusJson(
          locked: true,
          waiting: [
            adminAlertJson(
              id: 22,
              title: 'Earthquake: Quetta',
              heldBecause: 'Two sources disagree about the strength.',
            ),
          ],
        ),
      ),
      'GET /hospitals' => FakeResponse(
        200,
        page([
          hospitalJson(),
          hospitalJson(id: 2, name: 'A Hospital With A Very Long Name In Lahore', staff: 0, active: false),
        ]),
      ),
      'GET /hospitals/nearby' => FakeResponse(200, [
        nearHospitalJson(),
        nearHospitalJson(id: 2, name: 'City Clinic', answersHere: false),
      ]),
      'GET /sos' => FakeResponse(
        200,
        page([sosJson(status: options.uri.queryParameters['is_open'] == 'true' ? 'sent' : 'completed')]),
      ),
      'GET /sos/31' => FakeResponse(200, sosJson()),
      _ => null,
    };

/// A tiny fake of the backend, enough for the screens under test.
FakeResponse? fakeBackend(String loginRole, RequestOptions options) {
  final path = options.uri.path;
  final given = answers['${options.method} ${path.replaceFirst('/api/v1', '')}'];
  if (given != null) return given;
  if (_emergency(loginRole, options) case final answer?) return answer;
  final names = {'citizen': 'Carl Citizen', 'admin': 'Adam Admin', 'worker': 'Dave Miller'};
  final ids = {'citizen': 2, 'admin': 3, 'worker': 4};
  switch (path) {
    case '/api/v1/reports/11':
      return FakeResponse(200, backendReport(id: 11));
    case '/api/v1/reports/11/photos':
      return const FakeResponse(200, []);
    case '/api/v1/reports/11/history':
      return const FakeResponse(200, [
        {
          'id': 1,
          'report_id': 11,
          'old_status': null,
          'new_status': 'submitted',
          'changed_by_id': 2,
          'note': null,
          'created_at': '2026-11-01T10:00:00Z',
        },
        {
          'id': 2,
          'report_id': 11,
          'old_status': 'submitted',
          'new_status': 'under_review',
          'changed_by_id': 3,
          'note': 'Looks valid.',
          'created_at': '2026-11-01T11:00:00Z',
        },
        {
          'id': 3,
          'report_id': 11,
          'old_status': 'under_review',
          'new_status': 'assigned',
          'changed_by_id': 3,
          'note': null,
          'created_at': '2026-11-01T12:00:00Z',
        },
      ]);
    case '/api/v1/reports/13':
      return FakeResponse(200, backendReport(id: 13, status: 'submitted', workerId: null));
    case '/api/v1/reports/12':
      return FakeResponse(200, backendReport(id: 12, status: 'resolved'));
    case '/api/v1/reports/12/photos' || '/api/v1/reports/13/photos':
    case '/api/v1/reports/12/history' || '/api/v1/reports/13/history':
      return const FakeResponse(200, []);
    case '/api/v1/reports/12/votes' || '/api/v1/reports/13/votes':
      return const FakeResponse(200, {'report_id': 12, 'count': 0, 'voted': false});
    case '/api/v1/reports/map':
      return FakeResponse(200, [backendReport(id: 11), backendReport(id: 12, status: 'resolved')]);
    case '/api/v1/users':
      return FakeResponse(200, page([userJson(4, 'Dave Miller', 'worker'), userJson(9, 'Zed Zero', 'citizen')]));
    case '/api/v1/reports/11/votes':
      return const FakeResponse(200, {'report_id': 11, 'count': 3, 'voted': false});
    case '/api/v1/ai/reports/11/auto-route':
      return const FakeResponse(200, {
        'department_id': 3,
        'department_name': 'Sanitation',
        'suggested_worker': {
          'worker_id': 4,
          'worker_name': 'Dave Miller',
          'department_id': 3,
          'open_assignments': 2,
          'recent_on_time_rate': 0.9,
          'score': 0.81,
        },
      });
    case '/api/v1/ai/reports/11/cluster':
      return const FakeResponse(200, {'cluster_id': null, 'canonical_report_id': 11, 'members': []});
    case '/health':
      return const FakeResponse(200, {'status': 'ok'});
    case '/api/v1/auth/login':
      return FakeResponse(200, {
        'access_token': 'token-$loginRole',
        'token_type': 'bearer',
        'expires_in': 3600,
        'user': loginRole == 'hospital' ? hospitalUserJson : userJson(ids[loginRole]!, names[loginRole]!, loginRole),
      });
    case '/api/v1/reports':
      return FakeResponse(200, page([backendReport(id: 11), backendReport(id: 12, status: 'resolved')]));
    case '/api/v1/notifications':
      return FakeResponse(
        200,
        page([
          {
            'id': 1,
            'user_id': 2,
            'report_id': 11,
            'notification_type': 'status_changed',
            'title': 'Report status updated',
            'message': 'Report #11 moved from under_review to assigned.',
            'is_read': false,
            'created_at': '2026-11-03T08:00:00Z',
          },
        ]),
      );
    case '/api/v1/devices/phone':
      return const FakeResponse(201, {'key': 'the-key-of-this-phone', 'latest_id': 40});
    case '/api/v1/announcements':
      return FakeResponse(
        200,
        page([announcementJson(emailStatus: 'stopped'), announcementJson(id: 60, title: 'No water', takenBack: true)]),
      );
    case '/api/v1/announcements/setup':
      return FakeResponse(200, announcementSetupJson(locked: true));
    case '/api/v1/notifications/unread-count':
      return const FakeResponse(200, {'unread': 1});
    case '/api/v1/analytics/overview':
      return const FakeResponse(200, {
        'total_reports': 42,
        'open_reports': 9,
        'resolved_reports': 30,
        'rejected_reports': 3,
        'overdue_reports': 2,
        'reports_last_7_days': 6,
        'average_resolution_hours': 20.5,
        'on_time_rate': 0.9,
      });
    case '/api/v1/analytics/reports-by-status':
      return const FakeResponse(200, [
        {'status': 'assigned', 'count': 4},
        {'status': 'in_progress', 'count': 3},
      ]);
    case '/api/v1/analytics/reports-by-category':
      return const FakeResponse(200, [
        {'category': 'garbage', 'count': 12},
      ]);
    case '/api/v1/analytics/reports-over-time':
      return const FakeResponse(200, [
        {'day': '2026-11-01', 'count': 2},
      ]);
    case '/api/v1/analytics/department-performance':
      return const FakeResponse(200, [
        {
          'department_id': 3,
          'department_name': 'Sanitation',
          'total_reports': 10,
          'resolved_reports': 8,
          'overdue_reports': 1,
          'average_resolution_hours': 12.0,
          'on_time_rate': 0.75,
        },
      ]);
    case '/api/v1/bonus/current-leaderboard':
      return const FakeResponse(200, [
        {
          'worker_id': 4,
          'worker_name': 'Dave Miller',
          'resolved_count': 5,
          'average_rating': 4.6,
          'average_hours_to_resolve': 10.0,
          'on_time_rate': 0.9,
          'total_score': 0.87,
        },
      ]);
    case '/api/v1/bonus':
      return const FakeResponse(200, []);
    case '/api/v1/departments':
      return FakeResponse(
        200,
        page([
          {
            'id': 3,
            'name': 'Sanitation',
            'is_active': true,
            'default_sla_hours': 48,
            'worker_count': 2,
            'created_at': '2026-10-10T12:00:00Z',
            'updated_at': '2026-10-10T12:00:00Z',
          },
        ]),
      );
  }
  return const FakeResponse(404, {
    'error': {'code': 'not_found', 'message': 'Not found.', 'details': []},
  });
}

/// The fake server, to check what the app asked it.
late FakeAdapter server;

/// The Android side of pop-ups (Popups.kt), with what the person answers.
class FakePhone {
  FakePhone({this.wanted = true, this.allowed = false, this.saysYes = true, this.opened});

  bool wanted;
  bool allowed;
  bool asked = false;

  /// The answer to "Allow CivicWatch to send you notifications?".
  bool saysYes;

  /// The app was started by a tap on a pop-up: whether that one was urgent.
  bool? opened;

  /// What the phone asks the server with. Null while pop-ups are off.
  Map<Object?, Object?>? running;
  final calls = <String>[];

  Future<Object?> handle(MethodCall call) async {
    calls.add(call.method);
    switch (call.method) {
      case 'status':
        return {'wanted': wanted, 'allowed': allowed, 'asked': asked, 'user': running?['user'], 'url': running?['url']};
      case 'ask':
        wanted = true;
        asked = true;
        return allowed = saysYes;
      case 'start':
        running = call.arguments as Map<Object?, Object?>;
      case 'stop':
        running = null;
        if (call.arguments == true) wanted = false;
      case 'opened':
        return opened;
    }
    return null;
  }
}

Future<void> pumpApp(
  WidgetTester tester, {
  String loginRole = 'citizen',
  double textScale = 1,
  bool dark = false,
  FakePhone? phone,
}) async {
  tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(popupChannel, phone?.handle);
  // A typical phone (390 x 844 logical px), so layout overflows on narrow
  // screens fail the test.
  tester.view.physicalSize = const Size(1170, 2532);
  tester.view.devicePixelRatio = 3;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  tester.platformDispatcher.platformBrightnessTestValue = dark ? Brightness.dark : Brightness.light;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  SharedPreferences.setMockInitialValues({});
  answers.clear();
  final settings = await AppSettings.load();
  final api = ApiClient(baseUrl: 'https://api.test/api/v1', tokenStore: MemoryTokenStore(), retryDelay: Duration.zero);
  api.dio.httpClientAdapter = server = FakeAdapter((o) => fakeBackend(loginRole, o));
  final services = Services(api);
  final auth = AuthController(api, services.auth);
  await tester.pumpWidget(CivicWatchApp(settings: settings, services: services, auth: auth));
  await auth.bootstrap();
  await settle(tester);
}

/// pumpAndSettle never settles while a spinner is animating, so pump a few
/// frames instead.
Future<void> settle(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> signIn(WidgetTester tester, String email) async {
  await tester.enterText(find.widgetWithText(TextFormField, 'Email address'), email);
  await tester.enterText(find.widgetWithText(TextFormField, 'Password'), 'Password123!');
  final button = find.widgetWithText(FilledButton, 'Sign in');
  await tester.ensureVisible(button);
  await tester.pump();
  await tester.tap(button);
  await settle(tester);
}

/// Drags the page up until [target] is well inside the screen.
Future<void> scrollTo(WidgetTester tester, Finder target) async {
  for (var i = 0; i < 25; i++) {
    final found = target.evaluate();
    if (found.isNotEmpty && tester.getCenter(target.first).dy < 640) return;
    await tester.dragFrom(const Offset(195, 420), const Offset(0, -160));
    await tester.pump(const Duration(milliseconds: 100));
  }
  fail('Did not find $target by scrolling.');
}

/// The last request of this kind, or null.
Object? sent(String method, String path) =>
    server.requests.where((r) => r.method == method && r.path == path).lastOrNull;

Map<String, dynamic> bodyOf(String method, String path) =>
    server.requests.lastWhere((r) => r.method == method && r.path == path).data as Map<String, dynamic>;

/// Moves [target] well into view, wherever it is on a long page.
Future<void> show(WidgetTester tester, Finder target) async {
  // A field that was just typed in still scrolls the page.
  await settle(tester);
  await Scrollable.ensureVisible(tester.element(target), alignment: 0.4);
  await tester.pump();
}

Future<void> tapOn(WidgetTester tester, Finder target) async {
  await show(tester, target);
  await tester.tap(target);
  await settle(tester);
}

/// Presses a hold button until it goes off.
Future<void> hold(WidgetTester tester, String label) async {
  final button = find.widgetWithText(HoldButton, label);
  await show(tester, button);
  final press = await tester.startGesture(tester.getCenter(button));
  await settle(tester);
  await tester.pump(const Duration(milliseconds: 100));
  await press.up();
  await settle(tester);
}

/// Answers with everything the server says from now on.
void answer(String request, Object? body, {int status = 200}) => answers[request] = FakeResponse(status, body);

/// An administrator who is not one of the demo accounts.
final realAdmin = {
  'access_token': 'token-admin',
  'token_type': 'bearer',
  'expires_in': 3600,
  'user': {...userJson(3, 'Adam Admin', 'admin'), 'email': 'adam@city.test'},
};

/// Goes straight to a page, as a link or a notification would.
Future<void> openPath(WidgetTester tester, String path) async {
  GoRouter.of(tester.element(find.byType(Scaffold).first)).go(path);
  await settle(tester);
}
