/**
 * The big map with every report: filters above it, a pin for each report in
 * the colour of its status, one round marker where many are close together,
 * and a card for the report that was clicked.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, MapContainerProps, Marker, useMap, useMapEvents } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { ArrowRight, Filter, MapPin, Maximize, Navigation, RotateCcw, X } from 'lucide-react';
import { Report, ReportCategory, ReportPriority, StatusFilter } from '@/types/report';
import {
  CATEGORY_DETAILS, CATEGORY_ORDER, DEFAULT_MAP_CONFIG, matchesStatus, PRIORITY_DETAILS, PRIORITY_ORDER,
  STATUS_DETAILS, STATUS_GROUPS, STATUS_ORDER,
} from '@/lib/constants';
import { formatCategoryShort, formatCoordinates, formatDate, plural } from '@/lib/formatters';
import { prefersReducedMotion } from '@/lib/motion';
import { PriorityBadge } from '@/components/data-display/priority-badge';
import { StatusBadge } from '@/components/data-display/status-badge';
import { ReportImage } from '@/components/reports/report-image';
import { Button, buttonClasses } from '@/components/ui/button';
import { SelectMenu } from '@/components/ui/menu';
import { Switch } from '@/components/ui/switch';
import { BaseLayer } from './base-layer';
import { clusterPin, clusterPoints, reportPin } from './pins';

export interface IssueMapProps {
  reports: Report[];
  baseDetailRoute: string;
  /** On the worker map: pins for this worker's jobs are larger and outlined. */
  highlightWorkerId?: string;
  /** What the map shows before anyone touches the filters. */
  defaultStatus?: StatusFilter;
}

/** The choices of a filter, with "all" as the first one. */
const withAll = <T extends string>(all: string, values: readonly T[], label: (v: T) => string) => [
  { value: 'all', label: all },
  ...values.map((value) => ({ value: value as string, label: label(value) })),
];
const STATUSES = [
  { value: 'all', label: 'All Statuses' },
  { value: 'open', label: STATUS_GROUPS.open.label },
  ...STATUS_ORDER.map((s) => ({ value: s as string, label: STATUS_DETAILS[s].label })),
];
const CATEGORIES = withAll('All Categories', CATEGORY_ORDER, (c) => CATEGORY_DETAILS[c].shortLabel);
const PRIORITIES = withAll('All Priorities', PRIORITY_ORDER, (p) => PRIORITY_DETAILS[p].label);

/** The smallest part of the map that holds all these reports. */
const boundsOf = (reports: Report[]) => L.latLngBounds(reports.map((r) => [r.latitude, r.longitude]));

/** "My Location" and "Show All", in the corner of the map. */
const MapButtons: React.FC<{ reports: Report[]; onLocateError: (message: string) => void }> = ({
  reports, onLocateError,
}) => {
  const map = useMap();
  const [locating, setLocating] = useState(false);
  const animate = !prefersReducedMotion();

  const locate = () => {
    if (!navigator.geolocation) {
      onLocateError('This browser cannot share your location.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        map.setView([pos.coords.latitude, pos.coords.longitude], 15, { animate });
      },
      () => {
        setLocating(false);
        onLocateError('Your location could not be read. Check the location permission for this site.');
      },
      { timeout: 10000 }
    );
  };

  return (
    <div className="absolute right-3 top-3 z-[500] flex flex-col items-end gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={locate}
        isLoading={locating}
        leftIcon={<Navigation className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />}
        className="shadow-md"
      >
        My Location
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={reports.length === 0}
        onClick={() => map.fitBounds(boundsOf(reports), { padding: [48, 48], maxZoom: 16, animate })}
        leftIcon={<Maximize className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />}
        className="shadow-md"
      >
        Show All
      </Button>
    </div>
  );
};

/**
 * The pins. They are grouped again after every zoom; a click on a group zooms
 * into it.
 */
