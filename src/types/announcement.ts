/** An announcement by the admin, and what is ready for sending one. */
import { EmailProgress } from './emergency';

export type Audience = 'everyone' | 'citizens' | 'workers';

export interface Announcement extends EmailProgress {
  id: number;
  title: string;
  message: string;
  audience: Audience;
  /** Accounts that got the notice in the app. */
  notified: number;
  createdAt: string;
  withdrawnAt: string | null;
}

export interface AnnouncementSetup {
  emailsReady: boolean;
  needsOwnPassword: boolean;
  audiences: { audience: Audience; people: number; emails: number }[];
}
