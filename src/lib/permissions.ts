/**
 * Who may do what, to decide which buttons are shown. This is not the
 * protection: the server decides again with every request
 * (app/services/reports).
 */
import { User } from '@/types/auth';
import { Report, ReportStatus } from '@/types/report';

/** Take a report back. */
export function canWithdrawReport(user: User | null, report: Report): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'citizen') {
    // The API refuses once review has started, so do not offer it after that.
    return user.id === report.citizenId && report.status === 'submitted';
  }
  return false;
}

/** Citizens can back other people's reports, never their own. */
export function canUpvoteReport(user: User | null, report: Report): boolean {
  return Boolean(user && user.role === 'citizen' && user.id !== report.citizenId);
}

/** The person who reported a problem can say it was not really fixed. */
export function canReopenReport(user: User | null, report: Report): boolean {
  return Boolean(
    user && user.role === 'citizen' && user.id === report.citizenId && report.status === 'resolved'
  );
}

/** Start and finish the work. */
export function canUpdateWorkStatus(user: User | null, report: Report): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'worker') {
    return user.id === report.assignedWorkerId;
  }
  return false;
}

/**
 * Which status can follow which. The same table as in the server
 * (app/services/reports/report_workflow_service.py), which refuses the rest.
 */
const NEXT_STATUSES: Record<ReportStatus, ReportStatus[]> = {
  submitted: ['under_review', 'rejected'],
  under_review: ['assigned', 'in_progress', 'rejected'],
  assigned: ['in_progress', 'under_review'],
  in_progress: ['resolved', 'assigned'],
  resolved: ['reopened'],
  rejected: ['under_review'],
  reopened: ['under_review', 'assigned', 'in_progress'],
};

/** A worker only moves on: start the work, then finish it. */
const NEXT_FOR_WORKER: Partial<Record<ReportStatus, ReportStatus[]>> = {
  assigned: ['in_progress'],
  reopened: ['in_progress'],
  in_progress: ['resolved'],
};

/** Which status this person can choose next. */
export function getPermittedStatusTransitions(user: User | null, currentStatus: ReportStatus): ReportStatus[] {
  if (user?.role === 'admin') return NEXT_STATUSES[currentStatus] ?? [];
  if (user?.role === 'worker') return NEXT_FOR_WORKER[currentStatus] ?? [];
  return [];
}
