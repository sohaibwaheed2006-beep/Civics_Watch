import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:neighborhood_reporter/app.dart';
import 'package:neighborhood_reporter/core/api_client.dart';
import 'package:neighborhood_reporter/core/settings.dart';
import 'package:neighborhood_reporter/core/token_store.dart';
import 'package:neighborhood_reporter/services/services.dart';
import 'package:neighborhood_reporter/state/auth_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers.dart';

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

/// A tiny fake of the backend, enough for the screens under test.
FakeResponse? fakeBackend(String loginRole, RequestOptions options) {
  final path = options.uri.path;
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
        'user': userJson(ids[loginRole]!, names[loginRole]!, loginRole),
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

Future<void> pumpApp(
  WidgetTester tester, {
  String loginRole = 'citizen',
  double textScale = 1,
  bool dark = false,
}) async {
  // A typical phone (390 x 844 logical px), so layout overflows on narrow
  // screens fail the test.
  tester.view.physicalSize = const Size(1170, 2532);
  tester.view.devicePixelRatio = 3;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  tester.platformDispatcher.platformBrightnessTestValue = dark ? Brightness.dark : Brightness.light;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  SharedPreferences.setMockInitialValues({});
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

/// Goes straight to a page, as a link or a notification would.
Future<void> openPath(WidgetTester tester, String path) async {
  GoRouter.of(tester.element(find.byType(Scaffold).first)).go(path);
  await settle(tester);
}
