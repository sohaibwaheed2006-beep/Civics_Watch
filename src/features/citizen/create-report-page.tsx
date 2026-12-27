/**
 * A new report in two steps. First a photo: the server looks at it and
 * suggests the category, a title and a description, and the device says where
 * it is. Then the details: everything can be corrected before it is sent.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Camera, CheckCircle2, Info, MapPin, Send } from 'lucide-react';
import { createReportSchema, CreateReportFormData } from '@/schemas/report-schema';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { aiService } from '@/services/ai-service';
import { geocodingService } from '@/services/geocoding-service';
import { reportService } from '@/services/report-service';
import { parseApiError } from '@/lib/api-errors';
import { CATEGORY_DETAILS } from '@/lib/constants';
import { prepareImageForUpload } from '@/lib/image';
import { reportPath } from '@/lib/navigation';
import { scrollToTop } from '@/lib/scroll-engine';
import { cn } from '@/lib/utils';
import { ReportCategory } from '@/types/report';
import { LocationPicker } from '@/components/maps/location-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Magnetic } from '@/components/ui/magnetic';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Textarea } from '@/components/ui/textarea';
import { PhotoProblem, PhotoStep } from './photo-step';

const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// A sleeping server can take most of a minute on its first request.
const SLOW_AFTER_MS = 8000;

interface Coords {
  lat: number;
  lng: number;
}

/** A fresh reading each time, so an earlier place is never reused. */
const detectLocation = (): Promise<Coords | null> =>
  new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });

/** Fills in the pin and the address from where the device is. */
async function describePlace(coords: Coords | null, hint?: string | null): Promise<Partial<CreateReportFormData>> {
  // Without a reading the pin stays unset, so nobody files a report in the
  // middle of the default map by accident.
  if (!coords) return hint ? { address: hint } : {};
  const address = await geocodingService.reverseGeocode(coords.lat, coords.lng);
  return { latitude: coords.lat, longitude: coords.lng, ...(address ? { address } : {}) };
}

