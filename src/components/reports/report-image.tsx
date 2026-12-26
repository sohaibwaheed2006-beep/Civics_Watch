import React, { useState } from 'react';
import { Report } from '@/types/report';
import { getCategoryCoverImage, handleImageFallback } from '@/lib/category-images';
import { cn } from '@/lib/utils';

export interface ReportImageProps {
  report: Report;
  className?: string;
  /** Say so when the picture stands in for a photo nobody took. */
  tag?: boolean;
}

/** The report's own photo, or a labelled picture of its category. */
export const ReportImage: React.FC<ReportImageProps> = ({ report, className, tag = true }) => {
  const own = report.photos?.[0]?.url ?? report.coverPhotoUrl ?? null;
  const [failed, setFailed] = useState<string | null>(null);
  const real = own !== null && failed !== own;
  return (
    <span className={cn('relative block overflow-hidden bg-slate-100', className)}>
      <img
        src={real ? own : getCategoryCoverImage(report.category)}
        alt=""
        loading="lazy"
        onError={(e) => (real ? setFailed(own) : handleImageFallback(e, report.category))}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:group-hover:scale-100"
      />
      {!real && tag && (
        <span className="absolute bottom-2 right-2 rounded-full bg-ink-900/75 px-2 py-0.5 text-2xs font-medium text-ink-200">
          Sample photo
        </span>
      )}
    </span>
  );
};
