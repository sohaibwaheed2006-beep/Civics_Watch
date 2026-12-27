/**
 * The menus of each role, and the addresses of the pages. Pages take
 * addresses from here, so that one can change without searching the whole
 * site.
 */
import {
  BarChart3, Bell, Building, CheckCircle, ClipboardList, FileText, LayoutDashboard, LucideIcon, Map,
  Megaphone, PlusCircle, Settings, Siren, User, Users,
} from 'lucide-react';
import { Role, User as Account } from '@/types/auth';
import { Notification } from '@/types/notification';
import { isHospitalStaff } from './constants';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** The main thing to do here; it keeps a highlight even when not open. */
  isSpecial?: boolean;
  /** Stands out in red and shows how much is waiting. */
  isEmergency?: boolean;
}

export const NEW_REPORT_PATH = '/citizen/reports/new';

const CITIZEN: NavItem[] = [
  { label: 'Dashboard', href: '/citizen/dashboard', icon: LayoutDashboard },
  { label: 'Report an Issue', href: NEW_REPORT_PATH, icon: PlusCircle, isSpecial: true },
  { label: 'Emergency & SOS', href: '/citizen/emergency', icon: Siren, isEmergency: true },
  { label: 'My Reports', href: '/citizen/reports', icon: FileText },
  { label: 'Issue Map', href: '/citizen/map', icon: Map },
  { label: 'Notifications', href: '/citizen/notifications', icon: Bell },
  { label: 'My Profile', href: '/citizen/profile', icon: User },
];

const WORKER: NavItem[] = [
  { label: 'Field Dashboard', href: '/worker/dashboard', icon: LayoutDashboard },
  { label: 'My Work Orders', href: '/worker/assignments', icon: CheckCircle },
  { label: 'Field Map', href: '/worker/map', icon: Map },
  { label: 'Emergency', href: '/worker/emergency', icon: Siren, isEmergency: true },
  { label: 'Notifications', href: '/worker/notifications', icon: Bell },
  { label: 'Profile', href: '/worker/profile', icon: User },
];

// Hospital staff answer calls for help and have no work orders.
const HOSPITAL: NavItem[] = [
  { label: 'SOS Desk', href: '/worker/emergency', icon: Siren, isEmergency: true },
  { label: 'Notifications', href: '/worker/notifications', icon: Bell },
  { label: 'Profile', href: '/worker/profile', icon: User },
];

const ADMIN: NavItem[] = [
  { label: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Emergency Control', href: '/admin/emergency', icon: Siren, isEmergency: true },
  { label: 'Announcements', href: '/admin/announcements', icon: Megaphone },
  { label: 'Report Management', href: '/admin/reports', icon: FileText },
  { label: 'Issue Map', href: '/admin/map', icon: Map },
  { label: 'Assignments', href: '/admin/assignments', icon: ClipboardList },
  { label: 'Departments', href: '/admin/departments', icon: Building },
  { label: 'User Directory', href: '/admin/users', icon: Users },
  { label: 'Analytics & SLA', href: '/admin/analytics', icon: BarChart3 },
  { label: 'Notifications', href: '/admin/notifications', icon: Bell },
  { label: 'Settings', href: '/admin/settings', icon: Settings },
];

const NAV: Record<Role, NavItem[]> = { citizen: CITIZEN, worker: WORKER, admin: ADMIN };

type WhoAmI = Pick<Account, 'role' | 'hospitalId'>;

export const navFor = (user: WhoAmI) => (isHospitalStaff(user) ? HOSPITAL : NAV[user.role]);

export const emergencyPath = (role: Role) => `/${role}/emergency`;
/** The page a person starts on. */
export const homePath = (user: WhoAmI) =>
  isHospitalStaff(user) ? emergencyPath(user.role) : `/${user.role}/dashboard`;

/** Travels with the sign-in and register links. */
export interface SignInState {
  /** The page that asked for a sign-in. */
  from?: { pathname: string; search?: string };
  /** Fills in the form when it is already known. */
  email?: string;
}

/** Back to the page that asked for a sign-in, if this role may see it. */
export const afterSignIn = (user: WhoAmI, state: SignInState | null) =>
  state?.from?.pathname.startsWith(`/${user.role}/`)
    ? `${state.from.pathname}${state.from.search ?? ''}`
    : homePath(user);

export const notificationsPath = (role: Role) => `/${role}/notifications`;
export const profilePath = (role: Role) => (role === 'admin' ? '/admin/settings' : `/${role}/profile`);
/** Each role has its own list of reports. */
export const reportsPath = (role: Role) => (role === 'worker' ? '/worker/assignments' : `/${role}/reports`);
export const reportPath = (role: Role, id: string | number) => `${reportsPath(role)}/${id}`;

export const isEmergencyNotice = (n: Notification) => n.type === 'emergency_alert' || n.type === 'sos';

/** The page a notification is about, if there is one. */
export function notificationLink(role: Role, n: Notification): string | null {
  if (n.reportId) return reportPath(role, n.reportId);
  if (isEmergencyNotice(n)) return emergencyPath(role);
  return n.type === 'announcement' && role === 'admin' ? '/admin/announcements' : null;
}

/** Turn-by-turn directions in Google Maps. */
export const directionsUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

/** Which menu entry owns this page. Detail pages belong to their list. */
export function activeHref(items: NavItem[], pathname: string): string | null {
  const match = items
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return match?.href ?? null;
}
