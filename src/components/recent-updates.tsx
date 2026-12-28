/**
 * The newest unread messages on a dashboard. Alerts and SOS news belong to the
 * emergency section and are left out.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { formatRelativeTime } from '@/lib/formatters';
import { isEmergencyNotice, notificationLink, notificationsPath } from '@/lib/navigation';
import { notificationService } from '@/services/notification-service';

export const RecentUpdates: React.FC<{ /** Shown while nothing is new. */ empty: string }> = ({ empty }) => {
  const { user } = useAuth();
  const { data: notifications = [], isPending, isError } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: notificationService.getNotifications,
    enabled: Boolean(user?.id),
  });
  if (!user) return null;
  const unread = notifications.filter((n) => !n.isRead && !isEmergencyNotice(n)).slice(0, 3);

  return (
    <section aria-labelledby="recent-updates" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent-updates" className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <Bell className="h-4 w-4 text-teal-600" aria-hidden="true" />
          Recent Updates
        </h2>
        <Link
          to={notificationsPath(user.role)}
          className="-my-2 rounded-lg py-2 text-xs font-semibold text-teal-700 hover:text-teal-800"
        >
          See all
        </Link>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
        {unread.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            {isPending ? 'Loading your messages…' : isError ? 'Your messages did not load. Please try again later.' : empty}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {unread.map((n) => {
              const link = notificationLink(user.role, n);
              return (
                <li key={n.id} className="relative p-4 text-xs transition-colors hover:bg-slate-50">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold text-slate-900">
                      {link ? (
                        <Link to={link} className="after:absolute after:inset-0">
                          {n.title}
                        </Link>
                      ) : (
                        n.title
                      )}
                    </p>
                    <span className="shrink-0 text-2xs text-slate-500">{formatRelativeTime(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 leading-relaxed text-slate-600">{n.message}</p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
