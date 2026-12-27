/**
 * The buttons under a call for help. A hospital can accept it, pass it on and
 * close it; the admin can give it to another hospital and close it.
 */
import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ArrowRightLeft, CheckCircle2, HeartPulse } from 'lucide-react';
import { useRefreshEmergency } from '@/hooks/use-emergency';
import { useToast } from '@/hooks/use-toast';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import { isOpenCall } from '@/lib/emergency';
import { Hospital, SosCall } from '@/types/emergency';
import { Button } from '@/components/ui/button';
import { HoldButton } from '@/components/ui/hold-button';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { HospitalPicker } from './hospital-picker';

/** A change to a call: the lists refresh either way, since somebody else may have been faster. */
function useCallChange<V, R>(change: (value: V) => Promise<R>, onDone?: (result: R) => void) {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  return useMutation({
    mutationFn: change,
    onSuccess: onDone,
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: refresh,
  });
}

const ROW = 'flex flex-col gap-2 sm:flex-row sm:flex-wrap';

/**
 * "Help was given": closes the call, with a note for the caller if there is
 * something to say.
 */
const CloseCall: React.FC<{ call: SosCall }> = ({ call }) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const complete = useCallChange(
    () => emergencyService.completeCall(call.id, note.trim() || undefined),
    () => {
      setOpen(false);
      toast.success(`${call.citizenName} has been told.`, 'SOS closed');
    }
  );
  return (
    <>
      <Button
        variant={call.status === 'accepted' ? 'success' : 'outline'}
        onClick={() => {
          setNote('');
          setOpen(true);
        }}
        leftIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
      >
        Help was given
      </Button>
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        size="sm"
        title="Close this SOS?"
        description={`${call.citizenName} gets a notice that it is closed.`}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            complete.mutate(undefined);
          }}
        >
          <Textarea
            label="Note for the caller"
            optional
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="For example: treated in the emergency room, bed 12"
          />
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={complete.isPending}>Close the SOS</Button>
          </div>
        </form>
      </Modal>
    </>
  );
};

/** Answer, pass on, or close. For the hospital that has the call. */
export const HospitalActions: React.FC<{ call: SosCall }> = ({ call }) => {
  const { toast } = useToast();
  const accept = useCallChange(
    () => emergencyService.acceptCall(call.id),
    () => toast.success(`${call.citizenName} has been told that you are helping.`)
  );
  const passOn = useCallChange(
    () => emergencyService.passOnCall(call.id),
    (message) => toast.info(message)
  );
  if (!isOpenCall(call)) return null;
  return (
    <div className={ROW}>
      {call.status === 'sent' ? (
        <Button
          size="lg"
          onClick={() => accept.mutate(undefined)}
          isLoading={accept.isPending}
          leftIcon={<HeartPulse className="h-5 w-5" aria-hidden="true" />}
        >
          We will help
        </Button>
      ) : (
        <CloseCall call={call} />
      )}
      <HoldButton
        size={call.status === 'sent' ? 'lg' : 'md'}
        onConfirm={() => passOn.mutate(undefined)}
        isLoading={passOn.isPending}
        icon={<ArrowRightLeft className="h-4 w-4" aria-hidden="true" />}
      >
        Hold to pass it on
      </HoldButton>
    </div>
  );
};

/** The system gives calls to hospitals; an administrator can still move or close one. */
export const AdminActions: React.FC<{ call: SosCall }> = ({ call }) => {
  const { toast } = useToast();
  const [moving, setMoving] = useState(false);
  const [hospital, setHospital] = useState<Hospital | null>(null);
  const move = useCallChange(
    (id: number) => emergencyService.assignCall(call.id, id),
    (moved) => {
      setMoving(false);
      toast.success(`${moved.hospital?.name ?? 'The hospital'} has the call now.`);
    }
  );
  if (!isOpenCall(call)) return null;
  return (
    <div className={ROW}>
      <Button
        variant="outline"
        onClick={() => {
          setHospital(null);
          setMoving(true);
        }}
        leftIcon={<ArrowRightLeft className="h-4 w-4 text-teal-600" aria-hidden="true" />}
      >
        Move to another hospital
      </Button>
      <CloseCall call={call} />
      <Modal
        isOpen={moving}
        onClose={() => setMoving(false)}
        title="Move to another hospital"
        description="Only hospitals with staff accounts can answer. The caller sees the change."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (hospital) move.mutate(hospital.id);
          }}
        >
          <HospitalPicker value={hospital} onChange={setHospital} connectedOnly />
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setMoving(false)}>Cancel</Button>
            <Button type="submit" disabled={!hospital} isLoading={move.isPending}>Move the call</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
