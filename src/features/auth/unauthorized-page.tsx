/** Shown to somebody who opens a page that belongs to another role. */
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Home, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { roleDetails } from '@/lib/constants';
import { homePath } from '@/lib/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';

export const UnauthorizedPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="page-enter w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:shadow-none">
      <div className="border-b border-rose-100 bg-rose-50 px-6 py-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-rose-900">You cannot open this page</h1>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-rose-800">It is for a different kind of account.</p>
      </div>
      <div className="space-y-5 p-6">
        {user && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <Avatar name={user.fullName} role={user.role} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-900">{user.fullName}</p>
              <p className="truncate text-2xs text-slate-500">{user.email}</p>
            </div>
            <Badge size="sm" className={roleDetails(user).badgeClass}>{roleDetails(user).label}</Badge>
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link to={user ? homePath(user) : '/login'} className={buttonClasses('primary')}>
            <Home className="h-4 w-4" aria-hidden="true" />
            {user ? 'Back to My Dashboard' : 'Sign In'}
          </Link>
          {user && (
            <Button
              variant="outline"
              leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
              onClick={async () => {
                await logout();
                navigate('/login', { replace: true });
              }}
            >
              Use Another Account
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
