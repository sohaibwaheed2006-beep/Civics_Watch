/** The CivicWatch sign, with or without the name. */
import React from 'react';
import { Shield } from 'lucide-react';
import { cn } from '@/lib/utils';

export const LogoMark: React.FC<{ className?: string }> = ({ className }) => (
  <span
    aria-hidden="true"
    className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-btn', className)}
  >
    <Shield className="h-[55%] w-[55%]" />
  </span>
);

export interface LogoProps {
  tagline?: string;
  /** `dark` is for the forest green sidebar. */
  tone?: 'auto' | 'dark';
  markOnly?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ tagline = 'Neighborhood Issue Reporter', tone = 'auto', markOnly }) => (
  <span className="flex items-center gap-2.5 overflow-hidden">
    <LogoMark />
    {!markOnly && (
      <span className="block leading-none">
        <span className={cn('block text-base font-bold tracking-tight', tone === 'dark' ? 'text-white' : 'text-slate-900')}>
          CivicWatch
        </span>
        <span
          className={cn(
            'mt-1 block whitespace-nowrap font-semibold',
            tone === 'dark' ? 'text-2xs uppercase tracking-[0.08em] text-teal-300' : 'text-2xs text-teal-700'
          )}
        >
          {tagline}
        </span>
      </span>
    )}
  </span>
);
