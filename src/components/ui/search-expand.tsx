/**
 * The search in the header and above lists. With `shortcut`, the "/" key
 * opens it from anywhere on the page.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SearchExpandProps {
  value: string;
  onChange: (value: string) => void;
  /** Accessible name, for example "Search reports". */
  label: string;
  placeholder?: string;
  /** Called on Enter. */
  onSubmit?: (value: string) => void;
  /** Focus with the "/" key from anywhere on the page. */
  shortcut?: boolean;
  /** Tailwind width when open. */
  openClassName?: string;
  className?: string;
}

/**
 * A search icon that opens into a field. It stays open while it holds a query,
 * so an active filter is never hidden behind an icon.
 */
export const SearchExpand: React.FC<SearchExpandProps> = ({
  value, onChange, label, placeholder = label, onSubmit, shortcut = false,
  openClassName = 'w-64', className,
}) => {
  const [open, setOpen] = useState(Boolean(value));
  const inputRef = useRef<HTMLInputElement>(null);
  const expanded = open || Boolean(value);

  const expand = () => {
    setOpen(true);
    inputRef.current?.focus();
  };

  useEffect(() => {
    if (!shortcut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      if (e.key !== '/' || typing || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      setOpen(true);
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcut]);

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(value);
      }}
      className={cn(
        'relative flex h-11 max-w-full items-center overflow-hidden rounded-xl border transition-[width,border-color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none focus-within:border-teal-500 sm:h-10',
        expanded
          ? cn('border-slate-300 bg-white', openClassName)
          : 'w-11 border-transparent bg-transparent hover:bg-slate-100 sm:w-10',
        className
      )}
    >
      <button
        type="button"
        onClick={expand}
        tabIndex={expanded ? -1 : 0}
        aria-label={label}
        aria-expanded={expanded}
        title={shortcut ? `${label} ( / )` : label}
        className="absolute left-0 top-0 flex h-full w-11 items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 focus-visible:ring-inset focus-visible:ring-offset-0 sm:w-10"
      >
        <Search className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
      <input
        ref={inputRef}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        value={value}
        tabIndex={expanded ? 0 : -1}
        aria-hidden={!expanded}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          onChange('');
          setOpen(false);
          e.currentTarget.blur();
        }}
        aria-label={label}
        placeholder={placeholder}
        className={cn(
          'h-full w-full min-w-0 bg-transparent pl-11 pr-10 text-sm text-slate-900 placeholder-slate-400 outline-none transition-opacity duration-200 focus-visible:ring-0 focus-visible:ring-offset-0 sm:pl-10',
          expanded ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-inset focus-visible:ring-offset-0"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </form>
  );
};
