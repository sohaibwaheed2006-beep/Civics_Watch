/**
 * Small photos of a report. A click opens the photo large; one that cannot be
 * loaded says so.
 */
import React, { useState } from 'react';
import { Eye, ImageIcon, ImageOff } from 'lucide-react';
import { ReportAttachment } from '@/types/report';
import { Modal } from '@/components/ui/modal';
import { formatDateTime, formatFileSize } from '@/lib/formatters';
import { cn } from '@/lib/utils';

export interface PhotoGalleryProps {
  photos: ReportAttachment[];
}

/**
 * Photos attached to a report. A photo that fails to load says so: a stock
 * picture in its place would pass for evidence.
 */
export const PhotoGallery: React.FC<PhotoGalleryProps> = ({ photos }) => {
  const [active, setActive] = useState<ReportAttachment | null>(null);
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  if (!photos || photos.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-500">
        <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
        No photos were attached to this report.
      </p>
    );
  }
  const single = photos.length === 1;

  return (
    <>
      <ul className={cn('grid gap-3', !single && 'grid-cols-2 sm:grid-cols-3')}>
        {photos.map((photo, i) => (
          <li key={photo.id}>
            {broken[photo.id] ? (
              <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 p-3 text-center text-xs text-slate-500">
                <ImageOff className="h-5 w-5" aria-hidden="true" />
                This photo could not be loaded
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setActive(photo)}
                aria-label={`Open photo ${i + 1} of ${photos.length}`}
                className="group relative block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm transition-shadow hover:shadow-md"
              >
                <img
                  src={photo.url}
                  alt=""
                  loading="lazy"
                  onError={() => setBroken((prev) => ({ ...prev, [photo.id]: true }))}
                  className={cn(
                    'w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:group-hover:scale-100',
                    single ? 'max-h-[26rem]' : 'aspect-video'
                  )}
                />
                <span className="absolute inset-0 flex items-center justify-center bg-ink-900/30 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Eye className="h-5 w-5" aria-hidden="true" />
                </span>
              </button>
            )}
          </li>
        ))}
      </ul>

      <Modal
        isOpen={Boolean(active)}
        onClose={() => setActive(null)}
        title={active?.filename || 'Photo'}
        description={active ? `Added ${formatDateTime(active.uploadedAt)}, ${formatFileSize(active.size)}` : undefined}
        size="xl"
      >
        {active && (
          <img src={active.url} alt={active.filename} className="mx-auto max-h-[70dvh] w-auto rounded-lg object-contain" />
        )}
      </Modal>
    </>
  );
};
