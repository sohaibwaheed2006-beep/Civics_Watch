import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ExternalLink, History, PhoneCall, ShieldCheck } from 'lucide-react';
import { EMERGENCY_KEY } from '@/hooks/use-emergency';
import { emergencyService } from '@/services/emergency-service';
import {
  clockTime, EMERGENCY_NUMBERS, isActiveAlert, KIND_DETAILS, SOURCE_NAMES, telHref,
} from '@/lib/emergency';
import { formatDateTime } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { EmergencyAlert, EmergencyKind } from '@/types/emergency';
import { Badge } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/section-card';

export const AdviceList: React.FC<{ kind: EmergencyKind; className?: string }> = ({ kind, className }) => (
  <Lines lines={KIND_DETAILS[kind].advice} className={className} />
);

const Lines: React.FC<{ lines: string[]; className?: string }> = ({ lines, className }) => (
  <ul className={cn('list-disc space-y-1 pl-4 text-sm leading-relaxed', className)}>
    {lines.map((line) => (
      <li key={line}>{line}</li>
    ))}
  </ul>
);

/** What to do, without the lines the message already says. */
function moreAdvice({ kind, message }: EmergencyAlert): string[] {
  const { advice } = KIND_DETAILS[kind];
  const more = advice.filter((line) => !message.toLowerCase().includes(line.toLowerCase()));
  return more.length > 0 ? more : advice;
}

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

const AlertText: React.FC<{ alert: EmergencyAlert }> = ({ alert }) => (
  <>
    <p className="max-w-3xl text-sm leading-relaxed">{alert.message}</p>
    <h3 className="mt-4 text-sm font-bold">What to do</h3>
    <Lines lines={moreAdvice(alert)} className="mt-1 max-w-3xl" />
    <p className="mt-4 text-xs text-rose-800">
      <AlertFacts alert={alert} />
    </p>
  </>
);

/** A running alert as one line that opens. For a page where other work comes first. */
const AlertLine: React.FC<{ alert: EmergencyAlert }> = ({ alert }) => {
  const { icon: Icon } = KIND_DETAILS[alert.kind];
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
        <AlertText alert={alert} />
      </div>
    </details>
  );
};

/** A running alert in full: what happened, where, and what to do. */
const AlertCard: React.FC<{ alert: EmergencyAlert }> = ({ alert }) => {
  const { icon: Icon } = KIND_DETAILS[alert.kind];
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
        There is no flood or earthquake alert right now.
      </p>
    );
  }
  return (
    <div className={compact ? 'space-y-2' : 'space-y-4'}>
      {alerts.map((alert) => (compact ? <AlertLine key={alert.id} alert={alert} /> : <AlertCard key={alert.id} alert={alert} />))}
    </div>
  );
};

/** Free emergency numbers, one tap to call. */
export const EmergencyNumbers: React.FC<{ className?: string }> = ({ className }) => (
  <ul aria-label="Emergency numbers" className={cn('grid gap-2 sm:grid-cols-3', className)}>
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
              {text ? `${name}. ${text}` : name}
            </span>
          </span>
        </a>
      </li>
    ))}
  </ul>
);

/** Advice for both kinds, to read before anything happens. */
export const SafetyAdvice: React.FC = () => (
  <SectionCard title="What to do" icon={ShieldCheck} description="Good to know before it happens.">
    <div className="grid gap-5 sm:grid-cols-2 sm:gap-8">
      {(Object.keys(KIND_DETAILS) as EmergencyKind[]).map((kind) => {
        const { label, icon: Icon } = KIND_DETAILS[kind];
        return (
          <div key={kind}>
            <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Icon className="h-4 w-4 text-teal-600" aria-hidden="true" />
              {label}
            </h4>
            <AdviceList kind={kind} className="mt-1.5 text-slate-600" />
          </div>
        );
      })}
    </div>
  </SectionCard>
);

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
          const { icon: Icon } = KIND_DETAILS[alert.kind];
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
