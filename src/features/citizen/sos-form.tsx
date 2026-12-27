/** The SOS form on the citizen's emergency page. */
import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, Minus, Navigation, Phone, Plus, Siren } from 'lucide-react';
import { useRefreshEmergency } from '@/hooks/use-emergency';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import { formatDistance, NEED_DETAILS } from '@/lib/emergency';
import { cn } from '@/lib/utils';
import { SosField, sosSchema } from '@/schemas/emergency-schema';
import { NearHospital, SosNeed } from '@/types/emergency';
import { HospitalMap, Place } from '@/components/maps/hospital-map';
import { Button } from '@/components/ui/button';
import { HoldButton } from '@/components/ui/hold-button';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/ui/section-card';
import { Textarea } from '@/components/ui/textarea';

const MAX_PEOPLE = 500;

const StepError: React.FC<{ children?: string }> = ({ children }) =>
  children ? <p role="alert" className="text-xs font-medium text-rose-600">{children}</p> : null;

export interface SosFormProps {
  place?: Place;
  onPlace: (lat: number, lng: number) => void;
  locate: () => void;
  locating: boolean;
  locationError: string | null;
  /** Undefined until the place is known. */
  hospitals?: NearHospital[];
  chosen: NearHospital | null;
  onClearChosen: () => void;
  defaultPhone: string;
  /** Goes to a demo hospital, not to a real one. */
  isDemo?: boolean;
  onSent: () => void;
}

