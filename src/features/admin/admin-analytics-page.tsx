/**
 * Charts and numbers for a chosen time: how much came in, how much was fixed,
 * how long it took and how the departments are doing.
 */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  AlertTriangle, BarChart3, Building2, CheckCircle2, ChevronDown, Clock, PieChart as PieIcon, ShieldCheck, TrendingUp,
} from 'lucide-react';
import { analyticsService } from '@/services/analytics-service';
import { CATEGORY_DETAILS, STATUS_DETAILS } from '@/lib/constants';
import { formatHours } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { AnalyticsSummary, StatusCount, TimeSeriesDataPoint } from '@/types/analytics';
import { Meter } from '@/components/motion/reveal';
import { TABLE_HEAD, TH } from '@/components/reports/report-table';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton, SkeletonHandoff, StatCardsSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { Tabs } from '@/components/ui/tabs';

type Range = '7' | '30' | '90' | 'all';

const RANGES: { value: Range; label: string }[] = [
  { value: '7', label: '7 Days' },
  { value: '30', label: '30 Days' },
  { value: '90', label: '90 Days' },
  { value: 'all', label: 'All Time' },
];

const SERIES = [
  { key: 'submitted', label: 'Submitted', color: 'rgb(var(--chart-1))' },
  { key: 'resolved', label: 'Resolved', color: 'rgb(var(--chart-2))' },
] as const;

const percent = (rate: number | null) => (rate === null ? 'No data' : `${Math.round(rate * 100)}%`);

// Days come from the API as UTC calendar dates; keep them that way.
const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const AdminAnalyticsPage: React.FC = () => {
  const [range, setRange] = useState<Range>('30');
  const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ['admin-analytics', range],
    queryFn: () => analyticsService.getAnalyticsSummary(range === 'all' ? undefined : Number(range)),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Admin Portal', href: '/admin/dashboard' }, { label: 'Analytics & Performance' }]}
        title="Municipal Performance & Analytics"
        description="Response times, work finished on time and what people report, counted by the day a report was submitted."
        actions={<Tabs label="Period" size="sm" value={range} onChange={setRange} items={RANGES} />}
      />

      {isError ? (
        <ErrorPanel onRetry={refetch} />
      ) : (
        <SkeletonHandoff
          loading={isLoading}
          label="Loading analytics"
          skeleton={
            <div className="space-y-6">
              <StatCardsSkeleton />
              <Skeleton className="h-80 rounded-2xl" />
              <div className="grid gap-6 lg:grid-cols-2">
                <Skeleton className="h-72 rounded-2xl" />
                <Skeleton className="h-72 rounded-2xl" />
              </div>
            </div>
          }
        >
          {data && (
            <div className={cn('transition-opacity duration-200', isPlaceholderData && 'opacity-50')} aria-busy={isPlaceholderData}>
              {data.totalReports === 0 ? (
                <EmptyState title="No reports in this period" description="Pick a longer period to see more." />
              ) : (
                <Summary data={data} />
              )}
            </div>
          )}
        </SkeletonHandoff>
      )}
    </div>
  );
};

