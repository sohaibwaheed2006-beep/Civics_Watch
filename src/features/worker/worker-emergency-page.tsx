/**
 * The emergency section for workers. Hospital staff have a worker's account
 * too, but see the desk where SOS calls arrive.
 */
import React, { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useEmergencyNow } from '@/hooks/use-emergency';
import { isSoundOn, playCallSound, setSoundOn } from '@/lib/call-sound';
import { isHospitalStaff } from '@/lib/constants';
import { DeviceAlerts } from '@/components/device-alerts';
import { ActiveAlerts, AlertHistory, EmergencyNumbers, SafetyAdvice } from '@/components/emergency/alerts';
import { SosBoard } from '@/components/emergency/sos-board';
import { ErrorPanel } from '@/components/ui/error-panel';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';

/** Where hospital staff answer calls for help. */
const HospitalDesk: React.FC = () => {
  const { user } = useAuth();
  const { data: now } = useEmergencyNow();
  const [sound, setSound] = useState(isSoundOn);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Hospital Portal', href: '/worker/dashboard' }, { label: 'SOS Desk' }]}
        title="SOS Desk"
        description={`${user?.hospitalName ?? 'Your hospital'}. Calls for help from people near you come here by themselves, the most urgent first.`}
        actions={
          <Switch
            label="Sound for new calls"
            showLabel
            checked={sound}
            icon={<Volume2 className="h-3 w-3" aria-hidden="true" />}
            onChange={(on) => {
              setSound(on);
              setSoundOn(on);
              // So the volume can be checked, and the browser allows the next one.
              if (on) playCallSound();
            }}
          />
        }
      />
      <ActiveAlerts alerts={now?.alerts} compact />
      <DeviceAlerts onlyWhileOff />
      <SosBoard viewer="hospital" />
      <AlertHistory />
      <SafetyAdvice />
    </div>
  );
};

/** What a field worker needs to know. Calls for help are not theirs to answer. */
const WorkerView: React.FC = () => {
  const { data: now, isLoading, isError, refetch } = useEmergencyNow();
  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Worker Portal', href: '/worker/dashboard' }, { label: 'Emergency' }]}
        title="Emergency"
        description="Disaster alerts, what to do, and who to phone. Your own safety comes before any repair."
      />
      <EmergencyNumbers />
      {isError && !now ? (
        <ErrorPanel onRetry={refetch} message="The alerts did not load. Check your connection and try again." />
      ) : (
        <SkeletonHandoff loading={isLoading} label="Loading alerts" skeleton={<Skeleton className="h-14 rounded-2xl" />}>
          <ActiveAlerts alerts={now?.alerts} />
        </SkeletonHandoff>
      )}
      <DeviceAlerts onlyWhileOff />
      <AlertHistory />
      <SafetyAdvice />
    </div>
  );
};

export const WorkerEmergencyPage: React.FC = () => {
  const { user } = useAuth();
  return user && isHospitalStaff(user) ? <HospitalDesk /> : <WorkerView />;
};
