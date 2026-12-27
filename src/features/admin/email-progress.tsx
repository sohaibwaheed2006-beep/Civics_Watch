import React from 'react';
import { Mail } from 'lucide-react';
import { clockTime } from '@/lib/emergency';
import { EmailProgress } from '@/types/emergency';
import { Button } from '@/components/ui/button';

export interface EmailProgressBarProps {
  progress: EmailProgress;
  /** Leave out when no more emails should go. */
  onResume?: () => void;
  isResuming: boolean;
  locked: boolean;
}

/** How far the emails of an alert or an announcement are, and a way to go on. */
export const EmailProgressBar: React.FC<EmailProgressBarProps> = ({
  progress: { emailStatus, emailTotal, emailSent, emailFailed, emailNextAt, emailProblem },
  onResume, isResuming, locked,
}) => {
  const share = emailTotal > 0 ? Math.min(100, ((emailSent + emailFailed) / emailTotal) * 100) : 100;
  const isWaiting = emailNextAt !== null && new Date(emailNextAt).getTime() > Date.now();
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5 font-medium text-slate-700">
          <Mail className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
          {emailSent} of {emailTotal} emails sent
          {emailFailed > 0 && `, ${emailFailed} not possible`}
        </span>
        <span className="text-slate-500">
          {emailStatus === 'done' && 'Finished'}
          {emailStatus === 'sending' && (isWaiting ? `Goes on at ${clockTime(emailNextAt)}` : 'Sending…')}
          {emailStatus === 'stopped' && 'Stopped'}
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
      {emailProblem && <p className="text-xs text-amber-800">{emailProblem}</p>}
      {onResume && emailStatus !== 'done' && (emailStatus === 'stopped' || emailProblem) && (
        <Button size="sm" variant="outline" disabled={locked} onClick={onResume} isLoading={isResuming}>
          Send the rest now
        </Button>
      )}
    </div>
  );
};
