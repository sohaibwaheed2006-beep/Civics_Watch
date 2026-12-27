import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar, Camera, CheckCircle2, Clock, History, MapPin, Navigation, UserCheck } from 'lucide-react';
import { Report, ReportAttachment, ReportStatus, StatusHistoryItem } from '@/types/report';
import { reportService } from '@/services/report-service';
import { getDepartmentCoverImage } from '@/lib/category-images';
import { STATUS_DETAILS } from '@/lib/constants';
import { formatCategory, formatCoordinates, formatDateTime } from '@/lib/formatters';
import { directionsUrl } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { PhotoGallery } from '@/components/data-display/photo-gallery';
import { PriorityBadge } from '@/components/data-display/priority-badge';
import { StatusBadge } from '@/components/data-display/status-badge';
import { StatusTimeline } from '@/components/data-display/status-timeline';
import { ReportLocationMap } from '@/components/maps/report-location-map';
import { Avatar } from '@/components/ui/avatar';
import { BreadcrumbItem, Breadcrumbs } from '@/components/ui/breadcrumbs';
import { buttonClasses } from '@/components/ui/button';
import { ErrorPanel } from '@/components/ui/error-panel';
import { SectionCard } from '@/components/ui/section-card';
import { Skeleton } from '@/components/ui/skeleton';
import { DeadlineText } from './deadline-text';

/** Status changes for one report. Shared by the three detail pages. */
export function useReportHistory(id?: string) {
  return useQuery({
    queryKey: ['report-history', String(id)],
    queryFn: () => reportService.getHistory(id as string),
    enabled: Boolean(id),
  });
}

/** What the crew wrote when they last finished the job. */
export function findResolutionNote(history: StatusHistoryItem[] = []): string | undefined {
  const finished = history.filter((event) => event.toStatus === 'resolved');
  return finished[finished.length - 1]?.note;
}

/** Photos added once work had begun show the repair, not the problem. */
function splitPhotos(photos: ReportAttachment[], history: StatusHistoryItem[] = []) {
  const started = history.find((event) => event.toStatus === 'in_progress')?.timestamp;
  if (!started) return { before: photos, after: [] as ReportAttachment[] };
  const from = new Date(started).getTime();
  return {
    before: photos.filter((p) => new Date(p.uploadedAt).getTime() < from),
    after: photos.filter((p) => new Date(p.uploadedAt).getTime() >= from),
  };
}

export const DetailLayout: React.FC<{
  breadcrumbs: BreadcrumbItem[];
  header: React.ReactNode;
  main: React.ReactNode;
  aside: React.ReactNode;
}> = ({ breadcrumbs, header, main, aside }) => (
  <div className="mx-auto max-w-6xl space-y-6 pb-6">
    <Breadcrumbs items={breadcrumbs} />
    {header}
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <div className="min-w-0 space-y-6 lg:col-span-2">{main}</div>
      <div className="min-w-0 space-y-6">{aside}</div>
    </div>
  </div>
);

/** The card at the top: number, category, status, buttons, title and text. */
export const ReportHeaderCard: React.FC<
  React.PropsWithChildren<{ report: Report; idLabel?: string; actions?: React.ReactNode; footer?: React.ReactNode }>
> = ({ report, idLabel = 'Report', actions, footer, children }) => (
  <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:ring-1 dark:ring-inset dark:ring-edge sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono font-bold text-slate-600">
          <span className="sr-only">{idLabel} </span>#{report.id}
        </span>
        <span className="rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 font-semibold text-teal-800">
          {formatCategory(report.category)}
        </span>
        <StatusBadge status={report.status} />
        <PriorityBadge priority={report.priority} />
        <DeadlineText report={report} />
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
    <div>
      <h1 className="break-words text-xl font-bold leading-snug text-slate-900 sm:text-2xl">{report.title}</h1>
      <p className="mt-3 max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
        {report.description}
      </p>
    </div>
    {children}
    {footer && (
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
        {footer}
      </div>
    )}
  </section>
);

export const SubmittedAt: React.FC<{ report: Report }> = ({ report }) => (
  <span className="flex items-center gap-1.5">
    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
    Submitted: {formatDateTime(report.createdAt)}
  </span>
);

/** Green box with what the crew did, inside the header card. */
export const ResolutionBox: React.FC<React.PropsWithChildren<{ title: string; note?: string }>> = ({
  title, note, children,
}) => (
  <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
    <p className="flex items-center gap-2 text-sm font-bold">
      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
      {title}
    </p>
    {note && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{note}</p>}
    {children}
  </div>
);

export const ProgressCard: React.FC<{ report: Report }> = ({ report }) => (
  <SectionCard title="Resolution Progress" icon={Clock}>
    <StatusTimeline report={report} />
  </SectionCard>
);

/** The photos that belong to the report. */
export const PhotosCard: React.FC<{ report: Report; history?: StatusHistoryItem[] }> = ({ report, history }) => {
  const { before, after } = splitPhotos(report.photos, history);
  return (
    <SectionCard title="Photo Evidence" icon={Camera}>
      {after.length > 0 && <p className="mb-2 text-xs font-semibold text-slate-600">Before the repair</p>}
      <PhotoGallery photos={before} />
      {after.length > 0 && (
        <>
          <p className="mb-2 mt-5 text-xs font-semibold text-slate-600">Added during the repair</p>
          <PhotoGallery photos={after} />
        </>
      )}
    </SectionCard>
  );
};

