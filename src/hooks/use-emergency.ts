/**
 * The state of the emergency system for this person, and how often it is
 * asked for.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { emergencyService } from '@/services/emergency-service';

/** Every emergency query starts with this, so one call refreshes them all. */
export const EMERGENCY_KEY = 'emergency';
const NOW_KEY = [EMERGENCY_KEY, 'now'];

/** How often an open call or a hospital's desk asks for news. */
export const LIVE_MS = 8000;
/** Everybody else, while nothing is going on. */
const CALM_MS = 30000;

/**
 * Alerts, the user's own SOS and how many calls wait. Shared by the menu and the
 * emergency pages. A failure stays silent: the pages that need the data show
 * their own message, and the rest of the site must not suffer.
 */
export function useEmergencyNow() {
  const { user } = useAuth();
  const isHospital = Boolean(user?.hospitalId);
  return useQuery({
    queryKey: NOW_KEY,
    queryFn: emergencyService.now,
    enabled: Boolean(user),
    refetchInterval: (query) => (isHospital || query.state.data?.mySos ? LIVE_MS : CALM_MS),
    // A hospital's desk must notice a call while another tab is in front.
    refetchIntervalInBackground: isHospital,
  });
}

/** Ask for everything again after a change. */
export function useRefreshEmergency() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [EMERGENCY_KEY] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
  }, [queryClient]);
}
