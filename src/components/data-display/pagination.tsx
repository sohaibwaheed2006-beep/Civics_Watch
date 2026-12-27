/**
 * Buttons for the pages of a long list. Many pages are shortened with "…".
 * Hidden when there is only one page.
 */
import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
}

function pageList(current: number, total: number): (number | 'gap')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i > 0 && p - sorted[i - 1] > 1 ? (['gap', p] as const) : [p]));
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage, totalPages, totalItems, pageSize = 10, onPageChange,
}) => {
  if (totalPages <= 1) return null;
  const from = (currentPage - 1) * pageSize + 1;
  const to = Math.min(currentPage * pageSize, totalItems ?? currentPage * pageSize);

  return (
    <nav aria-label="Pages" className="flex flex-col items-center justify-between gap-4 pt-6 sm:flex-row">
      <p className="text-sm text-slate-500 tabular-nums">
        {totalItems !== undefined ? `Showing ${from} to ${to} of ${totalItems}` : `Page ${currentPage} of ${totalPages}`}
      </p>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        {/* Page numbers need more room than a phone has. */}
        <span className="min-w-24 text-center text-sm font-semibold tabular-nums sm:hidden">
          Page {currentPage} of {totalPages}
        </span>
        {pageList(currentPage, totalPages).map((page, i) =>
          page === 'gap' ? (
            <span key={`gap-${i}`} className="hidden px-1 text-slate-500 sm:inline" aria-hidden="true">…</span>
          ) : (
            <button
              key={page}
              type="button"
              onClick={() => onPageChange(page)}
              aria-label={`Page ${page}`}
              aria-current={page === currentPage ? 'page' : undefined}
              className={cn(
                'hidden h-10 min-w-10 rounded-lg px-2 text-sm font-medium tabular-nums transition-colors sm:block',
                page === currentPage ? 'bg-teal-600 font-semibold text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              {page}
            </button>
          )
        )}
        <Button
          variant="outline"
          size="icon"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
};
