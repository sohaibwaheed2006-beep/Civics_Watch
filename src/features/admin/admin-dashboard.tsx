import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertOctagon, ArrowRight, Building, CheckCircle2, ClipboardList, Clock, FileText, Siren, UserPlus, Wrench,
} from 'lucide-react';
import { analyticsService } from '@/services/analytics-service';
import { reportService } from '@/services/report-service';
import { matchesStatus } from '@/lib/constants';
import { StatusGroup } from '@/types/report';
import { ReportTable } from '@/components/reports/report-table';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { PageHeader } from '@/components/ui/page-header';
import { RowsSkeleton, SkeletonHandoff, StatCardsSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { WorkerOfTheMonth } from './worker-of-the-month';

const STATS_GRID = 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 2xl:grid-cols-6';

export const AdminDashboard: React.FC = () => {
  const summary = useQuery({
    queryKey: ['admin-analytics', 'all'],
    queryFn: () => analyticsService.getAnalyticsSummary(),
  });
  // Keys start with "admin-reports" so assigning a report refreshes them too.
  const unassigned = useQuery({
    queryKey: ['admin-reports', 'count', 'unassigned'],
    queryFn: () => reportService.countReports({ status: 'open', unassigned: true }),
  });
  const urgent = useQuery({
    queryKey: ['admin-reports', 'urgent'],
    queryFn: () => reportService.getReports({ status: 'open', sortBy: 'urgency', limit: 6 }),
  });

  const data = summary.data;
  const count = (group: StatusGroup | 'resolved') =>
    data?.byStatus.filter((s) => matchesStatus(s.status, group)).reduce((sum, s) => sum + s.count, 0) ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations & Governance Dashboard"
        description="Incoming citizen reports, field work and how the city is keeping up."
        actions={
          <>
            <Link to="/admin/reports" className={buttonClasses('primary', 'sm')}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              Review Reports
            </Link>
            <Link to="/admin/assignments" className={buttonClasses('outline', 'sm')}>
              <ClipboardList className="h-4 w-4 text-teal-600" aria-hidden="true" />
              Dispatch Crews
            </Link>
            <Link to="/admin/departments" className={buttonClasses('outline', 'sm')}>
              <Building className="h-4 w-4 text-teal-600" aria-hidden="true" />
              Departments
            </Link>
            <Link to="/admin/emergency" className={buttonClasses('outline', 'sm')}>
              <Siren className="h-4 w-4 text-rose-600" aria-hidden="true" />
              Emergency Control
            </Link>
          </>
        }
      />

      {summary.isError ? (
        <ErrorPanel onRetry={summary.refetch} message="The totals did not load. Check your connection and try again." />
      ) : (
        <SkeletonHandoff
          loading={summary.isLoading}
          label="Loading totals"
          skeleton={<StatCardsSkeleton count={6} className={STATS_GRID} />}
        >
          <div className={STATS_GRID}>
            <StatCard label="Total Reports" value={data?.totalReports ?? 0} icon={FileText} href="/admin/reports?status=all" />
            <StatCard label="Awaiting Review" value={count('waiting')} icon={Clock} tone="amber" href="/admin/reports?status=waiting" />
            <StatCard label="Needs a Worker" value={unassigned.data ?? '\u2013'} icon={UserPlus} tone="indigo" href="/admin/reports?attention=unassigned" />
            <StatCard label="With a Worker" value={count('working')} icon={Wrench} tone="blue" href="/admin/reports?status=working" />
            <StatCard label="Past Deadline" value={data?.overdueReports ?? 0} icon={AlertOctagon} tone="rose" href="/admin/reports?attention=overdue" />
            <StatCard label="Resolved" value={count('resolved')} icon={CheckCircle2} tone="emerald" href="/admin/reports?status=resolved" />
          </div>
        </SkeletonHandoff>
      )}

      <section aria-labelledby="priority-issues" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="priority-issues" className="text-lg font-bold text-slate-900">Priority Issues Requiring Attention</h2>
          <Link
            to="/admin/reports"
            className="-my-2 flex shrink-0 items-center gap-1 rounded-lg py-2 text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            View all reports
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        {urgent.isError ? (
          <ErrorPanel onRetry={urgent.refetch} />
        ) : (
          <SkeletonHandoff loading={urgent.isLoading} label="Loading reports" skeleton={<RowsSkeleton rows={6} />}>
            {urgent.data?.data.length ? (
              <ReportTable reports={urgent.data.data} role="admin" caption="Priority issues requiring attention" />
            ) : (
              <EmptyState icon={CheckCircle2} title="Nothing is open" description="Every report has been dealt with." />
            )}
          </SkeletonHandoff>
        )}
      </section>

      <WorkerOfTheMonth />
    </div>
  );
};
