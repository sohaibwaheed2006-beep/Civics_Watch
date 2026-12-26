import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, KeyRound, LucideIcon, Mail, MailCheck } from 'lucide-react';
import { forgotPasswordSchema, ForgotPasswordFormData } from '@/schemas/auth-schema';
import { authService } from '@/services/auth-service';
import { parseApiError } from '@/lib/api-errors';
import { cn } from '@/lib/utils';
import { Button, buttonClasses } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AUTH_CARD, AUTH_LINK, AuthPanel, FormError } from './auth-panel';

/**
 * Email-based password reset is switched off while no mail sender is set up
 * (the backend also has EMAIL_ENABLED=false). Set this to `true` once email
 * delivery works again to bring back the "send reset link" form.
 */
const PASSWORD_RESET_AVAILABLE = false;

const TONES = {
  amber: 'border-amber-200 bg-amber-50 text-amber-600',
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-600',
};

const Heading: React.FC<{ icon: LucideIcon; tone: keyof typeof TONES; title: string; children: React.ReactNode }> = ({
  icon: Icon, tone, title, children,
}) => (
  <div>
    <div className={cn('mb-3 flex h-11 w-11 items-center justify-center rounded-xl border', TONES[tone])}>
      <Icon className="h-5 w-5" aria-hidden="true" />
    </div>
    <h1 className="text-xl font-bold text-slate-900">{title}</h1>
    <p className="mt-1 text-xs leading-relaxed text-slate-500">{children}</p>
  </div>
);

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
  const [serverError, setServerError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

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
      await authService.forgotPassword(data.email);
      // The backend answers the same way whether or not the email exists, so
      // this page must too.
      setSentTo(data.email);
    } catch (err) {
      setServerError(parseApiError(err).message);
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
        {!PASSWORD_RESET_AVAILABLE ? (
          <>
            <Heading icon={Clock} tone="amber" title="Password reset unavailable">
              CivicWatch cannot send emails right now, so a reset link would never arrive.
            </Heading>
            <Help title="Need access now?" />
          </>
        ) : sentTo ? (
          <>
            <Heading icon={MailCheck} tone="emerald" title="Check your inbox">
              If <strong className="text-slate-700">{sentTo}</strong> has an account, a reset link is on its way. It works for 30
              minutes. Look in your spam folder too.
            </Heading>
            <Button variant="outline" className="w-full" onClick={() => setSentTo(null)}>
              Use a different email
            </Button>
          </>
        ) : (
          <>
            <Heading icon={KeyRound} tone="amber" title="Reset your password">
              Enter the email address of your account and we will send you a link to set a new password.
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
              <Button type="submit" className="w-full" isLoading={isSubmitting}>
                Send reset link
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
