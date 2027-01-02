/**
 * What the sign-in, register and password pages share: the photo panel, the
 * error box and a few styles.
 */
import React from 'react';
import { BellRing, Camera, LucideIcon, ShieldAlert, Siren, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Camera, title: 'Report it', text: 'Take a photo and pin it on the map.' },
  { icon: Wrench, title: 'The city repairs it', text: 'Staff check it and send a worker.' },
  { icon: BellRing, title: 'You hear back', text: 'Get a notice when it is fixed.' },
];

export interface AuthPanelProps {
  eyebrow: string;
  title: string;
  text: string;
  tone?: 'teal' | 'amber';
  /** Show how a report becomes a repair. */
  steps?: boolean;
  className?: string;
}

/** Dark photo panel beside the sign-in, register and password forms. */
export const AuthPanel: React.FC<AuthPanelProps> = ({ eyebrow, title, text, tone = 'teal', steps, className }) => {
  return (
    <div className={cn('relative flex-col justify-between gap-8 overflow-hidden bg-forest-950 p-8 text-white', className)}>
      <img
        src="/images/auth/neighborhood.webp"
        alt=""
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
        className="absolute inset-0 h-full w-full object-cover object-center opacity-60 grayscale"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-950/80 to-forest-950/70" />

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
        <p className="pt-1 text-sm leading-relaxed text-ink-200/90">{text}</p>
      </div>

      {steps ? (
        <>
          <ol className="relative z-10">
            {STEPS.map(({ icon: Icon, title: step, text: line }, index) => (
              <li key={step} className="relative flex gap-4 pb-7 last:pb-0">
                {/* The line down to the next step. */}
                {index < STEPS.length - 1 && (
                  <span className="absolute bottom-1 left-5 top-11 w-px bg-teal-300/30" aria-hidden="true" />
                )}
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-teal-400/30 bg-teal-500/20 text-teal-300">
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold leading-5 text-white">{step}</h3>
                  <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-ink-200/90">{line}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="relative z-10 flex items-start gap-2.5 border-t border-white/10 pt-4 text-xs leading-relaxed text-ink-200/90">
            <Siren className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            Flood and earthquake alerts, and an SOS button when you need help.
          </p>
        </>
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
