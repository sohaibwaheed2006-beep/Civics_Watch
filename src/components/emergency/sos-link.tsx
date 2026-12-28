/**
 * The one small emergency line on a dashboard. A click opens the emergency
 * section.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Siren } from 'lucide-react';
import { emergencyPath } from '@/lib/navigation';
import { Role } from '@/types/auth';

// Says only what the section behind it really offers this role.
const TEXT: Record<Role, string> = {
  citizen: 'Injured or in danger? Get help',
  worker: 'In danger? See who to call',
  admin: 'Alerts and calls for help',
};

/** The one small emergency line on a dashboard. Everything else is in the section it opens. */
export const SosLink: React.FC<{ role: Role; text?: string }> = ({ role, text = TEXT[role] }) => (
  <Link
    to={emergencyPath(role)}
    className="group flex min-h-11 w-fit max-w-full items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm text-rose-800 transition-colors hover:border-rose-400"
  >
    <Siren className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
    <span>
      <strong className="mr-1.5 font-bold text-rose-900">SOS</strong> {text}
    </span>
    <ArrowRight
      className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
      aria-hidden="true"
    />
  </Link>
);