export const CreateReportPage: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const wanted = params.get('category') as ReportCategory | null;
  // Set when the person picked a category on the dashboard.
  const picked = wanted && wanted in CATEGORY_DETAILS ? wanted : null;

  const [step, setStep] = useState<'photo' | 'details'>('photo');
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [problem, setProblem] = useState<PhotoProblem | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [suggested, setSuggested] = useState(false);
  // Found during the photo step, applied once the fields it fills exist.
  const [pendingFill, setPendingFill] = useState<Partial<CreateReportFormData> | null>(null);
  const lastCoords = useRef<Coords | null>(null);
  const lastMove = useRef(0);

  const {
    register, handleSubmit, control, watch, setValue, reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateReportFormData>({
    resolver: zodResolver(createReportSchema),
    defaultValues: {
      title: '', description: '', category: picked ?? 'road_damage', latitude: undefined, longitude: undefined, address: '',
    },
  });
  const latitude = watch('latitude');
  const longitude = watch('longitude');
  const hasPin = typeof latitude === 'number' && typeof longitude === 'number';

  useEffect(() => () => {
    // The preview takes memory until it is given back.
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  useEffect(() => {
    if (step !== 'details' || !pendingFill) return;
    for (const [key, value] of Object.entries(pendingFill)) {
      if (value !== undefined && value !== null) {
        setValue(key as keyof CreateReportFormData, value as never, { shouldValidate: true });
      }
    }
    setPendingFill(null);
  }, [step, pendingFill, setValue]);

  const showDetails = (fill: Partial<CreateReportFormData>, fromPhoto: boolean) => {
    setSuggested(fromPhoto);
    setPendingFill(fill);
    setStep('details');
    scrollToTop();
  };

  // Step 1. Only a photo that shows a problem leads on to the details.
  const checkPhoto = async (original: File) => {
    setPhotoError(null);
    setProblem(null);
    setSubmitError(null);

    // Shrinks large phone photos and converts HEIC where the browser can.
    const file = await prepareImageForUpload(original);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setPhotoError('That file type does not work here. Use a JPG, PNG or WebP photo.');
      return;
    }
    if (file.size > MAX_SIZE) {
      setPhotoError('That photo is larger than 5 MB. Choose a smaller one.');
      return;
    }

    if (file !== photo) {
      setPhoto(file);
      setPreview(URL.createObjectURL(file));
    }
    setProgress('Reading the photo and your location…');
    const slow = window.setTimeout(
      () => setProgress('Still working. The first photo of the day can take up to a minute…'),
      SLOW_AFTER_MS
    );
    const [result, coords] = await Promise.all([aiService.analyzePhoto(file), detectLocation()]);
    window.clearTimeout(slow);
    lastCoords.current = coords;

    if (result.status !== 'detected') {
      setProgress(null);
      setProblem({ kind: result.status, reason: result.reason });
      return;
    }
    const { category, title, description, locationHint } = result.data;
    const place = await describePlace(coords, locationHint);
    setProgress(null);
    // What the person chose beats what the photo suggests.
    showDetails({ category: picked ?? category, title, description, ...place }, true);
  };

  // When the photo could not be checked, people can still write everything
  // themselves.
  const fillInMyself = async () => {
    setProblem(null);
    setProgress('Finding your address…');
    const place = await describePlace(lastCoords.current);
    setProgress(null);
    showDetails(place, false);
  };

  const startOver = () => {
    setPhoto(null);
    setPreview(null);
    setProblem(null);
    setPhotoError(null);
    setSubmitError(null);
    setPendingFill(null);
    lastCoords.current = null;
    reset();
    setStep('photo');
  };

  // The pin was moved: look up the address of the new place.
  const movePin = async (lat: number, lng: number) => {
    setValue('latitude', lat, { shouldValidate: true });
    setValue('longitude', lng, { shouldValidate: true });
    // Only the latest move may name the address.
    const move = ++lastMove.current;
    const address = await geocodingService.reverseGeocode(lat, lng);
    if (address && move === lastMove.current) setValue('address', address, { shouldValidate: true });
  };

  // Step 2. Creates the report, then opens its page.
  const onSubmit = async (data: CreateReportFormData) => {
    if (!user) return;
    setSubmitError(null);
    // Title and description may be left blank, but the API needs both.
    const title = data.title?.trim() || CATEGORY_DETAILS[data.category].label;
    const description = data.description?.trim() || 'See the attached photo.';
    try {
      const { report, failedPhotos } = await reportService.createReport({
        ...data, title, description, photos: photo ? [photo] : [],
      });
      queryClient.invalidateQueries({ queryKey: ['citizen-reports'] });
      queryClient.invalidateQueries({ queryKey: ['map-reports'] });
      if (failedPhotos > 0) {
        toast.warning('Your report was sent, but the photo did not upload.', 'Sent without the photo');
      } else {
        toast.success('The city has it. You will hear from us when something changes.', 'Report sent');
      }
      navigate(reportPath('citizen', report.id), { replace: true });
    } catch (err) {
      setSubmitError(parseApiError(err).message);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Citizen Portal', href: '/citizen/dashboard' }, { label: 'Report an Issue' }]}
        title="Report a Neighborhood Issue"
        description="Take a photo, check the details and send it. Nothing is sent until you confirm."
      />
      <Steps current={step} />

      {step === 'photo' ? (
        <PhotoStep
          preview={preview}
          progress={progress}
          problem={problem}
          error={photoError}
          description={
            picked
              ? `Reporting: ${CATEGORY_DETAILS[picked].label}. You can change this in the next step.`
              : 'A clear photo is enough to start. Most of the details can be filled in from it.'
          }
          onPhoto={(file) => void checkPhoto(file)}
          onRetry={() => photo && void checkPhoto(photo)}
          onFillInMyself={() => void fillInMyself()}
          onError={setPhotoError}
        />
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="page-enter space-y-6" noValidate>
          <p className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs leading-relaxed text-teal-900">
            <Info className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
            {suggested
              ? 'These details were suggested from your photo and can be wrong. Check them and change anything that does not fit.'
              : 'Pick what is wrong and add a few words if you like. Your photo goes with it.'}
          </p>

          <SectionCard title="1. Issue & Photo" icon={Camera}>
            <div className="space-y-5">
              {preview && (
                <img
                  src={preview}
                  alt="The photo you are sending"
                  className="aspect-video w-full max-w-sm rounded-xl border border-slate-200 object-cover"
                />
              )}
              <div>
                <p id="category-label" className="mb-2 text-sm font-medium text-slate-700">
                  Category <span className="text-rose-600" aria-hidden="true">*</span>
                </p>
                <Controller
                  control={control}
                  name="category"
                  render={({ field }) => (
                    <div role="radiogroup" aria-labelledby="category-label" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                      {(Object.keys(CATEGORY_DETAILS) as ReportCategory[]).map((category) => (
                        <CategoryOption
                          key={category}
                          category={category}
                          selected={field.value === category}
                          onSelect={() => field.onChange(category)}
                        />
                      ))}
                    </div>
                  )}
                />
                {errors.category && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">{errors.category.message}</p>
                )}
              </div>
              <Input label="Title" optional error={errors.title?.message} {...register('title')} />
              <Textarea label="Description" optional rows={4} error={errors.description?.message} {...register('description')} />
            </div>
          </SectionCard>

          <SectionCard title="2. Location" icon={MapPin}>
            <div className="space-y-4">
              {!hasPin && (
                <p className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
                  <MapPin className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  Your location could not be read. Tap the map to put the pin where the problem is.
                </p>
              )}
              <LocationPicker
                latitude={latitude}
                longitude={longitude}
                onChange={movePin}
                error={errors.latitude || errors.longitude ? 'Put the pin on the map before sending.' : undefined}
              />
              <Input label="Street Address or Landmark" optional error={errors.address?.message} {...register('address')} />
            </div>
          </SectionCard>

          {submitError && (
            <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              {submitError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <Button
              variant="outline"
              onClick={startOver}
              disabled={isSubmitting}
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Start over
            </Button>
            <Magnetic className="flex sm:inline-flex">
              <Button
                type="submit"
                size="lg"
                className="w-full"
                isLoading={isSubmitting}
                leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
              >
                Confirm & Submit Report
              </Button>
            </Magnetic>
          </div>
        </form>
      )}
    </div>
  );
};

/** Which of the two steps is open. */
const Steps: React.FC<{ current: 'photo' | 'details' }> = ({ current }) => (
  <ol className="flex items-center gap-3 text-xs font-semibold">
    {(['photo', 'details'] as const).map((step, i) => {
      const here = step === current;
      const done = current === 'details' && i === 0;
      return (
        <li key={step} aria-current={here ? 'step' : undefined} className="flex items-center gap-3">
          {i > 0 && <span className={cn('h-px w-8', here ? 'bg-teal-600' : 'bg-slate-300')} aria-hidden="true" />}
          <span className={cn('flex items-center gap-1.5', here || done ? 'text-teal-700' : 'text-slate-500')}>
            <span
              aria-hidden="true"
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full',
                here ? 'bg-teal-600 text-white' : done ? 'bg-teal-100 text-teal-700' : 'bg-slate-200 text-slate-600'
              )}
            >
              {done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
            </span>
            {step === 'photo' ? 'Upload photo' : 'Review & confirm'}
          </span>
        </li>
      );
    })}
  </ol>
);

/** One category to choose, with its explanation. */
const CategoryOption: React.FC<{ category: ReportCategory; selected: boolean; onSelect: () => void }> = ({
  category, selected, onSelect,
}) => {
  const { label, description } = CATEGORY_DETAILS[category];
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'flex flex-col items-start rounded-xl border p-3 text-left transition-all',
        selected
          ? 'border-teal-600 bg-teal-50/80 shadow-xs ring-2 ring-teal-500/20'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      )}
    >
      <span className="mb-1.5 flex w-full items-start justify-between gap-1">
        <span className={cn('text-xs font-semibold', selected ? 'text-teal-900' : 'text-slate-800')}>{label}</span>
        {selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />}
      </span>
      <span className="line-clamp-2 text-2xs leading-relaxed text-slate-500">{description}</span>
    </button>
  );
};
