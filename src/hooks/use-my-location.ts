import { useCallback, useState } from 'react';
import { roundCoordinate } from '@/lib/formatters';

/** Asks the browser where the user is, and says in plain words when it cannot. */
export function useMyLocation(onFound: (lat: number, lng: number) => void) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setError('This browser cannot share your location. Tap the map to place the pin.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        onFound(roundCoordinate(coords.latitude), roundCoordinate(coords.longitude));
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Location access is blocked for this site. Tap the map to place the pin.'
            : 'Your location could not be found. Tap the map to place the pin.'
        );
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  }, [onFound]);

  return { locate, locating, error };
}