const Pins: React.FC<{
  reports: Report[];
  selectedId?: string;
  isMine: (r: Report) => boolean;
  onSelect: (r: Report | null) => void;
}> = ({ reports, selectedId, isMine, onSelect }) => {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()), click: () => onSelect(null) });

  const clusters = useMemo(
    // Past this zoom pins are far enough apart to stand alone.
    () => clusterPoints(reports, zoom, zoom >= 17 ? 1 : 56),
    [reports, zoom]
  );

  return (
    <>
      {clusters.map((cluster) => {
        if (cluster.items.length > 1) {
          return (
            <Marker
              key={`c-${cluster.key}`}
              position={[cluster.lat, cluster.lng]}
              icon={clusterPin(cluster.items.length)}
              title={`${cluster.items.length} reports here. Zoom in.`}
              alt={`${cluster.items.length} reports`}
              eventHandlers={{
                click: () => {
                  const target = Math.max(map.getBoundsZoom(boundsOf(cluster.items).pad(0.2)), zoom + 2);
                  map.setView([cluster.lat, cluster.lng], Math.min(target, 18), {
                    animate: !prefersReducedMotion(),
                  });
                },
              }}
            />
          );
        }
        const report = cluster.items[0];
        const selected = report.id === selectedId;
        const mine = isMine(report);
        return (
          <Marker
            key={report.id}
            position={[report.latitude, report.longitude]}
            icon={reportPin({ status: report.status, mine, selected })}
            zIndexOffset={selected ? 1000 : mine ? 500 : 0}
            title={report.title}
            alt={`${report.title}, ${STATUS_DETAILS[report.status]?.label ?? report.status}`}
            eventHandlers={{ click: () => onSelect(report) }}
          />
        );
      })}
    </>
  );
};

/** Leaflet caches its size; tell it when the page lays out differently. */
const KeepSized: React.FC = () => {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
};

export const IssueMap: React.FC<IssueMapProps> = ({
  reports, baseDetailRoute, highlightWorkerId, defaultStatus = 'all',
}) => {
  const [selected, setSelected] = useState<Report | null>(null);
  const [status, setStatus] = useState<StatusFilter>(defaultStatus);
  const [category, setCategory] = useState<ReportCategory | 'all'>('all');
  const [priority, setPriority] = useState<ReportPriority | 'all'>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);

  const isMine = useCallback(
    (r: Report) => Boolean(highlightWorkerId) && String(r.assignedWorkerId) === String(highlightWorkerId),
    [highlightWorkerId]
  );
  const matching = useMemo(
    () =>
      reports.filter(
        (r) =>
          matchesStatus(r.status, status) &&
          (category === 'all' || r.category === category) &&
          (priority === 'all' || r.priority === priority)
      ),
    [reports, status, category, priority]
  );
  const mineCount = useMemo(() => matching.filter(isMine).length, [matching, isMine]);
  const visible = useMemo(() => (onlyMine ? matching.filter(isMine) : matching), [matching, onlyMine, isMine]);
  const filtered = status !== defaultStatus || category !== 'all' || priority !== 'all' || onlyMine;

  // Open on the reports themselves. The country-wide view is for an empty map.
  const [start] = useState<MapContainerProps>(() => ({
    attributionControl: false,
    ...(visible.length > 0
      ? { bounds: boundsOf(visible), boundsOptions: { padding: [40, 40], maxZoom: 15 } }
      : { center: [DEFAULT_MAP_CONFIG.lat, DEFAULT_MAP_CONFIG.lng], zoom: DEFAULT_MAP_CONFIG.zoom }),
  }));

  // A report hidden by a filter should not keep its card open.
  const shown = selected && visible.some((r) => r.id === selected.id) ? selected : null;

  const usedStatuses = useMemo(() => {
    const present = new Set(visible.map((r) => r.status));
    return STATUS_ORDER.filter((s) => present.has(s));
  }, [visible]);

  return (
    <div className="flex h-[calc(100dvh-13rem)] min-h-[32rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-slate-200 px-4 py-3">
        <p className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <Filter className="h-4 w-4 text-teal-600" aria-hidden="true" />
          Map Filters
          <span aria-live="polite" className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs text-slate-600 tabular-nums">
            {plural(visible.length, 'issue')} shown
          </span>
        </p>
        {highlightWorkerId && (
          <Switch checked={onlyMine} onChange={setOnlyMine} label={`Only my jobs (${mineCount})`} showLabel />
        )}
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          <SelectMenu label="Status" value={status as string} options={STATUSES} showValue neutralValue="all"
            onChange={(value) => setStatus(value as StatusFilter)} />
          <SelectMenu label="Category" value={category as string} options={CATEGORIES} showValue neutralValue="all"
            onChange={(value) => setCategory(value as ReportCategory | 'all')} />
          <SelectMenu label="Priority" value={priority as string} options={PRIORITIES} showValue neutralValue="all"
            onChange={(value) => setPriority(value as ReportPriority | 'all')} />
          {filtered && (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setStatus(defaultStatus);
                setCategory('all');
                setPriority('all');
                setOnlyMine(false);
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      <div className="relative isolate min-h-0 flex-1">
        <MapContainer {...start} className="h-full w-full">
          <BaseLayer />
          <KeepSized />
          <Pins reports={visible} selectedId={shown?.id} isMine={isMine} onSelect={setSelected} />
          <MapButtons reports={visible} onLocateError={setLocateError} />
        </MapContainer>

        {locateError && (
          <div
            role="alert"
            className="absolute left-14 right-32 top-3 z-[600] flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 shadow-md sm:right-auto sm:max-w-sm"
          >
            {locateError}
            <button type="button" onClick={() => setLocateError(null)} aria-label="Dismiss message" className="rounded p-1">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {visible.length === 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 z-[500] mx-auto w-fit max-w-[80%] -translate-y-1/2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-center text-sm font-medium text-slate-700 shadow-lg">
            {reports.length === 0 ? 'Nothing has been reported yet.' : 'No issues match these filters.'}
          </p>
        )}

        {!shown && usedStatuses.length > 0 && (
          <ul
            aria-label="Pin colours"
            className="absolute bottom-3 left-3 z-[500] hidden flex-wrap gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-2xs font-medium text-slate-700 shadow-sm sm:flex"
          >
            {usedStatuses.map((s) => (
              <li key={s} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_DETAILS[s].hex }} aria-hidden="true" />
                {STATUS_DETAILS[s].label}
              </li>
            ))}
          </ul>
        )}

        {shown && (
          <SelectedCard
            key={shown.id}
            report={shown}
            mine={isMine(shown)}
            href={`${baseDetailRoute}/${shown.id}`}
            onClose={() => setSelected(null)}
          />
        )}
      </div>
    </div>
  );
};

