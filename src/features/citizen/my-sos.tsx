/**
 * The citizen's own open SOS: how far it is, which hospital has it, messages,
 * and a way to cancel it.
 */
import React from 'react';
import { useMutation } from '@tanstack/react-query';
import { Check, Navigation, Phone, PhoneCall, Siren } from 'lucide-react';
import { useRefreshEmergency } from '@/hooks/use-emergency';
import { useToast } from '@/hooks/use-toast';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import { clockTime, formatDistance, telHref } from '@/lib/emergency';
import { directionsUrl } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { SosCall } from '@/types/emergency';
import { SosDetails } from '@/components/emergency/sos-details';
import { buttonClasses } from '@/components/ui/button';
import { HoldButton } from '@/components/ui/hold-button';
import { SectionCard } from '@/components/ui/section-card';

/** Sent, given to a hospital, answered. */
const Steps: React.FC<{ call: SosCall }> = ({ call }) => {
  const steps = [
    { label: 'Sent', done: true },
    { label: 'With a hospital', done: Boolean(call.hospital) },
    { label: 'Answered', done: call.status === 'accepted' },
  ];
  return (
    <ol className="flex" aria-label="Progress of your SOS">
      {steps.map((step, i) => (
        <li key={step.label} className="flex-1 text-center">
          <span className="flex items-center">
            <span className={cn('h-0.5 flex-1', i === 0 ? 'bg-transparent' : step.done ? 'bg-emerald-500' : 'bg-slate-200')} />
            <span
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold',
                step.done ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-300'
              )}
            >
              {step.done ? <Check className="h-4 w-4" aria-hidden="true" /> : i + 1}
            </span>
            <span
              className={cn(
                'h-0.5 flex-1',
                i === steps.length - 1 ? 'bg-transparent' : steps[i + 1].done ? 'bg-emerald-500' : 'bg-slate-200'
              )}
            />
          </span>
          <span className={cn('mt-1.5 block text-xs', step.done ? 'font-semibold text-slate-900' : 'text-slate-500')}>
            {step.label}
            <span className="sr-only">{step.done ? ', done' : ', not yet'}</span>
          </span>
        </li>
      ))}
    </ol>
  );
};

/** What the citizen should know this very moment. */
const Now: React.FC<{ call: SosCall }> = ({ call }) => {
  const { hospital } = call;
  if (call.status === 'accepted') {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <p className="text-base font-bold">{hospital?.name ?? 'A hospital'} is helping you.</p>
        <p className="mt-1">
          {call.workerName ?? 'Somebody'} answered. Keep your phone free and stay where you are safe.
        </p>
      </div>
    );
  }
  if (hospital && !call.escalatedAt) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="text-base font-bold">{hospital.name} has your SOS.</p>
        <p className="mt-1">
          Waiting for an answer.
          {call.passesOnAt && ` If nobody answers by ${clockTime(call.passesOnAt)}, the next hospital gets it by itself.`} If
          it is life or death, also phone 1122 now.
        </p>
      </div>
    );
  }
  return (
    <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
      <p className="text-base font-bold">No hospital has answered. Phone 1122 now.</p>
      <p className="mt-1">Do not wait for this page. The administrators have been told too.</p>
      <a href={telHref('1122')} className={buttonClasses('danger', 'md', 'mt-3')}>
        <PhoneCall className="h-4 w-4" aria-hidden="true" />
        Call 1122
      </a>
    </div>
  );
};

/** The citizen's open call, live. */
export const MySos: React.FC<{ call: SosCall }> = ({ call }) => {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  const { hospital } = call;
  const cancel = useMutation({
    mutationFn: () => emergencyService.cancelCall(call.id),
    onSuccess: () => toast.success('The hospital has been told.', 'SOS cancelled'),
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: refresh,
  });

  return (
    <SectionCard title="Your SOS" icon={Siren} description="This page updates by itself. You can close it and come back.">
      <SosDetails
        call={call}
        viewer="citizen"
        actions={
          <div className="space-y-4">
            <Steps call={call} />
            <Now call={call} />
            <div className="flex flex-wrap items-center gap-2">
              {hospital?.phone && (
                <a href={telHref(hospital.phone)} className={buttonClasses('outline', 'md')}>
                  <Phone className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  Call the hospital
                </a>
              )}
              {hospital && (
                <a
                  href={directionsUrl(hospital.latitude, hospital.longitude)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClasses('outline', 'md')}
                >
                  <Navigation className="h-4 w-4 text-teal-600" aria-hidden="true" />
                  Directions ({formatDistance(hospital.distanceKm)})
                </a>
              )}
              <HoldButton onConfirm={() => cancel.mutate()} isLoading={cancel.isPending}>
                Hold to cancel the SOS
              </HoldButton>
            </div>
          </div>
        }
      />
    </SectionCard>
  );
};
