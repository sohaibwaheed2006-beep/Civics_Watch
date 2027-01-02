/**
 * A new account. Only citizens register themselves; workers, hospital staff
 * and administrators are added by an administrator. The person is signed in
 * right afterwards.
 */
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { registerSchema, RegisterFormData } from '@/schemas/auth-schema';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';
import { parseApiError } from '@/lib/api-errors';
import { homePath, SignInState } from '@/lib/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Magnetic } from '@/components/ui/magnetic';
import { PasswordInput } from '@/components/ui/password-input';
import { AUTH_CARD, AUTH_LINK, AuthPanel, FormError } from './auth-panel';
import { useHumanCheck } from './human-check';

const FIELDS = ['fullName', 'email', 'phone', 'password'] as const;

export const RegisterPage: React.FC = () => {
  const { register: createAccount, login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const state = useLocation().state as SignInState | null;
  const [serverError, setServerError] = useState<string | null>(null);
  const humanCheck = useHumanCheck();

  const {
    register, handleSubmit, setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '', confirmPassword: '', agreeToTerms: false },
  });

  const onSubmit = async (data: RegisterFormData) => {
    setServerError(null);
    try {
      await createAccount({
        fullName: data.fullName,
        email: data.email,
        phone: data.phone || undefined,
        password: data.password,
        captchaToken: await humanCheck.take(),
      });
    } catch (err) {
      humanCheck.renew();
      const parsed = parseApiError(err);
      for (const field of FIELDS) {
        const message = parsed.fieldErrors?.[field];
        if (message) setError(field, { type: 'server', message });
      }
      setServerError(parsed.message);
      return;
    }
    try {
      // Registering used up the answer of the box, and signing in needs one too.
      humanCheck.renew();
      const captchaToken = await humanCheck.take();
      const user = await login({ email: data.email, password: data.password, captchaToken });
      toast.success(`Welcome to CivicWatch, ${user.fullName}!`, 'Your account is ready');
      navigate(homePath(user), { replace: true });
    } catch {
      // The account exists; only the sign-in failed, so let them try that.
      toast.success('Your account is ready. Please sign in.');
      navigate('/login', { replace: true, state: { email: data.email } });
    }
  };

  return (
    <div className={`${AUTH_CARD} page-enter max-w-4xl lg:grid-cols-12`}>
      <AuthPanel
        eyebrow="Citizen Engagement"
        title="Make Your Neighborhood Heard."
        text="Send road hazards, water leaks and missed waste straight to the city team that repairs them."
        steps
        className="hidden lg:col-span-5 lg:flex"
      />

      <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
        <h1 className="text-xl font-bold text-slate-900">Citizen Registration</h1>
        <p className="mt-1 text-xs text-slate-500">Report local issues and track their repair.</p>

        <div className="mt-4 flex items-center gap-3 rounded-xl border border-teal-200/70 bg-teal-50/50 p-3 text-xs text-teal-800">
          <ShieldCheck className="h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />
          <p>
            <strong className="font-semibold">For residents.</strong> Field workers and administrators get their account from the city.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
          {serverError && <FormError>{serverError}</FormError>}
          <Input
            label="Full Name"
            autoComplete="name"
            required
            leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
            error={errors.fullName?.message}
            {...register('fullName')}
          />
          <Input
            label="Email Address"
            type="email"
            autoComplete="email"
            required
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
            error={errors.email?.message}
            {...register('email')}
          />
          <Input
            label="Phone Number"
            optional
            type="tel"
            autoComplete="tel"
            leftIcon={<Phone className="h-4 w-4" aria-hidden="true" />}
            helperText="Only city staff see it, in case they need to ask about a report."
            error={errors.phone?.message}
            {...register('phone')}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
            <PasswordInput
              label="Password"
              autoComplete="new-password"
              required
              leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              helperText="At least 8 characters."
              error={errors.password?.message}
              {...register('password')}
            />
            <PasswordInput
              label="Confirm Password"
              autoComplete="new-password"
              required
              leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
          </div>
          <div>
            <label className="flex cursor-pointer items-start gap-2.5 py-1 text-xs text-slate-600">
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0 accent-teal-600"
                aria-invalid={errors.agreeToTerms ? true : undefined}
                {...register('agreeToTerms')}
              />
              I will only report real problems, and describe them as accurately as I can.
            </label>
            {errors.agreeToTerms && (
              <p role="alert" className="mt-1 text-xs font-medium text-rose-600">{errors.agreeToTerms.message}</p>
            )}
          </div>
          {humanCheck.box}
          <Magnetic className="flex w-full" strength={0.08}>
            <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}>
              Create Citizen Account
            </Button>
          </Magnetic>
        </form>

        <p className="mt-4 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link to="/login" state={state} className={AUTH_LINK}>
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
};
