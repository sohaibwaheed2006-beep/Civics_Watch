/**
 * The bar on top of every page: menu button, search, light or dark, the bell
 * with the newest notifications, and the account menu. It asks for new
 * notifications every 30 seconds.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Bell, CheckCheck, LogOut, Menu, ShieldCheck, User, UserCog } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { notificationService } from '@/services/notification-service';
import { isHospitalStaff, roleDetails, ROLE_DETAILS } from '@/lib/constants';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, isDemoAccount, SHOW_DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import { formatRelativeTime } from '@/lib/formatters';
import { homePath, isEmergencyNotice, notificationLink, notificationsPath, profilePath, reportsPath } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { MenuItem, Popover } from '@/components/ui/menu';
import { SearchExpand } from '@/components/ui/search-expand';
import { ThemeToggle } from '@/components/theme/theme-toggle';

export interface HeaderProps {
  onToggleSidebar: () => void;
  onOpenMobileMenu: () => void;
}

const ICON_BUTTON =
  'items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800';

export const Header: React.FC<HeaderProps> = ({ onToggleSidebar, onOpenMobileMenu }) => {
  const { user, login, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const { toast, showToast } = useToast();
  const [search, setSearch] = useState('');

  const { data: notifications = [], isSuccess } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: notificationService.getNotifications,
    enabled: Boolean(user?.id),
    refetchInterval: 30000, // gentle background polling
  });
  const unread = notifications.filter((n) => !n.isRead).length;

  // An alert or announcement that comes in while the site is open says so at once.
  const newest = useRef<number>();
  useEffect(() => {
    if (!isSuccess) return;
    const seen = newest.current;
    newest.current = Math.max(seen ?? 0, ...notifications.map((n) => Number(n.id)));
    if (seen === undefined) return;
    for (const n of notifications) {
      if (n.isRead || Number(n.id) <= seen || !(n.type === 'emergency_alert' || n.type === 'announcement')) continue;
      showToast({
        type: isEmergencyNotice(n) ? 'warning' : 'info',
        title: n.title,
        message: n.message.split('\n\n')[0],
        duration: 12000,
      });
    }
  }, [isSuccess, notifications, showToast]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
  const markAll = useMutation({
    mutationFn: notificationService.markAllAsRead,
    onSuccess: refresh,
  });
  const markOne = useMutation({ mutationFn: notificationService.markAsRead, onSuccess: refresh });

  if (!user) return null;
  const role = roleDetails(user);
  // The list pages have a search field of their own, and a hospital has no reports.
  const hasNoSearch =
    pathname === reportsPath(user.role) || pathname === '/admin/users' || isHospitalStaff(user);

  const signOut = async () => {
    await logout();
    navigate('/login');
  };

  // Only for the example accounts: change to another role with one click.
  const switchTo = async (account: (typeof DEMO_ACCOUNTS)[number]) => {
    try {
      const next = await login({ email: account.email, password: DEMO_PASSWORD });
      toast.success(`Switched to ${next.fullName}.`);
      navigate(homePath(next));
    } catch {
      toast.error(`The ${account.label.toLowerCase()} demo account is not set up here. Sign in to continue.`);
      await logout();
      navigate('/login', { state: { email: account.email } });
    }
  };

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 w-full items-center justify-between gap-2 border-b border-slate-200 bg-white px-2 sm:px-6">
      <div className="flex min-w-0 items-center gap-1 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className={cn('flex h-11 w-11 shrink-0 lg:hidden', ICON_BUTTON)}
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleSidebar}
          className={cn('hidden h-10 w-10 shrink-0 lg:flex', ICON_BUTTON)}
          aria-label="Collapse or expand the sidebar"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="hidden truncate text-sm font-semibold tracking-tight text-slate-800 md:inline">
          Neighborhood Issue Reporter
        </span>
        <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-2xs font-semibold', role.badgeClass)}>
          {role.label}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {!hasNoSearch && (
          <SearchExpand
            value={search}
            onChange={setSearch}
            label={user.role === 'worker' ? 'Search all my work orders' : 'Search all reports'}
            placeholder={user.role === 'worker' ? 'Search work orders' : 'Search reports'}
            shortcut
            openClassName="w-60 xl:w-72"
            className="hidden md:flex"
            onSubmit={(value) => {
              const q = value.trim();
              navigate(`${reportsPath(user.role)}${q ? `?search=${encodeURIComponent(q)}` : ''}`);
              setSearch('');
            }}
          />
        )}

        <ThemeToggle className="mx-1" />

        <Popover
          label="Notifications"
          className="w-[min(24rem,calc(100vw-1.5rem))] p-0"
          trigger={(props) => (
            <button
              type="button"
              {...props}
              aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
              className={cn('relative flex h-11 w-11 sm:h-10 sm:w-10', ICON_BUTTON)}
            >
              <Bell className="h-5 w-5" aria-hidden="true" />
              {unread > 0 && (
                <span className="absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-teal-700 px-1 text-2xs font-bold leading-none tabular-nums text-white ring-2 ring-white sm:right-0.5 sm:top-0.5 dark:ring-forest">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="flex h-12 items-center justify-between border-b border-slate-100 pl-4 pr-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  Notifications
                  {unread > 0 && (
                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-2xs font-semibold text-teal-800">
                      {unread} new
                    </span>
                  )}
                </p>
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={() => markAll.mutate()}
                    disabled={markAll.isPending}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-teal-700 hover:bg-slate-100"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark all read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-slate-500">No notifications right now.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {notifications.slice(0, 5).map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.isRead) markOne.mutate(n.id);
                          close();
                          navigate(notificationLink(user.role, n) ?? notificationsPath(user.role));
                        }}
                        className={cn(
                          'block w-full px-4 py-3 text-left text-xs transition-colors hover:bg-slate-50 focus-visible:ring-inset focus-visible:ring-offset-0',
                          !n.isRead && 'bg-teal-50/60'
                        )}
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="font-semibold text-slate-800">
                            {!n.isRead && <span className="sr-only">Unread: </span>}
                            {n.title}
                          </span>
                          <span className="shrink-0 text-2xs text-slate-500">{formatRelativeTime(n.createdAt)}</span>
                        </span>
                        <span className="mt-1 line-clamp-2 leading-relaxed text-slate-600">{n.message}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="border-t border-slate-100 p-1.5">
                <Link
                  to={notificationsPath(user.role)}
                  onClick={close}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold text-teal-700 hover:bg-slate-50"
                >
                  View all notifications
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </Popover>

        <Popover
          role="menu"
          label="Account"
          className="w-64"
          trigger={(props) => (
            <button
              type="button"
              {...props}
              aria-label="Account menu"
              className="flex h-11 items-center gap-2 rounded-xl px-1.5 transition-colors hover:bg-slate-100"
            >
              <Avatar name={user.fullName} role={user.role} size="sm" showBorder />
              <span className="hidden max-w-[12rem] text-left lg:block">
                <span className="block truncate text-xs font-semibold leading-tight text-slate-800">{user.fullName}</span>
                <span className="block truncate text-2xs leading-tight text-slate-500">{user.email}</span>
              </span>
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="mb-1.5 flex items-center gap-3 border-b border-slate-100 px-2.5 pb-3 pt-1.5">
                <Avatar name={user.fullName} role={user.role} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">{user.fullName}</p>
                  <p className="truncate text-2xs text-slate-500">{user.email}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-2xs font-medium text-teal-700">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    {role.label}
                  </p>
                </div>
              </div>
              <MenuItem
                icon={<User className="h-4 w-4 text-slate-400" aria-hidden="true" />}
                onClick={() => {
                  close();
                  navigate(profilePath(user.role));
                }}
              >
                My Profile &amp; Settings
              </MenuItem>

              {SHOW_DEMO_ACCOUNTS && isDemoAccount(user) && (
                <div role="group" aria-label="Switch account" className="mt-1.5 rounded-xl bg-slate-50 p-1.5">
                  <p className="flex items-center gap-1.5 px-1.5 pb-1 text-2xs font-semibold uppercase tracking-wider text-slate-500">
                    <UserCog className="h-3 w-3" aria-hidden="true" />
                    Switch account
                  </p>
                  {DEMO_ACCOUNTS.map((account) => {
                    const current = account.email === user.email;
                    return (
                      <MenuItem
                        key={account.email}
                        disabled={current}
                        className={cn(
                          'h-9 min-h-0 justify-between px-2.5 text-xs hover:bg-white',
                          current && cn('border', ROLE_DETAILS[account.role].badgeClass)
                        )}
                        onClick={() => {
                          close();
                          void switchTo(account);
                        }}
                      >
                        {account.label}
                        {current && <span className="text-2xs font-semibold">Active</span>}
                      </MenuItem>
                    );
                  })}
                </div>
              )}

              <div className="mt-1.5 border-t border-slate-100 pt-1.5">
                <MenuItem
                  tone="danger"
                  icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => {
                    close();
                    void signOut();
                  }}
                >
                  Sign Out
                </MenuItem>
              </div>
            </>
          )}
        </Popover>
      </div>
    </header>
  );
};
