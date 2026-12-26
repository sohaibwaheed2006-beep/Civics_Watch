import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { useGlide } from '@/hooks/use-glide';
import { activeHref, homePath, NAV } from '@/lib/navigation';
import { formatRole } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Logo } from '@/components/ui/logo';

export interface SidebarProps {
  isCollapsed?: boolean;
  /** Called after a link is followed, so the phone drawer can close. */
  onNavigate?: () => void;
}

// The sidebar is the brand's deep forest green (#002018) in BOTH themes, so it
// uses fixed colours rather than the inverting slate ramp.
const FOCUS = 'focus-visible:ring-teal-300 focus-visible:ring-offset-0';

export const Sidebar: React.FC<SidebarProps> = ({ isCollapsed = false, onNavigate }) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const items = user ? NAV[user.role] : [];
  const active = activeHref(items, pathname);
  const { containerRef, indicatorStyle } = useGlide<HTMLUListElement>(`${active}|${isCollapsed}`);

  if (!user) return null;

  return (
    <div className="flex h-full flex-col border-r border-white/10 bg-forest">
      <div className={cn('flex h-16 shrink-0 items-center border-b border-white/10', isCollapsed ? 'justify-center' : 'px-5')}>
        <Link
          to={homePath(user.role)}
          onClick={onNavigate}
          aria-label="CivicWatch, go to dashboard"
          className={cn('rounded-lg', FOCUS)}
        >
          <Logo tone="dark" tagline="Issue Reporter" markOnly={isCollapsed} />
        </Link>
      </div>

      <nav aria-label="Main menu" data-lenis-prevent="" className="flex-1 overflow-y-auto p-3">
        {!isCollapsed && (
          <p className="px-3 pb-2 pt-1 text-2xs font-semibold uppercase tracking-[0.12em] text-ink-200/70">Menu</p>
        )}
        <ul ref={containerRef} className="relative space-y-1">
          <li
            aria-hidden="true"
            style={indicatorStyle}
            className="glide !m-0 rounded-xl bg-teal-400/15 ring-1 ring-inset ring-teal-400/25"
          >
            <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-teal-400" />
          </li>
          {items.map((item) => {
            const current = item.href === active;
            return (
              <li key={item.href} data-active={current} className="relative">
                <Link
                  to={item.href}
                  onClick={onNavigate}
                  aria-current={current ? 'page' : undefined}
                  aria-label={isCollapsed ? item.label : undefined}
                  title={isCollapsed ? item.label : undefined}
                  className={cn(
                    'group flex h-11 items-center gap-3 rounded-xl text-[13px] font-medium transition-colors lg:h-10',
                    FOCUS,
                    isCollapsed ? 'justify-center' : 'px-3',
                    current
                      ? 'font-semibold text-white'
                      : item.isSpecial
                        ? 'bg-teal-400/10 font-semibold text-teal-300 ring-1 ring-inset ring-teal-400/20 hover:bg-teal-400/20'
                        : 'text-ink-200/85 hover:bg-teal-400/10 hover:text-white'
                  )}
                >
                  <item.icon
                    aria-hidden="true"
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      current || item.isSpecial ? 'text-teal-300' : 'text-ink-200/60 group-hover:text-ink-200'
                    )}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-white/10 p-3">
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/25',
            isCollapsed ? 'justify-center p-2' : 'p-2.5'
          )}
          title={isCollapsed ? `${user.fullName} (${formatRole(user.role)})` : undefined}
        >
          <Avatar name={user.fullName} src={user.avatarUrl} role={user.role} size="sm" />
          {!isCollapsed && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-xs font-semibold text-white">{user.fullName}</p>
              <p className="mt-0.5 truncate text-2xs text-ink-200/80">
                {user.departmentName ?? formatRole(user.role)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
