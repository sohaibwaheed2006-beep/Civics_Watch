/**
 * A citizen's emergency section: running alerts with their precautions, the
 * hospitals nearby, and the form that sends an SOS. While a call is open, it
 * takes the place of the form.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Hospital as HospitalIcon, MapPin } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { EMERGENCY_KEY, useEmergencyNow } from '@/hooks/use-emergency';
import { useMyLocation } from '@/hooks/use-my-location';
import { emergencyService } from '@/services/emergency-service';
import { isDemoAccount } from '@/lib/demo-accounts';
import { inShort, SOS_STATUS_DETAILS } from '@/lib/emergency';
import { formatDateTime } from '@/lib/formatters';
import { NearHospital } from '@/types/emergency';
import { DeviceAlerts } from '@/components/device-alerts';
import { ActiveAlerts, AlertHistory, EmergencyNumbers, SafetyAdvice } from '@/components/emergency/alerts';
import { HospitalCredit, HospitalList } from '@/components/emergency/hospital-list';
import { Place } from '@/components/maps/hospital-map';
import { Badge } from '@/components/ui/badge';
import { ErrorPanel } from '@/components/ui/error-panel';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { RowsSkeleton, Skeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { MySos } from './my-sos';
import { SosForm } from './sos-form';

export const CitizenEmergencyPage: React.FC = () => {
  const { user } = useAuth();
  const { data: now, isLoading, isError, refetch } = useEmergencyNow();
  const [place, setPlace] = useState<Place>();
  const [chosen, setChosen] = useState<NearHospital | null>(null);
  const formRef = useRef<HTMLDivElement>(null);

  const onPlace = useCallback((lat: number, lng: number) => {
    setPlace({ lat, lng });
    setChosen(null);
  }, []);
  const { locate, locating, error: locationError } = useMyLocation(onPlace);
  const showForm = () => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Allowed before: find the place at once. Otherwise the button asks.
  useEffect(() => {
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((permission) => permission.state === 'granted' && locate())
      .catch(() => undefined);
  }, [locate]);

  const call = now?.mySos ?? null;
  // Hospitals are looked up around the call, or around the chosen place.
  const around = call ? { lat: call.latitude, lng: call.longitude } : place;
  const hospitals = useQuery({
    queryKey: [EMERGENCY_KEY, 'nearby', around?.lat, around?.lng],
    queryFn: () => emergencyService.getNearbyHospitals(around!.lat, around!.lng),
    enabled: Boolean(around),
  });
  const { data: earlier } = useQuery({
    queryKey: [EMERGENCY_KEY, 'sos', 'closed'],
    queryFn: () => emergencyService.getCalls(false, 1, 5),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Citizen Portal', href: '/citizen/dashboard' }, { label: 'Emergency & SOS' }]}
        title="Emergency & SOS"
        description="Disaster alerts and what to do, hospitals near you, and help with one button."
      />
      <EmergencyNumbers />

      {isError && !now ? (
        <ErrorPanel
          title="The SOS page did not load"
          message="Phone 1122 if you need help now. Then check your connection and try again."
          onRetry={refetch}
        />
      ) : (
        <SkeletonHandoff
          loading={isLoading}
          label="Loading the emergency page"
          skeleton={
            <div className="space-y-6">
              <Skeleton className="h-14 rounded-2xl" />
              <Skeleton className="h-[32rem] rounded-2xl" />
            </div>
          }
        >
          <div className="space-y-6">
            <ActiveAlerts alerts={now?.alerts} />
            <div className="grid items-start gap-6 lg:grid-cols-5">
              <div ref={formRef} className="scroll-mt-20 space-y-6 lg:col-span-3">
                {call ? (
                  <MySos call={call} />
                ) : (
                  <SosForm
                    place={place}
                    onPlace={onPlace}
                    locate={locate}
                    locating={locating}
                    locationError={locationError}
                    hospitals={hospitals.data}
                    chosen={chosen}
                    onClearChosen={() => setChosen(null)}
                    defaultPhone={user?.phone ?? ''}
                    isDemo={isDemoAccount(user)}
                    onSent={showForm}
                  />
                )}
                {Boolean(earlier?.data.length) && (
                  <SectionCard title="Your earlier calls" icon={History}>
                    <ul className="-my-3 divide-y divide-slate-100">
                      {earlier?.data.map((c) => (
                        <li key={c.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800">{inShort(c)}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {formatDateTime(c.createdAt)}
                              {c.hospital && `, ${c.hospital.name}`}
                            </p>
                          </div>
                          <Badge size="sm" variant={SOS_STATUS_DETAILS[c.status].badge}>
                            {SOS_STATUS_DETAILS[c.status].label}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </SectionCard>
                )}
              </div>

              <div className="space-y-6 lg:col-span-2">
                <SectionCard title="Hospitals near you" icon={HospitalIcon} description="Nearest first.">
                  {!around ? (
                    <p className="flex items-start gap-2.5 text-sm text-slate-600">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                      Press “Use my location” or tap the map, and the hospitals around you show up here.
                    </p>
                  ) : hospitals.isError ? (
                    <ErrorPanel onRetry={hospitals.refetch} message="The hospitals did not load. Phone 1122 if you need help now." />
                  ) : hospitals.isLoading ? (
                    <RowsSkeleton rows={4} className="border-0 shadow-none" />
                  ) : hospitals.data?.length ? (
                    <HospitalList
                      hospitals={hospitals.data}
                      chosenId={chosen?.id}
                      onChoose={
                        call
                          ? undefined
                          : (h) => {
                              setChosen(h);
                              showForm();
                            }
                      }
                    />
                  ) : (
                    <p className="text-sm text-slate-600">We know no hospital within 150 km of this place. Phone 1122.</p>
                  )}
                  <HospitalCredit />
                </SectionCard>
                <DeviceAlerts onlyWhileOff />
                <AlertHistory />
              </div>
            </div>
            <SafetyAdvice />
          </div>
        </SkeletonHandoff>
      )}
    </div>
  );
};
