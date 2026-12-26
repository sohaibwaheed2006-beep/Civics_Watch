import { ReportCategory, ReportPriority, ReportStatus } from '@/types/report';
import { Role } from '@/types/auth';
import {
  CATEGORY_DETAILS,
  PRIORITY_DETAILS,
  ROLE_DETAILS,
  STATUS_DETAILS,
} from './constants';

export function formatDate(dateString?: string | null): string {
  if (!dateString) return '—';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
  } catch {
    return dateString;
  }
}

export function formatDateTime(dateString?: string | null): string {
  if (!dateString) return '—';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return dateString;
  }
}

export function formatRelativeTime(dateString?: string | null): string {
  if (!dateString) return '—';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
    return formatDate(dateString);
  } catch {
    return dateString;
  }
}

export function formatCategory(category?: ReportCategory | string): string {
  if (!category) return 'Unknown';
  const found = CATEGORY_DETAILS[category as ReportCategory];
  return found ? found.label : category.replace(/_/g, ' ');
}

/** The compact name used in tables, filters and cards. */
export function formatCategoryShort(category?: ReportCategory | string): string {
  const found = CATEGORY_DETAILS[category as ReportCategory];
  return found ? found.shortLabel : formatCategory(category);
}

export function formatStatus(status?: ReportStatus | string): string {
  if (!status) return 'Unknown';
  const found = STATUS_DETAILS[status as ReportStatus];
  return found ? found.label : status.replace(/_/g, ' ');
}

export function formatPriority(priority?: ReportPriority | string): string {
  if (!priority) return 'Unknown';
  const found = PRIORITY_DETAILS[priority as ReportPriority];
  return found ? found.label : priority;
}

export function formatRole(role?: Role | string): string {
  if (!role) return 'Unknown';
  const found = ROLE_DETAILS[role as Role];
  return found ? found.label : role;
}

export function formatCoordinates(lat?: number, lng?: number): string {
  if (lat === undefined || lng === undefined || lat === null || lng === null) {
    return 'No GPS data';
  }
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/** "Samuel Jenkins" becomes "SJ"; a single name keeps its first letter. */
export function initials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

/** "3 reports", "1 report". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** 30 hours reads as "30 hours", 100 hours as "4.2 days". */
export function formatHours(hours: number | null): string {
  if (hours === null) return 'No data';
  if (hours < 1) return 'Under an hour';
  if (hours < 48) return plural(Math.round(hours), 'hour');
  return `${(hours / 24).toFixed(1).replace(/\.0$/, '')} days`;
}

export type DeadlineState = 'late' | 'soon' | 'ok';

/** How a deadline reads next to a job: "2 days late", "due in 5 hours". */
export function describeDeadline(
  deadline?: string | null,
  now: number = Date.now()
): { text: string; state: DeadlineState } | null {
  if (!deadline) return null;
  const due = new Date(deadline).getTime();
  if (Number.isNaN(due)) return null;
  const hours = Math.round(Math.abs(due - now) / 3_600_000);
  const span =
    hours < 1 ? 'less than an hour'
    : hours < 48 ? plural(hours, 'hour')
    : plural(Math.round(hours / 24), 'day');
  if (due < now) return { text: `${span} late`, state: 'late' };
  return { text: `due in ${span}`, state: hours <= 24 ? 'soon' : 'ok' };
}