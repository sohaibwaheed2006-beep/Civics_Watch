/**
 * A worker's start page: how many jobs there are and which come first.
 * Hospital staff have a worker's account too, but see their own dashboard.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardList, Clock, Map, Wrench } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { reportService } from '@/services/report-service';
import { isHospitalStaff, isOpenStatus, matchesStatus } from '@/lib/constants';
import { reportPath } from '@/lib/navigation';
import { StatusFilter } from '@/types/report';
import { SosLink } from '@/components/emergency/sos-link';
import { HERO_PRIMARY, HERO_SECONDARY, HeroBanner } from '@/components/layout/hero-banner';
import { Reveal } from '@/components/motion/reveal';
import { ReportCard } from '@/components/reports/report-card';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { Magnetic } from '@/components/ui/magnetic';
import { CardGridSkeleton, SkeletonHandoff, StatCardsSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { HospitalDashboard } from './hospital-dashboard';

const STATS_GRID = 'grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5';
const JOBS_GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3';

/** The repairs of a field worker. */
const FieldDashboard: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['worker-jobs', user?.id, 'dashboard'],
    queryFn: () => reportService.getReports({ limit: 100, sortBy: 'urgency' }),
    enabled: Boolean(user?.id),
  });

  const jobs = data?.data ?? [];
  const open = jobs.filter((r) => isOpenStatus(r.status));
  const count = (filter: StatusFilter) => jobs.filter((r) => matchesStatus(r.status, filter)).length;
  const overdue = open.filter((r) => r.deadline && new Date(r.deadline).getTime() < Date.now()).length;

  return (
    <div className="space-y-6">
      <HeroBanner
        tone="amber"
        image="/images/hero/worker-hero.webp"
        eyebrow={`Field Technician Portal • ${user?.departmentName || 'Public Works'}`}
        title={`Welcome, ${user?.fullName ?? 'technician'}!`}
        text="These are the repairs assigned to you. Open one for the details and directions, and record the result while you are on site."
        actions={
          <>
            <Magnetic>
              <Link to="/worker/assignments" className={buttonClasses('outline', 'lg', HERO_PRIMARY)}>
                <ClipboardList className="h-5 w-5" aria-hidden="true" />
                View Work Orders{isLoading || isError ? '' : ` (${open.length})`}
              </Link>
            </Magnetic>
            <Link to="/worker/map" className={buttonClasses('outline', 'lg', HERO_SECONDARY)}>
              <Map className="h-5 w-5" aria-hidden="true" />
              Open Field Map
            </Link>
          </>
        }
      />
      <SosLink role="worker" />

      {isError ? (
        <ErrorPanel onRetry={refetch} message="Your work orders did not load. Check your connection and try again." />
      ) : (
        <SkeletonHandoff
          loading={isLoading}
          label="Loading your work orders"
          skeleton={
            <div className="space-y-6">
              <StatCardsSkeleton count={5} className={STATS_GRID} />
              <CardGridSkeleton count={3} className={JOBS_GRID} />
            </div>
          }
        >
          <div className="space-y-6">
            <div className={STATS_GRID}>
              <StatCard label="Total Work Orders" value={data?.total ?? jobs.length} icon={ClipboardList} href="/worker/assignments?status=all" />
              <StatCard label="Awaiting Action" value={count('to_start')} icon={Clock} tone="amber" href="/worker/assignments?status=to_start" />
              <StatCard label="In Progress" value={count('in_progress')} icon={Wrench} tone="teal" href="/worker/assignments?status=in_progress" />
              <StatCard label="Completed" value={count('resolved')} icon={CheckCircle2} tone="emerald" href="/worker/assignments?status=resolved" />
              <StatCard label="Overdue" value={overdue} icon={AlertTriangle} tone="rose" href="/worker/assignments?attention=overdue" className="max-md:col-span-2" />
            </div>

            <section aria-labelledby="action-orders" className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 id="action-orders" className="text-lg font-bold text-slate-900">Immediate Action Orders</h2>
                {open.length > 0 && (
                  <Link
                    to="/worker/assignments"
                    className="-my-2 flex items-center gap-1 rounded-lg py-2 text-xs font-semibold text-teal-700 hover:text-teal-800"
                  >
                    All work orders
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
              {open.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="All work orders are done"
                  description="New jobs will appear here as soon as an administrator assigns them to you."
                />
              ) : (
                <Reveal className={JOBS_GRID}>
                  {open.slice(0, 6).map((report) => (
                    <ReportCard key={report.id} report={report} detailUrl={reportPath('worker', report.id)} job />
                  ))}
                </Reveal>
              )}
            </section>
          </div>
        </SkeletonHandoff>
      )}
    </div>
  );
};

export const WorkerDashboard: React.FC = () => {
  const { user } = useAuth();
  return user && isHospitalStaff(user) ? <HospitalDashboard /> : <FieldDashboard />;
};
