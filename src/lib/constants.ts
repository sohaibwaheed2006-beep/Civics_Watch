import {
  ReportCategory, ReportPriority, ReportStatus, StatusFilter, StatusGroup,
} from '@/types/report';
import { Role, User } from '@/types/auth';

export const APP_NAME = import.meta.env.VITE_APP_NAME || 'Neighborhood Issue Reporter';
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

// Default map view: all of Pakistan.
export const DEFAULT_MAP_CONFIG = {
  lat: Number(import.meta.env.VITE_MAP_DEFAULT_LAT) || 30.3753,
  lng: Number(import.meta.env.VITE_MAP_DEFAULT_LNG) || 69.3451,
  zoom: Number(import.meta.env.VITE_MAP_DEFAULT_ZOOM) || 5,
};

export const CATEGORY_DETAILS: Record<
  ReportCategory,
  { label: string; shortLabel: string; description: string }
> = {
  road_damage: {
    label: 'Road Damage / Pothole',
    shortLabel: 'Road Damage',
    description: 'Potholes, cracked asphalt, missing manhole covers and unsafe road surfaces.',
  },
  streetlight: {
    label: 'Streetlight Outage',
    shortLabel: 'Streetlight',
    description: 'Broken or flickering streetlights and other public lighting.',
  },
  garbage_waste: {
    label: 'Garbage & Waste',
    shortLabel: 'Garbage & Waste',
    description: 'Illegal dumping, missed collections and overflowing public bins.',
  },
  water_leak: {
    label: 'Water Main Leak',
    shortLabel: 'Water Leak',
    description: 'Burst pipes, leaking mains and clean water pooling on the street.',
  },
  drainage: {
    label: 'Blocked Drainage',
    shortLabel: 'Drainage',
    description: 'Clogged storm drains, flooded culverts and water backing up.',
  },
  public_property: {
    label: 'Damaged Public Property',
    shortLabel: 'Public Property',
    description: 'Broken benches, bus shelters, railings and playground equipment.',
  },
  other: {
    label: 'Other Infrastructure Issue',
    shortLabel: 'Other',
    description: 'Fallen trees, blocked sidewalks and anything else that needs fixing.',
  },
};

export const CATEGORY_ORDER = Object.keys(CATEGORY_DETAILS) as ReportCategory[];

// `hex` is the same colour as `dotClass`, for map pins and charts, which are
// drawn outside Tailwind.
export const STATUS_DETAILS: Record<
  ReportStatus,
  {
    label: string;
    description: string;
    bgClass: string;
    textClass: string;
    dotClass: string;
    borderClass: string;
    hex: string;
  }
> = {
  submitted: {
    label: 'Submitted',
    description: 'Waiting for city staff to look at it.',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    dotClass: 'bg-slate-400',
    borderClass: 'border-slate-200',
    hex: '#61746e',
  },
  under_review: {
    label: 'Under Review',
    description: 'City staff are checking the details.',
    bgClass: 'bg-amber-100',
    textClass: 'text-amber-800',
    dotClass: 'bg-amber-500',
    borderClass: 'border-amber-300',
    hex: '#d97706',
  },
  assigned: {
    label: 'Assigned',
    description: 'A field worker has been given the job.',
    bgClass: 'bg-blue-100',
    textClass: 'text-blue-800',
    dotClass: 'bg-blue-500',
    borderClass: 'border-blue-300',
    hex: '#3b82f6',
  },
  in_progress: {
    label: 'In Progress',
    description: 'Work has started on site.',
    bgClass: 'bg-teal-100',
    textClass: 'text-teal-800',
    dotClass: 'bg-teal-500',
    borderClass: 'border-teal-300',
    hex: '#14b8a6',
  },
  resolved: {
    label: 'Resolved',
    description: 'The repair is finished.',
    bgClass: 'bg-emerald-100',
    textClass: 'text-emerald-800',
    dotClass: 'bg-emerald-500',
    borderClass: 'border-emerald-300',
    hex: '#059669',
  },
  rejected: {
    label: 'Rejected',
    description: 'A duplicate, or not something the city can fix.',
    bgClass: 'bg-rose-100',
    textClass: 'text-rose-800',
    dotClass: 'bg-rose-500',
    borderClass: 'border-rose-300',
    hex: '#e11d48',
  },
  reopened: {
    label: 'Reopened',
    description: 'The problem came back or was not fully fixed.',
    bgClass: 'bg-purple-100',
    textClass: 'text-purple-800',
    dotClass: 'bg-purple-500',
    borderClass: 'border-purple-300',
    hex: '#a855f7',
  },
};

export const STATUS_ORDER = Object.keys(STATUS_DETAILS) as ReportStatus[];

/**
 * The stages dashboards count. A reopened report waits for someone to act
 * again, so it sits with the waiting ones. The phone app uses the same groups.
 */
export const STATUS_GROUPS: Record<StatusGroup, { label: string; statuses: ReportStatus[] }> = {
  open: {
    label: 'All Open',
    statuses: ['submitted', 'under_review', 'assigned', 'in_progress', 'reopened'],
  },
  waiting: { label: 'Awaiting Review', statuses: ['submitted', 'under_review', 'reopened'] },
  working: { label: 'With a Worker', statuses: ['assigned', 'in_progress'] },
  to_start: { label: 'Awaiting Action', statuses: ['assigned', 'reopened'] },
};

/** The statuses a filter stands for, or undefined for "any". */
export function statusesOf(filter?: StatusFilter): ReportStatus[] | undefined {
  if (!filter || filter === 'all') return undefined;
  return filter in STATUS_GROUPS
    ? STATUS_GROUPS[filter as StatusGroup].statuses
    : [filter as ReportStatus];
}

export function matchesStatus(status: ReportStatus, filter?: StatusFilter): boolean {
  return statusesOf(filter)?.includes(status) ?? true;
}

/** Whether a deadline still matters for a report. */
export const isOpenStatus = (status: ReportStatus) => STATUS_GROUPS.open.statuses.includes(status);

export const PRIORITY_DETAILS: Record<
  ReportPriority,
  { label: string; bgClass: string; textClass: string; borderClass: string }
> = {
  low: {
    label: 'Low',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-200',
  },
  medium: {
    label: 'Medium',
    bgClass: 'bg-blue-100',
    textClass: 'text-blue-800',
    borderClass: 'border-blue-200',
  },
  high: {
    label: 'High',
    bgClass: 'bg-amber-100',
    textClass: 'text-amber-800',
    borderClass: 'border-amber-200',
  },
  urgent: {
    label: 'Urgent',
    bgClass: 'bg-red-100',
    textClass: 'text-red-800',
    borderClass: 'border-red-200',
  },
};

export const PRIORITY_ORDER: ReportPriority[] = ['urgent', 'high', 'medium', 'low'];

export const ROLE_DETAILS: Record<
  Role,
  { label: string; badgeClass: string }
> = {
  citizen: {
    label: 'Citizen',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-200',
  },
  admin: {
    label: 'Administrator',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  worker: {
    label: 'Field Worker',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
};

export const isHospitalStaff = (user: Pick<User, 'role' | 'hospitalId'>) =>
  user.role === 'worker' && Boolean(user.hospitalId);

/** What to call this person. Hospital staff are workers to the server. */
export const roleDetails = (user: Pick<User, 'role' | 'hospitalId'>) =>
  isHospitalStaff(user)
    ? { label: 'Hospital Staff', badgeClass: 'bg-sky-100 text-sky-800 border-sky-200' }
    : ROLE_DETAILS[user.role];
