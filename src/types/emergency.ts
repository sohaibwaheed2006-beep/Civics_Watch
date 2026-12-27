import type guide from '../../shared/emergency-guide.json';

/** The disasters of the shared guide. The server checks that it knows the same ones. */
export type EmergencyKind = keyof typeof guide.kinds;
export type AlertSource = 'usgs' | 'pmd' | 'gdacs' | 'admin' | 'practice';

export interface EmergencyAlert {
  id: number;
  kind: EmergencyKind;
  title: string;
  area: string;
  message: string;
  source: AlertSource;
  sourceUrl: string | null;
  magnitude: number | null;
  latitude: number | null;
  longitude: number | null;
  startedAt: string;
  /** Missing while an administrator still has to decide about it. */
  announcedAt: string | null;
  expiresAt: string;
  endedAt: string | null;
}

/** How far an email to many accounts has got. */
export interface EmailProgress {
  emailStatus: 'off' | 'sending' | 'done' | 'stopped';
  emailTotal: number;
  emailSent: number;
  emailFailed: number;
  emailNextAt: string | null;
  emailProblem: string | null;
}

export interface AdminAlert extends EmergencyAlert, EmailProgress {
  writtenByAi: boolean;
  heldBecause: string | null;
}

export interface NearHospital {
  id: number;
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  latitude: number;
  longitude: number;
  distanceKm: number;
  /** Somebody there has an account and can answer an SOS. */
  answersHere: boolean;
}

export interface Hospital {
  id: number;
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  latitude: number;
  longitude: number;
  isActive: boolean;
  staffCount: number;
}

export type HospitalPayload = Partial<
  Pick<Hospital, 'name' | 'city' | 'address' | 'phone' | 'latitude' | 'longitude' | 'isActive'>
>;

export type SosNeed = 'injured' | 'ill' | 'trapped' | 'other';
export type SosUrgency = 'critical' | 'high' | 'normal';
export type SosStatus = 'sent' | 'accepted' | 'completed' | 'cancelled';

export interface SosEvent {
  id: number;
  kind: 'sent' | 'given' | 'unanswered' | 'accepted' | 'message' | 'completed' | 'cancelled';
  body: string;
  createdAt: string;
  by: 'system' | 'citizen' | 'hospital' | 'admin';
  name: string | null;
}

export interface SosCall {
  id: number;
  need: SosNeed;
  peopleCount: number;
  phone: string;
  note: string | null;
  latitude: number;
  longitude: number;
  urgency: SosUrgency;
  /** One line for the hospital, written by the AI from the caller's note. */
  summary: string | null;
  status: SosStatus;
  citizenName: string;
  workerName: string | null;
  hospital: NearHospital | null;
  createdAt: string;
  givenAt: string | null;
  /** When it goes to the next hospital if nobody answers. */
  passesOnAt: string | null;
  /** Set once every hospital nearby was asked and none answered. */
  escalatedAt: string | null;
  acceptedAt: string | null;
  closedAt: string | null;
  events: SosEvent[];
}

export interface SosPayload {
  need: SosNeed;
  peopleCount: number;
  phone: string;
  note?: string;
  latitude: number;
  longitude: number;
  hospitalId?: number;
}

/** What every signed-in page asks for every few seconds. */
export interface EmergencyNow {
  alerts: EmergencyAlert[];
  mySos: SosCall | null;
  openCalls: number;
  waitingAlerts: number;
  answerMinutes: number;
}

export interface EmergencyStatus {
  autoAlerts: boolean;
  isWatching: boolean;
  emailsReady: boolean;
  emailAccounts: number;
  hospitals: number;
  connectedHospitals: number;
  practiceAllowed: boolean;
  /** The administrator still has the example password: changes and calls are locked. */
  needsOwnPassword: boolean;
  answerMinutes: number;
  sources: {
    source: AlertSource;
    checkedAt: string | null;
    answeredAt: string | null;
    isWorking: boolean | null;
  }[];
  waiting: AdminAlert[];
}