/** A call for medical help. As few taps as possible, and nothing sent by accident. */
export const SosForm: React.FC<SosFormProps> = ({
  place, onPlace, locate, locating, locationError, hospitals, chosen, onClearChosen, defaultPhone, isDemo,
  onSent,
}) => {
  const refresh = useRefreshEmergency();
  const [need, setNeed] = useState<SosNeed>();
  const [people, setPeople] = useState(1);
  const [phone, setPhone] = useState(defaultPhone);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Partial<Record<SosField, string>>>({});
  const [slow, setSlow] = useState(false);

  const send = useMutation({
    mutationFn: () =>
      emergencyService.sendSos({
        need: need!,
        peopleCount: people,
        phone: phone.trim(),
        note: note.trim() || undefined,
        latitude: place!.lat,
        longitude: place!.lng,
        hospitalId: chosen?.id,
      }),
    // Also after an error: the call may have arrived although the answer got lost.
    onSettled: refresh,
    onSuccess: onSent,
  });

  // The online server can be asleep; nobody should wait for it in an emergency.
  useEffect(() => {
    if (!send.isPending) {
      setSlow(false);
      return;
    }
    const id = window.setTimeout(() => setSlow(true), 4000);
    return () => window.clearTimeout(id);
  }, [send.isPending]);

  // Checked as the press starts, so nobody holds the button for nothing.
  const isComplete = () => {
    const result = sosSchema.safeParse({ need, peopleCount: people, phone, note, place });
    const found: typeof errors = {};
    for (const issue of result.success ? [] : result.error.issues) {
      found[issue.path[0] as SosField] ??= issue.message;
    }
    setErrors(found);
    return result.success;
  };

  // The closest hospital with somebody here to answer. It gets the call
  // first.
  const nearest = hospitals?.find((h) => h.answersHere);
  const nobodyAnswers = Boolean(hospitals) && !nearest;

  return (
    <SectionCard
      title="Send an SOS to a hospital"
      icon={Siren}
      description="The nearest hospital that answers here gets it at once. If it is busy or does not answer, the next one gets it."
    >
      <div className="space-y-6">
        {isDemo && (
          <p className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              <span className="font-semibold">This is a demo account. No real hospital gets this SOS,</span> only the demo
              hospital, and other testers can read it. In a real emergency phone 1122.
            </span>
          </p>
        )}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">What happened?</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(Object.keys(NEED_DETAILS) as SosNeed[]).map((value) => {
              const { label, icon: Icon } = NEED_DETAILS[value];
              return (
                <label
                  key={value}
                  className={cn(
                    'flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3.5 text-center text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-teal-500 focus-within:ring-offset-2 focus-within:ring-offset-white',
                    need === value
                      ? 'border-rose-500 bg-rose-50 text-rose-800'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                  )}
                >
                  <input
                    type="radio"
                    name="need"
                    value={value}
                    checked={need === value}
                    onChange={() => setNeed(value)}
                    className="sr-only"
                  />
                  <Icon className={cn('h-6 w-6', need === value ? 'text-rose-600' : 'text-slate-400')} aria-hidden="true" />
                  {label}
                </label>
              );
            })}
          </div>
          <StepError>{errors.need}</StepError>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="sos-people" className="block text-sm font-medium text-slate-700">How many people?</label>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" className="sm:h-11 sm:w-11" aria-label="One person less" disabled={people <= 1} onClick={() => setPeople((n) => Math.max(1, n - 1))}>
                <Minus className="h-4 w-4" aria-hidden="true" />
              </Button>
              <div className="w-20">
                <Input
                  id="sos-people"
                  inputMode="numeric"
                  value={people || ''}
                  onChange={(e) => setPeople(Math.min(MAX_PEOPLE, Number(e.target.value.replace(/\D/g, ''))))}
                  className="text-center font-semibold tabular-nums"
                />
              </div>
              <Button variant="outline" size="icon" className="sm:h-11 sm:w-11" aria-label="One person more" disabled={people >= MAX_PEOPLE} onClick={() => setPeople((n) => n + 1)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <StepError>{errors.peopleCount}</StepError>
          </div>
          <Input
            label="Your phone number"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={errors.phone}
            helperText="The hospital calls you on this number"
            leftIcon={<Phone className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <Textarea
          label="What should the hospital know?"
          optional
          rows={2}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={errors.note}
          placeholder="For example: my father is bleeding. Urdu is fine too."
        />

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-700">Where are you?</p>
            <Button
              variant={place ? 'outline' : 'primary'}
              size="sm"
              onClick={locate}
              isLoading={locating}
              leftIcon={<Navigation className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Use my location
            </Button>
          </div>
          {locationError && (
            <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
              {locationError}
            </p>
          )}
          <HospitalMap me={place} hospitals={hospitals ?? []} onPick={onPlace} chosenId={chosen?.id} />
          <p className="text-xs text-slate-500">
            {place
              ? 'Red pin: you. Tap the map to move it. Green crosses: hospitals that answer here.'
              : 'Press the button, or tap the map where you are.'}
          </p>
          <StepError>{errors.place}</StepError>
        </div>

        {chosen ? (
          <p className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
            <span>
              Goes to <span className="font-semibold text-slate-900">{chosen.name}</span>, {formatDistance(chosen.distanceKm)} away.
            </span>
            <Button variant="ghost" size="sm" onClick={onClearChosen}>Let the system choose</Button>
          </p>
        ) : nearest ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
            The nearest hospital that answers here is{' '}
            <span className="font-semibold text-slate-900">{nearest.name}</span>, {formatDistance(nearest.distanceKm)} away.
          </p>
        ) : (
          nobodyAnswers && (
            <p role="alert" className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                <span className="font-semibold">No hospital near you answers here yet. Phone 1122.</span> An SOS from here
                would only reach the CivicWatch administrators.
              </span>
            </p>
          )
        )}

        <div className="space-y-2">
          {send.isError && (
            <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">
              <span className="font-bold">Your SOS was not sent. Phone 1122 now.</span> {parseApiError(send.error).message}
            </p>
          )}
          <HoldButton
            tone="sos"
            size="lg"
            className="h-14 w-full text-base sm:h-14"
            canStart={isComplete}
            onConfirm={() => send.mutate()}
            isLoading={send.isPending}
            holdingLabel="Keep holding to send…"
            icon={<Siren className="h-5 w-5" aria-hidden="true" />}
          >
            {send.isPending ? 'Sending your SOS' : 'Hold to send the SOS'}
          </HoldButton>
          <p role="status" className="text-center text-xs text-slate-500">
            {slow
              ? 'This takes longer than usual. Do not wait for it: phone 1122.'
              : Object.keys(errors).length > 0
                ? 'Fill in what is marked in red first.'
                : 'Press for one second, so it is never sent by accident.'}
          </p>
        </div>
      </div>
    </SectionCard>
  );
};
