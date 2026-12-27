/**
 * All calls for help beside the one that is chosen. Used at a hospital's desk
 * and in the admin's SOS tab.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, History } from 'lucide-react';
import { EMERGENCY_KEY, LIVE_MS } from '@/hooks/use-emergency';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import { inShort, SOS_STATUS_DETAILS, URGENCY_DETAILS } from '@/lib/emergency';
import { formatRelativeTime } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { SosCall } from '@/types/emergency';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { RowsSkeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { AdminActions, HospitalActions } from './sos-actions';
import { SosDetails } from './sos-details';

const SHOWN = 50;

const CallRow: React.FC<{ call: SosCall; isCurrent: boolean; showHospital: boolean; onSelect: () => void }> = ({
  call, isCurrent, showHospital, onSelect,
}) => {
  const urgency = URGENCY_DETAILS[call.urgency];
  const status = SOS_STATUS_DETAILS[call.status];
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={isCurrent ? 'true' : undefined}
      className={cn(
        'relative block w-full overflow-hidden rounded-2xl border bg-white p-4 pl-5 text-left shadow-sm transition-colors',
        isCurrent ? 'border-teal-500 ring-1 ring-teal-500' : 'border-slate-200 hover:border-teal-300'
      )}
    >
      <span aria-hidden="true" className={cn('absolute inset-y-0 left-0 w-1.5', urgency.strip)} />
      <span className="flex items-start justify-between gap-3">
        <span className="text-sm font-bold text-slate-900">{inShort(call)}</span>
        <span className="shrink-0 text-2xs text-slate-500">{formatRelativeTime(call.createdAt)}</span>
      </span>
      {(call.summary || call.note) && (
        <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-slate-600">{call.summary ?? call.note}</span>
      )}
      <span className="mt-2 block truncate text-xs text-slate-500">
        {call.citizenName}
        {showHospital && `, ${call.hospital?.name ?? 'no hospital'}`}
      </span>
      <span className="mt-2.5 flex flex-wrap gap-1.5">
        <Badge variant={urgency.badge} size="sm">{urgency.label}</Badge>
        <Badge variant={status.badge} size="sm">{status.label}</Badge>
      </span>
    </button>
  );
};

/**
 * Calls for help: the list on one side, the chosen call on the other. A phone
 * shows one of the two at a time.
 */
export const SosBoard: React.FC<{ viewer: 'hospital' | 'admin' }> = ({ viewer }) => {
  const [show, setShow] = useState<'open' | 'closed'>('open');
  const [chosenId, setChosenId] = useState<number | null>(null);
  // What a wide screen shows before anything is chosen. Kept until that call is
  // gone, so a new one at the top does not swap the page under the reader.
  const [firstId, setFirstId] = useState<number | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [EMERGENCY_KEY, 'sos', show],
    queryFn: () => emergencyService.getCalls(show === 'open', 1, SHOWN),
    refetchInterval: show === 'open' ? LIVE_MS : false,
    refetchIntervalInBackground: viewer === 'hospital',
  });
  const calls = data?.data ?? [];
  const chosen = calls.find((c) => c.id === chosenId);
  const current = chosen ?? calls.find((c) => c.id === firstId) ?? calls[0];

  useEffect(() => {
    if (current && current.id !== firstId) setFirstId(current.id);
  }, [current, firstId]);

  const choose = (id: number | null) => {
    setChosenId(id);
    // On a phone the call takes the place of the list: start at its top.
    if (window.matchMedia('(max-width: 1023px)').matches) boardRef.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <div ref={boardRef} className="scroll-mt-20 space-y-4">
      <Tabs
        label="Calls for help"
        size="sm"
        value={show}
        onChange={(next) => {
          setShow(next);
          setChosenId(null);
        }}
        items={[
          { value: 'open', label: 'Open', count: show === 'open' ? data?.total : undefined },
          { value: 'closed', label: 'Closed' },
        ]}
      />

      {error ? (
        // The server's own words: it may be a lost connection or a missing permission.
        <ErrorPanel title="The calls did not load" message={parseApiError(error).message} onRetry={refetch} />
      ) : (
        <SkeletonHandoff loading={isLoading} label="Loading calls" skeleton={<RowsSkeleton rows={3} />}>
          {!current ? (
            <EmptyState
              icon={show === 'open' ? CheckCircle2 : History}
              title={show === 'open' ? 'Nobody is waiting for help' : 'No closed calls yet'}
              description={
                show !== 'open'
                  ? 'Calls that were answered or cancelled are kept here.'
                  : viewer === 'hospital'
                    ? 'Keep this page open. A new call shows up here by itself, with a sound.'
                    : 'New calls show up here by themselves. The system gives each one to a hospital.'
              }
            />
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <ul aria-label="Calls" className={cn('space-y-3', chosen && 'max-lg:hidden')}>
                {calls.map((call) => (
                  <li key={call.id}>
                    <CallRow
                      call={call}
                      isCurrent={call.id === current.id}
                      showHospital={viewer === 'admin'}
                      onSelect={() => choose(call.id)}
                    />
                  </li>
                ))}
                {data && data.total > calls.length && (
                  <li className="text-center text-xs text-slate-500">
                    The first {calls.length} of {data.total}
                  </li>
                )}
              </ul>
              <div className={cn('lg:sticky lg:top-20', !chosen && 'max-lg:hidden')}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-2 mb-2 lg:hidden"
                  onClick={() => choose(null)}
                  leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                >
                  All calls
                </Button>
                <Card className="sm:p-6">
                  <SosDetails
                    // A half-written message must not move to another caller.
                    key={current.id}
                    call={current}
                    viewer={viewer}
                    actions={viewer === 'hospital' ? <HospitalActions call={current} /> : <AdminActions call={current} />}
                  />
                </Card>
              </div>
            </div>
          )}
        </SkeletonHandoff>
      )}
    </div>
  );
};
