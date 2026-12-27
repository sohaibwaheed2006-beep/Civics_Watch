/** The windows for starting a disaster alert by hand and for correcting one. */
import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useRefreshEmergency } from '@/hooks/use-emergency';
import { useToast } from '@/hooks/use-toast';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import { kindDetails, KINDS } from '@/lib/emergency';
import { plural } from '@/lib/formatters';
import { AlertFormData, alertSchema } from '@/schemas/emergency-schema';
import { AdminAlert, EmergencyKind } from '@/types/emergency';
import { Button } from '@/components/ui/button';
import { HoldButton } from '@/components/ui/hold-button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type Errors = Partial<Record<keyof AlertFormData, string>>;

const FOOTER = 'flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end';

/** An alert no official source has reported yet. */
export const StartAlertDialog: React.FC<{ isOpen: boolean; onClose: () => void; accounts: number }> = ({
  isOpen, onClose, accounts,
}) => {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  const [kind, setKind] = useState<EmergencyKind>('flood');
  const [area, setArea] = useState('');
  const [message, setMessage] = useState('');
  const [hours, setHours] = useState('24');
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!isOpen) return;
    setKind('flood');
    setArea('');
    setMessage('');
    setHours('24');
    setErrors({});
  }, [isOpen]);

  const send = useMutation({
    mutationFn: () =>
      emergencyService.startAlert({
        kind,
        area: area.trim(),
        message: message.trim() || undefined,
        hours: Number(hours),
      }),
    onSuccess: () => {
      toast.success('Everybody has a notice in the app. The emails are on their way.', 'Alert sent');
      onClose();
    },
    onError: (err) => toast.error(parseApiError(err).message, 'Not sent'),
    onSettled: refresh,
  });

  // Checked as the press starts, so nobody holds the button for nothing.
  const isComplete = () => {
    const result = alertSchema.safeParse({ kind, area, message, hours: hours ? Number(hours) : undefined });
    const found: Errors = {};
    for (const issue of result.success ? [] : result.error.issues) {
      found[issue.path[0] as keyof AlertFormData] ??= issue.message;
    }
    setErrors(found);
    return result.success;
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Warn everybody by hand"
      description="Only for something the official sources have not reported yet. It goes out at once."
    >
      <div className="space-y-4">
        <Select
          label="Disaster"
          required
          value={kind}
          onChange={(e) => setKind(e.target.value as EmergencyKind)}
          options={KINDS.map((value) => ({ value, label: kindDetails(value).label }))}
          helperText="Its precautions and the emergency numbers are added for you."
        />
        <Input
          label="Area"
          required
          value={area}
          onChange={(e) => setArea(e.target.value)}
          error={errors.area}
          placeholder="For example: Lahore and Sheikhupura"
        />
        <Textarea
          label="Message"
          optional
          rows={4}
          maxLength={700}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          error={errors.message}
          helperText="Leave it empty for the standard message with the disaster and the area."
        />
        <Input
          label="Hours it lasts"
          required
          type="number"
          min={1}
          max={168}
          inputMode="numeric"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          error={errors.hours}
        />
        <p className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900">
          All accounts get a notice in the app, and {plural(accounts, 'account')} an email. It cannot be called back, only
          ended.
        </p>
        <div className={FOOTER}>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <HoldButton canStart={isComplete} onConfirm={() => send.mutate()} isLoading={send.isPending}>
            Hold to warn everybody
          </HoldButton>
        </div>
      </div>
    </Modal>
  );
};

/** Correct the words or the end of a running alert. */
export const EditAlertDialog: React.FC<{ alert: AdminAlert | null; onClose: () => void }> = ({ alert, onClose }) => {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  const [message, setMessage] = useState('');
  const [hours, setHours] = useState('');

  useEffect(() => {
    if (!alert) return;
    setMessage(alert.message);
    setHours('');
  }, [alert]);

  const isChanged = Boolean(alert) && message.trim() !== alert?.message;
  const save = useMutation({
    mutationFn: () =>
      emergencyService.editAlert(alert!.id, {
        message: isChanged ? message.trim() : undefined,
        hours: hours ? Number(hours) : undefined,
      }),
    onSuccess: () => {
      toast.success('The alert has been corrected.');
      onClose();
    },
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: refresh,
  });

  return (
    <Modal
      isOpen={Boolean(alert)}
      onClose={onClose}
      title="Correct the alert"
      description={alert?.announcedAt ? 'The website changes at once. Emails already sent stay as they are.' : alert?.title}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Textarea
          label="Message"
          required
          rows={5}
          minLength={20}
          maxLength={700}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <Input
          label="Let it last this many hours from now"
          optional
          type="number"
          min={1}
          max={168}
          inputMode="numeric"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          helperText="Leave it empty to keep the end as it is."
        />
        <div className={FOOTER}>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={save.isPending} disabled={!isChanged && !hours}>Save changes</Button>
        </div>
      </form>
    </Modal>
  );
};
