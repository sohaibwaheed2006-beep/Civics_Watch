import React from 'react';
import { Mail, Phone, User } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { parseApiError } from '@/lib/api-errors';
import { profileSchema, ProfileFormData } from '@/schemas/auth-schema';
import { authService } from '@/services/auth-service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SectionCard } from '@/components/ui/section-card';

/** Your own name and phone number. Works for every role. */
export const ProfileForm: React.FC = () => {
  const { user, updateCurrentUserState } = useAuth();
  const { toast } = useToast();
  const {
    register, handleSubmit, reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: user?.fullName ?? '', phone: user?.phone ?? '' },
  });

  const onSubmit = async (data: ProfileFormData) => {
    try {
      const updated = await authService.updateProfile(data);
      // The reply has no department name, so keep the one we already know.
      updateCurrentUserState({ ...user, ...updated });
      reset({ fullName: updated.fullName, phone: updated.phone ?? '' });
      toast.success('Your details are saved.');
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  return (
    <SectionCard title="Personal Information" icon={User} description="The name and phone number city staff see.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Full Name"
            required
            autoComplete="name"
            leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
            error={errors.fullName?.message}
            {...register('fullName')}
          />
          <Input
            label="Contact Phone"
            leftIcon={<Phone className="h-4 w-4" aria-hidden="true" />}
            type="tel"
            autoComplete="tel"
            optional
            error={errors.phone?.message}
            {...register('phone')}
          />
        </div>
        <Input
          label="Email Address"
          value={user?.email ?? ''}
          disabled
          readOnly
          leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
          helperText="You sign in with this address, so it cannot be changed here."
        />
        <div className="flex justify-end">
          <Button type="submit" className="w-full sm:w-auto" isLoading={isSubmitting} disabled={!isDirty}>
            Save Changes
          </Button>
        </div>
      </form>
    </SectionCard>
  );
};
