/**
 * One call for help: what happened, where, which hospital has it, and the
 * messages. The same for citizen, hospital and admin.
 */
import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Navigation, Phone, Send } from 'lucide-react';
import { useRefreshEmergency } from '@/hooks/use-emergency';
import { useToast } from '@/hooks/use-toast';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import {
  clockTime, formatDistance, inShort, isOpenCall, SOS_STATUS_DETAILS, telHref, URGENCY_DETAILS,
} from '@/lib/emergency';
import { formatDateTime, formatRelativeTime } from '@/lib/formatters';
import { directionsUrl } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { SosCall, SosEvent } from '@/types/emergency';
import { HospitalMap } from '@/components/maps/hospital-map';
import { Badge } from '@/components/ui/badge';
import { Button, buttonClasses } from '@/components/ui/button';
import { FIELD_CLASS } from '@/components/ui/field';

export type SosViewer = 'citizen' | 'hospital' | 'admin';

const Message: React.FC<{ event: SosEvent; mine: boolean }> = ({ event, mine }) => (
  <li className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
    <div
      className={cn(
        'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm',
        mine ? 'rounded-br-md bg-teal-600 text-white' : 'rounded-bl-md bg-slate-100 text-slate-800'
      )}
    >
      <p className={cn('text-2xs font-semibold', mine ? 'text-white/85' : 'text-slate-500')}>
        {mine ? 'You' : event.name}, {clockTime(event.createdAt)}
      </p>
      <p className="mt-0.5 whitespace-pre-wrap break-words leading-relaxed">{event.body}</p>
    </div>
  </li>
);

/** Everything that happened with a call, and the messages in between. */
const Thread: React.FC<{ call: SosCall; viewer: SosViewer }> = ({ call, viewer }) => (
  <ol className="space-y-3" aria-live="polite" aria-label="What happened so far">
    {call.events.map((event) =>
      event.kind === 'message' ? (
        <Message key={event.id} event={event} mine={event.by === viewer} />
      ) : (
        <li key={event.id} className="flex items-baseline gap-2.5 text-xs text-slate-600">
          <span
            aria-hidden="true"
            className={cn(
              'h-2 w-2 shrink-0 rounded-full',
              event.kind === 'unanswered' ? 'bg-rose-500'
              : event.kind === 'accepted' || event.kind === 'completed' ? 'bg-emerald-500'
              : 'bg-teal-500'
            )}
          />
          <span className="min-w-0 flex-1 break-words">{event.body}</span>
          <time dateTime={event.createdAt} className="shrink-0 text-2xs tabular-nums text-slate-500">
            {clockTime(event.createdAt)}
          </time>
        </li>
      )
    )}
  </ol>
);

/** Write to the other side while the call is open. */
const MessageForm: React.FC<{ call: SosCall; viewer: SosViewer }> = ({ call, viewer }) => {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  const [text, setText] = useState('');
  const send = useMutation({
    mutationFn: () => emergencyService.writeMessage(call.id, text.trim()),
    onSuccess: () => setText(''),
    onError: (err) => toast.error(parseApiError(err).message, 'Not sent'),
    onSettled: refresh,
  });
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && !send.isPending) send.mutate();
      }}
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={500}
        aria-label={viewer === 'citizen' ? 'Message to the hospital' : 'Message to the caller'}
        placeholder={viewer === 'citizen' ? 'Write to the hospital' : 'Write to the caller'}
        className={cn(FIELD_CLASS, 'h-11 min-w-0 flex-1 px-3.5')}
      />
      <Button type="submit" className="sm:h-11" disabled={!text.trim()} isLoading={send.isPending} leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}>
        Send
      </Button>
    </form>
  );
};

const Fact: React.FC<React.PropsWithChildren<{ label: string; className?: string }>> = ({ label, className, children }) => (
  <div className={cn('min-w-0', className)}>
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="mt-0.5 break-words text-sm font-medium text-slate-900">{children}</dd>
  </div>
);

export interface SosDetailsProps {
  call: SosCall;
  viewer: SosViewer;
  /** What this viewer can do about it. */
  actions?: React.ReactNode;
}

/** One call for help: who, where, how bad, who has it, and the talk about it. */
export const SosDetails: React.FC<SosDetailsProps> = ({ call, viewer, actions }) => {
  const isOpen = isOpenCall(call);
  const urgency = URGENCY_DETAILS[call.urgency];
  const status = SOS_STATUS_DETAILS[call.status];
  const { hospital } = call;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {viewer !== 'citizen' && <Badge variant={urgency.badge} size="sm">{urgency.label}</Badge>}
          <Badge variant={status.badge} size="sm">{status.label}</Badge>
          <span className="text-xs text-slate-500" title={formatDateTime(call.createdAt)}>
            {formatRelativeTime(call.createdAt)}
          </span>
        </div>
        <h3 className="mt-2 text-lg font-bold text-slate-900">{inShort(call)}</h3>
        {viewer !== 'citizen' && call.summary && (
          <p className="mt-1 text-sm text-slate-700">
            <span className="font-semibold">In short:</span> {call.summary}
          </p>
        )}
      </div>

      {actions}

      {viewer !== 'citizen' && isOpen && call.status === 'sent' && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {call.passesOnAt
            ? `If nobody answers by ${clockTime(call.passesOnAt)}, the next hospital gets this call by itself.`
            : 'Every hospital nearby that answers here was asked. Phone the caller, or call 1122 for them.'}
        </p>
      )}

      <dl className="grid gap-4 sm:grid-cols-2">
        {viewer !== 'citizen' && (
          <>
            <Fact label="Caller">{call.citizenName}</Fact>
            <Fact label="Phone">
              <a href={telHref(call.phone)} className={buttonClasses('outline', 'sm', 'mt-1')}>
                <Phone className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                Call {call.phone}
              </a>
            </Fact>
          </>
        )}
        {call.note && (
          <Fact label={viewer === 'citizen' ? 'Your note' : 'In their own words'} className="sm:col-span-2">
            <span className="whitespace-pre-wrap font-normal">{call.note}</span>
          </Fact>
        )}
        {viewer === 'admin' && (
          <Fact label="Hospital">
            {hospital ? `${hospital.name}, ${formatDistance(hospital.distanceKm)} away` : 'None'}
          </Fact>
        )}
        {viewer !== 'citizen' && call.workerName && (
          <Fact label={call.acceptedAt ? 'Answered by' : 'Given to'}>{call.workerName}</Fact>
        )}
      </dl>

      {viewer !== 'citizen' && (
        <div className="space-y-2">
          <HospitalMap
            me={{ lat: call.latitude, lng: call.longitude }}
            hospitals={hospital ? [hospital] : []}
            heightClassName="h-52"
          />
          <a
            href={directionsUrl(call.latitude, call.longitude)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses('outline', 'sm')}
          >
            <Navigation className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
            Directions to the caller
          </a>
        </div>
      )}

      <div className="space-y-4 border-t border-slate-100 pt-5">
        <Thread call={call} viewer={viewer} />
        {isOpen && (hospital || viewer !== 'citizen') && <MessageForm call={call} viewer={viewer} />}
      </div>
    </div>
  );
};
