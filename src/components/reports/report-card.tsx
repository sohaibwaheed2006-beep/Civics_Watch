/** One report as a card with its photo. Used in lists and on the dashboards. */
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Camera, MapPin, Navigation, ThumbsUp } from 'lucide-react';
import { Report } from '@/types/report';
import { formatCategoryShort, formatCoordinates, formatDate, plural } from '@/lib/formatters';
import { directionsUrl } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { StatusBadge } from '@/components/data-display/status-badge';
import { PriorityBadge } from '@/components/data-display/priority-badge';
import { buttonClasses } from '@/components/ui/button';
import { DeadlineText } from './deadline-text';
import { ReportImage } from './report-image';

export interface ReportCardProps {
  report: Report;
  detailUrl: string;
  /** For the worker who has the job: adds the deadline and directions. */
  job?: boolean;
}

export const ReportCard: React.FC<ReportCardProps> = ({ report, detailUrl, job = false }) => (
  <article
    className={cn(
      'group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:hover:translate-y-0 dark:ring-1 dark:ring-inset dark:ring-edge',
      job ? 'hover:border-amber-400' : 'hover:border-teal-300'
    )}
  >
    <div className="relative border-b border-slate-100">
      <ReportImage report={report} className="aspect-[16/9] w-full" />
      <StatusBadge status={report.status} className="absolute left-3 top-3 shadow-sm" />
      <PriorityBadge priority={report.priority} className="absolute right-3 top-3 shadow-sm" />
      {(report.photoCount ?? 0) > 1 && (
        <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-ink-900/75 px-2 py-0.5 text-2xs font-medium text-white">
          <Camera className="h-3 w-3" aria-hidden="true" />
          {plural(report.photoCount ?? 0, 'photo')}
        </span>
      )}
    </div>

    <div className="flex flex-1 flex-col p-4 sm:p-5">
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span className="truncate rounded-md border border-teal-100 bg-teal-50 px-2 py-0.5 font-semibold text-teal-700">
          {formatCategoryShort(report.category)}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-2xs text-slate-500">
          {job && report.deadline ? (
            <DeadlineText report={report} />
          ) : (
            <>
              <Calendar className="h-3 w-3" aria-hidden="true" />
              {formatDate(report.createdAt)}
            </>
          )}
        </span>
      </div>

      <h3
        className={cn(
          'line-clamp-2 text-sm font-semibold leading-snug text-slate-900 transition-colors',
          job ? 'group-hover:text-amber-700' : 'group-hover:text-teal-700'
        )}
      >
        {/* The link covers the whole card; its text is just the title. */}
        <Link
          to={detailUrl}
          className="after:absolute after:inset-0 after:rounded-2xl focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-teal-500"
        >
          {report.title}
        </Link>
      </h3>
      {report.description && (
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">{report.description}</p>
      )}

      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span className="flex min-w-0 items-center gap-1">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{report.address || formatCoordinates(report.latitude, report.longitude)}</span>
          </span>
          {!job && (
            <span className="flex shrink-0 items-center gap-3">
              {report.upvotesCount > 0 && (
                <span className="flex items-center gap-1 tabular-nums" title="People who also reported this">
                  <ThumbsUp className="h-3 w-3 text-teal-600" aria-hidden="true" />
                  {report.upvotesCount}
                </span>
              )}
              <span aria-hidden="true" className="flex items-center gap-1 font-medium text-teal-700">
                Details
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </span>
          )}
        </div>
        {job && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <a
              href={directionsUrl(report.latitude, report.longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses('ghost', 'sm', 'relative z-10 -ml-3')}
            >
              <Navigation className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
              Directions
            </a>
            <span aria-hidden="true" className={buttonClasses('primary', 'sm', 'group-hover:bg-teal-700')}>
              Open Order
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        )}
      </div>
    </div>
  </article>
);
