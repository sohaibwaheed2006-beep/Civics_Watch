import React from 'react';
import { Report } from '@/types/report';
import { isOpenStatus } from '@/lib/constants';
import { describeDeadline } from '@/lib/formatters';
import { cn } from '@/lib/utils';

/** "2 days late" or "due in 5 hours", for reports that are still open. */
export const DeadlineText: React.FC<{ report: Report; className?: string }> = ({ report, className }) => {
  const deadline = isOpenStatus(report.status) ? describeDeadline(report.deadline) : null;
  if (!deadline) return null;
  return (
    <span
      className={cn(
        'whitespace-nowrap font-medium first-letter:uppercase',
        deadline.state === 'late' ? 'text-rose-700' : deadline.state === 'soon' ? 'text-amber-700' : 'text-slate-500',
        className
      )}
    >
      {deadline.text}
    </span>
  );
};
