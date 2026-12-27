/** How far a report is: its five stages as a line, and its dates. */
import React from 'react';
import { Check, CheckCircle2, Clock, LucideIcon, RotateCcw, UserCheck, Wrench, XCircle } from 'lucide-react';
import { Report, ReportStatus } from '@/types/report';
import { isOpenStatus, STATUS_DETAILS } from '@/lib/constants';
import { formatDateTime } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { DeadlineText } from '@/components/reports/deadline-text';

export interface StatusTimelineProps {
  report: Report;
}

const STEPS: { key: ReportStatus; icon: LucideIcon }[] = [
  { key: 'submitted', icon: Clock },
  { key: 'under_review', icon: Check },
  { key: 'assigned', icon: UserCheck },
  { key: 'in_progress', icon: Wrench },
  { key: 'resolved', icon: CheckCircle2 },
];

// A reopened report is back with the city for another look.
const STEP_OF: Record<ReportStatus, number> = {
  submitted: 0, under_review: 1, assigned: 2, in_progress: 3, resolved: 4, reopened: 1, rejected: -1,
};

/** The stages a report goes through, joined by a line that fills in teal. */
export const StatusTimeline: React.FC<StatusTimelineProps> = ({ report }) => {
  const current = STEP_OF[report.status];
  const reopened = report.status === 'reopened';

  return (
    <div>
      {report.status === 'rejected' ? (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
          <XCircle className="h-6 w-6 shrink-0 text-rose-600" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-rose-900">Report closed without a repair</p>
            <p className="mt-0.5 text-xs leading-relaxed text-rose-800">
              It was a duplicate, could not be verified, or is not something the city is responsible for.
            </p>
          </div>
        </div>
      ) : (
        <ol className="flex flex-col sm:flex-row">
          {STEPS.map(({ key, icon }, i) => {
            const past = i < current;
            const here = i === current;
            const Icon = here && reopened ? RotateCcw : icon;
            return (
              <li
                key={key}
                aria-current={here ? 'step' : undefined}
                className="relative flex flex-1 items-center gap-3 pb-5 last:pb-0 sm:flex-col sm:gap-2 sm:pb-0 sm:text-center"
              >
                {i < STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute left-[17px] top-9 h-[calc(100%-2.25rem)] w-0.5 sm:left-[calc(50%+1.375rem)] sm:top-[17px] sm:h-0.5 sm:w-[calc(100%-2.75rem)]',
                      past ? 'bg-teal-600' : 'bg-slate-200'
                    )}
                  />
                )}
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2',
                    past && 'border-teal-600 bg-teal-600 text-white',
                    here && report.status === 'resolved' && 'border-emerald-600 bg-emerald-600 text-white ring-4 ring-emerald-50',
                    here && report.status !== 'resolved' && 'border-teal-600 bg-white text-teal-600 ring-4 ring-teal-50',
                    !past && !here && 'border-slate-200 bg-white text-slate-300'
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className={cn('block text-xs font-semibold', past || here ? 'text-slate-900' : 'text-slate-500')}>
                    {STATUS_DETAILS[here && reopened ? 'reopened' : key].label}
                  </span>
                  {here && <span className="block text-2xs font-medium text-teal-700">Current Status</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs">
        <Fact label="Created">{formatDateTime(report.createdAt)}</Fact>
        <Fact label="Last Updated">{formatDateTime(report.updatedAt)}</Fact>
        {report.deadline && (
          <Fact label="Target Deadline">
            {formatDateTime(report.deadline)}
            {isOpenStatus(report.status) && <DeadlineText report={report} className="ml-1.5" />}
          </Fact>
        )}
      </dl>
    </div>
  );
};

const Fact: React.FC<React.PropsWithChildren<{ label: string }>> = ({ label, children }) => (
  <div className="flex flex-wrap gap-x-1.5">
    <dt className="text-slate-500">{label}:</dt>
    <dd className="font-medium text-slate-700">{children}</dd>
  </div>
);