/** Everything below the choice of the time. */
const Summary: React.FC<{ data: AnalyticsSummary }> = ({ data }) => (
  <div className="space-y-6">
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard label="Average Resolution Time" value={formatHours(data.avgResolutionHours)} icon={Clock} tone="teal" />
      <StatCard label="Resolved On Time" value={percent(data.onTimeRate)} icon={ShieldCheck} tone="emerald" />
      <StatCard
        label="Issues Resolved"
        value={`${data.resolvedReports} of ${data.totalReports}`}
        icon={CheckCircle2}
        tone="blue"
      />
      <StatCard label="Past Deadline" value={data.overdueReports} icon={AlertTriangle} tone="rose" href="/admin/reports?attention=overdue" />
    </div>

    <SectionCard
      title="Reports Over Time"
      icon={TrendingUp}
      action={
        <ul className="flex gap-4 text-xs text-slate-600">
          {SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ul>
      }
    >
      <DailyChart points={data.overTime} />
      <details className="group mt-3 text-xs">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1 rounded py-1 font-semibold text-teal-700 [&::-webkit-details-marker]:hidden">
          Show as a table
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-slate-200">
          <table className="w-full text-left tabular-nums">
            <thead className={cn(TABLE_HEAD, 'sticky top-0')}>
              <tr>
                <TH>Day</TH>
                {SERIES.map((s) => <TH key={s.key} className="text-right">{s.label}</TH>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...data.overTime].reverse().map((p) => (
                <tr key={p.date}>
                  <th scope="row" className="px-4 py-2 font-medium text-slate-800">{dayLabel(p.date)}</th>
                  {SERIES.map((s) => <td key={s.key} className="px-4 py-2 text-right">{p[s.key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </SectionCard>

    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <SectionCard title="Reports by Status" icon={PieIcon}>
        <StatusDonut rows={data.byStatus} total={data.totalReports} />
      </SectionCard>
      <SectionCard title="Reports by Category" icon={BarChart3}>
        <Bars
          rows={data.byCategory.map((c) => ({
            label: CATEGORY_DETAILS[c.category]?.shortLabel ?? c.label,
            count: c.count,
            href: `/admin/reports?status=all&category=${c.category}`,
          }))}
        />
      </SectionCard>
    </div>

    <SectionCard title="Department Performance" icon={Building2}>
      <div className="-mx-5 -mb-5 overflow-x-auto rounded-b-2xl">
        <table className="w-full min-w-[42rem] text-left text-xs tabular-nums">
          <caption className="sr-only">Department performance</caption>
          <thead className={TABLE_HEAD}>
            <tr>
              <TH>Department</TH>
              <TH className="text-right">Reports</TH>
              <TH className="text-right">Resolved</TH>
              <TH className="text-right">Past Deadline</TH>
              <TH className="text-right">Average Time</TH>
              <TH>Resolved On Time</TH>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {data.departmentPerformance.map((d) => (
              <tr key={d.departmentId} className="transition-colors hover:bg-slate-50">
                <th scope="row" className="px-4 py-3 font-semibold text-slate-900">{d.departmentName}</th>
                <td className="px-4 py-3 text-right">{d.totalAssigned}</td>
                <td className="px-4 py-3 text-right font-medium text-emerald-700">{d.resolvedCount}</td>
                <td className={cn('px-4 py-3 text-right', d.overdueCount > 0 && 'font-semibold text-rose-700')}>{d.overdueCount}</td>
                <td className="px-4 py-3 text-right">{formatHours(d.avgResolutionHours)}</td>
                <td className="px-4 py-3">
                  {d.onTimeRate === null ? (
                    <span className="text-slate-500">No data</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <Meter value={d.onTimeRate * 100} label={`${d.departmentName}, resolved on time`} className="w-24" />
                      <span className="font-bold text-slate-800">{percent(d.onTimeRate)}</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  </div>
);

const TICK = { fontSize: 12, fill: 'rgb(var(--slate-500))' };

const TipBox: React.FC<React.PropsWithChildren> = ({ children }) => (
  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 shadow-lg">{children}</div>
);

/** Two lines: reports sent and reports finished on each day. */
const DailyChart: React.FC<{ points: TimeSeriesDataPoint[] }> = ({ points }) => (
  <div className="h-64" role="img" aria-label="Line chart of reports submitted and resolved per day. The same numbers are in the table below.">
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={points} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="rgb(var(--slate-200))" />
        <XAxis dataKey="date" tickFormatter={dayLabel} tick={TICK} tickLine={false} axisLine={{ stroke: 'rgb(var(--slate-300))' }} minTickGap={40} />
        <YAxis allowDecimals={false} tick={TICK} tickLine={false} axisLine={false} width={48} />
        <Tooltip content={<DayTooltip />} cursor={{ stroke: 'rgb(var(--slate-400))', strokeWidth: 1 }} />
        {SERIES.map((s) => (
          <Line
            key={s.key}
            dataKey={s.key}
            name={s.label}
            type="linear"
            stroke={s.color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={{ r: 5, stroke: 'rgb(var(--surface))', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  </div>
);

const DayTooltip: React.FC<{ active?: boolean; payload?: { payload: TimeSeriesDataPoint }[] }> = ({ active, payload }) => {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <TipBox>
      <p className="mb-1 text-2xs text-slate-500">{dayLabel(point.date)}</p>
      {SERIES.map((s) => (
        <p key={s.key} className="flex items-center gap-2">
          <span className="h-0.5 w-3.5 rounded-full" style={{ background: s.color }} aria-hidden="true" />
          <strong className="tabular-nums text-slate-900">{point[s.key]}</strong>
          {s.label}
        </p>
      ))}
    </TipBox>
  );
};

/** Donut with its numbers beside it, so no colour has to be looked up. */
const StatusDonut: React.FC<{ rows: StatusCount[]; total: number }> = ({ rows, total }) => (
  <div className="flex flex-col items-center gap-6 sm:flex-row">
    <div className="relative h-44 w-44 shrink-0" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={rows.filter((r) => r.count > 0)}
            dataKey="count"
            nameKey="label"
            innerRadius={56}
            outerRadius={84}
            stroke="rgb(var(--surface))"
            strokeWidth={2}
            startAngle={90}
            endAngle={-270}
            isAnimationActive={false}
          >
            {rows.filter((r) => r.count > 0).map((r) => <Cell key={r.status} fill={STATUS_DETAILS[r.status].hex} />)}
          </Pie>
          <Tooltip content={<StatusTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tabular-nums text-slate-900">{total}</span>
        <span className="text-2xs text-slate-500">reports</span>
      </span>
    </div>
    <ul className="w-full min-w-0 flex-1">
      {rows.map((r) => (
        <li key={r.status}>
          <Link
            to={`/admin/reports?status=${r.status}`}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATUS_DETAILS[r.status].hex }} aria-hidden="true" />
            <span className="flex-1">{STATUS_DETAILS[r.status].label}</span>
            <span className="font-semibold tabular-nums text-slate-900">{r.count}</span>
            <span className="w-9 text-right tabular-nums text-slate-500">{total ? Math.round((r.count / total) * 100) : 0}%</span>
          </Link>
        </li>
      ))}
    </ul>
  </div>
);

const StatusTooltip: React.FC<{ active?: boolean; payload?: { payload: StatusCount }[] }> = ({ active, payload }) => {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <TipBox>
      <strong className="text-slate-900">{row.count}</strong> {STATUS_DETAILS[row.status].label}
    </TipBox>
  );
};

/** Ranked bars. Each row opens the matching list of reports. */
const Bars: React.FC<{ rows: { label: string; count: number; href: string }[] }> = ({ rows }) => {
  const most = Math.max(1, ...rows.map((r) => r.count));
  return (
    <ul className="space-y-0.5">
      {rows.map((row) => (
        <li key={row.label}>
          <Link
            to={row.href}
            className="group grid grid-cols-[7rem_minmax(0,1fr)_2rem] items-center gap-3 rounded-lg px-2 py-2 text-xs transition-colors hover:bg-slate-50"
          >
            <span className="truncate font-medium text-slate-700 group-hover:text-slate-900">{row.label}</span>
            <span className="h-4" aria-hidden="true">
              {row.count > 0 && (
                <span className="block h-full min-w-1 rounded-r bg-teal-600" style={{ width: `${(row.count / most) * 100}%` }} />
              )}
            </span>
            <span className="text-right font-semibold tabular-nums text-slate-900">{row.count}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
};
