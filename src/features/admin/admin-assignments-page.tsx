/** Who is working on what. */
import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Users } from 'lucide-react';
import { departmentService } from '@/services/department-service';
import { reportService } from '@/services/report-service';
import { userService } from '@/services/user-service';
import { isOpenStatus, matchesStatus } from '@/lib/constants';
import { plural } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { Report, StatusFilter } from '@/types/report';
import { Pagination } from '@/components/data-display/pagination';
import { ReportTable } from '@/components/reports/report-table';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { PageHeader } from '@/components/ui/page-header';
import { RowsSkeleton, SkeletonHandoff, StatCardsSkeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';

type Stage = 'open' | 'to_start' | 'in_progress' | 'resolved';

const STAGES: { value: Stage; label: string }[] = [
  { value: 'open', label: 'All Open' },
  { value: 'to_start', label: 'To Start' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Completed' },
];
const PAGE_SIZE = 12;
const WORKER_GRID = 'grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5';

/** Still open and past its deadline. */
const isLate = (r: Report) =>
  isOpenStatus(r.status) && Boolean(r.deadline) && new Date(r.deadline as string).getTime() < Date.now();

/** Who has what: pick a worker card to see only their work orders. */
export const AdminAssignmentsPage: React.FC = () => {
  const [stage, setStage] = useState<Stage>('open');
  const [workerId, setWorkerId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const orders = useQuery({
    queryKey: ['admin-assignments'],
    queryFn: async () => {
      // One request for each stage, because the server sends at most 100 at a
      // time.
      const lists = await Promise.all(
        (['to_start', 'in_progress', 'resolved'] as StatusFilter[]).map((status) =>
          reportService.getReports({ status, limit: 100, sortBy: 'urgency' })
        )
      );
      return lists.flatMap((list) => list.data).filter((r) => r.assignedWorkerId);
    },
  });
  const people = useQuery({
    queryKey: ['workers', 'all'],
    queryFn: () => userService.getUsers({ role: 'worker', limit: 100 }),
  });
  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getDepartments(),
  });

  const all = useMemo(() => orders.data ?? [], [orders.data]);
  const workers = useMemo(
    () =>
      (people.data?.data ?? [])
        // Hospital staff are workers too, but they do not repair anything.
        .filter((w) => !w.hospitalId)
        .map((w) => {
          const open = all.filter((r) => String(r.assignedWorkerId) === String(w.id) && isOpenStatus(r.status));
          return {
            id: String(w.id),
            name: w.fullName,
            department: departments?.find((d) => String(d.id) === String(w.departmentId))?.name ?? 'No department',
            open: open.length,
            late: open.filter(isLate).length,
          };
        })
        .sort((a, b) => b.open - a.open || a.name.localeCompare(b.name)),
    [people.data, departments, all]
  );

  const forWorker = workerId ? all.filter((r) => String(r.assignedWorkerId) === workerId) : all;
  const inStage = (s: Stage) => forWorker.filter((r) => matchesStatus(r.status, s));
  const due = (r: Report) => (r.deadline ? new Date(r.deadline).getTime() : Infinity);
  const shown = stage === 'resolved' ? inStage(stage) : inStage(stage).sort((a, b) => due(a) - due(b));
  const selected = workers.find((w) => w.id === workerId);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Admin Portal', href: '/admin/dashboard' }, { label: 'Crew Dispatch & Assignments' }]}
        title="Field Technician Work Orders"
        description="Who is working on what, with the nearest deadline first. Pick a worker to see only their orders."
      />

      {orders.isError || people.isError ? (
        <ErrorPanel
          onRetry={() => {
            void orders.refetch();
            void people.refetch();
          }}
        />
      ) : (
        <SkeletonHandoff
          loading={orders.isLoading || people.isLoading}
          label="Loading work orders"
          skeleton={
            <div className="space-y-6">
              <StatCardsSkeleton count={5} className={WORKER_GRID} />
              <RowsSkeleton rows={6} />
            </div>
          }
        >
          <div className="space-y-6">
            <ul aria-label="Workers" className={WORKER_GRID}>
              {workers.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    aria-pressed={w.id === workerId}
                    onClick={() => {
                      setWorkerId(w.id === workerId ? null : w.id);
                      setPage(1);
                    }}
                    className={cn(
                      'flex h-full w-full flex-col justify-between gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm transition-all duration-200 hover:shadow-md',
                      w.id === workerId ? 'border-teal-500 ring-1 ring-teal-500' : 'border-slate-200/90 hover:border-teal-300'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={w.name} role="worker" size="sm" className="hidden sm:inline-flex" />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-slate-900">{w.name}</span>
                        <span className="block truncate text-2xs text-slate-500">{w.department}</span>
                      </span>
                    </span>
                    <span className="flex w-full items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                      <span className="font-bold text-teal-700">{plural(w.open, 'open order')}</span>
                      {w.late > 0 && <span className="font-semibold text-rose-700">{w.late} late</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <section aria-label="Work orders" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                  <Users className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  {selected ? selected.name : 'All Workers'}
                </h2>
                <Tabs
                  label="Stage"
                  size="sm"
                  value={stage}
                  onChange={(next) => {
                    setStage(next);
                    setPage(1);
                  }}
                  className="overflow-x-auto"
                  items={STAGES.map((s) => ({ ...s, count: inStage(s.value).length }))}
                />
              </div>
              {shown.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No work orders here"
                  description={
                    selected
                      ? `${selected.name} has nothing at this stage.`
                      : 'Assign a report to a worker and it will show up here.'
                  }
                />
              ) : (
                <ReportTable
                  reports={shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)}
                  role="admin"
                  due={stage !== 'resolved'}
                  caption="Work orders"
                />
              )}
              <Pagination
                currentPage={current}
                totalPages={pages}
                totalItems={shown.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </section>
          </div>
        </SkeletonHandoff>
      )}
    </div>
  );
};
