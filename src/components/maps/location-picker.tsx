import React, { useEffect, useState } from 'react';
import { MapContainer, Marker, useMap, useMapEvents } from 'react-leaflet';
import { AlertCircle, MapPin, Navigation } from 'lucide-react';
import { DEFAULT_MAP_CONFIG } from '@/lib/constants';
import { formatCoordinates } from '@/lib/formatters';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { BaseLayer } from './base-layer';
import { reportPin } from './pins';

export interface LocationPickerProps {
  latitude?: number;
  longitude?: number;
  onChange: (lat: number, lng: number) => void;
  error?: string;
}

const round = (n: number) => Number(n.toFixed(5));

const PickOnClick: React.FC<{ onPick: (lat: number, lng: number) => void }> = ({ onPick }) => {
  useMapEvents({ click: (e) => onPick(round(e.latlng.lat), round(e.latlng.lng)) });
  return null;
};

/** Follows the pin, zooming in (never out) from the country-wide first view. */
const FollowPin: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], Math.max(map.getZoom(), 16));
  }, [lat, lng, map]);
  return null;
};

export const LocationPicker: React.FC<LocationPickerProps> = ({ latitude, longitude, onChange, error }) => {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const picked = latitude !== undefined && longitude !== undefined;

  const locate = () => {
    if (!navigator.geolocation) {
      setGeoError('This browser cannot share your location. Tap the map to place the pin.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        onChange(round(coords.latitude), round(coords.longitude));
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location access is blocked for this site. Tap the map to place the pin.'
            : 'Your location could not be found. Tap the map to place the pin.'
        );
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {picked ? 'Drag the pin to adjust it.' : 'Tap the map at the exact spot of the problem.'}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={locate}
          isLoading={locating}
          leftIcon={<Navigation className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />}
        >
          Use My GPS Location
        </Button>
      </div>

      {geoError && (
        <p role="alert" className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          {geoError}
        </p>
      )}

      <div
        className={cn(
          'relative isolate h-72 w-full overflow-hidden rounded-xl border sm:h-80',
          error ? 'border-rose-500' : 'border-slate-300'
        )}
      >
        <MapContainer
          center={[latitude ?? DEFAULT_MAP_CONFIG.lat, longitude ?? DEFAULT_MAP_CONFIG.lng]}
          zoom={picked ? 16 : DEFAULT_MAP_CONFIG.zoom}
          scrollWheelZoom={false}
          attributionControl={false}
          className="h-full w-full"
        >
          <BaseLayer />
          <PickOnClick onPick={onChange} />
          {picked && (
            <>
              <FollowPin lat={latitude} lng={longitude} />
              <Marker
                position={[latitude, longitude]}
                icon={reportPin({ selected: true })}
                draggable
                alt="Problem location"
                eventHandlers={{
                  dragend: (e) => {
                    const { lat, lng } = e.target.getLatLng();
                    onChange(round(lat), round(lng));
                  },
                }}
              />
            </>
          )}
        </MapContainer>
      </div>

      <p className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
        Selected location:
        <span className={cn('tabular-nums', picked && 'font-semibold text-slate-800')}>
          {picked ? formatCoordinates(latitude, longitude) : 'none yet'}
        </span>
      </p>

      {error && <p role="alert" className="text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
};
