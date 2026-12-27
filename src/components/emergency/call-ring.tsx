import React, { useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useEmergencyNow } from '@/hooks/use-emergency';
import { isSoundOn, playCallSound } from '@/lib/call-sound';
import { isHospitalStaff } from '@/lib/constants';

const RING_MS = 10000;

/**
 * Rings for hospital staff, and says so in the browser tab, for as long as a
 * call waits, whichever page is open. It shows nothing: everything about
 * emergencies is on each role's own emergency page.
 */
export const CallRing: React.FC = () => {
  const { user } = useAuth();
  const { data: now } = useEmergencyNow();
  const waiting = user && now && isHospitalStaff(user) ? now.openCalls : 0;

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

  return null;
};
