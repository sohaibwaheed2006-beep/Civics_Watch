// Which address opens which screen. Each role has its own area (/citizen,
// /worker, /admin, and /hospital for hospital staff), and nobody gets into
// another one.

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'features/admin/admin_analytics_screen.dart';
import 'features/admin/admin_announcements_screen.dart';
import 'features/admin/admin_assignments_screen.dart';
import 'features/admin/admin_departments_screen.dart';
import 'features/admin/admin_emergency_screen.dart';
import 'features/admin/admin_home_screen.dart';
import 'features/admin/admin_more_screen.dart';
import 'features/admin/admin_report_detail_screen.dart';
import 'features/admin/admin_reports_screen.dart';
import 'features/admin/admin_settings_screen.dart';
import 'features/admin/admin_users_screen.dart';
import 'features/auth/login_screen.dart';
import 'features/auth/password_reset_screens.dart';
import 'features/auth/register_screen.dart';
import 'features/citizen/citizen_home_screen.dart';
import 'features/citizen/citizen_report_detail_screen.dart';
import 'features/citizen/citizen_reports_screen.dart';
import 'features/citizen/create_report_screen.dart';
import 'features/common/map_screen.dart';
import 'features/common/notifications_screen.dart';
import 'features/common/profile_screen.dart';
import 'features/common/report_parts.dart';
import 'features/emergency/citizen_emergency_screen.dart';
import 'features/emergency/hospital_desk_screen.dart';
import 'features/emergency/hospital_home_screen.dart';
import 'features/emergency/worker_emergency_screen.dart';
import 'features/shell/role_shell.dart';
import 'features/worker/worker_home_screen.dart';
import 'features/worker/worker_order_detail_screen.dart';
import 'features/worker/worker_orders_screen.dart';
import 'models/report.dart';
import 'models/report_view.dart';
import 'models/user.dart';
import 'state/auth_controller.dart';
import 'ui/meta.dart';

const _publicPaths = {'/login', '/register', '/forgot-password', '/reset-password'};

/// Where a request for [location] should go, given the session. Pure, so it
/// is unit-tested directly.
String? authRedirect({
  required AuthStatus status,
  required Role? role,
  bool isHospital = false,
  required String location,
}) {
  if (status == AuthStatus.unknown) return location == '/splash' ? null : '/splash';
  if (status == AuthStatus.signedOut || role == null) {
    return _publicPaths.contains(location) ? null : '/login';
  }
  // Signed in: public pages, the splash and other roles' areas go home.
  final home = isHospital ? '/hospital/home' : role.homePath;
  final area = isHospital ? '/hospital' : role.pathPrefix;
  if (location == '/splash' || location == '/' || _publicPaths.contains(location)) return home;
  if (!location.startsWith(area)) return home;
  return null;
}

