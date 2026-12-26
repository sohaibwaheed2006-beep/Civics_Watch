import React, { useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import { DEFAULT_MAP_CONFIG } from '@/lib/constants';
import { formatDistance, telHref } from '@/lib/emergency';
import { directionsUrl } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { NearHospital } from '@/types/emergency';
import { BaseLayer } from './base-layer';
import { hospitalPin, personPin } from './pins';

export interface Place {
  lat: number;
  lng: number;
}

const round = (n: number) => Number(n.toFixed(5));

const PickOnClick: React.FC<{ onPick: (lat: number, lng: number) => void }> = ({ onPick }) => {
  useMapEvents({ click: (e) => onPick(round(e.latlng.lat), round(e.latlng.lng)) });
  return null;
};

/** Shows the person and the nearest hospitals together, whenever either changes. */
const FitAll: React.FC<{ me?: Place; hospitals: NearHospital[] }> = ({ me, hospitals }) => {
  const map = useMap();
  const nearest = hospitals.slice(0, 5);
  const key = [me?.lat, me?.lng, ...nearest.map((h) => h.id)].join();
  useEffect(() => {
    const points: L.LatLngTuple[] = nearest.map((h) => [h.latitude, h.longitude]);
    if (me) points.push([me.lat, me.lng]);
    if (points.length > 0) map.fitBounds(L.latLngBounds(points), {
        // More room at the top: a pin stands above its place.
        paddingTopLeft: [36, 60],
        paddingBottomRight: [36, 36],
        maxZoom: 15,
      });
    // The key stands for the points; the arrays are new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
};

export interface HospitalMapProps {
  me?: Place;
  hospitals: NearHospital[];
  /** Lets the user move their own pin by tapping or dragging. */
  onPick?: (lat: number, lng: number) => void;
  chosenId?: number;
  heightClassName?: string;
}

/** The person who needs help and the hospitals around them. */
export const HospitalMap: React.FC<HospitalMapProps> = ({
  me, hospitals, onPick, chosenId, heightClassName = 'h-64 sm:h-72',
}) => (
  <div className={cn('relative isolate w-full overflow-hidden rounded-xl border border-slate-300', heightClassName)}>
    <MapContainer
      center={[me?.lat ?? DEFAULT_MAP_CONFIG.lat, me?.lng ?? DEFAULT_MAP_CONFIG.lng]}
      zoom={me ? 13 : DEFAULT_MAP_CONFIG.zoom}
      scrollWheelZoom={false}
      attributionControl={false}
      className="h-full w-full"
    >
      <BaseLayer />
      <FitAll me={me} hospitals={hospitals} />
      {onPick && <PickOnClick onPick={onPick} />}
      {hospitals.map((h) => (
        <Marker
          key={h.id}
          position={[h.latitude, h.longitude]}
          icon={hospitalPin({ answers: h.answersHere, selected: h.id === chosenId })}
          alt={h.name}
          zIndexOffset={h.answersHere ? 200 : 0}
        >
          <Popup>
            <span className="block text-sm font-semibold text-slate-900">{h.name}</span>
            <span className="mt-0.5 block text-xs text-slate-600">
              {formatDistance(h.distanceKm)} away{h.answersHere && '. Answers SOS here'}
            </span>
            <span className="mt-2 flex gap-3 text-xs font-semibold">
              {h.phone && <a href={telHref(h.phone)}>Call</a>}
              <a href={directionsUrl(h.latitude, h.longitude)} target="_blank" rel="noopener noreferrer">
                Directions
              </a>
            </span>
          </Popup>
        </Marker>
      ))}
      {me && (
        <Marker
          position={[me.lat, me.lng]}
          icon={personPin()}
          alt="Where help is needed"
          zIndexOffset={400}
          draggable={Boolean(onPick)}
          eventHandlers={{
            dragend: (e) => {
              const { lat, lng } = e.target.getLatLng();
              onPick?.(round(lat), round(lng));
            },
          }}
        />
      )}
    </MapContainer>
  </div>
);
