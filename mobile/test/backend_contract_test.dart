// Read-only contract test against a running backend. It signs in as the
// seeded demo accounts and exercises every GET the app makes, parsing the
// real responses with the app's own services and models. Nothing stays written.
//
// Skipped unless CIVICWATCH_API_URL is set:
//   $env:CIVICWATCH_API_URL = 'http://127.0.0.1:8000/api/v1'
//   flutter test test/backend_contract_test.dart
@Tags(['backend'])
library;

import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:neighborhood_reporter/core/api_client.dart';
import 'package:neighborhood_reporter/core/api_error.dart';
import 'package:neighborhood_reporter/core/token_store.dart';
import 'package:neighborhood_reporter/models/ai.dart';
import 'package:neighborhood_reporter/models/announcement.dart';
import 'package:neighborhood_reporter/models/picked_photo.dart';
import 'package:neighborhood_reporter/models/report.dart';
import 'package:neighborhood_reporter/models/report_view.dart';
import 'package:neighborhood_reporter/models/user.dart';
import 'package:neighborhood_reporter/services/report_service.dart';
import 'package:neighborhood_reporter/services/services.dart';

final _url = Platform.environment['CIVICWATCH_API_URL'];
final _password = Platform.environment['CIVICWATCH_DEMO_PASSWORD'] ?? 'Password123!';

Future<(Services, User)> signIn(String email) async {
  final api = ApiClient(baseUrl: _url!, tokenStore: MemoryTokenStore());
  final services = Services(api);
  final result = await services.auth.login(email, _password);
  await api.setToken(result.token);
  return (services, result.user);
}

