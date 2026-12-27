/**
 * The frame around the pages everybody can open: sign in, register and
 * forgotten password.
 */
import React, { Suspense } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { roleDetails } from '@/lib/constants';
import { homePath } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonClasses } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { ToastContainer } from '@/components/ui/toast';
import { ThemeToggle } from '@/components/theme/theme-toggle';

export const PublicLayout: React.FC = () => {
  const { user, isAuthenticated, sessionVerified, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Only greet a user the server has confirmed. A session merely remembered
  // by this browser (possibly expired, or from an earlier demo login) must not
  // show someone's name on the sign-in page.
  const shownUser = isAuthenticated && sessionVerified ? user : null;

  const signOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="w-full border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <Link to="/" aria-label="CivicWatch home" className="min-w-0 rounded-lg">
            <Logo />
          </Link>

          <div className="flex shrink-0 items-center gap-2 text-sm sm:gap-3">
            <ThemeToggle />
            {shownUser ? (
              <>
                <span className="hidden items-center gap-2 border-r border-slate-200 pr-3 md:flex">
                  <Avatar name={shownUser.fullName} role={shownUser.role} size="xs" />
                  <span className="font-semibold text-slate-800">{shownUser.fullName}</span>
                  <span
                    className={cn(
                      'rounded-full border px-1.5 py-0.5 text-2xs font-semibold',
                      roleDetails(shownUser).badgeClass
                    )}
                  >
                    {roleDetails(shownUser).label}
                  </span>
                </span>
                <Link to={homePath(shownUser)} className={buttonClasses('primary', 'md')}>
                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                  Dashboard
                </Link>
                <Button variant="outline" onClick={signOut} className="hidden sm:inline-flex">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                {/* A phone has room for one link: the page you are not on. */}
                <Link
                  to="/login"
                  className={buttonClasses('ghost', 'md', cn('px-3', pathname === '/login' && 'hidden sm:inline-flex'))}
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className={buttonClasses('primary', 'md', cn(pathname !== '/login' && 'hidden sm:inline-flex'))}
                >
                  <span className="sm:hidden">Register</span>
                  <span className="hidden sm:inline">Register as Citizen</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-4 sm:p-6">
        <Suspense fallback={<div className="min-h-[32rem]" />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="bg-forest px-4 py-5 text-center text-xs text-ink-200/80">
        CivicWatch &copy; {new Date().getFullYear()}. Neighborhood Issue Reporter.
      </footer>

      <ToastContainer />
    </div>
  );
};
