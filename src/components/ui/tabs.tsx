/**
 * A row of tabs with a highlight that slides to the chosen one, and the panel
 * that belongs to a tab.
 */
import React, { useRef } from 'react';
import { cn } from '@/lib/utils';
import { useGlide } from '@/hooks/use-glide';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
  /** Icon-only tab: the label is still read out and shown as a tooltip. */
  iconOnly?: boolean;
}

export interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group. */
  label: string;
  /**
   * `tabs` swaps panels (pair with <TabPanel>); `filter` narrows a list or
   * switches a view that stays in place.
   */
  kind?: 'tabs' | 'filter';
  size?: 'sm' | 'md';
  className?: string;
}

const tabId = (group: string, value: string) => `${group}-tab-${value}`;
const panelId = (group: string, value: string) => `${group}-panel-${value}`;

/** Segmented control whose highlight glides to the selected option. */
export function Tabs<T extends string>({
  items, value, onChange, label, kind = 'filter', size = 'md', className,
}: TabsProps<T>) {
  const { containerRef, indicatorStyle } = useGlide<HTMLDivElement>(
    `${value}|${items.map((i) => `${i.label}${i.count ?? ''}`).join()}`
  );
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const group = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const isTabs = kind === 'tabs';
  // With nothing chosen yet, the first option is where Tab lands.
  const focusable = items.some((i) => i.value === value) ? value : items[0]?.value;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const index = items.findIndex((i) => i.value === value);
    const last = items.length - 1;
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (index === last ? 0 : index + 1)
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (index <= 0 ? last : index - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].value);
    buttons.current[items[next].value]?.focus();
  };

  return (
    <div
      ref={containerRef}
      role={isTabs ? 'tablist' : 'radiogroup'}
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        'relative inline-flex max-w-full items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1',
        className
      )}
    >
      <span
        aria-hidden="true"
        style={indicatorStyle}
        className="glide rounded-lg bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-200"
      />
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              buttons.current[item.value] = el;
            }}
            type="button"
            role={isTabs ? 'tab' : 'radio'}
            id={isTabs ? tabId(group, item.value) : undefined}
            aria-controls={isTabs ? panelId(group, item.value) : undefined}
            aria-selected={isTabs ? active : undefined}
            aria-checked={isTabs ? undefined : active}
            aria-label={item.iconOnly ? item.label : undefined}
            title={item.iconOnly ? item.label : undefined}
            tabIndex={item.value === focusable ? 0 : -1}
            data-active={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'relative z-10 inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-colors',
              size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3.5 text-sm',
              active ? 'font-semibold text-slate-900' : 'text-slate-500 hover:text-slate-800'
            )}
          >
            {item.icon}
            {!item.iconOnly && <span>{item.label}</span>}
            {item.count !== undefined && (
              <span className={cn('tabular-nums', active ? 'opacity-70' : 'opacity-60')}>
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const TabPanel: React.FC<{
  group: string;
  value: string;
  children: React.ReactNode;
  className?: string;
}> = ({ group, value, children, className }) => {
  const key = group.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <div
      role="tabpanel"
      id={panelId(key, value)}
      aria-labelledby={tabId(key, value)}
      className={className}
    >
      {children}
    </div>
  );
};
