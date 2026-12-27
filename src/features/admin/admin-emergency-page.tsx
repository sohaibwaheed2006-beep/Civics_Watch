/**
 * The admin's emergency section. The system warns by itself; here an
 * administrator sees what it did, decides about alerts it held back, and can
 * step in.
 */
import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Hospital, Mail, Megaphone, Power, Radio, Siren } from 'lucide-react';
import { EMERGENCY_KEY, useEmergencyNow, useRefreshEmergency } from '@/hooks/use-emergency';
import { useToast } from '@/hooks/use-toast';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import { kindDetails, KINDS, SOURCE_NAMES } from '@/lib/emergency';
import { formatRelativeTime } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { EmergencyStatus } from '@/types/emergency';
import { DeviceAlerts } from '@/components/device-alerts';
import { SafetyAdvice } from '@/components/emergency/alerts';
import { SosBoard } from '@/components/emergency/sos-board';
import { Button } from '@/components/ui/button';
import { ErrorPanel } from '@/components/ui/error-panel';
import { ConfirmationDialog } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton, SkeletonHandoff, StatCardsSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { Switch } from '@/components/ui/switch';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { AdminLocked } from './admin-locked';
import { StartAlertDialog } from './emergency/alert-dialogs';
import { AlertsTab, WaitingAlerts } from './emergency/alerts-tab';
import { HospitalsTab } from './emergency/hospitals-tab';

const TABS = ['alerts', 'sos', 'hospitals'] as const;
type Tab = (typeof TABS)[number];

const STATS_GRID = 'grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4';

