/** The filters above a list of reports. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ReportCategory, ReportPriority, StatusFilter } from '@/types/report';
import { CATEGORY_DETAILS, PRIORITY_DETAILS, STATUS_DETAILS, STATUS_GROUPS } from '@/lib/constants';

/** Addresses can be typed by hand; anything unknown counts as "all". */
const oneOf = <T extends string>(value: string | null, known: Record<T, unknown>): T | 'all' =>
  value && value in known ? (value as T) : 'all';

/** `urgent` is the default for staff; everyone else starts with the newest. */
export const SORTS = {
  urgent: { label: 'Most Urgent', sortBy: 'urgency', sortOrder: 'desc' },
  newest: { label: 'Newest First', sortBy: 'createdAt', sortOrder: 'desc' },
  oldest: { label: 'Oldest First', sortBy: 'createdAt', sortOrder: 'asc' },
} as const;
export type SortKey = keyof typeof SORTS;

/** What needs someone's attention, on top of the status filter. */
export const ATTENTION = { unassigned: 'Needs a Worker', overdue: 'Past Deadline' } as const;
export type AttentionKey = keyof typeof ATTENTION;

export type ViewMode = 'grid' | 'table';

export interface ListDefaults {
  sort?: SortKey;
  status?: StatusFilter;
  view?: ViewMode;
}

const KNOWN_STATUS = { all: null, ...STATUS_DETAILS, ...STATUS_GROUPS };

export interface ListFilters {
  search: string;
  status: StatusFilter;
  category: ReportCategory | 'all';
  priority: ReportPriority | 'all';
  department: string;
  attention: AttentionKey | 'all';
  sort: SortKey;
  view: ViewMode;
  page: number;
}

/**
 * Report list filters, kept in the address bar so a filtered list survives a
 * refresh, can be shared, and comes back intact with the Back button.
 */
export function useListFilters(defaults: ListDefaults = {}) {
  const defaultStatus = defaults.status ?? 'all';
  const defaultSort = defaults.sort ?? 'newest';
  const defaultView = defaults.view ?? 'grid';
  const [params, setParams] = useSearchParams();
  const urlSearch = params.get('search') ?? '';
  const [searchText, setSearchText] = useState(urlSearch);
  const lastPushed = useRef(urlSearch);

  const filters: ListFilters = {
    search: urlSearch,
    status: (params.get('status') ?? '') in KNOWN_STATUS ? (params.get('status') as StatusFilter) : defaultStatus,
    category: oneOf(params.get('category'), CATEGORY_DETAILS),
    priority: oneOf(params.get('priority'), PRIORITY_DETAILS),
    department: params.get('department') ?? 'all',
    attention: oneOf(params.get('attention'), ATTENTION),
    sort: (params.get('sort') ?? '') in SORTS ? (params.get('sort') as SortKey) : defaultSort,
    view: params.get('view') === 'grid' || params.get('view') === 'table' ? (params.get('view') as ViewMode) : defaultView,
    page: Math.max(1, Number(params.get('page')) || 1),
  };

  const update = useCallback(
    (patch: Partial<Record<keyof ListFilters, string | number>>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          // Any change other than paging starts again from the first page.
          if (!('page' in patch) && !('view' in patch)) next.delete('page');
          // Only what differs from a fresh page goes in the address.
          const usual: Record<string, string> = {
            search: '', page: '1', sort: defaultSort, status: defaultStatus, view: defaultView,
          };
          for (const [key, value] of Object.entries(patch)) {
            if (String(value) === (usual[key] ?? 'all')) next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace: !('page' in patch) }
      );
    },
    [setParams, defaultSort, defaultStatus, defaultView]
  );

  // Typing settles for a moment before it becomes a request.
  useEffect(() => {
    if (searchText.trim() === urlSearch) return;
    const id = window.setTimeout(() => {
      lastPushed.current = searchText.trim();
      update({ search: searchText.trim() });
    }, 300);
    return () => window.clearTimeout(id);
  }, [searchText, urlSearch, update]);

  // The address changed from outside the box (header search, Back button).
  useEffect(() => {
    if (urlSearch !== lastPushed.current) {
      lastPushed.current = urlSearch;
      setSearchText(urlSearch);
    }
  }, [urlSearch]);

  const reset = useCallback(() => {
    setSearchText('');
    lastPushed.current = '';
    setParams(
      (prev) => {
        const view = prev.get('view');
        return new URLSearchParams(view ? { view } : {});
      },
      { replace: true }
    );
  }, [setParams]);

  const active =
    Boolean(filters.search) ||
    filters.status !== defaultStatus || filters.category !== 'all' || filters.priority !== 'all' ||
    filters.department !== 'all' || filters.attention !== 'all';

  return { filters, searchText, setSearchText, update, reset, active };
}

export type ListFiltersState = ReturnType<typeof useListFilters>;