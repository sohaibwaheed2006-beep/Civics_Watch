/**
 * One number with its name and icon, as on the dashboards. With a link it
 * opens the matching list.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StatTone = 'slate' | 'amber' | 'teal' | 'blue' | 'emerald' | 'rose' | 'indigo';

const TONES: Record<StatTone, { label: string; value: string; icon: string }> = {
  slate: { label: 'text-slate-500', value: 'text-slate-900', icon: 'bg-slate-100 text-slate-600' },
  amber: { label: 'text-amber-700', value: 'text-amber-900', icon: 'bg-amber-50 text-amber-600' },
  teal: { label: 'text-teal-700', value: 'text-teal-900', icon: 'bg-teal-50 text-teal-600' },
  blue: { label: 'text-blue-700', value: 'text-blue-900', icon: 'bg-blue-50 text-blue-600' },
  emerald: { label: 'text-emerald-700', value: 'text-emerald-900', icon: 'bg-emerald-50 text-emerald-600' },
  rose: { label: 'text-rose-700', value: 'text-rose-900', icon: 'bg-rose-50 text-rose-600' },
  indigo: { label: 'text-indigo-700', value: 'text-indigo-900', icon: 'bg-indigo-50 text-indigo-600' },
};

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  tone?: StatTone;
  /** Opens the list this number counts. */
  href?: string;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({ label, value, icon: Icon, tone = 'slate', href, className }) => {
  const colours = TONES[tone];
  const box = cn(
    'flex h-full items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:ring-1 dark:ring-inset dark:ring-edge sm:p-5',
    className
  );
  const body = (
    <>
      <span className="min-w-0">
        <span className={cn('block text-xs font-medium', colours.label)}>{label}</span>
        <span
          className={cn(
            'mt-1 block font-bold tabular-nums tracking-tight sm:text-2xl',
            // Words such as "26 hours" would wrap in a card half a phone wide.
            String(value).length > 5 ? 'text-lg' : 'text-2xl',
            colours.value
          )}
        >
          {value}
        </span>
      </span>
      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10', colours.icon)}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
    </>
  );
  return href ? (
    <Link
      to={href}
      className={cn(box, 'transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md motion-reduce:hover:translate-y-0')}
    >
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
};
