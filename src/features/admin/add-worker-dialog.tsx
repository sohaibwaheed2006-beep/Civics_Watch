/**
 * The admin's window for a new worker or a new member of a hospital's staff.
 * Citizens make their accounts themselves.
 */
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EMERGENCY_KEY } from '@/hooks/use-emergency';
import { useToast } from '@/hooks/use-toast';
import { departmentService } from '@/services/department-service';
import { userService } from '@/services/user-service';
import { parseApiError } from '@/lib/api-errors';
import { createWorkerSchema, CreateWorkerFormData } from '@/schemas/user-schema';
import { Hospital } from '@/types/emergency';
import { HospitalPicker } from '@/components/emergency/hospital-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { PasswordInput } from '@/components/ui/password-input';
import { Select } from '@/components/ui/select';
import { Tabs } from '@/components/ui/tabs';

export type Workplace = 'department' | 'hospital';

/** Department or hospital. The window for changing an account uses it too. */
export const WorkplaceTabs: React.FC<{ value: Workplace; onChange: (value: Workplace) => void }> = ({ value, onChange }) => (
  <div>
    <p className="mb-1.5 text-sm font-medium text-slate-700">Works for</p>
    <Tabs
      label="Works for"
      size="sm"
      value={value}
      onChange={onChange}
      items={[
        { value: 'department', label: 'A department (repairs)' },
        { value: 'hospital', label: 'A hospital (SOS calls)' },
      ]}
    />
  </div>
);

export interface AddWorkerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Set when the dialog was opened from this hospital. */
  hospital?: Hospital | null;
}

/** A new account for somebody who repairs things or answers calls for help. */
export const AddWorkerDialog: React.FC<AddWorkerDialogProps> = ({ isOpen, onClose, hospital: given }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [workplace, setWorkplace] = useState<Workplace>('department');
  const [hospital, setHospital] = useState<Hospital | null>(null);
  const [placeError, setPlaceError] = useState<string>();
  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => departmentService.getDepartments(),
    enabled: isOpen && !given,
  });
  const {
    register, handleSubmit, reset, setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateWorkerFormData>({ resolver: zodResolver(createWorkerSchema) });

  useEffect(() => {
    // Every opening starts with an empty form.
    if (!isOpen) return;
    reset({ fullName: '', email: '', password: '', phone: '', departmentId: '' });
    setWorkplace(given ? 'hospital' : 'department');
    setHospital(given ?? null);
    setPlaceError(undefined);
  }, [isOpen, given, reset]);

  const onSubmit = async ({ departmentId, ...person }: CreateWorkerFormData) => {
    const forHospital = workplace === 'hospital';
    if (forHospital ? !hospital : !departmentId) {
      setPlaceError(forHospital ? 'Choose a hospital' : 'Choose a department');
      return;
    }
    try {
      const worker = await userService.createWorker({
        ...person,
        phone: person.phone || undefined,
        ...(forHospital ? { hospitalId: hospital!.id } : { departmentId }),
      });
      toast.success(
        forHospital
          ? `${worker.fullName} can sign in now. ${hospital!.name} gets SOS calls from here on.`
          : `${worker.fullName} can sign in with the password you set.`,
        forHospital ? 'Hospital staff added' : 'Worker added'
      );
      for (const key of ['users', 'workers', 'departments', EMERGENCY_KEY]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      onClose();
    } catch (err) {
      setError('email', { message: parseApiError(err).message });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={given ? 'Add Hospital Staff' : 'Add Worker'}
      description="Give them the email and password so they can sign in."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Full Name" required autoComplete="off" error={errors.fullName?.message} {...register('fullName')} />
        <Input label="Email Address" required type="email" autoComplete="off" error={errors.email?.message} {...register('email')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordInput
            label="Temporary Password"
            required
            autoComplete="new-password"
            helperText="At least 8 characters"
            error={errors.password?.message}
            {...register('password')}
          />
          <Input label="Contact Phone" type="tel" optional autoComplete="off" error={errors.phone?.message} {...register('phone')} />
        </div>
        {!given && (
          <WorkplaceTabs
            value={workplace}
            onChange={(next) => {
              setWorkplace(next);
              setPlaceError(undefined);
            }}
          />
        )}
        {workplace === 'hospital' ? (
          <HospitalPicker
            value={hospital}
            onChange={(next) => {
              setHospital(next);
              setPlaceError(undefined);
            }}
            error={placeError}
          />
        ) : (
          <Select label="Department" required error={placeError} {...register('departmentId', { onChange: () => setPlaceError(undefined) })}>
            <option value="">Choose a department</option>
            {departments.filter((d) => d.isActive).map((d) => (
              <option key={d.id} value={String(d.id)}>{d.name}</option>
            ))}
          </Select>
        )}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" isLoading={isSubmitting}>{given ? 'Add Staff' : 'Add Worker'}</Button>
        </div>
      </form>
    </Modal>
  );
};
