/**
 * Search field, filters and sorting above a list of reports. What was chosen
 * is kept in the address (hooks/use-list-filters).
 */
import React from 'react';
import { LayoutGrid, List, RotateCcw, Search, X } from 'lucide-react';
import {
  CATEGORY_DETAILS, CATEGORY_ORDER, PRIORITY_DETAILS, PRIORITY_ORDER, STATUS_DETAILS, STATUS_GROUPS,
  STATUS_ORDER,
} from '@/lib/constants';
import { ATTENTION, AttentionKey, ListFiltersState, SortKey, SORTS } from '@/hooks/use-list-filters';
import { Department } from '@/types/department';
import { StatusGroup } from '@/types/report';
import { Button } from '@/components/ui/button';
import { FIELD_CLASS } from '@/components/ui/field';
import { SelectMenu } from '@/components/ui/menu';
import { Tabs } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

export interface ReportFiltersProps {
  state: ListFiltersState;
  /** Stages offered above the single statuses, such as "All Open". */
  groups: StatusGroup[];
  /** Attention filters offered to staff. */
  attention?: AttentionKey[];
  departments?: Department[];
}

const options = <T extends string>(any: string, values: readonly T[], label: (value: T) => string) => [
  { value: 'all', label: any },
  ...values.map((value) => ({ value: value as string, label: label(value) })),
];

const CATEGORIES = options('All Categories', CATEGORY_ORDER, (c) => CATEGORY_DETAILS[c].shortLabel);
const PRIORITIES = options('All Priorities', PRIORITY_ORDER, (p) => PRIORITY_DETAILS[p].label);
const SORT_OPTIONS = (Object.keys(SORTS) as SortKey[]).map((value) => ({ value, label: SORTS[value].label }));

/** The card above every report list: search, filters, order and layout. */
export const ReportFilters: React.FC<ReportFiltersProps> = ({ state, groups, attention, departments }) => {
  const { filters, searchText, setSearchText, update, reset, active } = state;
  const statuses = [
    { value: 'all', label: 'All Statuses' },
    ...groups.map((g) => ({ value: g as string, label: STATUS_GROUPS[g].label })),
    ...STATUS_ORDER.map((s) => ({ value: s as string, label: STATUS_DETAILS[s].label })),
  ];
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div role="search" className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            aria-label="Search this list"
            placeholder="Search by title, description, address or ID"
            className={cn(FIELD_CLASS, 'h-11 pl-10 pr-11 sm:h-10')}
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <Tabs
          label="Layout"
          size="sm"
          className="shrink-0"
          value={filters.view}
          onChange={(view) => update({ view })}
          items={[
            { value: 'grid', label: 'Cards', icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" />, iconOnly: true },
            { value: 'table', label: 'Table', icon: <List className="h-4 w-4" aria-hidden="true" />, iconOnly: true },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <SelectMenu label="Status" value={filters.status as string} options={statuses} showValue neutralValue="all"
          onChange={(status) => update({ status })} />
        {attention && (
          <SelectMenu label="Attention" value={filters.attention as string} showValue neutralValue="all"
            options={options('Any Attention', attention, (a) => ATTENTION[a])}
            onChange={(value) => update({ attention: value })} />
        )}
        <SelectMenu label="Category" value={filters.category as string} options={CATEGORIES} showValue neutralValue="all"
          onChange={(category) => update({ category })} />
        <SelectMenu label="Priority" value={filters.priority as string} options={PRIORITIES} showValue neutralValue="all"
          onChange={(priority) => update({ priority })} />
        {departments && (
          <SelectMenu label="Department" value={filters.department} showValue neutralValue="all"
            options={[
              { value: 'all', label: 'All Departments' },
              ...departments.map((d) => ({ value: String(d.id), label: d.name })),
            ]}
            onChange={(department) => update({ department })} />
        )}
        {active && (
          <Button variant="ghost" size="sm" onClick={reset} leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}>
            Clear Filters
          </Button>
        )}
        <SelectMenu label="Sort by" value={filters.sort} options={SORT_OPTIONS} showValue className="sm:ml-auto"
          onChange={(sort) => update({ sort })} />
      </div>
    </div>
  );
};