/** The report that was clicked, in short, with the way to its page. */
const SelectedCard: React.FC<{ report: Report; mine: boolean; href: string; onClose: () => void }> = ({
  report, mine, href, onClose,
}) => (
  <section
    aria-label="Selected report"
    className="slide-in-from-left-4 fade-in animate-in absolute inset-x-3 bottom-3 z-[600] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:bottom-auto sm:left-14 sm:right-auto sm:top-3 sm:w-80"
  >
    <div className="relative mb-3 hidden sm:block">
      <ReportImage report={report} className="aspect-video rounded-xl border border-slate-200" />
      <span className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
        <StatusBadge status={report.status} size="sm" />
        <PriorityBadge priority={report.priority} size="sm" />
      </span>
    </div>
    <button
      type="button"
      onClick={onClose}
      aria-label="Close details"
      className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:text-slate-800 sm:right-5 sm:top-5 sm:h-8 sm:w-8 sm:bg-white sm:shadow-sm"
    >
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
    <div className="mb-2 flex flex-wrap gap-1.5 pr-10 sm:hidden">
      <StatusBadge status={report.status} size="sm" />
      <PriorityBadge priority={report.priority} size="sm" />
    </div>
    {mine && (
      <span className="mb-1.5 inline-block rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-2xs font-semibold text-indigo-700">
        Assigned to you
      </span>
    )}
    <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{report.title}</h3>
    {report.description && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{report.description}</p>}
    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
      <p className="flex items-center gap-1.5">
        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{report.address || formatCoordinates(report.latitude, report.longitude)}</span>
      </p>
      <p className="flex items-center justify-between gap-3 text-2xs">
        <span>{formatCategoryShort(report.category)}</span>
        <span>{formatDate(report.createdAt)}</span>
      </p>
    </div>
    <Link to={href} className={buttonClasses('primary', 'sm', 'mt-3 w-full')}>
      Open Details
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  </section>
);
