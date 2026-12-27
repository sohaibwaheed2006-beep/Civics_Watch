/** Forgotten password, step 2: the code from the email and a new password. */
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Lock, LockKeyhole, MailCheck } from 'lucide-react';
import { resetPasswordSchema, ResetPasswordFormData } from '@/schemas/auth-schema';
import { authService } from '@/services/auth-service';
import { useToast } from '@/hooks/use-toast';
import { parseApiError } from '@/lib/api-errors';
import { Button, buttonClasses } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { AUTH_CARD, AUTH_LINK, FormError } from './auth-panel';

export const ResetPasswordPage: React.FC = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // A link in an email can fill in the code; otherwise people type it.
  const codeFromLink = searchParams.get('token') ?? '';
  const sentTo = (useLocation().state as { sentTo?: string } | null)?.sentTo;
  const Icon = sentTo ? MailCheck : LockKeyhole;
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register, handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { code: codeFromLink, newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async (data: ResetPasswordFormData) => {
    setServerError(null);
    try {
      await authService.resetPassword(data.code, data.newPassword);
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
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">{sentTo ? 'Check your inbox' : 'Set a new password'}</h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {sentTo ? (
            <>
              If <strong className="break-all text-slate-700">{sentTo}</strong> has an account, a code is on its way. It works for
              30 minutes. <strong className="text-slate-700">Look in your spam folder too.</strong>
            </>
          ) : (
            'Choose one you do not use anywhere else.'
          )}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && <FormError>{serverError}</FormError>}
        {!codeFromLink && (
          <Input
            label="Code from the email"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="XXXX-XXXX-XXXX"
            leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
            error={errors.code?.message}
            {...register('code')}
          />
        )}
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
      <p className="text-center text-xs text-slate-500">
        No code, or it stopped working?{' '}
        <Link to="/forgot-password" className={AUTH_LINK}>
          Ask for a new one
        </Link>
      </p>

      <Link to="/login" className={buttonClasses('ghost', 'md', 'w-full')}>
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Return to Sign In
      </Link>
    </div>
  );
};
