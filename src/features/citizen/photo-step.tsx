/**
 * The first step of a new report: take or choose a photo, and what to do when
 * it cannot be used.
 */
import React, { useRef, useState } from 'react';
import { AlertTriangle, Camera, Loader2, MapPin, RefreshCw, ShieldAlert, UploadCloud } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/section-card';
import { CameraCapture } from './camera-capture';

/**
 * Why a photo did not move the person on to the details:
 * - `retake`: the photo itself was turned down, so a different one is needed.
 * - `unavailable`: the check could not run. The photo is fine.
 */
export interface PhotoProblem {
  kind: 'retake' | 'unavailable';
  reason: string;
}

export interface PhotoStepProps {
  preview: string | null;
  /** What is happening right now, or null when idle. */
  progress: string | null;
  problem: PhotoProblem | null;
  error: string | null;
  description: string;
  onPhoto: (file: File) => void;
  onRetry: () => void;
  onFillInMyself: () => void;
  onError: (message: string | null) => void;
}

const TILE =
  'flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors';

export const PhotoStep: React.FC<PhotoStepProps> = ({
  preview, progress, problem, error, description, onPhoto, onRetry, onFillInMyself, onError,
}) => {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const retake = problem?.kind === 'retake';

  return (
    <SectionCard title="Take or upload a photo of the issue" icon={Camera} description={description}>
      {cameraOpen ? (
        <CameraCapture
          onClose={() => setCameraOpen(false)}
          onError={(message) => {
            setCameraOpen(false);
            onError(message);
          }}
          onCapture={(file) => {
            setCameraOpen(false);
            onPhoto(file);
          }}
        />
      ) : progress ? (
        <div role="status" className="space-y-4 rounded-xl border border-teal-200 bg-teal-50/60 p-6">
          {preview && (
            <img
              src={preview}
              alt="The photo you chose"
              className="mx-auto aspect-video w-full max-w-xs rounded-lg border border-teal-200 object-cover"
            />
          )}
          <p className="flex items-center justify-center gap-2 text-center text-sm font-medium text-teal-900">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
            {progress}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {error && (
            <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              {error}
            </p>
          )}

          {problem && (
            <div
              role="alert"
              className={cn(
                'flex items-start gap-3 rounded-xl border p-4 text-xs',
                retake ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-amber-200 bg-amber-50 text-amber-900'
              )}
            >
              {preview ? (
                <img src={preview} alt="The photo you chose" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-bold">
                  {retake ? 'We could not see a problem in this photo' : 'The photo could not be checked just now'}
                </p>
                <p>{problem.reason}</p>
                {retake ? (
                  <p>Get closer, in good light, with the problem filling the frame.</p>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button size="sm" onClick={onFillInMyself}>
                      Fill in the details myself
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={onRetry}
                      leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Try again
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                onError(null);
                setCameraOpen(true);
              }}
              className={cn(TILE, 'border-teal-300 bg-teal-50/40 hover:border-teal-500 hover:bg-teal-50')}
            >
              <Camera className="mb-2.5 h-9 w-9 text-teal-600" aria-hidden="true" />
              <span className="text-sm font-semibold text-slate-800">{retake ? 'Retake the photo' : 'Take a photo'}</span>
              <span className="mt-0.5 text-2xs text-slate-500">Opens your camera</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files[0];
                if (file) onPhoto(file);
              }}
              className={cn(
                TILE,
                dragging ? 'border-teal-500 bg-teal-50' : 'border-slate-300 hover:border-teal-500 hover:bg-slate-50/50'
              )}
            >
              <UploadCloud className="mb-2.5 h-9 w-9 text-teal-600" aria-hidden="true" />
              <span className="text-sm font-semibold text-slate-800">Upload a photo</span>
              <span className="mt-0.5 text-2xs text-slate-500">Choose from your device, or drop it here</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              aria-label="Photo file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Reset first, so picking the same file again still counts.
                e.target.value = '';
                if (file) onPhoto(file);
              }}
            />
          </div>
          <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-2xs text-slate-500">
            <span>JPG, PNG or WebP up to 5 MB</span>
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              Your location is read at the same time
            </span>
          </p>
        </div>
      )}
    </SectionCard>
  );
};
