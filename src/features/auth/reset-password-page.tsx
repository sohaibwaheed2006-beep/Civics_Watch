import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Lock, LockKeyhole } from 'lucide-react';
import { resetPasswordSchema, ResetPasswordFormData } from '@/schemas/auth-schema';
import { authService } from '@/services/auth-service';
import { useToast } from '@/hooks/use-toast';
import { parseApiError } from '@/lib/api-errors';
import { Button, buttonClasses } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import { AUTH_CARD, FormError } from './auth-panel';

export const ResetPasswordPage: React.FC = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register, handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async (data: ResetPasswordFormData) => {
    setServerError(null);
    try {
      await authService.resetPassword(token, data.newPassword);
      toast.success('Your password was changed. Sign in with the new one.');
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(parseApiError(err).message);
    }
  };

  return (
    <div className={`${AUTH_CARD} page-enter max-w-md space-y-4 p-6 sm:p-8`}>
      <div>
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-600">
          <LockKeyhole className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Set a new password</h1>
        <p className="mt-1 text-xs text-slate-500">Choose one you do not use anywhere else.</p>
      </div>

      {token ? (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && <FormError>{serverError}</FormError>}
          <PasswordInput
            label="New Password"
            autoComplete="new-password"
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
            helperText="At least 8 characters."
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />
          <PasswordInput
            label="Confirm New Password"
            autoComplete="new-password"
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />
          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Save new password
          </Button>
        </form>
      ) : (
        <>
          <FormError>Part of this reset link is missing. Open it again from the email, or ask for a new one.</FormError>
          <Link to="/forgot-password" className={buttonClasses('primary', 'md', 'w-full')}>
            Request a new link
          </Link>
        </>
      )}

      <Link to="/login" className={buttonClasses('ghost', 'md', 'w-full')}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Return to Sign In
      </Link>
    </div>
  );
};
