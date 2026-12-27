/**
 * All notifications, by day. The bell in the header shows only the newest
 * five.
 */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Bell, Check, CheckCheck, Megaphone, Siren } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { notificationService } from '@/services/notification-service';
import { parseApiError } from '@/lib/api-errors';
import { isHospitalStaff } from '@/lib/constants';
import { formatDateTime, formatRelativeTime } from '@/lib/formatters';
import { isEmergencyNotice, notificationLink } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { Role } from '@/types/auth';
import { Notification } from '@/types/notification';
import { DeviceAlerts } from '@/components/device-alerts';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { PageHeader } from '@/components/ui/page-header';
import { RowsSkeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';

const DAY = 86_400_000;
const PAGE = 20;

const COPY: Record<Role | 'hospital', { description: string; empty: string }> = {
  citizen: {
    description: 'What is happening with the problems you reported, disaster alerts and announcements.',
    empty: 'You will hear here when someone reviews, repairs or replies to a report of yours.',
  },
  worker: {
    description: 'New work orders, changes to the ones you have, disaster alerts and announcements.',
    empty: 'You will hear here when an administrator gives you a work order.',
  },
  hospital: {
    description: 'Calls for help that came to your hospital, disaster alerts and announcements.',
    empty: 'You will hear here when somebody near your hospital sends an SOS.',
  },
  admin: {
    description: 'Reports that need an administrator, and what the emergency system did.',
    empty: 'You will hear here about urgent new reports, reopened ones and repairs that need a check.',
  },
};

/** Today, yesterday, or earlier, in the reader's own time zone. */
function groupByDay(items: Notification[]) {
  const today = new Date().setHours(0, 0, 0, 0);
  const groups: { label: string; items: Notification[] }[] = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Earlier', items: [] },
  ];
  for (const item of items) {
    const at = new Date(item.createdAt).getTime();
    groups[at >= today ? 0 : at >= today - DAY ? 1 : 2].items.push(item);
  }
  return groups.filter((g) => g.items.length > 0);
}

/** An alert brings its precautions along, after an empty line. They fold away once read. */
const NoticeText: React.FC<{ notice: Notification }> = ({ notice: { message, type, isRead } }) => {
  if (type === 'announcement') {
    return <p className="mt-1 max-w-xl whitespace-pre-line break-words text-xs leading-relaxed text-slate-600">{message}</p>;
  }
  const [first, ...more] = message.split('\n\n');
  return (
    <div className="mt-1 max-w-xl text-xs leading-relaxed text-slate-600">
      <p>{first}</p>
      {more.length > 0 && (
        <details open={!isRead} className="relative z-10 mt-2">
          <summary className="w-fit cursor-pointer rounded font-semibold text-slate-800">
            What to do and who to call
          </summary>
          <p className="mt-1.5 whitespace-pre-line">{more.join('\n\n')}</p>
        </details>
      )}
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [limit, setLimit] = useState(PAGE);
  const key = ['notifications', user?.id];

  const { data: notifications = [], isLoading, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: notificationService.getNotifications,
    enabled: Boolean(user?.id),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const onError = (err: unknown) => toast.error(parseApiError(err).message);

  const markOne = useMutation({ mutationFn: notificationService.markAsRead, onSuccess: refresh, onError });
  const markAll = useMutation({
    mutationFn: notificationService.markAllAsRead,
    onSuccess: refresh,
    onError,
  });

  if (!user) return null;
  const copy = COPY[isHospitalStaff(user) ? 'hospital' : user.role];
  const unread = notifications.filter((n) => !n.isRead);
  const matching = filter === 'unread' ? unread : notifications;
  const groups = groupByDay(matching.slice(0, limit));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: `/${user.role}/dashboard` }, { label: 'Notifications' }]}
        title="Notifications & Alerts"
        description={copy.description}
        actions={
          unread.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => markAll.mutate()}
              isLoading={markAll.isPending}
              leftIcon={<CheckCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />}
            >
              Mark all as read
            </Button>
          )
        }
      />
      <DeviceAlerts />
      <Tabs
        label="Show"
        size="sm"
        value={filter}
        onChange={(next) => {
          setFilter(next);
          setLimit(PAGE);
        }}
        items={[
          { value: 'all', label: 'All Notifications', count: notifications.length },
          { value: 'unread', label: 'Unread', count: unread.length },
        ]}
      />

      {isError ? (
        <ErrorPanel onRetry={refetch} />
      ) : (
        <SkeletonHandoff loading={isLoading} label="Loading notifications" skeleton={<RowsSkeleton rows={5} />}>
          {groups.length === 0 ? (
            <EmptyState
              icon={Bell}
              title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              description={copy.empty}
            />
          ) : (
            <div className="space-y-6">
              {groups.map((group) => (
                <section key={group.label} aria-label={group.label}>
                  <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{group.label}</h2>
                  <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
                    {group.items.map((n) => {
                      const link = notificationLink(user.role, n);
                      const isEmergency = isEmergencyNotice(n);
                      const Icon = isEmergency ? Siren : n.type === 'announcement' ? Megaphone : Bell;
                      return (
                        <li
                          key={n.id}
                          className={cn(
                            'relative flex items-start gap-3.5 p-4 transition-colors hover:bg-slate-50 sm:p-5',
                            !n.isRead && 'bg-teal-50/40'
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                              n.isRead
                                ? 'bg-slate-100 text-slate-500'
                                : isEmergency
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-teal-100 text-teal-700'
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                              {link ? (
                                <Link
                                  to={link}
                                  onClick={() => !n.isRead && markOne.mutate(n.id)}
                                  className="after:absolute after:inset-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-teal-500"
                                >
                                  {n.title}
                                </Link>
                              ) : (
                                n.title
                              )}
                              {!n.isRead && (
                                <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600">
                                  <span className="sr-only">Unread</span>
                                </span>
                              )}
                            </p>
                            <NoticeText notice={n} />
                            <p className="mt-2 flex items-center gap-3 text-2xs text-slate-500">
                              <span title={formatDateTime(n.createdAt)}>{formatRelativeTime(n.createdAt)}</span>
                              {link && (
                                <span aria-hidden="true" className="flex items-center gap-0.5 font-medium text-teal-700">
                                  {n.reportId ? 'View report' : 'Open'}
                                  <ArrowRight className="h-3 w-3" />
                                </span>
                              )}
                            </p>
                          </div>
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={() => markOne.mutate(n.id)}
                              aria-label={`Mark "${n.title}" as read`}
                              title="Mark as read"
                              className="relative z-10 -mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-teal-700"
                            >
                              <Check className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              {matching.length > limit && (
                <Button variant="outline" className="w-full" onClick={() => setLimit((n) => n + PAGE)}>
                  Show older notifications ({matching.length - limit})
                </Button>
              )}
            </div>
          )}
        </SkeletonHandoff>
      )}
    </div>
  );
};
