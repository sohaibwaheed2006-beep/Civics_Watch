import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bell, CheckCircle2, Clock, FileText, Map, MapPin, PlusCircle, Siren, Wrench } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { reportService } from '@/services/report-service';
import { notificationService } from '@/services/notification-service';
import { CATEGORY_IMAGES, handleImageFallback } from '@/lib/category-images';
import { matchesStatus } from '@/lib/constants';
import { formatRelativeTime } from '@/lib/formatters';
import { NEW_REPORT_PATH, notificationLink, reportPath } from '@/lib/navigation';
import { ReportCategory, StatusFilter } from '@/types/report';
import { HERO_PRIMARY, HERO_SECONDARY, HeroBanner } from '@/components/layout/hero-banner';
import { Reveal } from '@/components/motion/reveal';
import { ReportCard } from '@/components/reports/report-card';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { Magnetic } from '@/components/ui/magnetic';
import { CardGridSkeleton, SkeletonHandoff, StatCardsSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';

const TILES: [ReportCategory, string][] = [
  ['road_damage', 'Roads & Potholes'],
  ['streetlight', 'Lighting & Power'],
  ['garbage_waste', 'Waste & Sanitation'],
  ['water_leak', 'Water Main Leaks'],
  ['drainage', 'Blocked Drainage'],
  ['public_property', 'Parks & Property'],
];

export const CitizenDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['citizen-reports', user?.id, 'recent'],
    queryFn: () => reportService.getReports({ limit: 100, sortBy: 'createdAt', sortOrder: 'desc' }),
    enabled: Boolean(user?.id),
  });
  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => (user ? notificationService.getNotifications(user.id) : []),
    enabled: Boolean(user?.id),
  });

  const reports = data?.data ?? [];
  const total = data?.total ?? reports.length;
  const count = (filter: StatusFilter) => reports.filter((r) => matchesStatus(r.status, filter)).length;
  const unread = notifications.filter((n) => !n.isRead).slice(0, 3);

  return (
    <div className="space-y-6">
      <HeroBanner
        tone="teal"
        image="/images/hero/citizen-hero.webp"
        eyebrow="Citizen Community Portal"
        title={`Hello, ${user?.fullName ?? 'neighbor'}!`}
        text="Seen a hazard or something broken in your neighborhood? Send a photo and the location, and we will get it to the right field team."
        actions={
          <>
            <Magnetic>
              <Link to={NEW_REPORT_PATH} className={buttonClasses('outline', 'lg', HERO_PRIMARY)}>
                <PlusCircle className="h-5 w-5" aria-hidden="true" />
                Report an Issue
              </Link>
            </Magnetic>
            <Link to="/citizen/map" className={buttonClasses('outline', 'lg', HERO_SECONDARY)}>
              <Map className="h-5 w-5" aria-hidden="true" />
              Explore Issue Map
            </Link>
          </>
        }
      />

      <Link
        to="/citizen/emergency"
        className="group flex items-center gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm transition-colors hover:border-rose-400 sm:px-5"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
          <Siren className="h-6 w-6" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-rose-900">Emergency &amp; SOS</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-rose-800 sm:text-sm">
            Somebody hurt or ill in a flood or an earthquake? Call the nearest hospital for help with one button.
          </span>
        </span>
        <ArrowRight
          className="h-5 w-5 shrink-0 text-rose-700 transition-transform group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0"
          aria-hidden="true"
        />
      </Link>

      <section aria-labelledby="by-category" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="by-category" className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Report by Category
          </h2>
          <span className="hidden text-xs text-slate-500 sm:inline">Pick one to start a report</span>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {TILES.map(([category, label]) => (
            <li key={category}>
              <Link
                to={`${NEW_REPORT_PATH}?category=${category}`}
                className="group relative block aspect-[4/3] overflow-hidden rounded-xl border border-slate-200/80 shadow-xs transition-all duration-200 hover:border-teal-400 hover:shadow-md"
              >
                <img
                  src={CATEGORY_IMAGES[category].url}
                  alt=""
                  onError={(e) => handleImageFallback(e, category)}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:group-hover:scale-100"
                />
                <span className="absolute inset-0 flex items-end bg-gradient-to-t from-ink-950/90 via-ink-900/30 to-transparent p-2.5 text-xs font-semibold leading-tight text-white">
                  {label}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {isError ? (
        <ErrorPanel onRetry={refetch} message="Your reports did not load. Check your connection and try again." />
      ) : (
        <SkeletonHandoff loading={isLoading} label="Loading your totals" skeleton={<StatCardsSkeleton />}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Total Submitted" value={total} icon={FileText} href="/citizen/reports" />
            <StatCard label="Awaiting Review" value={count('waiting')} icon={Clock} tone="amber" href="/citizen/reports?status=waiting" />
            <StatCard label="In Progress" value={count('working')} icon={Wrench} tone="teal" href="/citizen/reports?status=working" />
            <StatCard label="Resolved" value={count('resolved')} icon={CheckCircle2} tone="emerald" href="/citizen/reports?status=resolved" />
          </div>
        </SkeletonHandoff>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section aria-labelledby="recent-reports" className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between gap-3">
            <h2 id="recent-reports" className="text-lg font-bold text-slate-900">My Recent Reports</h2>
            {total > 0 && (
              <Link
                to="/citizen/reports"
                className="-my-2 flex items-center gap-1 rounded-lg py-2 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                View all ({total})
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
          {!isError && (
            <SkeletonHandoff
              loading={isLoading}
              label="Loading your reports"
              skeleton={<CardGridSkeleton count={2} className="grid grid-cols-1 gap-4 sm:grid-cols-2" />}
            >
              {reports.length === 0 ? (
                <EmptyState
                  title="No reports filed yet"
                  description="Noticed a pothole, a dark streetlight or a pile of garbage? Report it and follow the repair here."
                  actionText="File Your First Report"
                  onAction={() => navigate(NEW_REPORT_PATH)}
                />
              ) : (
                <Reveal className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {reports.slice(0, 4).map((report) => (
                    <ReportCard key={report.id} report={report} detailUrl={reportPath('citizen', report.id)} />
                  ))}
                </Reveal>
              )}
            </SkeletonHandoff>
          )}
        </section>

        <section aria-labelledby="recent-updates" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="recent-updates" className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Bell className="h-4 w-4 text-teal-600" aria-hidden="true" />
              Recent Updates
            </h2>
            <Link
              to="/citizen/notifications"
              className="-my-2 rounded-lg py-2 text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              See all
            </Link>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm">
            {unread.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">You're all caught up. No unread notifications.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {unread.map((n) => {
                  const link = notificationLink('citizen', n);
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

          <div className="rounded-2xl border border-teal-100 bg-teal-50/60 p-4 text-xs">
            <h3 className="flex items-center gap-1.5 font-semibold text-teal-900">
              <MapPin className="h-4 w-4 text-teal-600" aria-hidden="true" />
              Civic Tip
            </h3>
            <p className="mt-1.5 leading-relaxed text-slate-600">
              A clear photo and a pin on the exact spot save the crew a search when they arrive.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
