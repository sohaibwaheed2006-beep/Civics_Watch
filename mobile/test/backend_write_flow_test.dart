// End-to-end WRITE test: drives every create/update/delete the app makes,
// through the app's own services, against a SCRATCH backend.
//
// Refuses to run unless /health reports environment "test" (a throwaway
// instance on a temporary database), so it can never write to real data.
//
//   $env:CIVICWATCH_SCRATCH_API_URL = 'http://127.0.0.1:8010/api/v1'
//   flutter test test/backend_write_flow_test.dart
@Tags(['backend'])
library;

import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:neighborhood_reporter/core/api_client.dart';
import 'package:neighborhood_reporter/core/api_error.dart';
import 'package:neighborhood_reporter/core/permissions.dart';
import 'package:neighborhood_reporter/core/token_store.dart';
import 'package:neighborhood_reporter/models/ai.dart';
import 'package:neighborhood_reporter/models/department.dart';
import 'package:neighborhood_reporter/models/picked_photo.dart';
import 'package:neighborhood_reporter/models/report.dart';
import 'package:neighborhood_reporter/models/user.dart';
import 'package:neighborhood_reporter/services/report_service.dart';
import 'package:neighborhood_reporter/services/services.dart';
import 'package:neighborhood_reporter/state/auth_controller.dart';

final _url = Platform.environment['CIVICWATCH_SCRATCH_API_URL'];
const _pw = 'Password123!';

// A real 1x1 PNG.
final _png = PickedPhoto(
  bytes: base64Decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  ),
  filename: 'issue.png',
  mimeType: 'image/png',
);

Services _client() => Services(ApiClient(baseUrl: _url!, tokenStore: MemoryTokenStore()));

Future<(Services, User)> _signIn(String email, [String password = _pw]) async {
  final s = _client();
  final result = await s.auth.login(email, password);
  await s.api.setToken(result.token);
  return (s, result.user);
}

Future<ApiException> _fails(Future<Object?> call) async {
  try {
    await call;
  } on ApiException catch (e) {
    return e;
  }
  fail('expected the backend to refuse this call');
}

void _log(String line) {
  // ignore: avoid_print
  print('  ok  $line');
}

