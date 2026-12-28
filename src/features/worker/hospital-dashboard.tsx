/**
 * The start page of hospital staff: who they are here and what is new. The
 * calls for help are at the SOS Desk, one click away on the small SOS line.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { Bell, User, Volume2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useEmergencyNow } from '@/hooks/use-emergency';
import { notificationsPath, profilePath } from '@/lib/navigation';
import { SosLink } from '@/components/emergency/sos-link';
import { HERO_PRIMARY, HERO_SECONDARY, HeroBanner } from '@/components/layout/hero-banner';
import { RecentUpdates } from '@/components/recent-updates';
import { buttonClasses } from '@/components/ui/button';
import { Magnetic } from '@/components/ui/magnetic';
import { AccountSummary } from '@/features/account/account-summary';

/** What the SOS line says, given how many calls wait for an answer. */
const waitingText = (calls: number) => {
  if (calls === 0) return 'Calls for help near you';
  return calls === 1 ? '1 call is waiting for your answer' : `${calls} calls are waiting for your answer`;
};

export const HospitalDashboard: React.FC = () => {
  const { user } = useAuth();
  const { data: now } = useEmergencyNow();
  if (!user) return null;

  return (
    <div className="space-y-6">
      <HeroBanner
        tone="teal"
        image="/images/hero/citizen-hero.webp"
        eyebrow={`Hospital Portal • ${user.hospitalName ?? 'Your hospital'}`}
        title={`Welcome, ${user.fullName}!`}
        text="Your messages and your account are here. People near your hospital who need help reach you at the SOS Desk."
        actions={
          <>
            <Magnetic>
              <Link to={notificationsPath(user.role)} className={buttonClasses('outline', 'lg', HERO_PRIMARY)}>
                <Bell className="h-5 w-5" aria-hidden="true" />
                View Notifications
              </Link>
            </Magnetic>
            <Link to={profilePath(user.role)} className={buttonClasses('outline', 'lg', HERO_SECONDARY)}>
              <User className="h-5 w-5" aria-hidden="true" />
              My Profile
            </Link>
          </>
        }
      />
      <SosLink role={user.role} text={waitingText(now?.openCalls ?? 0)} />
      <AccountSummary user={user} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <RecentUpdates empty="No news from the city right now. Messages about calls for help are in your notifications." />
        </div>
        <div className="h-fit rounded-2xl border border-teal-100 bg-teal-50/60 p-4 text-xs">
          <h2 className="flex items-center gap-1.5 font-semibold text-teal-900">
            <Volume2 className="h-4 w-4 text-teal-600" aria-hidden="true" />
            During Your Shift
          </h2>
          <p className="mt-1.5 leading-relaxed text-slate-600">
            Keep CivicWatch open in your browser. When somebody near you needs help, it rings on every page.
          </p>
        </div>
      </div>
    </div>
  );
};
