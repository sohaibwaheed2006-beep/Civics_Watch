import { Hospital, Key, LucideIcon, User, Wrench } from 'lucide-react';
import { Role, User as Account } from '@/types/auth';

/**
 * One account of every role, for trying the app out. Shown while developing, or
 * when a build is made with VITE_SHOW_DEMO_ACCOUNTS=true. Every visitor can use
 * them, so online the server keeps them away from real people
 * (app/services/accounts/demo_access.py).
 */
export const SHOW_DEMO_ACCOUNTS =
  import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === 'true';

/**
 * Public on purpose, but not a common one: browsers warn about those. The same
 * as DEMO_PASSWORD in demo_access.py.
 */
export const DEMO_PASSWORD = 'Try-CivicWatch-2749';

export const isDemoAccount = (user?: Pick<Account, 'email'> | null) =>
  Boolean(user?.email.toLowerCase().endsWith('@example.com'));

export const DEMO_ACCOUNTS: { role: Role; label: string; email: string; icon: LucideIcon }[] = [
  { role: 'citizen', label: 'Citizen', email: 'citizen@example.com', icon: User },
  { role: 'worker', label: 'Worker', email: 'worker@example.com', icon: Wrench },
  { role: 'worker', label: 'Hospital', email: 'hospital@example.com', icon: Hospital },
  { role: 'admin', label: 'Admin', email: 'admin@example.com', icon: Key },
];
