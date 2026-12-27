/**
 * Reports as a table. Also holds the frame and the heading cells that every
 * other table of the site uses.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Navigation } from 'lucide-react';
import { Report } from '@/types/report';
import { Role } from '@/types/auth';
import { formatCategoryShort, formatCoordinates, formatDate, formatRelativeTime } from '@/lib/formatters';
import { directionsUrl, reportPath } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { StatusBadge } from '@/components/data-display/status-badge';
import { PriorityBadge } from '@/components/data-display/priority-badge';
import { DeadlineText } from './deadline-text';
import { ReportImage } from './report-image';

export interface ReportTableProps {
  reports: Report[];
  /** Whose table it is: staff also see who has the job and when it is due. */
  role: Role;
  /** Describes the table to screen readers. */
  caption: string;
  /** Show when the work is due instead of when it was reported. */
  due?: boolean;
}

const ACTION: Record<Role, string> = { citizen: 'Details', worker: 'Open', admin: 'Manage' };

export const TH: React.FC<React.PropsWithChildren<{ className?: string }>> = ({ className = '', children }) => (
  <th scope="col" className={`whitespace-nowrap px-4 py-3 font-semibold ${className}`}>{children}</th>
);

/** White rounded box and header row shared by every table. */
export const TableCard: React.FC<React.PropsWithChildren<{ className?: string }>> = ({ className = '', children }) => (
  <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className="overflow-x-auto">{children}</div>
  </div>
);
export const TABLE_HEAD =
  'border-b border-slate-200 bg-slate-50 text-2xs uppercase tracking-wider text-slate-500';

export const ReportTable: React.FC<ReportTableProps> = ({ reports, role, caption, due = role === 'worker' }) => {
  const staff = role !== 'citizen';
  const place = (r: Report) => r.address || formatCoordinates(r.latitude, r.longitude);
  // The admin table has one more column, so on a laptop the category moves
  // under the title and leaves room to read it.
  const wide = role === 'admin' ? 'hidden 2xl:table-cell' : '';
  return (
    <>
      <TableCard className="hidden md:block">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className={TABLE_HEAD}>
            <tr>
              <TH>Title &amp; Location</TH>
              <TH className={wide}>Category</TH>
              <TH>Status</TH>
              <TH>Priority</TH>
              {role === 'admin' && <TH className="hidden lg:table-cell">Department &amp; Worker</TH>}
              <TH>{due ? 'Deadline' : 'Reported'}</TH>
              <TH className="text-right">Action</TH>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {reports.map((report) => (
              <tr key={report.id} className="group transition-colors hover:bg-slate-50">
                <td className="w-full max-w-0 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <ReportImage report={report} tag={false} className="h-10 w-12 shrink-0 rounded-lg border border-slate-200" />
                    <div className="min-w-0">
                      <Link
                        to={reportPath(role, report.id)}
                        className="line-clamp-2 rounded font-semibold leading-snug text-slate-900 hover:text-teal-700"
                      >
                        {report.title}
                      </Link>
                      <p className="mt-0.5 truncate text-2xs text-slate-500">
                        {role === 'admin' && (
                          <>
                            #{report.id}
                            <span className="2xl:hidden"> · {formatCategoryShort(report.category)}</span> ·{' '}
                          </>
                        )}
                        {place(report)}
                      </p>
                    </div>
                  </div>
                </td>
                <td className={cn('whitespace-nowrap px-4 py-3 font-medium text-slate-800', wide)}>
                  {formatCategoryShort(report.category)}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <StatusBadge status={report.status} size="sm" />
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <PriorityBadge priority={report.priority} size="sm" />
                </td>
                {role === 'admin' && (
                  <td className="hidden whitespace-nowrap px-4 py-3 lg:table-cell">
                    <p className="font-medium text-slate-800">{report.departmentName || 'No department'}</p>
                    <p className="mt-0.5 text-2xs text-slate-500">{report.assignedWorkerName || 'Unassigned'}</p>
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                  {due ? (
                    <>
                      <p>{report.deadline ? formatDate(report.deadline) : 'Not set'}</p>
                      <p className="mt-0.5 text-2xs"><DeadlineText report={report} /></p>
                    </>
                  ) : (
                    <>
                      <p>{formatDate(report.createdAt)}</p>
                      <p className="mt-0.5 text-2xs text-slate-500">
                        {staff && report.deadline ? <DeadlineText report={report} /> : formatRelativeTime(report.createdAt)}
                      </p>
                    </>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <span className="inline-flex items-center gap-1">
                    {role === 'worker' && (
                      <a
                        href={directionsUrl(report.latitude, report.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Directions to ${report.title}`}
                        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Navigation className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                        Map
                      </a>
                    )}
                    <Link
                      to={reportPath(role, report.id)}
                      aria-label={`${ACTION[role]}: ${report.title}`}
                      className="-mr-2 inline-flex h-9 items-center gap-1 rounded-lg px-2 font-semibold text-teal-700 hover:bg-teal-50"
                    >
                      {ACTION[role]}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableCard>

      {/* A phone has no room for seven columns: the same facts as a list. */}
      <ul
        aria-label={caption}
        className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:hidden"
      >
        {reports.map((report) => (
          <li key={report.id} className="group relative flex gap-3 p-4">
            <ReportImage report={report} tag={false} className="h-14 w-14 shrink-0 rounded-lg border border-slate-200" />
            <div className="min-w-0 flex-1 text-xs">
              <Link
                to={reportPath(role, report.id)}
                className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 after:absolute after:inset-0 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-teal-500"
              >
                {report.title}
              </Link>
              <p className="mt-0.5 truncate text-slate-500">{place(report)}</p>
              {role === 'admin' && (
                <p className="mt-0.5 truncate text-slate-600">{report.assignedWorkerName || 'Unassigned'}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={report.status} size="sm" />
                <PriorityBadge priority={report.priority} size="sm" />
                <span className="ml-auto text-2xs text-slate-500">
                  {staff && report.deadline ? <DeadlineText report={report} /> : formatRelativeTime(report.createdAt)}
                </span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
};
