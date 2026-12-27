/** Change your own password. The current one is asked for first. */
import React from 'react';
import { Lock } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useToast } from '@/hooks/use-toast';
import { authService } from '@/services/auth-service';
import { parseApiError } from '@/lib/api-errors';
import { changePasswordSchema, ChangePasswordFormData } from '@/schemas/auth-schema';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import { SectionCard } from '@/components/ui/section-card';

export const ChangePasswordCard: React.FC = () => {
  const { toast } = useToast();
  const {
    register, handleSubmit, reset, setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormData>({ resolver: zodResolver(changePasswordSchema) });

  const onSubmit = async (data: ChangePasswordFormData) => {
    try {
      await authService.changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
      toast.success('Your password has been changed.');
      reset();
    } catch (err) {
      const parsed = parseApiError(err);
      // Anything the server says about this request belongs next to the form.
      if (parsed.isNetworkError) toast.error(parsed.message);
      else setError('currentPassword', { message: parsed.message });
    }
  };

  return (
    <SectionCard title="Change Password" icon={Lock} description="Use at least 8 characters that you do not use anywhere else.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <PasswordInput
          label="Current Password"
          required
          autoComplete="current-password"
          error={errors.currentPassword?.message}
          {...register('currentPassword')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordInput
            label="New Password"
            required
            autoComplete="new-password"
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />
          <PasswordInput
            label="Confirm New Password"
            required
            autoComplete="new-password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" className="w-full sm:w-auto" isLoading={isSubmitting}>
            Update Password
          </Button>
        </div>
      </form>
    </SectionCard>
  );
};