/** What the system does by itself, whether its sources answer, and the switch. */
const AutomaticSystem: React.FC<{ status: EmergencyStatus }> = ({ status }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const refresh = useRefreshEmergency();
  const [pausing, setPausing] = useState(false);
  const change = useMutation({
    mutationFn: emergencyService.setAutoAlerts,
    onSuccess: (next) => {
      queryClient.setQueryData([EMERGENCY_KEY, 'status'], next);
      toast.success(next.autoAlerts ? 'Alerts go out by themselves again.' : 'New alerts now wait for you.');
      setPausing(false);
    },
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: refresh,
  });

  return (
    <SectionCard
      title="Automatic system"
      icon={Power}
      action={
        <Switch
          label={status.autoAlerts ? 'Alerts go out by themselves' : 'Alerts wait for you'}
          showLabel
          checked={status.autoAlerts}
          disabled={change.isPending || status.needsOwnPassword}
          onChange={(on) => (on ? change.mutate(true) : setPausing(true))}
        />
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-600 marker:font-semibold marker:text-teal-600">
          <li>It reads the official sources day and night. Only they can start an alert, the AI never does.</li>
          <li>The AI writes the message from the facts. Every account gets it by email, in the app and as a pop-up, with the precautions and the emergency numbers.</li>
          <li>Hospitals are told to get ready. Each SOS is rated and given to the nearest one that is not too busy.</li>
          <li>
            Nobody answers in {status.answerMinutes} minutes? The next hospital gets it. If none is left, the caller is told
            to phone 1122 and you get a notice.
          </li>
        </ol>
        <div>
          <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Radio className="h-4 w-4 text-teal-600" aria-hidden="true" />
            Official sources
          </h4>
          {status.isWatching ? (
            <ul className="mt-2 divide-y divide-slate-100">
              {status.sources.map((source) => {
                const [dot, text] =
                  source.isWorking === null
                    ? ['bg-slate-300', 'Not asked yet']
                    : source.isWorking
                      ? ['bg-emerald-500', `Answered ${formatRelativeTime(source.answeredAt).toLowerCase()}`]
                      : [
                          'bg-rose-500',
                          `No answer${source.answeredAt ? `, last one ${formatRelativeTime(source.answeredAt).toLowerCase()}` : ''}`,
                        ];
                return (
                  <li key={source.source} className="flex items-center gap-3 py-2.5 text-sm">
                    <span aria-hidden="true" className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dot)} />
                    <span className="min-w-0 flex-1 font-medium text-slate-800">{SOURCE_NAMES[source.source]}</span>
                    <span className="shrink-0 text-xs text-slate-500">{text}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              This server does not watch the sources (EMERGENCY_WATCH_ENABLED is off). Alerts and passing on calls only work
              by hand.
            </p>
          )}
          {!status.emailsReady && (
            <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Emails are not set up on this server. Alerts only show in the app.
            </p>
          )}
        </div>
      </div>
      <ConfirmationDialog
        isOpen={pausing}
        onClose={() => setPausing(false)}
        onConfirm={() => change.mutate(false)}
        title="Stop automatic alerts?"
        description="A disaster alert would then wait for you, also at night. SOS calls keep working by themselves."
        confirmText="Hold to stop them"
        variant="danger"
        isLoading={change.isPending}
      />
    </SectionCard>
  );
};

/**
 * Tries the whole thing out. Only offered on a test database, where nobody
 * real gets anything.
 */
const PracticeCard: React.FC = () => {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  const practice = useMutation({
    mutationFn: emergencyService.practice,
    onSuccess: () => toast.success('It runs exactly like a real one. Watch the emails below.', 'Practice alert started'),
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: refresh,
  });
  return (
    <SectionCard
      title="Practice"
      icon={Megaphone}
      description="This is a test database, so you can see the whole thing happen. No real person gets anything. Pretend there is one of these:"
    >
      <div role="group" aria-label="Practice" className="flex flex-wrap gap-2">
        {KINDS.map((kind) => {
          const { label, icon: Icon } = kindDetails(kind);
          return (
            <Button
              key={kind}
              variant="outline"
              onClick={() => practice.mutate(kind)}
              isLoading={practice.isPending && practice.variables === kind}
              disabled={practice.isPending}
              leftIcon={<Icon className="h-4 w-4 text-rose-600" aria-hidden="true" />}
            >
              {label}
            </Button>
          );
        })}
      </div>
    </SectionCard>
  );
};

export const AdminEmergencyPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [warning, setWarning] = useState(false);
  const { data: now } = useEmergencyNow();
  const { data: status, isLoading, isError, refetch } = useQuery({
    queryKey: [EMERGENCY_KEY, 'status'],
    queryFn: emergencyService.getStatus,
    refetchInterval: 30000,
  });
  // The open tab is part of the address, so a link can lead straight to it.
  const asked = params.get('tab') as Tab;
  const tab: Tab = TABS.includes(asked) ? asked : 'alerts';
  const locked = Boolean(status?.needsOwnPassword);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Admin Portal', href: '/admin/dashboard' }, { label: 'Emergency Control' }]}
        title="Emergency Control"
        description="The system runs by itself. Step in only when something is wrong."
        actions={
          <Button variant="outline" disabled={locked} onClick={() => setWarning(true)} leftIcon={<Megaphone className="h-4 w-4 text-rose-600" aria-hidden="true" />}>
            Warn everybody by hand
          </Button>
        }
      />

      {isError && !status ? (
        <ErrorPanel onRetry={refetch} />
      ) : (
        <SkeletonHandoff
          loading={isLoading}
          label="Loading the emergency system"
          skeleton={
            <div className="space-y-6">
              <StatCardsSkeleton className={STATS_GRID} />
              <Skeleton className="h-64 rounded-2xl" />
            </div>
          }
        >
          {status && (
            <div className="space-y-6">
              {locked && (
                <AdminLocked
                  demo="Look at everything, and handle the SOS calls of demo accounts. Alerts to everybody, hospitals and the switch below need a real administrator."
                  examplePassword="Until you change it, SOS calls, alerts by hand and hospital accounts are locked. Automatic alerts go out anyway."
                />
              )}
              <WaitingAlerts alerts={status.waiting} accounts={status.emailAccounts} locked={locked} />
              <div className={STATS_GRID}>
                <StatCard label="Active alerts" value={now?.alerts.length ?? '–'} icon={Megaphone} tone={now?.alerts.length ? 'rose' : 'slate'} href="?tab=alerts" />
                <StatCard label="SOS without an answer" value={now?.openCalls ?? '–'} icon={Siren} tone={now?.openCalls ? 'rose' : 'slate'} href="?tab=sos" />
                <StatCard label="Hospitals that answer" value={status.connectedHospitals} icon={Hospital} tone="teal" href="?tab=hospitals" />
                <StatCard label="Accounts that get emails" value={status.emailAccounts} icon={Mail} tone="blue" />
              </div>
              <AutomaticSystem status={status} />
              <DeviceAlerts onlyWhileOff />
              {status.practiceAllowed && <PracticeCard />}
            </div>
          )}
        </SkeletonHandoff>
      )}

      <div className="space-y-4">
        <Tabs
          kind="tabs"
          label="Emergency"
          value={tab}
          onChange={(next) => setParams({ tab: next }, { replace: true, preventScrollReset: true })}
          items={[
            { value: 'alerts', label: 'Alerts' },
            { value: 'sos', label: 'SOS calls', count: now?.openCalls || undefined },
            { value: 'hospitals', label: 'Hospitals' },
          ]}
        />
        <TabPanel group="Emergency" value={tab}>
          {tab === 'alerts' ? (
            <AlertsTab locked={locked} />
          ) : tab === 'sos' ? (
            <SosBoard viewer="admin" />
          ) : (
            <HospitalsTab locked={locked} />
          )}
        </TabPanel>
      </div>

      <SafetyAdvice />

      <StartAlertDialog isOpen={warning} onClose={() => setWarning(false)} accounts={status?.emailAccounts ?? 0} />
    </div>
  );
};
