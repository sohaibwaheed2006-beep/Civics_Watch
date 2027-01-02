/**
 * Forgotten password, step 1: type your email address and get a code. Step 2
 * is reset-password-page.
 */
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Clock, KeyRound, LucideIcon, Mail } from 'lucide-react';
import { forgotPasswordSchema, ForgotPasswordFormData } from '@/schemas/auth-schema';
import { authService } from '@/services/auth-service';
import { parseApiError } from '@/lib/api-errors';
import { Button, buttonClasses } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AUTH_CARD, AUTH_LINK, AuthPanel, FormError } from './auth-panel';
import { useHumanCheck } from './human-check';


const Heading: React.FC<{ icon: LucideIcon; title: string; children: React.ReactNode }> = ({ icon: Icon, title, children }) => (
  <div>
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600">
      <Icon className="h-5 w-5" aria-hidden="true" />
    </div>
    <h1 className="text-xl font-bold text-slate-900">{title}</h1>
    <p className="mt-1 text-xs leading-relaxed text-slate-500">{children}</p>
  </div>
);

/** Shown when the server cannot send emails: how to go on without one. */
const Help: React.FC<{ title: string }> = ({ title }) => (
  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
    <h2 className="font-semibold text-slate-900">{title}</h2>
    <ul className="list-disc space-y-1 pl-4 leading-relaxed">
      <li>Field workers and staff can ask an administrator to set a new password.</li>
      <li>
        Citizens can{' '}
        <Link to="/register" className={AUTH_LINK}>
          create a new account
        </Link>
        . Reports already sent stay with the city.
      </li>
    </ul>
  </div>
);

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const humanCheck = useHumanCheck();

  const {
    register, handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (data: ForgotPasswordFormData) => {
    setServerError(null);
    try {
      await authService.forgotPassword(data.email, await humanCheck.take());
      // The backend answers the same way whether or not the email exists, so
      // the next page must too.
      navigate('/reset-password', { state: { sentTo: data.email } });
    } catch (err) {
      humanCheck.renew();
      const { code, message } = parseApiError(err);
      if (code === 'service_unavailable') setUnavailable(true);
      else setServerError(message);
    }
  };

  return (
    <div className={`${AUTH_CARD} page-enter max-w-2xl md:grid-cols-12`}>
      <AuthPanel
        eyebrow="Security & Support"
        title="Civic Account Help"
        text="Getting citizens, field workers and city staff back into their account."
        tone="amber"
        className="hidden md:col-span-5 md:flex"
      />
      <div className="flex flex-col justify-center space-y-4 p-6 sm:p-8 md:col-span-7">
        {unavailable ? (
          <>
            <Heading icon={Clock} title="Password reset unavailable">
              CivicWatch cannot send emails right now, so a code would never arrive.
            </Heading>
            <Help title="Need access now?" />
          </>
        ) : (
          <>
            <Heading icon={KeyRound} title="Reset your password">
              Enter the email address of your account and we will send you a code to set a new password.
            </Heading>
            {serverError && <FormError>{serverError}</FormError>}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <Input
                label="Email Address"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
                error={errors.email?.message}
                {...register('email')}
              />
              {humanCheck.box}
              <Button type="submit" className="w-full" isLoading={isSubmitting}>
                Send the code
              </Button>
            </form>
            <Help title="No access to your email?" />
          </>
        )}
        <Link to="/login" className={buttonClasses('outline', 'md', 'w-full')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Return to Sign In
        </Link>
      </div>
    </div>
  );
};