/** Address, small map and directions. */
export const LocationCard: React.FC<{ report: Report; directions?: boolean }> = ({ report, directions }) => (
  <SectionCard title="Location" icon={MapPin}>
    <ReportLocationMap latitude={report.latitude} longitude={report.longitude} status={report.status} />
    <dl className="mt-4 space-y-3 text-xs">
      <div>
        <dt className="text-slate-500">Address</dt>
        <dd className="mt-0.5 break-words font-semibold text-slate-800">{report.address || 'Not given'}</dd>
      </div>
      <div>
        <dt className="text-slate-500">GPS Coordinates</dt>
        <dd className="mt-0.5 font-mono text-slate-700">{formatCoordinates(report.latitude, report.longitude)}</dd>
      </div>
    </dl>
    {directions ? (
      <a
        href={directionsUrl(report.latitude, report.longitude)}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClasses('primary', 'md', 'mt-4 w-full')}
      >
        <Navigation className="h-4 w-4" aria-hidden="true" />
        Start Navigation
      </a>
    ) : (
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${report.latitude},${report.longitude}`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex items-center gap-1 rounded py-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
      >
        Open in Google Maps
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    )}
  </SectionCard>
);

/** Which department and which worker have it, and the deadline. */
export const ResponsibleCard: React.FC<{ report: Report; title?: string }> = ({ report, title = 'Municipal Response' }) => (
  <SectionCard title={title} icon={UserCheck}>
    <dl className="space-y-4 text-xs">
      <div className="flex items-center gap-3">
        <img
          src={getDepartmentCoverImage(report.departmentName)}
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="h-10 w-12 shrink-0 rounded-lg border border-slate-200 object-cover"
        />
        <div className="min-w-0">
          <dt className="text-slate-500">Department</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold text-slate-900">
            {report.departmentName || 'Not assigned yet'}
          </dd>
        </div>
      </div>
      <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
        <Avatar name={report.assignedWorkerName} role="worker" />
        <div className="min-w-0">
          <dt className="text-slate-500">Field Worker</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold text-slate-900">
            {report.assignedWorkerName || 'Not assigned yet'}
          </dd>
        </div>
      </div>
    </dl>
  </SectionCard>
);

const HEADLINE: Record<ReportStatus, string> = {
  submitted: 'Report submitted',
  under_review: 'Review started',
  assigned: 'Given to a field worker',
  in_progress: 'Work started on site',
  resolved: 'Marked as resolved',
  rejected: 'Closed without a repair',
  reopened: 'Reopened',
};

/** Everything that has happened to a report, newest first. */
export const ActivityCard: React.FC<{ report: Report; history?: StatusHistoryItem[]; isLoading?: boolean }> = ({
  report, history, isLoading,
}) => {
  const events: StatusHistoryItem[] = [...(history ?? [])];
  if (!events.some((e) => e.toStatus === 'submitted')) {
    events.unshift({
      id: 'created', toStatus: 'submitted', changedById: report.citizenId, timestamp: report.createdAt,
    });
  }
  events.reverse();

  return (
    <SectionCard title="Activity Log" icon={History}>
      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      ) : (
        <ol>
          {events.map((event, i) => (
            <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
              {i < events.length - 1 && (
                <span aria-hidden="true" className="absolute left-[4.5px] top-4 h-full w-px bg-slate-200" />
              )}
              <span
                aria-hidden="true"
                className={cn('relative mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', STATUS_DETAILS[event.toStatus]?.dotClass)}
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{HEADLINE[event.toStatus] ?? event.toStatus}</p>
                <p className="text-2xs text-slate-500">{formatDateTime(event.timestamp)}</p>
                {event.note && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-600">{event.note}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
};

export const DetailSkeleton: React.FC = () => (
  <div className="mx-auto max-w-6xl space-y-6">
    <Skeleton className="h-4 w-56" />
    <Skeleton className="h-48 rounded-2xl" />
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  </div>
);

export const DetailError: React.FC<{
  error: unknown;
  backHref: string;
  backLabel: string;
  /** What to say when this person is not allowed to open the report. */
  forbiddenMessage?: string;
  onRetry: () => void;
}> = ({ error, backHref, backLabel, forbiddenMessage, onRetry }) => {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  const forbidden = status === 403;
  const missing = status === 404 || status === 422;
  return (
    <div className="mx-auto max-w-xl py-10">
      <ErrorPanel
        title={forbidden ? 'You cannot open this report' : missing ? 'Report Not Found' : 'This report did not load'}
        message={
          forbidden ? forbiddenMessage ?? 'Your account does not have access to it.'
          : missing ? 'It may have been withdrawn, or the link is wrong.'
          : undefined
        }
        onRetry={forbidden || missing ? undefined : onRetry}
      />
      <div className="mt-5 text-center">
        <Link to={backHref} className={buttonClasses('outline')}>
          {backLabel}
        </Link>
      </div>
    </div>
  );
};
