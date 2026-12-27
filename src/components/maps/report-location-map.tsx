/** The small map on the page of one report. */
import React from 'react';
import { MapContainer, Marker } from 'react-leaflet';
import { ReportStatus } from '@/types/report';
import { cn } from '@/lib/utils';
import { BaseLayer } from './base-layer';
import { reportPin } from './pins';

export interface ReportLocationMapProps {
  latitude: number;
  longitude: number;
  status?: ReportStatus;
  /** Tailwind height class for the map box. */
  heightClassName?: string;
}

/** Small map with one pin in the colour of the report's status. */
export const ReportLocationMap: React.FC<ReportLocationMapProps> = ({
  latitude, longitude, status, heightClassName = 'h-52',
}) => {
  const box = cn(heightClassName, 'w-full overflow-hidden rounded-xl border border-slate-200');
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return (
      <div className={cn(box, 'flex items-center justify-center bg-slate-50 text-xs text-slate-500')}>
        No coordinates recorded for this report.
      </div>
    );
  }
  return (
    <div className={cn(box, 'relative isolate')}>
      <MapContainer
        center={[latitude, longitude]}
        zoom={15}
        scrollWheelZoom={false}
        attributionControl={false}
        className="h-full w-full"
      >
        <BaseLayer />
        <Marker position={[latitude, longitude]} icon={reportPin({ status })} alt="Report location" />
      </MapContainer>
    </div>
  );
};
