/** The Hospitals tab of the admin's emergency section. */
import React, { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Hospital as HospitalIcon, Pencil, Plus, Search, UserPlus } from 'lucide-react';
import { useDebounce } from '@/hooks/use-debounce';
import { EMERGENCY_KEY, useRefreshEmergency } from '@/hooks/use-emergency';
import { useToast } from '@/hooks/use-toast';
import { emergencyService } from '@/services/emergency-service';
import { parseApiError } from '@/lib/api-errors';
import { plural } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { HospitalFormData, hospitalSchema } from '@/schemas/emergency-schema';
import { Hospital } from '@/types/emergency';
import { Pagination } from '@/components/data-display/pagination';
import { HospitalCredit } from '@/components/emergency/hospital-list';
import { LocationPicker } from '@/components/maps/location-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorPanel } from '@/components/ui/error-panel';
import { FIELD_CLASS } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { RowsSkeleton, SkeletonHandoff } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { AddWorkerDialog } from '../add-worker-dialog';

const PAGE_SIZE = 10;

/** Which hospitals people see, and which have somebody to answer an SOS. Only to look at when `locked`. */
export const HospitalsTab: React.FC<{ locked: boolean }> = ({ locked }) => {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<'connected' | 'all'>('connected');
  const [page, setPage] = useState(1);
  // `null` is closed, 'new' is the empty form.
  const [editing, setEditing] = useState<Hospital | 'new' | null>(null);
  const [staffing, setStaffing] = useState<Hospital | null>(null);
  const search = useDebounce(text.trim(), 300);

  const { data, isLoading, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: [EMERGENCY_KEY, 'hospitals', search, filter, page],
    queryFn: () =>
      emergencyService.getHospitals({ search, connected: filter === 'connected' || undefined, page, limit: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });
  const setActive = useMutation({
    mutationFn: (h: Hospital) => emergencyService.editHospital(h.id, { isActive: !h.isActive }),
    onSuccess: (h) => toast.success(h.isActive ? `${h.name} is shown again.` : `${h.name} is hidden and gets no calls.`),
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: refresh,
  });
  const hospitals = data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div role="search" className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setPage(1);
            }}
            aria-label="Search hospitals"
            placeholder="Search by name or city"
            className={cn(FIELD_CLASS, 'h-11 pl-10 sm:h-10')}
          />
        </div>
        <Tabs
          label="Which hospitals"
          size="sm"
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setPage(1);
          }}
          items={[
            { value: 'connected', label: 'Answer here' },
            { value: 'all', label: 'All hospitals' },
          ]}
        />
        <Button variant="outline" disabled={locked} onClick={() => setEditing('new')} leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
          Add hospital
        </Button>
      </div>

      {isError ? (
        <ErrorPanel onRetry={refetch} />
      ) : (
        <SkeletonHandoff loading={isLoading} label="Loading hospitals" skeleton={<RowsSkeleton rows={5} />}>
          {hospitals.length === 0 ? (
            <EmptyState
              icon={HospitalIcon}
              title={search ? 'No hospital matches' : 'No hospital answers here yet'}
              description={
                search
                  ? 'Try another name or city.'
                  : 'Find a hospital in the full list and give one of its people an account. From then on it gets SOS calls.'
              }
              actionText={filter === 'connected' ? 'Show all hospitals' : undefined}
              onAction={filter === 'connected' ? () => setFilter('all') : undefined}
            />
          ) : (
            <ul
              aria-label="Hospitals"
              aria-busy={isPlaceholderData}
              className={cn(
                'divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-opacity',
                isPlaceholderData && 'opacity-50'
              )}
            >
              {hospitals.map((h) => (
                <li key={h.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                      {h.name}
                      {h.staffCount > 0 && <Badge size="sm" variant="success">{plural(h.staffCount, 'account')}</Badge>}
                      {!h.isActive && <Badge size="sm">Hidden</Badge>}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {[h.address ?? h.city, h.phone ?? 'no phone number'].filter(Boolean).join(', ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Switch
                      label={`${h.name} is shown and can get calls`}
                      checked={h.isActive}
                      disabled={locked || setActive.isPending}
                      onChange={() => setActive.mutate(h)}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={locked}
                      onClick={() => setEditing(h)}
                      aria-label={`Edit ${h.name}`}
                      leftIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={locked || !h.isActive}
                      onClick={() => setStaffing(h)}
                      aria-label={`Add staff to ${h.name}`}
                      leftIcon={<UserPlus className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />}
                    >
                      Add staff
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <Pagination
            currentPage={page}
            totalPages={data?.totalPages ?? 1}
            totalItems={data?.total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
          <HospitalCredit />
        </SkeletonHandoff>
      )}

      <HospitalDialog target={editing} onClose={() => setEditing(null)} />
      <AddWorkerDialog isOpen={Boolean(staffing)} hospital={staffing} onClose={() => setStaffing(null)} />
    </div>
  );
};

/** The form for a new hospital and for changing one. */
const HospitalDialog: React.FC<{ target: Hospital | 'new' | null; onClose: () => void }> = ({ target, onClose }) => {
  const { toast } = useToast();
  const refresh = useRefreshEmergency();
  const existing = target !== 'new' ? target : null;
  const {
    register, handleSubmit, reset, setError, setValue, watch, control,
    formState: { errors, isSubmitting },
  } = useForm<HospitalFormData>({ resolver: zodResolver(hospitalSchema) });

  useEffect(() => {
    if (!target) return;
    reset({
      name: existing?.name ?? '',
      city: existing?.city ?? '',
      address: existing?.address ?? '',
      phone: existing?.phone ?? '',
      latitude: existing?.latitude,
      longitude: existing?.longitude,
    });
  }, [target, existing, reset]);

  const onSubmit = async (form: HospitalFormData) => {
    const body = { ...form, city: form.city || null, address: form.address || null, phone: form.phone || null };
    try {
      const saved = existing
        ? await emergencyService.editHospital(existing.id, body)
        : await emergencyService.addHospital(body);
      toast.success(existing ? `${saved.name} has been updated.` : `${saved.name} is on the map now.`);
      refresh();
      onClose();
    } catch (err) {
      setError('name', { message: parseApiError(err).message });
    }
  };

  return (
    <Modal
      isOpen={Boolean(target)}
      onClose={onClose}
      size="lg"
      title={existing ? 'Edit hospital' : 'Add hospital'}
      description="People see this in an emergency, so check the number and the place."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Name" required error={errors.name?.message} {...register('name')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="City" optional error={errors.city?.message} {...register('city')} />
          <Input label="Phone" optional type="tel" error={errors.phone?.message} {...register('phone')} />
        </div>
        <Input label="Address" optional error={errors.address?.message} {...register('address')} />
        <Controller
          control={control}
          name="latitude"
          render={({ field }) => (
            <LocationPicker
              latitude={field.value}
              longitude={watch('longitude')}
              onChange={(lat, lng) => {
                setValue('longitude', lng);
                setValue('latitude', lat, { shouldValidate: true });
              }}
              error={errors.latitude?.message}
            />
          )}
        />
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={isSubmitting}>{existing ? 'Save changes' : 'Add hospital'}</Button>
        </div>
      </form>
    </Modal>
  );
};
