/**
 * Everything about disaster alerts that the emergency pages of all roles
 * show: the running alerts, the emergency numbers, the precautions and the
 * alerts of the past.
 */
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ExternalLink, History, PhoneCall, ShieldCheck } from 'lucide-react';
import { EMERGENCY_KEY } from '@/hooks/use-emergency';
import { emergencyService } from '@/services/emergency-service';
import {
  clockTime, EMERGENCY_NUMBERS, HELP_TITLE, isActiveAlert, kindDetails, KINDS, SOURCE_NAMES, telHref,
} from '@/lib/emergency';
import { formatDateTime } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { EmergencyAlert, EmergencyKind } from '@/types/emergency';
import { Badge } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/section-card';

const Precautions: React.FC<{ kind: EmergencyKind; className?: string }> = ({ kind, className }) => (
  <ol className={cn('list-decimal space-y-1.5 pl-5 text-sm leading-relaxed marker:font-bold', className)}>
    {kindDetails(kind).precautions.map((line) => (
      <li key={line} className="pl-1">{line}</li>
    ))}
  </ol>
);

/** Where an alert comes from and how long it lasts. */
export const AlertFacts: React.FC<{ alert: EmergencyAlert }> = ({ alert }) => (
  <>
    Source:{' '}
    {alert.sourceUrl ? (
      <a
        href={alert.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded font-semibold underline underline-offset-2"
      >
        {SOURCE_NAMES[alert.source]}
        <ExternalLink className="h-3 w-3" aria-hidden="true" />
      </a>
    ) : (
      SOURCE_NAMES[alert.source]
    )}
    . Since {clockTime(alert.startedAt)}, until {clockTime(alert.expiresAt)}.
  </>
);

const PracticeBadge: React.FC<{ alert: EmergencyAlert }> = ({ alert }) =>
  alert.source === 'practice' ? <Badge size="sm">Practice, not real</Badge> : null;

const NumberChips: React.FC = () => (
  <>
    <h3 className="mt-4 text-sm font-bold">{HELP_TITLE}</h3>
    <ul className="mt-2 flex flex-wrap gap-2">
      {EMERGENCY_NUMBERS.map(({ number, name }) => (
        <li key={number}>
          <a
            href={telHref(number)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-rose-300 bg-white px-3 text-sm text-rose-900 transition-colors hover:border-rose-600"
          >
            <PhoneCall className="h-4 w-4 text-rose-600" aria-hidden="true" />
            <span className="font-bold tabular-nums">{number}</span>
            {name.replace(` ${number}`, '')}
          </a>
        </li>
      ))}
    </ul>
  </>
);

const AlertText: React.FC<{ alert: EmergencyAlert; withNumbers?: boolean }> = ({ alert, withNumbers }) => (
  <>
    <p className="max-w-3xl text-sm leading-relaxed">{alert.message}</p>
    <h3 className="mt-4 text-sm font-bold">What to do now</h3>
    <Precautions kind={alert.kind} className="mt-1.5 max-w-3xl" />
    {withNumbers && <NumberChips />}
    <p className="mt-4 text-xs text-rose-800">
      <AlertFacts alert={alert} />
    </p>
  </>
);

/** A running alert as one line that opens. For a page where other work comes first. */
const AlertLine: React.FC<{ alert: EmergencyAlert }> = ({ alert }) => {
  const { icon: Icon } = kindDetails(alert.kind);
  return (
    <details className="group rounded-2xl border border-rose-200 bg-rose-50 text-rose-900">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-3 [&::-webkit-details-marker]:hidden">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold leading-snug">
          {alert.title}
          <PracticeBadge alert={alert} />
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="px-4 pb-4 pt-1 sm:pl-14">
        <AlertText alert={alert} withNumbers />
      </div>
    </details>
  );
};

/** A running alert in full. The pages that show it have <EmergencyNumbers> right above. */
const AlertCard: React.FC<{ alert: EmergencyAlert }> = ({ alert }) => {
  const { icon: Icon } = kindDetails(alert.kind);
  return (
    <article className="overflow-hidden rounded-2xl border border-rose-200 bg-rose-50 shadow-sm">
      <div className="flex items-start gap-4 p-5 sm:p-6">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
          <Icon className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 text-rose-900">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold leading-snug">
            {alert.title}
            <PracticeBadge alert={alert} />
          </h2>
          <div className="mt-1.5">
            <AlertText alert={alert} />
          </div>
        </div>
      </div>
    </article>
  );
};

/** The running alerts, or one quiet line when there is none. */
export const ActiveAlerts: React.FC<{ alerts?: EmergencyAlert[]; compact?: boolean }> = ({ alerts, compact }) => {
  if (!alerts) return null;
  if (alerts.length === 0) {
    return (
      <p className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
        <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
        There is no disaster alert right now.
      </p>
    );
  }
  return (
    <div className={compact ? 'space-y-2' : 'space-y-4'}>
      {alerts.map((alert) => (compact ? <AlertLine key={alert.id} alert={alert} /> : <AlertCard key={alert.id} alert={alert} />))}
    </div>
  );
};

/** Emergency numbers, one tap to call. */
export const EmergencyNumbers: React.FC = () => (
  <section aria-labelledby="emergency-numbers">
    <h2 id="emergency-numbers" className="mb-2 text-sm font-bold text-slate-900">{HELP_TITLE}</h2>
    <ul className="grid gap-2 sm:grid-cols-3">
      {EMERGENCY_NUMBERS.map(({ number, name, text }, i) => (
        <li key={number}>
          <a
            href={telHref(number)}
            className={cn(
              'flex h-full items-center gap-3 rounded-xl border p-3 transition-colors',
              i === 0
                ? 'border-rose-600 bg-rose-600 text-white hover:bg-rose-700'
                : 'border-slate-200 bg-white text-slate-900 hover:border-teal-400 hover:bg-slate-50'
            )}
          >
            <PhoneCall className={cn('h-5 w-5 shrink-0', i > 0 && 'text-teal-600')} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-base font-bold tabular-nums leading-tight">Call {number}</span>
              <span className={cn('block text-xs', i === 0 ? 'text-white/90' : 'text-slate-500')}>
                {name}. {text}
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  </section>
);

/** The precautions for every disaster, to read before anything happens. */
export const SafetyAdvice: React.FC = () => {
  const [open, setOpen] = useState<EmergencyKind>('flood');
  const { label, guideUrl } = kindDetails(open);
  return (
    <SectionCard title="What to do in a disaster" icon={ShieldCheck} description="Read it before you need it.">
      <div role="group" aria-label="Disaster" className="flex flex-wrap gap-2">
        {KINDS.map((kind) => {
          const { label: name, icon: Icon } = kindDetails(kind);
          const isOpen = kind === open;
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={isOpen}
              onClick={() => setOpen(kind)}
              className={cn(
                'inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors',
                isOpen
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
              )}
            >
              <Icon className={cn('h-4 w-4', !isOpen && 'text-teal-600')} aria-hidden="true" />
              {name}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className="mt-5">
        <h4 className="text-sm font-semibold text-slate-900">{label}</h4>
        <Precautions kind={open} className="mt-2 max-w-3xl text-slate-600" />
        <p className="mt-3 text-xs text-slate-500">
          From the public guide of{' '}
          <a
            href={guideUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded font-semibold underline underline-offset-2"
          >
            Ready.gov
          </a>
          .
        </p>
      </div>
    </SectionCard>
  );
};

/** The last alerts, so people see that the system works and what it said. */
export const AlertHistory: React.FC = () => {
  const { data } = useQuery({
    queryKey: [EMERGENCY_KEY, 'alerts'],
    queryFn: () => emergencyService.getAlerts(1, 5),
  });
  if (!data?.data.length) return null;
  return (
    <SectionCard title="Alerts so far" icon={History}>
      <ul className="-my-3 divide-y divide-slate-100">
        {data.data.map((alert) => {
          const { icon: Icon } = kindDetails(alert.kind);
          return (
            <li key={alert.id} className="flex items-start gap-3 py-3 text-sm">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-800">{alert.title}</p>
                <p className="mt-0.5 text-xs text-slate-500">{formatDateTime(alert.announcedAt ?? alert.startedAt)}</p>
              </div>
              <Badge size="sm" variant={isActiveAlert(alert) ? 'danger' : 'default'}>
                {isActiveAlert(alert) ? 'Active' : 'Over'}
              </Badge>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
};
