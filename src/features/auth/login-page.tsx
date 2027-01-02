/**
 * The sign-in page for everybody. Afterwards each role lands on its own
 * dashboard.
 */
import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import { loginSchema, LoginFormData } from '@/schemas/auth-schema';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { parseApiError } from '@/lib/api-errors';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SHOW_DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import { homePath, SignInState } from '@/lib/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Magnetic } from '@/components/ui/magnetic';
import { PasswordInput } from '@/components/ui/password-input';
import { AUTH_CARD, AUTH_LINK, AuthPanel, FormError } from './auth-panel';
import { useHumanCheck } from './human-check';

export const LoginPage: React.FC = () => {
  const { login, isAuthenticated, sessionVerified } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const state = useLocation().state as SignInState | null;
  const [serverError, setServerError] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  // Somebody with a demo account picked another one in the account menu. They are
  // still signed in, and stay so until the new account is.
  const switching = SHOW_DEMO_ACCOUNTS && Boolean(state?.demo);
  const switched = useRef(false);
  const leaving = useRef(switching);
  const humanCheck = useHumanCheck();

  const {
    register, handleSubmit, setValue, setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: state?.email ?? '', password: switching ? DEMO_PASSWORD : '' },
  });

  // The free backend sleeps when idle; explain a slow first sign-in.
  useEffect(() => {
    if (!isSubmitting) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(timer);
  }, [isSubmitting]);

  // Already signed in, and the server agrees: go straight to the dashboard.
  // Not after submitting the form, which picks its own destination.
  useEffect(() => {
    if (sessionVerified && isAuthenticated && !leaving.current) navigate('/dashboard', { replace: true });
  }, [sessionVerified, isAuthenticated, navigate]);

  const onSubmit = async (data: LoginFormData) => {
    setServerError(null);
    leaving.current = true;
    try {
      const user = await login({ ...data, captchaToken: await humanCheck.take() });
      toast.success(`Welcome back, ${user.fullName}!`);
      navigate(homePath(user), { replace: true });
    } catch (err) {
      leaving.current = false;
      humanCheck.renew();
      const parsed = parseApiError(err);
      for (const field of ['email', 'password'] as const) {
        const message = parsed.fieldErrors?.[field];
        if (message) setError(field, { type: 'server', message });
      }
      setServerError(parsed.message);
    }
  };

  useEffect(() => {
    if (!switching || switched.current) return;
    switched.current = true;
    void handleSubmit(onSubmit)();
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`${AUTH_CARD} page-enter max-w-4xl lg:grid-cols-12`}>
      <AuthPanel
        eyebrow="For your neighborhood"
        title="See a problem? Get it fixed."
        text="Report potholes, water leaks, garbage and dead streetlights, and follow every repair until it is done."
        steps
        className="hidden lg:col-span-5 lg:flex"
      />

      <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-7">
        <div className="pb-6 text-center">
          <h1 className="text-2xl font-bold text-slate-900 sm:text-[26px]">
            Sign in to <span className="text-teal-600">CivicWatch</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">Manage, track or resolve neighborhood issues.</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {serverError && <FormError>{serverError}</FormError>}
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="you@gmail.com"
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
            error={errors.email?.message}
            {...register('email')}
          />
          <div>
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              error={errors.password?.message}
              {...register('password')}
            />
            <div className="flex justify-end">
              <Link to="/forgot-password" className={`${AUTH_LINK} -mb-2 rounded py-2 text-xs`}>
                Forgot your password?
              </Link>
            </div>
          </div>
          {humanCheck.box}
          <Magnetic className="flex w-full" strength={0.08}>
            <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}>
              Sign In
            </Button>
          </Magnetic>
          {slow && (
            <p className="text-center text-xs text-slate-500" role="status">
              The server was asleep and is starting up. This can take up to a minute.
            </p>
          )}
        </form>

        {SHOW_DEMO_ACCOUNTS && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:bg-black/20">
            <p className="font-semibold text-slate-800">Just looking? Try a demo account</p>
            <p className="mb-2.5 mt-0.5 text-slate-500">Pick a role, then press Sign In.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DEMO_ACCOUNTS.map(({ icon: Icon, label, email }) => (
                <button
                  key={email}
                  type="button"
                  onClick={() => {
                    setServerError(null);
                    setValue('email', email, { shouldValidate: true });
                    setValue('password', DEMO_PASSWORD, { shouldValidate: true });
                  }}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 font-medium text-slate-800 transition-colors hover:border-teal-500 hover:text-teal-700 sm:h-9"
                >
                  <Icon className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          New to CivicWatch?{' '}
          <Link to="/register" state={state} className={AUTH_LINK}>
            Create a citizen account
          </Link>
        </p>
      </div>
    </div>
  );
};
