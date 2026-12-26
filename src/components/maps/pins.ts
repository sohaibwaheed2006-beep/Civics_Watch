import L from 'leaflet';
import { ReportStatus } from '@/types/report';
import { STATUS_DETAILS } from '@/lib/constants';

const PIN_PATH = 'M14 1C6.8 1 1 6.8 1 14c0 9.6 13 23 13 23s13-13.4 13-23C27 6.8 21.2 1 14 1Z';

interface PinOptions {
  status?: ReportStatus;
  /** One of the viewer's own jobs: bigger, with an indigo outline. */
  mine?: boolean;
  selected?: boolean;
}

const cache = new Map<string, L.DivIcon>();

/** Teardrop pin in the colour of the report's status. */
export function reportPin({ status = 'submitted', mine = false, selected = false }: PinOptions): L.DivIcon {
  const key = `${status}|${mine}|${selected}`;
  const known = cache.get(key);
  if (known) return known;

  const fill = STATUS_DETAILS[status]?.hex ?? '#61746e';
  const width = selected ? 38 : mine ? 34 : 28;
  const height = Math.round((width / 28) * 38);
  const outline = mine ? '#4f46e5' : '#ffffff';
  const icon = L.divIcon({
    className: '',
    html: `<svg width="${width}" height="${height}" viewBox="0 0 28 38" style="display:block;overflow:visible;filter:drop-shadow(0 2px 2px rgb(0 20 15 / .4))">
      <path d="${PIN_PATH}" fill="${fill}" stroke="${outline}" stroke-width="${mine ? 3 : 2}"/>
      <circle cx="14" cy="14" r="5" fill="#ffffff"/>${mine ? '<circle cx="14" cy="14" r="2.6" fill="#4f46e5"/>' : ''}
    </svg>`,
    iconSize: [width, height],
    iconAnchor: [width / 2, height],
  });
  cache.set(key, icon);
  return icon;
}

/** Round count marker for several reports too close together to tell apart. */
export function clusterPin(count: number): L.DivIcon {
  const size = count < 10 ? 36 : count < 50 ? 42 : 50;
  return L.divIcon({
    className: '',
    html: `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;border-radius:9999px;background:#0d9488;color:#fff;border:3px solid #fff;font:700 13px Inter,sans-serif;box-shadow:0 2px 6px rgb(0 20 15 / .4)">${count}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export interface Cluster<T> {
  key: string;
  lat: number;
  lng: number;
  items: T[];
}

/**
 * Groups points that would land in the same `cell`-pixel square at this zoom.
 * Plain grid grouping: cheap enough to redo on every zoom for a few hundred
 * points, and it keeps a country-wide view readable.
 */
export function clusterPoints<T extends { latitude: number; longitude: number }>(
  points: T[],
  zoom: number,
  cell = 56
): Cluster<T>[] {
  const cells = new Map<string, Cluster<T>>();
  for (const point of points) {
    const p = L.CRS.EPSG3857.latLngToPoint(L.latLng(point.latitude, point.longitude), zoom);
    const key = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`;
    const cluster = cells.get(key);
    if (cluster) {
      cluster.items.push(point);
      cluster.lat += (point.latitude - cluster.lat) / cluster.items.length;
      cluster.lng += (point.longitude - cluster.lng) / cluster.items.length;
    } else {
      cells.set(key, { key, lat: point.latitude, lng: point.longitude, items: [point] });
    }
  }
  return [...cells.values()];
}