/**
 * Things that open under a button: Popover (any content), MenuItem (one line
 * in a menu) and SelectMenu (choose one of a list). They open out of the
 * button that was clicked, and close with Escape or a click elsewhere.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

const GAP = 8;
const EDGE = 12;

interface TriggerProps {
  ref: React.RefObject<HTMLButtonElement>;
  onClick: () => void;
  'aria-expanded': boolean;
  'aria-haspopup': 'dialog' | 'menu' | 'listbox';
}

export interface PopoverProps {
  trigger: (props: TriggerProps, open: boolean) => React.ReactNode;
  children: (close: () => void) => React.ReactNode;
  label: string;
  role?: 'dialog' | 'menu' | 'listbox';
  align?: 'start' | 'end';
  className?: string;
  /** Make the panel at least as wide as its trigger. */
  matchWidth?: boolean;
}

/**
 * Floating panel that grows out of the control that opened it.
 *
 * It opens on whichever side has room, and its transform origin is set to the
 * trigger's own centre, so the motion always points back at what was pressed.
 * Rendered in a portal so no scrolling parent can clip it.
 */
export const Popover: React.FC<PopoverProps> = ({
  trigger, children, label, role = 'dialog', align = 'end', className, matchWidth,
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'closed' | 'open' | 'closing'>('closed');
  // Fixed from the start: a panel still in the page flow would measure as wide
  // as the page and point its origin at the wrong place.
  const [style, setStyle] = useState<React.CSSProperties>({ position: 'fixed', visibility: 'hidden' });

  const place = useCallback(() => {
    const t = triggerRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!t || !panel) return;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    // offsetWidth/Height ignore the entrance scale, unlike getBoundingClientRect.
    const w = Math.max(panel.offsetWidth, matchWidth ? t.width : 0);
    const h = panel.scrollHeight;
    const below = vh - t.bottom - GAP - EDGE;
    const above = t.top - GAP - EDGE;
    const openUp = h > below && above > below;
    const wanted = align === 'end' ? t.right - w : t.left;
    const left = Math.min(Math.max(EDGE, wanted), Math.max(EDGE, vw - w - EDGE));
    const originX = Math.min(Math.max(0, t.left + t.width / 2 - left), w);
    const next: React.CSSProperties & Record<'--origin', string> = {
      position: 'fixed',
      left,
      minWidth: matchWidth ? t.width : undefined,
      maxHeight: Math.max(160, openUp ? above : below),
      ...(openUp ? { bottom: vh - t.top + GAP } : { top: t.bottom + GAP }),
      '--origin': `${originX}px ${openUp ? '100%' : '0%'}`,
    };
    setStyle(next);
  }, [align, matchWidth]);

  const close = useCallback((returnFocus = true) => {
    setState((s) => (s === 'open' ? 'closing' : s));
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    if (state === 'open') place();
  }, [state, place]);

  // Fallback for browsers or settings where the closing animation never runs.
  useEffect(() => {
    if (state !== 'closing') return;
    const id = window.setTimeout(() => setState('closed'), 160);
    return () => window.clearTimeout(id);
  }, [state]);

  useEffect(() => {
    if (state !== 'open') return;
    const first = panelRef.current?.querySelector<HTMLElement>(
      '[aria-selected="true"], [role="menuitem"], [role="option"]'
    );
    (first ?? panelRef.current)?.focus({ preventScroll: true });

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      } else if (e.key === 'Tab' && role !== 'dialog') {
        close();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [state, close, place, role]);

  const onPanelKeyDown = (e: React.KeyboardEvent) => {
    if (role === 'dialog') return;
    const items = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="option"]') ?? []
    );
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === 'ArrowDown' ? (index + 1) % items.length
      : e.key === 'ArrowUp' ? (index - 1 + items.length) % items.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? items.length - 1
      : e.key.length === 1 && e.key !== ' '
        ? items.findIndex((i) => i.textContent?.trim().toLowerCase().startsWith(e.key.toLowerCase()))
      : -1;
    if (next < 0) return;
    e.preventDefault();
    items[next].focus();
  };

  return (
    <>
      {trigger(
        {
          ref: triggerRef,
          onClick: () => (state === 'open' ? close() : setState('open')),
          'aria-expanded': state === 'open',
          'aria-haspopup': role,
        },
        state === 'open'
      )}
      {state !== 'closed' &&
        createPortal(
          <div
            ref={panelRef}
            role={role}
            aria-label={label}
            tabIndex={-1}
            data-closing={state === 'closing'}
            onAnimationEnd={(e) => {
              if (e.target === e.currentTarget && state === 'closing') setState('closed');
            }}
            onKeyDown={onPanelKeyDown}
            style={style}
            className={cn(
              'menu-panel z-[60] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl focus-visible:ring-0 focus-visible:ring-offset-0',
              className
            )}
          >
            {children(() => close())}
          </div>,
          document.body
        )}
    </>
  );
};

export const MenuItem = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: React.ReactNode; tone?: 'default' | 'danger' }
>(({ icon, tone = 'default', className, children, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    role="menuitem"
    className={cn(
      'flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium transition-colors focus-visible:ring-offset-0',
      tone === 'danger'
        ? 'text-rose-700 hover:bg-rose-50 focus-visible:bg-rose-50'
        : 'text-slate-700 hover:bg-slate-100 focus-visible:bg-slate-100',
      className
    )}
    {...props}
  >
    {icon}
    {children}
  </button>
));
MenuItem.displayName = 'MenuItem';

export interface SelectMenuOption<T extends string> {
  value: T;
  label: string;
}

export interface SelectMenuProps<T extends string> {
  label: string;
  value: T;
  options: SelectMenuOption<T>[];
  onChange: (value: T) => void;
  /** The option that means "no filter"; anything else highlights the control. */
  neutralValue?: T;
  /** Print the chosen option rather than the label, for a sort order. */
  showValue?: boolean;
  className?: string;
}

/** Compact single-choice filter built on the origin-aware popover. */
export function SelectMenu<T extends string>({
  label, value, options, onChange, neutralValue, showValue, className,
}: SelectMenuProps<T>) {
  const current = options.find((o) => o.value === value);
  const filtered = neutralValue !== undefined && value !== neutralValue;
  return (
    <Popover
      role="listbox"
      label={label}
      align="start"
      matchWidth
      trigger={(props, open) => (
        <button
          type="button"
          {...props}
          aria-label={`${label}: ${current?.label ?? 'Any'}`}
          className={cn(
            'inline-flex h-11 items-center justify-between gap-2 rounded-xl border px-3.5 text-sm font-medium shadow-xs transition-colors sm:h-10',
            filtered
              ? 'border-teal-500 bg-teal-50 text-teal-800'
              : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400',
            className
          )}
        >
          <span className="truncate">{filtered || showValue ? current?.label : label}</span>
          <ChevronDown
            className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      )}
    >
      {(close) =>
        options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => {
                onChange(option.value);
                close();
              }}
              className={cn(
                'flex min-h-10 w-full items-center justify-between gap-6 rounded-lg px-3 text-left text-sm transition-colors hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:ring-offset-0',
                selected ? 'font-semibold text-slate-900' : 'text-slate-700'
              )}
            >
              {option.label}
              {selected && <Check className="h-4 w-4 text-teal-700" aria-hidden="true" />}
            </button>
          );
        })
      }
    </Popover>
  );
}
