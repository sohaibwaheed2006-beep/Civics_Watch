/**
 * Who did the best work this month, and last month's award. On the admin's
 * dashboard.
 */
import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { bonusService } from '@/services/bonus-service';
import { parseApiError } from '@/lib/api-errors';
import { plural } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ErrorPanel } from '@/components/ui/error-panel';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton, SkeletonHandoff } from '@/components/ui/skeleton';

const monthName = (year: number, month: number) =>
  new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

const RANK = ['bg-amber-500 text-white', 'bg-slate-500 text-white dark:text-forest-950', 'bg-amber-800 text-white'];

/** This month's standings beside the last award, and the button that makes one. */
export const WorkerOfTheMonth: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const standings = useQuery({ queryKey: ['bonus-leaderboard'], queryFn: () => bonusService.leaderboard() });
  const awards = useQuery({ queryKey: ['bonus-history'], queryFn: () => bonusService.listRecent(1) });

  const now = new Date();
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastName = monthName(last.getFullYear(), last.getMonth() + 1);
  const winner = awards.data?.[0];
  const awarded = winner?.periodYear === last.getFullYear() && winner?.periodMonth === last.getMonth() + 1;

  const award = useMutation({
    mutationFn: () => bonusService.awardPreviousMonth(),
    onSuccess: (bonus) => {
      queryClient.invalidateQueries({ queryKey: ['bonus-history'] });
      if (bonus) toast.success(`${bonus.workerName ?? 'The winner'} has been told.`, `Awarded for ${lastName}`);
      else toast.info(`Nobody finished a report in ${lastName}.`, 'No award');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <SectionCard
        title="Worker of the Month"
        icon={Trophy}
        description="This month so far. Rating counts 50%, speed 30% and number of repairs 20%."
        className="border-amber-200/80 bg-amber-50/30 lg:col-span-2"
      >
        {standings.isError ? (
          <ErrorPanel onRetry={standings.refetch} className="px-4 py-6" />
        ) : (
          <SkeletonHandoff
            loading={standings.isLoading}
            label="Loading standings"
            skeleton={<div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>}
          >
            {!standings.data?.length ? (
              <p className="text-xs text-slate-600">
                Nobody has finished a report yet this month. The list fills in as workers complete their jobs.
              </p>
            ) : (
              <ol className="-my-2 divide-y divide-slate-100">
                {standings.data.slice(0, 5).map((row, i) => (
                  <li key={row.workerId} className="flex items-center gap-3 py-2.5">
                    <span
                      className={cn(
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-2xs font-bold',
                        RANK[i] ?? 'bg-slate-200 text-slate-700'
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">{row.workerName}</span>
                      <span className="block text-2xs text-slate-500">
                        {plural(row.resolvedCount, 'repair')}, {Math.round(row.onTimeRate * 100)}% on time
                        {row.averageRating > 0 && `, rated ${row.averageRating.toFixed(1)} of 5`}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-sm font-bold tabular-nums text-teal-700">{Math.round(row.totalScore * 100)}</span>
                      <span className="block text-2xs text-slate-500">points</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </SkeletonHandoff>
        )}
      </SectionCard>

      <SectionCard title="Latest Award" icon={Trophy}>
        {awards.isError ? (
          <ErrorPanel onRetry={awards.refetch} className="px-4 py-6" />
        ) : (
          <SkeletonHandoff loading={awards.isLoading} label="Loading the latest award" skeleton={<Skeleton className="h-28" />}>
            <div className="space-y-4 text-xs">
              {winner ? (
                <>
                  <div className="flex items-center gap-3">
                    <Avatar name={winner.workerName} role="worker" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{winner.workerName ?? `Worker #${winner.workerId}`}</p>
                      <p className="text-slate-500">{monthName(winner.periodYear, winner.periodMonth)}</p>
                    </div>
                  </div>
                  <dl className="grid grid-cols-3 gap-2">
                    <Fact label="Repairs">{winner.resolvedCount}</Fact>
                    <Fact label="On time">{Math.round(winner.onTimeRate * 100)}%</Fact>
                    <Fact label="Rating">{winner.averageRating > 0 ? winner.averageRating.toFixed(1) : 'None'}</Fact>
                  </dl>
                </>
              ) : (
                <p className="text-slate-600">No award has been made yet.</p>
              )}
              {!awarded && (
                <Button variant="outline" size="sm" className="w-full" onClick={() => award.mutate()} isLoading={award.isPending}>
                  Award {lastName}
                </Button>
              )}
            </div>
          </SkeletonHandoff>
        )}
      </SectionCard>
    </div>
  );
};

const Fact: React.FC<React.PropsWithChildren<{ label: string }>> = ({ label, children }) => (
  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
    <dt className="text-2xs text-slate-500">{label}</dt>
    <dd className="mt-0.5 font-semibold tabular-nums text-slate-800">{children}</dd>
  </div>
);
