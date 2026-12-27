/**
 * The box "Pop-ups on this device" with its switch. The work behind it is in
 * lib/device-alerts.ts. With `onlyWhileOff` it disappears once pop-ups are
 * on.
 */
import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { parseApiError } from '@/lib/api-errors';
import { DeviceState, readDeviceState, turnDeviceOff, turnDeviceOn } from '@/lib/device-alerts';
import { Switch } from '@/components/ui/switch';

const KEY = ['device-alerts'];

const TEXT: Record<DeviceState, string> = {
  off: 'Disaster alerts, SOS messages and announcements can pop up here, even when CivicWatch is closed.',
  on: 'Disaster alerts, SOS messages and announcements pop up here, even when CivicWatch is closed. On a computer, the browser itself has to be running.',
  blocked:
    'This browser blocks notifications from CivicWatch. Click the icon left of the web address, allow notifications, and load the page again.',
  'install-first':
    'On an iPhone or iPad: tap Share, then “Add to Home Screen”. Open CivicWatch from there, and you can switch it on here.',
  unsupported: 'This browser cannot show pop-ups. You still get every alert here and by email.',
};

/** The switch for pop-ups in this browser. */
export const DeviceAlerts: React.FC<{ onlyWhileOff?: boolean }> = ({ onlyWhileOff = false }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: state } = useQuery({ queryKey: KEY, queryFn: readDeviceState, staleTime: 0 });
  const change = useMutation({
    mutationFn: (on: boolean) => (on ? turnDeviceOn() : turnDeviceOff()),
    onSuccess: (next) => {
      queryClient.setQueryData(KEY, next);
      if (next === 'on') toast.success('You will see the next alert on this device.', 'Pop-ups are on');
    },
    onError: (err) => toast.error(parseApiError(err).message, 'Not changed'),
  });

  if (!state || (onlyWhileOff && (state === 'on' || state === 'unsupported'))) return null;
  const canChange = state === 'on' || state === 'off';
  return (
    <section
      aria-label="Pop-ups on this device"
      className="flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:items-center sm:p-5"
    >
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
        <BellRing className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-slate-900">Pop-ups on this device</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{TEXT[state]}</p>
      </div>
      {canChange && (
        <Switch
          label="Pop-ups on this device"
          checked={state === 'on'}
          disabled={change.isPending}
          onChange={(on) => change.mutate(on)}
        />
      )}
    </section>
  );
};
