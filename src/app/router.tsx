/**
 * Which address opens which page, and who may open it.
 *
 * A page of a role is wrapped twice: RequireAuth sends visitors to the
 * sign-in page, RequireRole keeps other roles out. This only decides what is
 * shown; the server checks the rights again with every request.
 */
import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { Role } from '@/types/auth';
import { homePath } from '@/lib/navigation';
import { AppLayout } from '@/components/layout/app-layout';
import { PublicLayout } from '@/components/layout/public-layout';
import { LogoMark } from '@/components/ui/logo';

// Each page is its own download, so the sign-in page does not carry the charts
// or the maps.
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));

const LoginPage = page(() => import('@/features/auth/login-page'), 'LoginPage');
const RegisterPage = page(() => import('@/features/auth/register-page'), 'RegisterPage');
const ForgotPasswordPage = page(() => import('@/features/auth/forgot-password-page'), 'ForgotPasswordPage');
const ResetPasswordPage = page(() => import('@/features/auth/reset-password-page'), 'ResetPasswordPage');
const UnauthorizedPage = page(() => import('@/features/auth/unauthorized-page'), 'UnauthorizedPage');

const CitizenDashboard = page(() => import('@/features/citizen/citizen-dashboard'), 'CitizenDashboard');
const CitizenEmergencyPage = page(() => import('@/features/citizen/citizen-emergency-page'), 'CitizenEmergencyPage');
const CreateReportPage = page(() => import('@/features/citizen/create-report-page'), 'CreateReportPage');
const CitizenReportsPage = page(() => import('@/features/citizen/citizen-reports-page'), 'CitizenReportsPage');
const CitizenReportDetailPage = page(() => import('@/features/citizen/citizen-report-detail-page'), 'CitizenReportDetailPage');

const AdminDashboard = page(() => import('@/features/admin/admin-dashboard'), 'AdminDashboard');
const AdminEmergencyPage = page(() => import('@/features/admin/admin-emergency-page'), 'AdminEmergencyPage');
const AdminAnnouncementsPage = page(() => import('@/features/admin/admin-announcements-page'), 'AdminAnnouncementsPage');
const AdminReportsPage = page(() => import('@/features/admin/admin-reports-page'), 'AdminReportsPage');
const AdminReportDetailPage = page(() => import('@/features/admin/admin-report-detail-page'), 'AdminReportDetailPage');
const AdminAssignmentsPage = page(() => import('@/features/admin/admin-assignments-page'), 'AdminAssignmentsPage');
const AdminDepartmentsPage = page(() => import('@/features/admin/admin-departments-page'), 'AdminDepartmentsPage');
const AdminUsersPage = page(() => import('@/features/admin/admin-users-page'), 'AdminUsersPage');
const AdminAnalyticsPage = page(() => import('@/features/admin/admin-analytics-page'), 'AdminAnalyticsPage');
const AdminSettingsPage = page(() => import('@/features/admin/admin-settings-page'), 'AdminSettingsPage');

const WorkerDashboard = page(() => import('@/features/worker/worker-dashboard'), 'WorkerDashboard');
const WorkerEmergencyPage = page(() => import('@/features/worker/worker-emergency-page'), 'WorkerEmergencyPage');
const WorkerAssignmentsPage = page(() => import('@/features/worker/worker-assignments-page'), 'WorkerAssignmentsPage');
const WorkerAssignmentDetailPage = page(() => import('@/features/worker/worker-assignment-detail-page'), 'WorkerAssignmentDetailPage');

const MapPage = page(() => import('@/features/map/map-page'), 'MapPage');
const ProfilePage = page(() => import('@/features/account/profile-page'), 'ProfilePage');
const NotificationsPage = page(() => import('@/features/notifications/notifications-page'), 'NotificationsPage');
const NotFoundPage = page(() => import('@/features/not-found-page'), 'NotFoundPage');

/** Shown only while the session is being checked. */
const Splash: React.FC = () => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-4" role="status">
    <LogoMark className="h-14 w-14 animate-pulse motion-reduce:animate-none" />
    <p className="text-sm font-medium text-slate-500">Checking your session…</p>
  </div>
);

// Route guards
const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <Splash />;
  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  return <>{children}</>;
};

/** Only for the given roles. */
const RequireRole: React.FC<{ allowedRoles: Role[]; children: React.ReactNode }> = ({
  allowedRoles,
  children,
}) => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user || !allowedRoles.includes(user.role)) return <Navigate to="/unauthorized" replace />;
  return <>{children}</>;
};

/** The bare address: everybody goes to the start page of their own role. */
const DashboardRedirect: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <Splash />;
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  return <Navigate to={homePath(user)} replace />;
};

export const AppRouter: React.FC = () => {
  return (
    <Routes>
      {/* Root / Dashboard Redirect */}
      <Route path="/" element={<DashboardRedirect />} />
      <Route path="/dashboard" element={<DashboardRedirect />} />

      {/* Public Pages Layout */}
      <Route element={<PublicLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
      </Route>

      {/* Authenticated Citizen Routes */}
      <Route
        path="/citizen"
        element={
          <RequireAuth>
            <RequireRole allowedRoles={['citizen']}>
              <AppLayout />
            </RequireRole>
          </RequireAuth>
        }
      >
        <Route path="dashboard" element={<CitizenDashboard />} />
        <Route path="emergency" element={<CitizenEmergencyPage />} />
        <Route path="reports" element={<CitizenReportsPage />} />
        <Route path="reports/new" element={<CreateReportPage />} />
        <Route path="reports/:id" element={<CitizenReportDetailPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      {/* Authenticated Administrator Routes */}
      <Route
        path="/admin"
        element={
          <RequireAuth>
            <RequireRole allowedRoles={['admin']}>
              <AppLayout />
            </RequireRole>
          </RequireAuth>
        }
      >
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="emergency" element={<AdminEmergencyPage />} />
        <Route path="announcements" element={<AdminAnnouncementsPage />} />
        <Route path="reports" element={<AdminReportsPage />} />
        <Route path="reports/:id" element={<AdminReportDetailPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="assignments" element={<AdminAssignmentsPage />} />
        <Route path="departments" element={<AdminDepartmentsPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="analytics" element={<AdminAnalyticsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
      </Route>

      {/* Authenticated Field Worker Routes */}
      <Route
        path="/worker"
        element={
          <RequireAuth>
            <RequireRole allowedRoles={['worker']}>
              <AppLayout />
            </RequireRole>
          </RequireAuth>
        }
      >
        <Route path="dashboard" element={<WorkerDashboard />} />
        <Route path="emergency" element={<WorkerEmergencyPage />} />
        <Route path="assignments" element={<WorkerAssignmentsPage />} />
        <Route path="assignments/:id" element={<WorkerAssignmentDetailPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route
        path="*"
        element={
          <Suspense fallback={null}>
            <NotFoundPage />
          </Suspense>
        }
      />
    </Routes>
  );
};
