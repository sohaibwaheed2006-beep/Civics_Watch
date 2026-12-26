import { Activity, Bandage, CircleHelp, HeartPulse, LifeBuoy, LucideIcon, Waves } from 'lucide-react';
import { BadgeProps } from '@/components/ui/badge';
import { plural } from '@/lib/formatters';
import {
  AlertSource, EmergencyAlert, EmergencyKind, SosCall, SosNeed, SosStatus, SosUrgency,
} from '@/types/emergency';

type BadgeVariant = NonNullable<BadgeProps['variant']>;

/** Free numbers that work from every phone in Pakistan. */
export const EMERGENCY_NUMBERS: { number: string; name: string; text?: string }[] = [
  { number: '1122', name: 'Rescue 1122', text: 'Ambulance, fire and flood rescue' },
  { number: '115', name: 'Edhi', text: 'Ambulance' },
  { number: '15', name: 'Police' },
];

// The same advice as in the alert emails (ADVICE in app/services/emergency_ai.py),
// from the public guides of ready.gov.
export const KIND_DETAILS: Record<EmergencyKind, { label: string; icon: LucideIcon; advice: string[] }> = {
  flood: {
    label: 'Flood',
    icon: Waves,
    advice: [
      'Move to higher ground or a higher floor.',
      'Do not walk, swim or drive through flood water.',
      'Do not touch electrical equipment when you are wet or standing in water.',
    ],
  },
  earthquake: {
    label: 'Earthquake',
    icon: Activity,
    advice: [
      'Smaller earthquakes can follow. When it shakes, drop to the ground, get under something strong and hold on.',
      'Stay out of damaged buildings.',
      'Outside, keep away from walls, trees and power lines.',
    ],
  },
};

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
