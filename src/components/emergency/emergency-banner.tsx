import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, LucideIcon, ShieldAlert, Siren, X } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useEmergencyNow } from '@/hooks/use-emergency';
import { isSoundOn, playCallSound } from '@/lib/call-sound';
import { isHospitalStaff } from '@/lib/constants';
import { KIND_DETAILS } from '@/lib/emergency';
import { plural } from '@/lib/formatters';
import { emergencyPath } from '@/lib/navigation';
import { cn } from '@/lib/utils';

const HIDDEN_KEY = 'hidden-alerts';
const RING_MS = 10000;

function readHidden(): number[] {
  try {
    const ids = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

const Strip: React.FC<{
  icon: LucideIcon;
  tone?: 'rose' | 'amber';
  title: string;
  text?: string;
  href: string;
  action: string;
  onHide?: () => void;
}> = ({ icon: Icon, tone = 'rose', title, text, href, action, onHide }) => (
  <div
    role="alert"
    className={cn(
      'no-print flex items-start gap-3 px-4 py-3 text-sm sm:items-center sm:px-6',
      tone === 'rose' ? 'bg-rose-700 text-white' : 'border-b border-amber-200 bg-amber-50 text-amber-900'
    )}
  >
    <Icon className="mt-0.5 h-5 w-5 shrink-0 sm:mt-0" aria-hidden="true" />
    <div className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-6">
      <p className="min-w-0 leading-snug">
        <span className="font-bold">{title}</span>
        {text && <span className="mt-0.5 line-clamp-2 opacity-90">{text}</span>}
      </p>
      <Link
        to={href}
        className={cn(
          'mt-2 inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold sm:mt-0 sm:h-9',
          tone === 'rose'
            ? 'bg-[#fff] text-[#9f1239] hover:bg-[#fff1f2] focus-visible:ring-[#fff] focus-visible:ring-offset-rose-700'
            : 'bg-amber-600 text-white hover:bg-amber-700'
        )}
      >
        {action}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
    {onHide && (
      <button
        type="button"
        onClick={onHide}
        aria-label={`Hide: ${title}`}
        className="-mr-2 -mt-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-black/15 hover:text-white focus-visible:ring-[#fff] focus-visible:ring-offset-0 sm:mt-0"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    )}
  </div>
);

/** Rings, and says so in the browser tab, for as long as a call waits. */
function useRingForCalls(waiting: number) {
  useEffect(() => {
    if (waiting === 0) return;
    const ring = () => {
      if (isSoundOn()) playCallSound();
    };
    ring();
    const id = window.setInterval(ring, RING_MS);
    const title = document.title;
    document.title = `(${waiting}) SOS waiting`;
    return () => {
      window.clearInterval(id);
      document.title = title;
    };
  }, [waiting]);
}

/**
 * What must not be missed, above every page: a running alert, a call for help
 * that waits, or an alert an administrator has to decide about. The emergency
 * page itself shows all of it in full, so the strips stay away there.
 */
export const EmergencyBanner: React.FC = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { data: now } = useEmergencyNow();
  const [hidden, setHidden] = useState(readHidden);
  useRingForCalls(user && now && isHospitalStaff(user) ? now.openCalls : 0);

  if (!user || !now) return null;
  const href = emergencyPath(user.role);
  if (pathname === href) return null;

  const hide = (id: number) => {
    const next = [...hidden, id].slice(-20);
    setHidden(next);
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    } catch {
      // It comes back on the next visit; nothing else to do.
    }
  };

  return (
    <>
      {now.mySos && (
        <Strip
          icon={Siren}
          title="Your SOS is open."
          text={
            now.mySos.status === 'accepted'
              ? `${now.mySos.hospital?.name ?? 'A hospital'} is helping you.`
              : now.mySos.hospital && !now.mySos.escalatedAt
                ? `Waiting for ${now.mySos.hospital.name} to answer.`
                : 'No hospital has answered. Phone 1122 now.'
          }
          href={href}
          action="Open"
        />
      )}
      {isHospitalStaff(user) && now.openCalls > 0 && (
        <Strip
          icon={Siren}
          title={`${plural(now.openCalls, 'call')} for help ${now.openCalls === 1 ? 'waits' : 'wait'} for your hospital.`}
          href={href}
          action="Answer"
        />
      )}
      {now.waitingAlerts > 0 && (
        <Strip
          icon={ShieldAlert}
          tone="amber"
          title={`${plural(now.waitingAlerts, 'alert')} ${now.waitingAlerts === 1 ? 'needs' : 'need'} your decision.`}
          text="The system was not sure enough to send it by itself."
          href={href}
          action="Decide"
        />
      )}
      {now.alerts
        .filter((alert) => !hidden.includes(alert.id))
        .map((alert) => (
          <Strip
            key={alert.id}
            icon={KIND_DETAILS[alert.kind].icon}
            title={alert.source === 'practice' ? `Practice: ${alert.title}` : alert.title}
            text={alert.message}
            href={href}
            action="What to do"
            onHide={() => hide(alert.id)}
          />
        ))}
    </>
  );
};
