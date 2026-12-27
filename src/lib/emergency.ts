/**
 * Names, icons and colours for disasters and calls for help. The names of the
 * disasters, the emergency numbers and the precautions come from
 * shared/emergency-guide.json, so the emails and the phone app say the same.
 */
import {
  Activity, Bandage, CircleHelp, CloudLightning, Flame, HeartPulse, LifeBuoy, LucideIcon, Mountain, Ship, Snowflake,
  ThermometerSun, Tornado, Waves,
} from 'lucide-react';
import { BadgeProps } from '@/components/ui/badge';
import { plural } from '@/lib/formatters';
import {
  AlertSource, EmergencyAlert, EmergencyKind, SosCall, SosNeed, SosStatus, SosUrgency,
} from '@/types/emergency';
import guide from '../../shared/emergency-guide.json';

type BadgeVariant = NonNullable<BadgeProps['variant']>;

/** The numbers that are also in the alert emails. */
export const EMERGENCY_NUMBERS = guide.numbers;
export const HELP_TITLE = 'Injured, trapped or in any difficulty? Call now';

const KIND_ICONS: Record<EmergencyKind, LucideIcon> = {
  flood: Waves,
  earthquake: Activity,
  cyclone: Tornado,
  storm: CloudLightning,
  heatwave: ThermometerSun,
  snow: Snowflake,
  landslide: Mountain,
  tsunami: Ship,
  wildfire: Flame,
};

export const KINDS = Object.keys(guide.kinds) as EmergencyKind[];

/** Name, icon and precautions. The emails read the same precautions. */
export const kindDetails = (kind: EmergencyKind) => ({
  label: guide.kinds[kind].name,
  icon: KIND_ICONS[kind],
  precautions: guide.kinds[kind].precautions,
  guideUrl: guide.kinds[kind].guide,
});

export const SOURCE_NAMES: Record<AlertSource, string> = {
  usgs: 'US Geological Survey',
  pmd: 'Pakistan Meteorological Department',
  gdacs: 'GDACS (United Nations and European Commission)',
  admin: 'CivicWatch administrator',
  practice: 'Practice, not real',
};

export const NEED_DETAILS: Record<SosNeed, { label: string; words: string; icon: LucideIcon }> = {
  injured: { label: 'Injured', words: 'injured', icon: Bandage },
  ill: { label: 'Ill', words: 'ill', icon: HeartPulse },
  trapped: { label: 'Trapped', words: 'trapped', icon: LifeBuoy },
  other: { label: 'Other help', words: 'in need of help', icon: CircleHelp },
};

export const URGENCY_DETAILS: Record<SosUrgency, { label: string; badge: BadgeVariant; strip: string }> = {
  critical: { label: 'Critical', badge: 'danger', strip: 'bg-rose-500' },
  high: { label: 'Urgent', badge: 'warning', strip: 'bg-amber-500' },
  normal: { label: 'Can wait', badge: 'default', strip: 'bg-teal-500' },
};

export const SOS_STATUS_DETAILS: Record<SosStatus, { label: string; badge: BadgeVariant }> = {
  sent: { label: 'Waiting for an answer', badge: 'warning' },
  accepted: { label: 'Hospital is helping', badge: 'info' },
  completed: { label: 'Help was given', badge: 'success' },
  cancelled: { label: 'Cancelled', badge: 'default' },
};

export const isOpenCall = (call: SosCall) => call.status === 'sent' || call.status === 'accepted';

/** "3 people injured" */
export const inShort = (call: Pick<SosCall, 'need' | 'peopleCount'>) =>
  `${plural(call.peopleCount, 'person', 'people')} ${NEED_DETAILS[call.need].words}`;

/** An alert that was announced and is still going on. */
export const isActiveAlert = (alert: EmergencyAlert, now = Date.now()) =>
  Boolean(alert.announcedAt) && !alert.endedAt && new Date(alert.expiresAt).getTime() > now;

/** Map data sometimes lists two numbers; a phone can dial one. */
export const telHref = (phone: string) => `tel:${phone.split(/[;,/]/)[0].replace(/[^\d+]/g, '')}`;

/** "10:42 PM", with the day when it is not today. */
export function clockTime(iso: string): string {
  const date = new Date(iso);
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
  if (date.toDateString() === new Date().toDateString()) return time;
  return `${new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date)}, ${time}`;
}

export const formatDistance = (km: number) => (km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`);
