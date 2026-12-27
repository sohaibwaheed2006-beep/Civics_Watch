/**
 * What the sign-in, register and password pages share: the photo panel, the
 * error box and a few styles.
 */
import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { STATUS_DETAILS } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { ReportStatus } from '@/types/report';

const STAGES: { status: ReportStatus; text: string; color: string }[] = [
  // The grey used for new reports elsewhere disappears on this dark photo.
  { status: 'submitted', text: 'You send a photo and the location', color: '#f59e0b' },
  { status: 'in_progress', text: 'A field worker makes the repair', color: '#3b82f6' },
  { status: 'resolved', text: 'You are told when it is fixed', color: '#10b981' },
];

export interface AuthPanelProps {
  eyebrow: string;
  title: string;
  text: string;
  tone?: 'teal' | 'amber';
  /** Show what happens to a report. */
  steps?: boolean;
  className?: string;
}

/** Dark photo panel beside the sign-in, register and password forms. */
export const AuthPanel: React.FC<AuthPanelProps> = ({ eyebrow, title, text, tone = 'teal', steps, className }) => {
  return (
    <div className={cn('relative flex-col justify-between overflow-hidden bg-ink-950 p-8 text-white', className)}>
      <img
        src="/images/auth/neighborhood.webp"
        alt=""
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
        className="absolute inset-0 h-full w-full object-cover object-center opacity-40 grayscale"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-950/85 to-forest-950/60" />

      <div className="relative z-10 space-y-2">
        <span
          className={cn(
            'inline-block rounded-full border px-2.5 py-1 text-2xs font-bold uppercase tracking-wider',
            tone === 'teal' ? 'border-teal-400/30 bg-teal-500/20 text-teal-300' : 'border-amber-400/30 bg-amber-500/20 text-amber-300'
          )}
        >
          {eyebrow}
        </span>
        <h2 className="pt-1 text-2xl font-bold leading-tight">{title}</h2>
        <p className="pt-1 text-xs leading-relaxed text-ink-200/90">{text}</p>
      </div>

      {steps ? (
        <ol className="relative z-10 space-y-3 border-t border-white/10 pt-5 text-xs">
          {STAGES.map(({ status, text: line, color }) => (
            <li key={status} className="flex items-center gap-2.5 text-ink-200/90">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
              <span className="font-semibold text-white">{STATUS_DETAILS[status].label}</span>
              <span>{line}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="relative z-10 border-t border-white/10 pt-3 text-2xs text-teal-300/90">Neighborhood Issue Reporter</p>
      )}
    </div>
  );
};

export const FormError: React.FC<React.PropsWithChildren> = ({ children }) => (
  <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
    <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
    <span>{children}</span>
  </div>
);

export const AUTH_CARD =
  'grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:shadow-none';
export const AUTH_LINK = 'font-semibold text-teal-700 transition-colors hover:text-teal-800';