void main() {
  final skip = _url == null ? 'Set CIVICWATCH_SCRATCH_API_URL to a scratch backend' : null;

  late Services admin, citizen, neighbor, worker;
  late User citizenUser, workerUser;
  late Report report;

  setUpAll(() async {
    if (_url == null) return;
    final health = await Dio().getUri<Map<String, dynamic>>(_client().api.origin.resolve('/health'));
    if (health.data?['environment'] != 'test') {
      throw StateError(
        'Refusing to run write tests: server environment is '
        '"${health.data?['environment']}", expected "test" (a scratch instance).',
      );
    }
  });

  test('register a new citizen, then sign in', () async {
    final s = _client();
    final created = await s.auth.register(
      fullName: 'Mobile Tester',
      email: 'mobile.tester@example.com',
      password: _pw,
      phone: '+1 555 0100',
    );
    expect(created.role, Role.citizen);
    final again = await _fails(s.auth.register(fullName: 'Dup', email: 'mobile.tester@example.com', password: _pw));
    expect(again.message, isNotEmpty);
    _log(
      'POST /auth/register -> citizen #${created.id}; duplicate email refused (${again.status}: "${again.message}")',
    );

    (citizen, citizenUser) = await _signIn('mobile.tester@example.com');
    await s.auth.register(fullName: 'Next Door', email: 'neighbor@example.com', password: _pw);
    (neighbor, _) = await _signIn('neighbor@example.com');
    (admin, _) = await _signIn('admin@example.com');
    (worker, workerUser) = await _signIn('worker@example.com');
    _log('POST /auth/login for citizen, neighbor, admin, worker');
  }, skip: skip);

  test('citizen: analyze a photo, create a report with it, see it come back', () async {
    final analysis = await citizen.ai.analyzePhoto(_png);
    _log(
      'POST /ai/vision/analyze -> ${switch (analysis) {
        PhotoDetected(:final data) => 'detected ${data.category.value} (${data.source})',
        PhotoRetake(:final reason) => 'retake: $reason',
        PhotoUnavailable(:final reason) => 'unavailable (AI off on scratch): $reason',
      }}',
    );

    final created = await citizen.reports.create(
      title: 'Mobile test: overflowing bin',
      description: 'Created by the mobile write-flow test.',
      category: ReportCategory.garbage,
      latitude: 40.7128,
      longitude: -74.006,
      address: '1 Test Plaza',
      photo: _png,
    );
    expect(created.photoError, isNull);
    report = created.report;
    expect(report.status, ReportStatus.submitted);
    expect(report.category, ReportCategory.garbage);
    expect(report.locationText, '1 Test Plaza');

    final detail = await citizen.reports.detail(report.id);
    expect(detail.photos, hasLength(1));
    expect(detail.history, isNotEmpty);
    expect(detail.votes!.count, 0);
    final photoUrl = citizen.api.resolveUrl(detail.photos.single.url);
    final bytes = await Dio().get<List<int>>(photoUrl, options: Options(responseType: ResponseType.bytes));
    expect(bytes.data!.take(4), [0x89, 0x50, 0x4E, 0x47]);
    _log('POST /reports + POST /reports/${report.id}/photos; photo served back from $photoUrl');

    final mine = await citizen.reports.list(const ReportQuery());
    expect(mine.items.map((r) => r.id), contains(report.id));
  }, skip: skip);

  test('votes: own report refused, a neighbour toggles', () async {
    expect(canUpvote(citizenUser, report), isFalse);
    final own = await _fails(citizen.reports.toggleUpvote(report.id));
    expect(own.status, 403);
    final on = await neighbor.reports.toggleUpvote(report.id);
    expect((on.voted, on.count), (true, 1));
    final off = await neighbor.reports.toggleUpvote(report.id);
    expect((off.voted, off.count), (false, 0));
    await neighbor.reports.toggleUpvote(report.id);
    _log('POST /reports/{id}/upvote: self-vote 403 ("${own.message}"), neighbour toggles 1 -> 0 -> 1');
  }, skip: skip);

  test('citizen: withdraw a submitted report', () async {
    final extra = (await citizen.reports.create(
      title: 'Mobile test: to withdraw',
      description: 'Will be deleted.',
      category: ReportCategory.other,
      latitude: 40.71,
      longitude: -74.0,
    )).report;
    expect(canWithdraw(citizenUser, extra), isTrue);
    await citizen.reports.delete(extra.id);
    final gone = await _fails(citizen.reports.get(extra.id));
    expect(gone.status, 404);
    _log('DELETE /reports/${extra.id} then GET -> 404');
  }, skip: skip);

  test('citizen: edit profile and change password', () async {
    final renamed = await citizen.auth.updateMe(fullName: 'Mobile Tester Two', phone: '+1 555 0199');
    expect((renamed.fullName, renamed.phone), ('Mobile Tester Two', '+1 555 0199'));
    final cleared = await citizen.auth.updateMe(clearPhone: true);
    expect(cleared.phone, isNull);
    _log('PATCH /auth/me (name, phone, clear phone)');

    final wrong = await _fails(citizen.auth.changePassword('not-my-password', 'NewPassword456!'));
    expect(wrong.status, 400);
    await citizen.auth.changePassword(_pw, 'NewPassword456!');
    (citizen, citizenUser) = await _signIn('mobile.tester@example.com', 'NewPassword456!');
    _log('POST /auth/change-password: wrong current -> 400 "${wrong.message}"; new password signs in');
  }, skip: skip);

  test('admin: AI triage, review, dispatch', () async {
    final found = await admin.reports.list(const ReportQuery(search: 'Mobile test'));
    expect(found.items.map((r) => r.id), contains(report.id));

    final suggestion = await admin.ai.autoRoute(report.id);
    final cluster = await admin.ai.cluster(report.id);
    _log(
      'GET auto-route -> ${suggestion.departmentName} / ${suggestion.worker?.workerName}; '
      'cluster ${cluster.members.length} members',
    );

    expect(adminTransitions(report.status), contains(ReportStatus.underReview));
    await admin.reports.updateStatus(report.id, ReportStatus.underReview, note: 'Checked by admin');

    final deadline = DateTime.now().add(const Duration(days: 2));
    await admin.reports.assign(
      report.id,
      workerId: workerUser.id,
      priority: ReportPriority.high,
      deadline: deadline,
      notes: 'Please clear it today',
    );
    report = await admin.reports.get(report.id);
    expect(report.assignedWorkerId, workerUser.id);
    expect(report.priority, ReportPriority.high);
    expect(report.deadlineAt, isNotNull);
    expect(report.departmentName, isNotNull);
    _log(
      'POST /status (under_review) + POST /assign -> ${report.status.value}, '
      'worker ${report.assignedWorkerName}, dept ${report.departmentName}, priority high, deadline set',
    );
  }, skip: skip);

  test('worker: start, attach fix photo, resolve; cannot reject', () async {
    final queue = await worker.reports.list(const ReportQuery());
    expect(queue.items.map((r) => r.id), contains(report.id));
    expect(workerTransitions(workerUser, report), [ReportStatus.inProgress]);

    final reject = await _fails(worker.reports.updateStatus(report.id, ReportStatus.rejected));
    expect(reject.status, anyOf(403, 409));

    await worker.reports.updateStatus(report.id, ReportStatus.inProgress, note: 'On site');
    await worker.reports.uploadPhoto(report.id, _png);
    await worker.reports.updateStatus(report.id, ReportStatus.resolved, note: 'Bin emptied and cleaned');
    report = await worker.reports.get(report.id);
    expect(report.status, ReportStatus.resolved);
    expect(report.resolvedAt, isNotNull);
    _log('worker reject refused (${reject.status}); in_progress -> fix photo -> resolved');
  }, skip: skip);

  test('citizen: notifications, rating, reopen', () async {
    final notes = await citizen.notifications.list();
    expect(notes, isNotEmpty);
    expect(await citizen.notifications.unreadCount(), greaterThan(0));
    await citizen.notifications.markRead(notes.first.id);
    await citizen.notifications.markAllRead();
    expect(await citizen.notifications.unreadCount(), 0);
    _log('${notes.length} notifications ("${notes.first.title}"); mark one + mark all read -> 0 unread');

    expect(canRateWorker(citizenUser, report), isTrue);
    expect(await citizen.reviews.mine(report.id), isNull);
    await citizen.reviews.submit(report.id, 5, comment: 'Quick fix, thanks');
    await citizen.reviews.submit(report.id, 4);
    final review = await citizen.reviews.mine(report.id);
    expect(review!.rating, 4);
    _log('POST /review 5 then 4 -> stored 4');

    expect(canReopen(citizenUser, report), isTrue);
    await citizen.reports.updateStatus(report.id, ReportStatus.reopened, note: 'Bin overflowing again');
    report = await citizen.reports.get(report.id);
    expect(report.status, ReportStatus.reopened);
    expect(workerTransitions(workerUser, report), [ReportStatus.inProgress]);
    await worker.reports.updateStatus(report.id, ReportStatus.inProgress);
    await worker.reports.updateStatus(report.id, ReportStatus.resolved, note: 'Fixed for good');
    final history = await admin.reports.history(report.id);
    expect(history.map((h) => h.note), containsAll(['Checked by admin', 'Bin overflowing again', 'Fixed for good']));
    _log('citizen reopen -> worker resolves again; history has ${history.length} entries with notes');
  }, skip: skip);

  test('admin: reject and restore; invalid transition is refused readably', () async {
    final r = (await citizen.reports.create(
      title: 'Mobile test: duplicate',
      description: 'Will be rejected.',
      category: ReportCategory.roadDamage,
      latitude: 40.70,
      longitude: -74.01,
    )).report;
    await admin.reports.updateStatus(r.id, ReportStatus.rejected, note: 'Duplicate');
    expect((await citizen.reports.get(r.id)).status, ReportStatus.rejected);
    expect(adminTransitions(ReportStatus.rejected), [ReportStatus.underReview]);
    await admin.reports.updateStatus(r.id, ReportStatus.underReview);

    expect(adminTransitions(ReportStatus.underReview), isNot(contains(ReportStatus.resolved)));
    final bad = await _fails(admin.reports.updateStatus(r.id, ReportStatus.resolved));
    expect(bad.status, 409);
    _log('rejected -> under_review; under_review -> resolved refused (409 "${bad.message}")');
  }, skip: skip);

  test('admin: departments and users', () async {
    final dept = await admin.departments.create(name: 'Parks QA', description: 'Test dept', defaultSlaHours: 24);
    final edited = await admin.departments.update(dept.id, {'default_sla_hours': 36, 'description': null});
    expect((edited.defaultSlaHours, edited.description), (36, null));
    await admin.departments.update(dept.id, {'is_active': false});
    List<int> ids(List<Department> l) => l.map((d) => d.id).toList();
    expect(ids(await admin.departments.list()), isNot(contains(dept.id)));
    expect(ids(await admin.departments.list(includeInactive: true)), contains(dept.id));
    await admin.departments.update(dept.id, {'is_active': true});
    _log('department create / edit / deactivate / reactivate');

    final hire = await admin.users.createWorker(
      fullName: 'Quinn Worker',
      email: 'quinn.worker@example.com',
      password: _pw,
      departmentId: dept.id,
      phone: '+1 555 0123',
    );
    expect((hire.role, hire.departmentId), (Role.worker, dept.id));
    await _signIn('quinn.worker@example.com');
    expect((await admin.users.workers(departmentId: dept.id)).map((u) => u.id), contains(hire.id));

    final demoted = await admin.users.update(hire.id, {'role': 'citizen'});
    expect(demoted.role, Role.citizen);
    final promoted = await admin.users.update(hire.id, {'role': 'worker', 'department_id': dept.id});
    expect((promoted.role, promoted.departmentId), (Role.worker, dept.id));

    await admin.users.update(hire.id, {'is_active': false});
    final blocked = await _fails(_signIn('quinn.worker@example.com'));
    await admin.users.update(hire.id, {'is_active': true});
    await _signIn('quinn.worker@example.com');
    final search = await admin.users.list(search: 'quinn', role: Role.worker);
    expect(search.items.single.id, hire.id);
    _log(
      'worker create; role change both ways; suspended login refused (${blocked.status} "${blocked.message}"); reactivated',
    );
  }, skip: skip);

  test('admin: dashboard data after all of that', () async {
    final a = await admin.analytics.summary();
    expect(a.totalReports, greaterThanOrEqualTo(2));
    expect(a.resolvedReports, greaterThanOrEqualTo(1));
    final board = await admin.bonus.leaderboard();
    final award = await admin.bonus.awardPreviousMonth();
    _log(
      'analytics: ${a.totalReports} reports, ${a.resolvedReports} resolved, on time ${a.onTimeRate}; '
      'leaderboard ${board.map((s) => '${s.workerName} ${s.totalScore.toStringAsFixed(2)}').join(', ')}; '
      'award previous month -> ${award?.workerName ?? 'nobody qualified'}',
    );
  }, skip: skip);

  test('password reset requests and session expiry', () async {
    final s = _client();
    final message = await s.auth.forgotPassword('mobile.tester@example.com');
    expect(message, isNotEmpty);
    final bogus = await _fails(s.auth.resetPassword('not-a-real-token', 'Whatever123!'));
    expect(bogus.status, anyOf(400, 401, 404));
    _log('forgot-password -> "$message"; bogus reset token -> ${bogus.status} "${bogus.message}"');

    // A revoked/expired token signs the user out instead of erroring forever.
    final store = MemoryTokenStore()..token = 'definitely-not-a-valid-jwt';
    final api = ApiClient(baseUrl: _url!, tokenStore: store);
    final auth = AuthController(api, Services(api).auth);
    await auth.bootstrap();
    expect(auth.status, AuthStatus.signedOut);
    expect(store.token, isNull);
    await citizen.auth.logout();
    _log('invalid token at startup -> signed out and cleared; POST /auth/logout');
  }, skip: skip);
}