void main() {
  final skip = _url == null ? 'Set CIVICWATCH_API_URL to run against a backend' : null;

  test('health endpoint answers', () async {
    final api = ApiClient(baseUrl: _url!, tokenStore: MemoryTokenStore());
    expect(await api.warmUp(), isTrue);
  }, skip: skip);

  test('wrong password is a readable 401, not a crash', () async {
    final s = Services(ApiClient(baseUrl: _url!, tokenStore: MemoryTokenStore()));
    try {
      await s.auth.login('citizen@example.com', 'definitely-wrong-password');
      fail('login should have failed');
    } on ApiException catch (e) {
      expect(e.status, 401);
      expect(e.message, isNotEmpty);
      // ignore: avoid_print
      print('wrong password -> ${e.status} "${e.message}"');
    }
  }, skip: skip);

  test('citizen: profile, own reports, detail, map, notifications', () async {
    final (s, user) = await signIn('citizen@example.com');
    expect(user.role, Role.citizen);
    expect((await s.auth.me()).id, user.id);

    final mine = await s.reports.list(const ReportQuery(pageSize: 50));
    // The backend scopes a citizen's list to their own reports.
    expect(mine.items.every((r) => r.citizenId == user.id), isTrue);

    final filtered = await s.reports.list(
      const ReportQuery(category: ReportCategory.garbage, view: ReportView.submitted),
    );
    expect(filtered.items.every((r) => r.category == ReportCategory.garbage), isTrue);

    if (mine.items.isNotEmpty) {
      final detail = await s.reports.detail(mine.items.first.id);
      expect(detail.report.id, mine.items.first.id);
      expect(detail.history, isNotEmpty, reason: 'every report has an initial history row');
      expect(detail.votes, isNotNull);
      for (final p in detail.photos) {
        expect(s.api.resolveUrl(p.url), startsWith('http'));
      }
    }

    final map = await s.reports.map();
    final notifications = await s.notifications.list();
    final unread = await s.notifications.unreadCount();
    final departments = await s.departments.list();
    expect(unread, notifications.where((n) => !n.isRead).length.clamp(0, unread));
    // ignore: avoid_print
    print(
      'citizen #${user.id}: ${mine.totalItems} own reports, ${map.length} on map, '
      '${notifications.length} notifications ($unread unread), ${departments.length} departments',
    );
  }, skip: skip);

  test('worker: queue is scoped to the worker and orders open', () async {
    final (s, user) = await signIn('worker@example.com');
    expect(user.role, Role.worker);
    final queue = await s.reports.list(const ReportQuery(pageSize: 50, sortBy: 'priority'));
    expect(queue.items.every((r) => r.assignedWorkerId == user.id), isTrue);
    if (queue.items.isNotEmpty) {
      final detail = await s.reports.detail(queue.items.first.id);
      expect(detail.report.assignedWorkerId, user.id);
    }
    // ignore: avoid_print
    print('worker #${user.id} (dept ${user.departmentId}): ${queue.totalItems} orders');
  }, skip: skip);

  test('emergency: what every role reads', () async {
    final (citizen, _) = await signIn('citizen@example.com');
    final now = await citizen.emergency.now();
    final alerts = await citizen.emergency.alerts();
    final nearby = await citizen.emergency.nearbyHospitals(31.52, 74.35);
    final mine = await citizen.emergency.calls(open: false);
    expect(now.openCalls, 0);
    expect(nearby, isNotEmpty);
    expect(nearby.map((h) => h.distanceKm).toList(), nearby.map((h) => h.distanceKm).toList()..sort());

    final (hospital, staff) = await signIn('hospital@example.com');
    expect(staff.isHospitalStaff, isTrue);
    expect(staff.hospitalName, isNotEmpty);
    final desk = await hospital.emergency.calls(open: true);

    final (admin, _) = await signIn('admin@example.com');
    final status = await admin.emergency.status();
    final sent = await admin.emergency.adminAlerts();
    final connected = await admin.emergency.hospitals(connected: true);
    final found = await admin.emergency.hospitals(search: 'lahore');
    expect(status.sources, hasLength(3));
    expect(connected.items.every((h) => h.staffCount > 0), isTrue);
    expect(found.totalItems, greaterThan(0));
    expect((await admin.users.workers()).any((w) => w.isHospitalStaff), isFalse);
    // ignore: avoid_print
    print(
      'emergency: ${now.alerts.length} running, ${alerts.totalItems} alerts, ${sent.totalItems} for the admin, '
      '${nearby.length} hospitals near Lahore, ${mine.totalItems} earlier calls, ${desk.totalItems} at the desk, '
      '${connected.totalItems} connected, ${found.totalItems} found, locked ${status.needsOwnPassword}',
    );
  }, skip: skip);

  // Adds a phone, asks for news the way Popups.kt does, and removes it again.
  test('pop-ups and announcements', () async {
    final (citizen, _) = await signIn('citizen@example.com');
    final phone = await citizen.notifications.addPhone();
    expect(phone.key.length, greaterThan(20));
    final asAndroid = Dio(
      BaseOptions(baseUrl: _url!, headers: {'X-Device-Key': phone.key}, validateStatus: (_) => true),
    );
    final news = await asAndroid.get<dynamic>('/devices/phone/news', queryParameters: {'after': 0});
    expect(news.statusCode, 200);
    for (final item in news.data as List) {
      expect(item, {'id': isA<int>(), 'title': isA<String>(), 'body': isA<String>(), 'is_urgent': isA<bool>()});
    }
    final later = await asAndroid.get<dynamic>('/devices/phone/news', queryParameters: {'after': phone.latestId});
    expect(later.data, isEmpty);
    expect((await asAndroid.delete<dynamic>('/devices/phone')).statusCode, 200);
    expect((await asAndroid.get<dynamic>('/devices/phone/news')).statusCode, 401);

    final (admin, _) = await signIn('admin@example.com');
    final setup = await admin.announcements.setup();
    final sent = await admin.announcements.list();
    expect(setup.peopleIn(Audience.everyone), greaterThan(setup.peopleIn(Audience.citizens)));
    // ignore: avoid_print
    print(
      'pop-ups: ${(news.data as List).length} to show; announcements: ${sent.totalItems} sent, '
      '${setup.peopleIn(Audience.everyone)} people, ${setup.emailsIn(Audience.everyone)} emails, '
      'locked ${setup.needsOwnPassword}',
    );
  }, skip: skip);

  // Real AI: sends the web app's sample photos through the app's own photo
  // analysis. POST /ai/vision/analyze stores nothing, but each photo is one
  // Gemini call on the backend's key.
  test(
    'AI photo analysis on real photos',
    () async {
      final (s, _) = await signIn('citizen@example.com');
      // Two example reports and one photo with nothing to repair in it.
      const photos = <String, ReportCategory?>{
        '../tools/local/photos/pothole.jpg': ReportCategory.roadDamage,
        '../tools/local/photos/bins.jpg': ReportCategory.garbage,
        '../public/images/auth/neighborhood.webp': null,
      };
      for (final MapEntry(key: name, value: expected) in photos.entries) {
        final bytes = await File(name).readAsBytes();
        final mime = PickedPhoto.sniffMimeType(bytes)!;
        final result = await s.ai.analyzePhoto(
          PickedPhoto(bytes: bytes, filename: name.split('/').last, mimeType: mime),
        );
        final line = switch (result) {
          PhotoDetected(:final data) =>
            'DETECTED ${data.category.value} / ${data.priority.value} '
                '(${(data.confidence * 100).round()}%, ${data.source}): "${data.title}"',
          PhotoRetake(:final reason) => 'RETAKE: $reason',
          PhotoUnavailable(:final reason) => 'UNAVAILABLE: $reason',
        };
        // ignore: avoid_print
        print('  $name -> $line');
        expect(result, isNot(isA<PhotoUnavailable>()), reason: 'AI service should be reachable');
        if (expected == null) {
          expect(result, isA<PhotoRetake>(), reason: '$name shows no public issue');
        } else {
          expect(result, isA<PhotoDetected>(), reason: name);
          final data = (result as PhotoDetected).data;
          expect(data.category, expected, reason: name);
          expect(data.title, isNotEmpty);
          expect(data.description, isNotEmpty);
        }
      }
    },
    skip: skip,
    timeout: const Timeout(Duration(minutes: 5)),
  );

  test('admin: dashboard, analytics, users, departments, triage', () async {
    final (s, user) = await signIn('admin@example.com');
    expect(user.role, Role.admin);

    final analytics = await s.analytics.summary();
    final leaderboard = await s.bonus.leaderboard();
    final awards = await s.bonus.recent();
    final departments = await s.departments.list(includeInactive: true);
    final workers = await s.users.workers();
    final users = await s.users.list(search: 'example');
    final priority = await s.reports.list(const ReportQuery(pageSize: 5, sortBy: 'priority'));
    // Every status filter of the lists returns only what it says.
    for (final view in ReportView.values) {
      final found = await s.reports.list(ReportQuery(pageSize: 50, view: view));
      expect(found.items.where((r) => !view.matches(r)), isEmpty, reason: view.label);
    }

    expect(analytics.totalReports, greaterThanOrEqualTo(analytics.resolvedReports));
    expect(workers.every((w) => w.role == Role.worker && w.isActive), isTrue);

    if (priority.items.isNotEmpty) {
      final id = priority.items.first.id;
      final suggestion = await s.ai.autoRoute(id);
      final cluster = await s.ai.cluster(id);
      expect(cluster.canonicalReportId, greaterThan(0));
      // ignore: avoid_print
      print(
        'triage #$id -> ${suggestion.departmentName ?? 'no dept'} / '
        '${suggestion.worker?.workerName ?? 'no worker'}; cluster members ${cluster.members.length}',
      );
    }
    // ignore: avoid_print
    print(
      'admin: ${analytics.totalReports} reports (${analytics.openReports} open, '
      '${analytics.overdueReports} overdue), on time ${analytics.onTimeRate}, '
      '${analytics.byStatus.length} statuses, ${analytics.overTime.length} days, '
      '${departments.length} departments, ${workers.length} active workers, '
      '${users.totalItems} users matching "example", leaderboard ${leaderboard.length}, awards ${awards.length}',
    );
  }, skip: skip);
}