GoRouter buildRouter(AuthController auth) {
  final rootKey = GlobalKey<NavigatorState>(debugLabel: 'root');

  Widget detail(GoRouterState state, Widget Function(int id) build) {
    final id = int.tryParse(state.pathParameters['id'] ?? '');
    // Keyed by the number, so a link from one report to another loads afresh.
    return id == null ? const ReportNotFound() : KeyedSubtree(key: ValueKey(id), child: build(id));
  }

  GoRoute tab(String path, Widget screen, {List<RouteBase> routes = const []}) => GoRoute(
    path: path,
    pageBuilder: (_, _) => NoTransitionPage(child: screen),
    routes: routes,
  );

  // A list keeps what it is narrowed to in its address, so a number on a home
  // screen can open exactly the reports it counted.
  GoRoute list(String path, Widget Function(ReportView? view) screen) => GoRoute(
    path: path,
    pageBuilder: (_, state) => NoTransitionPage(child: screen(ReportView.parse(state.uri.queryParameters['view']))),
  );

  return GoRouter(
    navigatorKey: rootKey,
    initialLocation: '/splash',
    refreshListenable: auth,
    redirect: (context, state) => authRedirect(
      status: auth.status,
      role: auth.user?.role,
      isHospital: auth.user?.isHospitalStaff ?? false,
      location: state.matchedLocation,
    ),
    routes: [
      GoRoute(path: '/', redirect: (_, _) => '/splash'),
      GoRoute(path: '/splash', builder: (_, _) => const SplashScreen()),
      GoRoute(
        path: '/login',
        builder: (_, state) => LoginScreen(prefillEmail: state.uri.queryParameters['email']),
      ),
      GoRoute(path: '/register', builder: (_, _) => const RegisterScreen()),
      GoRoute(path: '/forgot-password', builder: (_, _) => const ForgotPasswordScreen()),
      GoRoute(
        path: '/reset-password',
        builder: (_, state) => ResetPasswordScreen(token: state.uri.queryParameters['token']),
      ),

      // --- Citizen ---------------------------------------------------------
      StatefulShellRoute.indexedStack(
        builder: (_, _, shell) => RoleShell(shell: shell, tabs: kShellTabs[Role.citizen]!),
        branches: [
          StatefulShellBranch(routes: [tab('/citizen/home', const CitizenHomeScreen())]),
          StatefulShellBranch(routes: [list('/citizen/reports', (view) => CitizenReportsScreen(view: view))]),
          StatefulShellBranch(routes: [tab('/citizen/map', const MapScreen())]),
          StatefulShellBranch(routes: [tab('/citizen/emergency', const CitizenEmergencyScreen())]),
          StatefulShellBranch(routes: [tab('/citizen/alerts', const NotificationsScreen())]),
          StatefulShellBranch(routes: [tab('/citizen/profile', const ProfileScreen())]),
        ],
      ),
      GoRoute(
        path: '/citizen/new-report',
        parentNavigatorKey: rootKey,
        builder: (_, state) {
          final raw = state.uri.queryParameters['category'];
          return CreateReportScreen(initialCategory: raw == null ? null : ReportCategory.parse(raw));
        },
      ),
      GoRoute(
        path: '/citizen/report/:id',
        parentNavigatorKey: rootKey,
        builder: (_, state) => detail(state, (id) => CitizenReportDetailScreen(id: id)),
      ),

      // --- Field worker ----------------------------------------------------
      StatefulShellRoute.indexedStack(
        builder: (_, _, shell) => RoleShell(shell: shell, tabs: kShellTabs[Role.worker]!),
        branches: [
          StatefulShellBranch(routes: [tab('/worker/home', const WorkerHomeScreen())]),
          StatefulShellBranch(routes: [list('/worker/orders', (view) => WorkerOrdersScreen(view: view))]),
          StatefulShellBranch(routes: [tab('/worker/map', const MapScreen())]),
          StatefulShellBranch(routes: [tab('/worker/emergency', const WorkerEmergencyScreen())]),
          StatefulShellBranch(routes: [tab('/worker/alerts', const NotificationsScreen())]),
          StatefulShellBranch(routes: [tab('/worker/profile', const ProfileScreen())]),
        ],
      ),
      GoRoute(
        path: '/worker/order/:id',
        parentNavigatorKey: rootKey,
        builder: (_, state) => detail(state, (id) => WorkerOrderDetailScreen(id: id)),
      ),

      // --- Hospital staff --------------------------------------------------
      StatefulShellRoute.indexedStack(
        builder: (_, _, shell) => RoleShell(shell: shell, tabs: kHospitalTabs),
        branches: [
          StatefulShellBranch(routes: [tab('/hospital/home', const HospitalHomeScreen())]),
          StatefulShellBranch(routes: [tab('/hospital/desk', const HospitalDeskScreen())]),
          StatefulShellBranch(routes: [tab('/hospital/alerts', const NotificationsScreen())]),
          StatefulShellBranch(routes: [tab('/hospital/profile', const ProfileScreen())]),
        ],
      ),

      // --- Administrator ---------------------------------------------------
      StatefulShellRoute.indexedStack(
        builder: (_, _, shell) => RoleShell(shell: shell, tabs: kShellTabs[Role.admin]!),
        branches: [
          StatefulShellBranch(routes: [tab('/admin/home', const AdminHomeScreen())]),
          StatefulShellBranch(routes: [list('/admin/reports', (view) => AdminReportsScreen(view: view))]),
          StatefulShellBranch(routes: [tab('/admin/map', const MapScreen())]),
          StatefulShellBranch(routes: [tab('/admin/alerts', const NotificationsScreen())]),
          StatefulShellBranch(
            routes: [
              tab(
                '/admin/more',
                const AdminMoreScreen(),
                routes: [
                  GoRoute(path: 'emergency', builder: (_, _) => const AdminEmergencyScreen()),
                  GoRoute(path: 'announcements', builder: (_, _) => const AdminAnnouncementsScreen()),
                  GoRoute(path: 'assignments', builder: (_, _) => const AdminAssignmentsScreen()),
                  GoRoute(path: 'departments', builder: (_, _) => const AdminDepartmentsScreen()),
                  GoRoute(path: 'users', builder: (_, _) => const AdminUsersScreen()),
                  GoRoute(path: 'analytics', builder: (_, _) => const AdminAnalyticsScreen()),
                  GoRoute(path: 'settings', builder: (_, _) => const AdminSettingsScreen()),
                ],
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/admin/report/:id',
        parentNavigatorKey: rootKey,
        builder: (_, state) => detail(state, (id) => AdminReportDetailScreen(id: id)),
      ),
    ],
  );
}
