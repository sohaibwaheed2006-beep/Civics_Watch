/**
 * Grey shapes that stand where content will appear, so the page does not
 * jump. SkeletonHandoff fades from the shapes to the content.
 */
import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export const Skeleton: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => (
  <div aria-hidden="true" className={cn('skeleton rounded-md', className)} {...props} />
);

export interface SkeletonHandoffProps {
  loading: boolean;
  /** Placeholder with the same outline as the content it stands in for. */
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Announced to screen readers while loading. */
  label?: string;
}

/**
 * Crossfades from a skeleton to the real content in the same grid cell.
 * Content that is already cached renders straight away with no animation.
 */
export const SkeletonHandoff: React.FC<SkeletonHandoffProps> = ({
  loading, skeleton, children, className, label = 'Loading',
}) => {
  const wasLoading = useRef(loading);
  const [leaving, setLeaving] = useState(false);
  const fresh = !loading && (leaving || wasLoading.current);

  useEffect(() => {
    if (wasLoading.current && !loading) {
      setLeaving(true);
      const id = window.setTimeout(() => setLeaving(false), 280);
      wasLoading.current = loading;
      return () => window.clearTimeout(id);
    }
    wasLoading.current = loading;
  }, [loading]);

  return (
    <div className={cn('handoff', className)} aria-busy={loading}>
      {!loading && (
        <div className="handoff-content" data-fresh={fresh}>
          {children}
        </div>
      )}
      {(loading || leaving) && (
        <div className="handoff-skeleton" data-leaving={leaving && !loading}>
          {loading && <span className="sr-only" role="status">{label}</span>}
          {skeleton}
        </div>
      )}
    </div>
  );
};

/** Same outline as <ReportCard>. */
const ReportCardSkeleton: React.FC = () => (
  <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
    <Skeleton className="aspect-[16/9] rounded-none" />
    <div className="space-y-3 p-5">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-5 w-4/5" />
      <Skeleton className="h-4 w-3/5" />
      <div className="flex justify-between border-t border-slate-100 pt-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-14" />
      </div>
    </div>
  </div>
);

export const CardGridSkeleton: React.FC<{ count?: number; className?: string }> = ({
  count = 6,
  className = 'grid gap-5 sm:grid-cols-2 xl:grid-cols-3',
}) => (
  <div className={className}>
    {Array.from({ length: count }, (_, i) => (
      <ReportCardSkeleton key={i} />
    ))}
  </div>
);

export const RowsSkeleton: React.FC<{ rows?: number; className?: string }> = ({ rows = 6, className }) => (
  <div className={cn('divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-sm', className)}>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex items-center gap-4 px-4 py-4">
        <Skeleton className="h-10 w-10 shrink-0" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3.5 w-1/3" />
        </div>
        <Skeleton className="h-6 w-20" />
      </div>
    ))}
  </div>
);

/** Same outline as a row of <StatCard>. */
export const StatCardsSkeleton: React.FC<{ count?: number; className?: string }> = ({
  count = 4,
  className = 'grid grid-cols-2 gap-4 lg:grid-cols-4',
}) => (
  <div className={className}>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
        <div className="space-y-2.5">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-7 w-12" />
        </div>
        <Skeleton className="hidden h-10 w-10 rounded-xl sm:block" />
      </div>
    ))}
  </div>
);
