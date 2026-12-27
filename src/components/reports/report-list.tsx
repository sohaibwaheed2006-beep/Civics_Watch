/**
 * A whole list of reports: filters, cards or table, and pages. "My Reports",
 * "My Work Orders" and "Report Management" are all this list with other
 * settings.
 */
import React from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { ListDefaults, SORTS, useListFilters } from '@/hooks/use-list-filters';
import { reportService } from '@/services/report-service';
import { reportPath } from '@/lib/navigation';
import { scrollToTop } from '@/lib/scroll-engine';
import { plural } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { Pagination } from '@/components/data-display/pagination';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { CardGridSkeleton, RowsSkeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { ReportCard } from './report-card';
import { ReportFilters, ReportFiltersProps } from './report-filters';
import { ReportTable } from './report-table';

const PAGE_SIZE = 12;
const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

export interface ReportListProps extends Omit<ReportFiltersProps, 'state'> {
  /** Cache name; changing a report refreshes every list with this key. */
  queryKey: string;
  /** What the list shows before anyone touches a filter. */
  defaults: ListDefaults;
  empty: { title: string; description: string; actionText?: string; onAction?: () => void };
}

/** The filterable, paged list behind My Reports, Work Orders and Report Management. */
export const ReportList: React.FC<ReportListProps> = ({ queryKey, defaults, empty, ...filterProps }) => {
  const { user } = useAuth();
  const state = useListFilters(defaults);
  const { filters } = state;
  const { sortBy, sortOrder } = SORTS[filters.sort];
  const { view, attention, department, ...query } = filters;

  const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: [queryKey, user?.id, query, attention, department],
    queryFn: () =>
      reportService.getReports({
        ...query,
        departmentId: department,
        unassigned: attention === 'unassigned',
        overdue: attention === 'overdue',
        limit: PAGE_SIZE,
        sortBy,
        sortOrder,
      }),
    enabled: Boolean(user?.id),
    placeholderData: keepPreviousData,
  });
  if (!user) return null;
  const reports = data?.data ?? [];

  return (
    <div className="space-y-5">
      <ReportFilters state={state} {...filterProps} />

      {isError ? (
        <ErrorPanel onRetry={refetch} />
      ) : (
        <SkeletonHandoff
          loading={isLoading}
          label="Loading reports"
          skeleton={view === 'grid' ? <CardGridSkeleton count={8} className={GRID} /> : <RowsSkeleton rows={8} />}
        >
          {reports.length === 0 ? (
            state.active ? (
              <EmptyState
                title="No reports match your filters"
                description="Try fewer filters or a different search."
                actionText="Clear Filters"
                onAction={state.reset}
              />
            ) : (
              <EmptyState {...empty} />
            )
          ) : (
            <div className={cn('transition-opacity duration-200', isPlaceholderData && 'opacity-50')} aria-busy={isPlaceholderData}>
              <p className="mb-3 text-xs text-slate-500 tabular-nums" aria-live="polite">
                {plural(data?.total ?? reports.length, 'report')}
              </p>
              {view === 'grid' ? (
                <div className={GRID}>
                  {reports.map((report) => (
                    <ReportCard
                      key={report.id}
                      report={report}
                      detailUrl={reportPath(user.role, report.id)}
                      job={user.role === 'worker'}
                    />
                  ))}
                </div>
              ) : (
                <ReportTable reports={reports} role={user.role} caption="Reports" />
              )}
            </div>
          )}
          <Pagination
            currentPage={filters.page}
            totalPages={data?.totalPages ?? 1}
            totalItems={data?.total}
            pageSize={PAGE_SIZE}
            onPageChange={(page) => {
              state.update({ page });
              scrollToTop();
            }}
          />
        </SkeletonHandoff>
      )}
    </div>
  );
};
