import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:neighborhood_reporter/core/api_client.dart';
import 'package:neighborhood_reporter/core/api_error.dart';
import 'package:neighborhood_reporter/core/permissions.dart';
import 'package:neighborhood_reporter/core/settings.dart';
import 'package:neighborhood_reporter/core/token_store.dart';
import 'package:neighborhood_reporter/models/report.dart';
import 'package:neighborhood_reporter/models/report_view.dart';
import 'package:neighborhood_reporter/models/user.dart';
import 'package:neighborhood_reporter/router.dart';
import 'package:neighborhood_reporter/services/auth_service.dart';
import 'package:neighborhood_reporter/services/report_service.dart';
import 'package:neighborhood_reporter/state/auth_controller.dart';

import 'helpers.dart';

ApiClient clientWith(FakeAdapter adapter, {TokenStore? store}) {
  final api = ApiClient(
    baseUrl: 'https://api.test/api/v1',
    tokenStore: store ?? MemoryTokenStore(),
    retryDelay: Duration.zero,
  );
  api.dio.httpClientAdapter = adapter;
  return api;
}

User user(Role role, {int id = 1}) =>
    User(id: id, fullName: 'Test', email: 't@example.com', role: role, isActive: true, createdAt: DateTime(2026));

void main() {
  group('ApiException', () {
    DioException bad(int status, Object body) => DioException.badResponse(
      statusCode: status,
      requestOptions: RequestOptions(path: '/x'),
      response: Response(
        requestOptions: RequestOptions(path: '/x'),
        statusCode: status,
        data: body,
      ),
    );

    test('reads the canonical error envelope with field details', () {
      final e = ApiException.from(
        bad(422, {
          'error': {
            'code': 'validation_error',
            'message': 'Request validation failed.',
            'details': [
              {'field': 'body.email', 'message': 'value is not a valid email address', 'type': 'value_error'},
              {'field': '__request__', 'message': 'ignored', 'type': 'x'},
            ],
          },
        }),
      );
      expect(e.status, 422);
      expect(e.code, 'validation_error');
      expect(e.message, 'Request validation failed.');
      expect(e.fieldErrors, {'email': 'value is not a valid email address'});
    });

    test('login failure shows the backend message, not a generic one', () {
      final e = ApiException.from(
        bad(401, {
          'error': {'code': 'unauthorized', 'message': 'Incorrect email or password.', 'details': []},
        }),
      );
      expect(e.message, 'Incorrect email or password.');
      expect(e.isAuthError, isTrue);
    });

    test('plain FastAPI detail lists and strings', () {
      expect(
        ApiException.from(
          bad(422, {
            'detail': [
              {
                'loc': ['body', 'title'],
                'msg': 'too short',
              },
            ],
          }),
        ).fieldErrors,
        {'title': 'too short'},
      );
      expect(ApiException.from(bad(404, {'detail': 'Report not found.'})).message, 'Report not found.');
    });

    test('timeouts and dropped connections are network errors', () {
      final timeout = ApiException.from(
        DioException.receiveTimeout(
          timeout: const Duration(seconds: 60),
          requestOptions: RequestOptions(path: '/x'),
        ),
      );
      expect(timeout.isNetworkError, isTrue);
      expect(timeout.isTimeout, isTrue);
      final offline = ApiException.from(
        DioException.connectionError(
          requestOptions: RequestOptions(path: '/x'),
          reason: 'offline',
        ),
      );
      expect(offline.isNetworkError, isTrue);
      expect(offline.isTimeout, isFalse);
    });
  });

  group('ApiClient', () {
    test('attaches the bearer token and drops empty query values', () async {
      final adapter = FakeAdapter((_) => const FakeResponse(200, {'items': [], 'meta': {}}));
      final api = clientWith(adapter);
      await api.setToken('abc');
      await ReportService(api).list(const ReportQuery(search: '  ', view: ReportView.resolved));
      final req = adapter.requests.single;
      expect(req.headers['Authorization'], 'Bearer abc');
      expect(req.uri.path, '/api/v1/reports');
      expect(req.queryParameters['status'], ['resolved']);
      expect(req.queryParameters['page_size'], 20);
      expect(req.queryParameters['sort_order'], 'desc');
      expect(req.queryParameters.containsKey('search'), isFalse);
      expect(req.queryParameters.containsKey('category'), isFalse);
    });

    test('retries once after a dropped connection', () async {
      var calls = 0;
      final adapter = FakeAdapter((_) => ++calls == 1 ? null : const FakeResponse(200, {'ok': true}));
      final data = await clientWith(adapter).get('/ping');
      expect(data, {'ok': true});
      expect(calls, 2);
    });

    test('gives up after the second dropped connection', () async {
      final adapter = FakeAdapter((_) => null);
      await expectLater(
        clientWith(adapter).get('/ping'),
        throwsA(isA<ApiException>().having((e) => e.isNetworkError, 'network', isTrue)),
      );
      expect(adapter.requests.length, 2);
    });

    test('a 401 on an authenticated call reports an expired session', () async {
      final adapter = FakeAdapter(
        (_) => const FakeResponse(401, {
          'error': {'code': 'unauthorized', 'message': 'Token expired.', 'details': []},
        }),
      );
      final api = clientWith(adapter);
      await api.setToken('stale');
      var expired = 0;
      api.onUnauthorized = () => expired++;
      await expectLater(api.get('/auth/me'), throwsA(isA<ApiException>()));
      expect(expired, 1);
    });

    test('a 401 from the login call itself is just a wrong password', () async {
      final adapter = FakeAdapter(
        (_) => const FakeResponse(401, {
          'error': {'code': 'unauthorized', 'message': 'Incorrect email or password.', 'details': []},
        }),
      );
      final api = clientWith(adapter);
      await api.setToken('old');
      var expired = 0;
      api.onUnauthorized = () => expired++;
      await expectLater(api.post('/auth/login', body: {}), throwsA(isA<ApiException>()));
      expect(expired, 0);
    });

    test('resolves relative photo URLs against the API origin', () {
      final api = clientWith(FakeAdapter((_) => null));
      expect(api.resolveUrl('/api/v1/reports/photos/5/content'), 'https://api.test/api/v1/reports/photos/5/content');
      expect(api.resolveUrl('https://cdn.example.com/a.jpg'), 'https://cdn.example.com/a.jpg');
      api.baseUrl = 'http://10.0.2.2:8000/api/v1/';
      expect(api.baseUrl, 'http://10.0.2.2:8000/api/v1');
      expect(api.resolveUrl('/x.jpg'), 'http://10.0.2.2:8000/x.jpg');
    });
  });

  group('AuthController', () {
    test('bootstrap with a revoked token signs out and clears it', () async {
      final store = MemoryTokenStore()..token = 'revoked';
      final adapter = FakeAdapter(
        (_) => const FakeResponse(401, {
          'error': {'code': 'unauthorized', 'message': 'Invalid token.', 'details': []},
        }),
      );
      final api = clientWith(adapter, store: store);
      final auth = AuthController(api, AuthService(api));
      await auth.bootstrap();
      expect(auth.status, AuthStatus.signedOut);
      expect(store.token, isNull);
    });

    test('bootstrap while offline keeps the cached session', () async {
      final store = MemoryTokenStore()
        ..token = 'good'
        ..userJson = user(Role.worker, id: 4).encode();
      final api = clientWith(FakeAdapter((_) => null), store: store);
      final auth = AuthController(api, AuthService(api));
      await auth.bootstrap();
      expect(auth.status, AuthStatus.signedIn);
      expect(auth.user!.role, Role.worker);
      expect(store.token, 'good');
    });
  });

  group('permissions', () {
    test('admin transitions follow the backend matrix', () {
      expect(adminTransitions(ReportStatus.submitted), [ReportStatus.underReview, ReportStatus.rejected]);
      expect(adminTransitions(ReportStatus.resolved), [ReportStatus.reopened]);
      expect(adminTransitions(ReportStatus.rejected), [ReportStatus.underReview]);
    });

    test('workers act only on their own assignment, forwards only', () {
      final mine = Report.fromJson(backendReport(workerId: 4, status: 'assigned'));
      expect(workerTransitions(user(Role.worker, id: 4), mine), [ReportStatus.inProgress]);
      expect(workerTransitions(user(Role.worker, id: 9), mine), isEmpty);
      final working = Report.fromJson(backendReport(workerId: 4, status: 'in_progress'));
      expect(workerTransitions(user(Role.worker, id: 4), working), [ReportStatus.resolved]);
      final reopened = Report.fromJson(backendReport(workerId: 4, status: 'reopened'));
      expect(workerTransitions(user(Role.worker, id: 4), reopened), [ReportStatus.inProgress]);
    });

    test('citizen rules: withdraw while submitted, reopen when resolved, no self-votes', () {
      final citizen = user(Role.citizen, id: 2);
      expect(canWithdraw(citizen, Report.fromJson(backendReport(status: 'submitted'))), isTrue);
      expect(canWithdraw(citizen, Report.fromJson(backendReport(status: 'under_review'))), isFalse);
      expect(canReopen(citizen, Report.fromJson(backendReport(status: 'resolved'))), isTrue);
      expect(canUpvote(citizen, Report.fromJson(backendReport(citizenId: 2))), isFalse);
      expect(canUpvote(citizen, Report.fromJson(backendReport(citizenId: 99))), isTrue);
      expect(canRateWorker(citizen, Report.fromJson(backendReport(status: 'resolved'))), isTrue);
      expect(canRateWorker(citizen, Report.fromJson(backendReport(status: 'resolved', workerId: null))), isFalse);
    });
  });

  group('authRedirect', () {
    test('unknown session waits on the splash screen', () {
      expect(authRedirect(status: AuthStatus.unknown, role: null, location: '/citizen/home'), '/splash');
      expect(authRedirect(status: AuthStatus.unknown, role: null, location: '/splash'), isNull);
    });

    test('signed-out users only reach public pages', () {
      expect(authRedirect(status: AuthStatus.signedOut, role: null, location: '/admin/home'), '/login');
      expect(authRedirect(status: AuthStatus.signedOut, role: null, location: '/register'), isNull);
      expect(authRedirect(status: AuthStatus.signedOut, role: null, location: '/reset-password'), isNull);
    });

    test('signed-in users stay inside their own role', () {
      expect(authRedirect(status: AuthStatus.signedIn, role: Role.citizen, location: '/login'), '/citizen/home');
      expect(
        authRedirect(status: AuthStatus.signedIn, role: Role.citizen, location: '/admin/report/3'),
        '/citizen/home',
      );
      expect(authRedirect(status: AuthStatus.signedIn, role: Role.worker, location: '/worker/order/3'), isNull);
      expect(authRedirect(status: AuthStatus.signedIn, role: Role.admin, location: '/admin/more/users'), isNull);
    });

    test('hospital staff have their own pages, and nobody else gets there', () {
      String? go(Role role, String location, {bool isHospital = false}) =>
          authRedirect(status: AuthStatus.signedIn, role: role, isHospital: isHospital, location: location);
      expect(go(Role.worker, '/login', isHospital: true), '/hospital/desk');
      expect(go(Role.worker, '/hospital/desk', isHospital: true), isNull);
      expect(go(Role.worker, '/worker/home', isHospital: true), '/hospital/desk');
      expect(go(Role.worker, '/hospital/desk'), '/worker/home');
      expect(go(Role.citizen, '/hospital/desk'), '/citizen/home');
      expect(go(Role.admin, '/hospital/desk'), '/admin/home');
    });
  });

  test('server URL normalisation', () {
    expect(AppSettings.normalizeBaseUrl(' http://10.0.2.2:8000/api/v1/ '), 'http://10.0.2.2:8000/api/v1');
    expect(AppSettings.normalizeBaseUrl('ftp://x'), isNull);
    expect(AppSettings.normalizeBaseUrl('not a url'), isNull);
    expect(AppSettings.normalizeBaseUrl(''), isNull);
  });
}
