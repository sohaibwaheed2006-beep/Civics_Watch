import React from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { isDemoAccount } from '@/lib/demo-accounts';
import { profilePath } from '@/lib/navigation';
import { buttonClasses } from '@/components/ui/button';

export interface AdminLockedProps {
  /** What the demo administrator can and cannot do here. */
  demo: string;
  /** What waits until the example password is changed. */
  examplePassword: string;
}

/**
 * Why this administrator cannot reach real people. Everybody can sign in as the
 * demo administrator, and with the example password.
 */
export const AdminLocked: React.FC<AdminLockedProps> = ({ demo, examplePassword }) => {
  const { user } = useAuth();
  const isDemo = isDemoAccount(user);
  const Icon = isDemo ? ShieldAlert : KeyRound;
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-900 sm:flex-row sm:items-center">
      <Icon className="h-6 w-6 shrink-0 text-amber-600" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-bold">
          {isDemo ? 'You are the demo administrator' : 'Choose your own password first'}
        </h2>
        <p className="mt-1 text-sm leading-relaxed">
          {isDemo ? demo : `You still have the example password, which anybody can look up. ${examplePassword}`}
        </p>
      </div>
      {!isDemo && (
        <Link to={profilePath('admin')} className={buttonClasses('primary', 'md', 'shrink-0')}>Change my password</Link>
      )}
    </section>
  );
};
