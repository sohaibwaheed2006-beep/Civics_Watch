import React, { useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Mail, Pencil, Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import { EMERGENCY_KEY, useRefreshEmergency } from '@/hooks/use-emergency';
import { useToast } from '@/hooks/use-toast';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import { clockTime, isActiveAlert, kindDetails } from '@/lib/emergency';
import { formatDateTime } from '@/lib/formatters';
import { AdminAlert } from '@/types/emergency';
import { Pagination } from '@/components/data-display/pagination';
import { AlertFacts } from '@/components/emergency/alerts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { HoldButton } from '@/components/ui/hold-button';
import { RowsSkeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { EditAlertDialog } from './alert-dialogs';

const PAGE_SIZE = 5;

function useAlertChange(change: (id: number) => Promise<unknown>, done: string) {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  return useMutation({
    mutationFn: change,
    onSuccess: () => toast.success(done),
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: refresh,
  });
}

/** Alerts the rules held back. The one thing here that waits for a person. */
export const WaitingAlerts: React.FC<{ alerts: AdminAlert[]; accounts: number; locked: boolean }> = ({ alerts, accounts, locked }) => {
  const [editing, setEditing] = useState<AdminAlert | null>(null);
  const send = useAlertChange(emergencyService.sendAlert, 'Everybody is being warned now.');
  const drop = useAlertChange(emergencyService.endAlert, 'The alert was dropped. Nobody was warned.');
  if (alerts.length === 0) return null;
  return (
    <section aria-label="Alerts that need your decision" className="space-y-4">
      {alerts.map((alert) => (
        <article key={alert.id} className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-900 shadow-sm">
          <h2 className="flex items-start gap-2.5 text-base font-bold leading-snug">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
            Not sent yet: {alert.title}
          </h2>
          <p className="mt-2 text-sm font-semibold">{alert.heldBecause}</p>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed">“{alert.message}”</p>
          <p className="mt-2 text-xs"><AlertFacts alert={alert} /></p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <HoldButton
              onConfirm={() => send.mutate(alert.id)}
              isLoading={send.isPending}
              disabled={locked}
              icon={<Send className="h-4 w-4" aria-hidden="true" />}
            >
              {accounts > 0 ? `Hold to send it to all accounts` : 'Hold to send it'}
            </HoldButton>
            <Button variant="outline" disabled={locked} onClick={() => drop.mutate(alert.id)} isLoading={drop.isPending}>Do not send it</Button>
            <Button variant="outline" disabled={locked} onClick={() => setEditing(alert)} leftIcon={<Pencil className="h-4 w-4" aria-hidden="true" />}>
              Correct it
            </Button>
          </div>
        </article>
      ))}
      <EditAlertDialog alert={editing} onClose={() => setEditing(null)} />
    </section>
  );
};

const EmailProgress: React.FC<{ alert: AdminAlert; locked: boolean }> = ({ alert, locked }) => {
  const resume = useAlertChange(emergencyService.resumeEmails, 'The remaining emails go out now.');
  if (alert.emailStatus === 'off') {
    return <p className="text-xs text-slate-500">No emails. They are not set up on this server.</p>;
  }
  const handled = alert.emailSent + alert.emailFailed;
  const share = alert.emailTotal > 0 ? Math.min(100, (handled / alert.emailTotal) * 100) : 100;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-slate-700">
          <Mail className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
          {alert.emailSent} of {alert.emailTotal} emails sent
          {alert.emailFailed > 0 && `, ${alert.emailFailed} not possible`}
        </span>
        <span className="text-slate-500">
          {alert.emailStatus === 'done' && 'Finished'}
          {alert.emailStatus === 'sending' &&
            (alert.emailNextAt && new Date(alert.emailNextAt).getTime() > Date.now()
              ? `Goes on at ${clockTime(alert.emailNextAt)}`
              : 'Sending…')}
          {alert.emailStatus === 'stopped' && 'Stopped'}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Emails sent"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share)}
        className="h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <span className="block h-full rounded-full bg-teal-600 transition-[width] duration-500" style={{ width: `${share}%` }} />
      </div>
      {alert.emailProblem && <p className="text-xs text-amber-800">{alert.emailProblem}</p>}
      {isActiveAlert(alert) && (alert.emailStatus === 'stopped' || alert.emailProblem) && alert.emailStatus !== 'done' && (
        <Button size="sm" variant="outline" disabled={locked} onClick={() => resume.mutate(alert.id)} isLoading={resume.isPending}>
          Send the rest now
        </Button>
      )}
    </div>
  );
};

/** What was sent, how far the emails are, and a way to correct or end it, unless `locked`. */
export const AlertsTab: React.FC<{ locked: boolean }> = ({ locked }) => {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminAlert | null>(null);
  const end = useAlertChange(emergencyService.endAlert, 'The alert has ended. Everybody gets a notice.');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [EMERGENCY_KEY, 'admin-alerts', page],
    queryFn: () => emergencyService.getAdminAlerts(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.data.some((a) => a.emailStatus === 'sending') ? 4000 : 30000),
  });

  if (isError) return <ErrorPanel onRetry={refetch} />;
  return (
    <SkeletonHandoff loading={isLoading} label="Loading alerts" skeleton={<RowsSkeleton rows={3} />}>
      {!data?.data.length ? (
        <EmptyState
          icon={ShieldCheck}
          title="No alert so far"
          description="When an official source reports a disaster, the alert goes out by itself and shows up here."
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-4">
            {data.data.map((alert) => {
              const active = isActiveAlert(alert);
              const { icon: Icon } = kindDetails(alert.kind);
              return (
                <li key={alert.id} className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="flex min-w-0 items-start gap-2.5 text-base font-semibold leading-snug text-slate-900">
                      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />
                      {alert.title}
                    </h3>
                    <span className="flex flex-wrap gap-1.5">
                      {alert.source === 'practice' && <Badge size="sm">Practice</Badge>}
                      <Badge size="sm" variant="outline">{alert.writtenByAi ? 'Written by AI' : 'Standard text'}</Badge>
                      <Badge size="sm" variant={active ? 'danger' : 'default'}>{active ? 'Active' : 'Over'}</Badge>
                    </span>
                  </div>
                  <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600">{alert.message}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    Sent {formatDateTime(alert.announcedAt)}. <AlertFacts alert={alert} />
                  </p>
                  <div className="mt-4"><EmailProgress alert={alert} locked={locked} /></div>
                  {active && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={locked}
                        onClick={() => setEditing(alert)}
                        leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Correct it
                      </Button>
                      <HoldButton size="sm" disabled={locked} onConfirm={() => end.mutate(alert.id)} isLoading={end.isPending}>
                        Hold to end the alert
                      </HoldButton>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Pagination
            currentPage={page}
            totalPages={data.totalPages}
            totalItems={data.total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
      <EditAlertDialog alert={editing} onClose={() => setEditing(null)} />
    </SkeletonHandoff>
  );
};
