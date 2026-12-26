import { Hospital, Key, LucideIcon, User, Wrench } from 'lucide-react';
import { Role } from '@/types/auth';

/**
 * One-click sign-in for trying the app out. Shown while developing, or when a
 * build is made with VITE_SHOW_DEMO_ACCOUNTS=true, and never otherwise: a real
 * sign-in page must not offer an administrator account.
 */
export const SHOW_DEMO_ACCOUNTS =
  import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === 'true';

export const DEMO_PASSWORD = 'Password123!';

export const DEMO_ACCOUNTS: { role: Role; label: string; email: string; icon: LucideIcon }[] = [
  { role: 'citizen', label: 'Citizen', email: 'citizen@example.com', icon: User },
  { role: 'worker', label: 'Worker', email: 'worker@example.com', icon: Wrench },
  { role: 'worker', label: 'Hospital', email: 'hospital@example.com', icon: Hospital },
  { role: 'admin', label: 'Admin', email: 'admin@example.com', icon: Key },
];
