/** The "verify you are human" box on the sign-in, register and password forms. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { forwardRef, useImperativeHandle } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Header } from '@/components/layout/header';
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page';
import { LoginPage } from '@/features/auth/login-page';
import { RegisterPage } from '@/features/auth/register-page';
import { AuthProvider } from '@/hooks/use-auth';
import { ToastProvider } from '@/hooks/use-toast';
import { authStorage } from '@/lib/api-client';
import { DEMO_PASSWORD } from '@/lib/demo-accounts';
import { queryClient } from '@/lib/query-client';
import { authService } from '@/services/auth-service';
import { notificationService } from '@/services/notification-service';
import { User } from '@/types/auth';

interface BoxProps {
  siteKey: string;
  scriptOptions: { onError: () => void };
  onSuccess: (token: string) => void;
  onBeforeInteractive: () => void;
}

// Stands in for Cloudflare's box. `answers` is what it finds out by itself; when
// that runs out it waits for a person.
const cloudflare = vi.hoisted(() => ({
  answers: [] as string[],
  resets: 0,
  box: null as BoxProps | null,
}));
const check = (box: BoxProps) => {
  const answer = cloudflare.answers.shift();
  if (answer) box.onSuccess(answer);
  else box.onBeforeInteractive();
};
vi.mock('@marsidev/react-turnstile', () => ({
  Turnstile: forwardRef<unknown, BoxProps>((props, ref) => {
    cloudflare.box = props;
    useImperativeHandle(ref, () => ({
      reset: () => {
        cloudflare.resets += 1;
        window.setTimeout(() => check(props), 20);
      },
    }));
    return <div data-testid="box">{props.siteKey}</div>;
  }),
}));

const user: User = {
  id: '1', email: 'citizen@example.com', fullName: 'Ahmed Khan', role: 'citizen', isActive: true,
  createdAt: '2026-12-01T00:00:00Z',
};
const signedIn = { accessToken: 'key', tokenType: 'bearer', user };

const open = (path: string) =>
  render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<p>Code page</p>} />
            <Route path="/citizen/dashboard" element={<p>Dashboard</p>} />
            <Route path="/worker/dashboard" element={<p>Worker dashboard</p>} />
            <Route path="/header" element={<Header onToggleSidebar={vi.fn()} onOpenMobileMenu={vi.fn()} />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>,
    { wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> }
  );
const start = (...answers: string[]) => {
  cloudflare.answers = answers;
  act(() => check(cloudflare.box!));
};

const fillIn = async (label: RegExp, text: string) => userEvent.type(screen.getByLabelText(label), text);
const signIn = async () => {
  await userEvent.click(screen.getByRole('button', { name: /^sign in/i }));
};
const register = async () => {
  await fillIn(/full name/i, 'Ahmed Khan');
  await fillIn(/email address/i, user.email);
  await fillIn(/^password/i, 'Password123!');
  await fillIn(/^confirm password/i, 'Password123!');
  await userEvent.click(screen.getByRole('checkbox'));
  await userEvent.click(screen.getByRole('button', { name: /create citizen account/i }));
};

beforeEach(() => {
  localStorage.clear();
  cloudflare.resets = 0;
  cloudflare.box = null;
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the human check', () => {
  it('is sent with the sign-in, and renewed after a wrong password', async () => {
    const login = vi.spyOn(authService, 'login').mockRejectedValueOnce(new Error('Wrong password.')).mockResolvedValue(signedIn);
    open('/login');
    expect(screen.getByTestId('box')).toHaveTextContent('site-key');
    start('first', 'second');
    await fillIn(/email/i, user.email);
    await fillIn(/^password/i, 'Password123!');

    await signIn();
    expect(await screen.findByText('Wrong password.')).toBeInTheDocument();
    await signIn();
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
    expect(login.mock.calls.map(([sent]) => sent.captchaToken)).toEqual(['first', 'second']);
  });

  it('asks the person to tick the box, and leaves the box alone', async () => {
    const login = vi.spyOn(authService, 'login').mockResolvedValue(signedIn);
    open('/login');
    start();
    await fillIn(/email/i, user.email);
    await fillIn(/^password/i, 'Password123!');

    await signIn();
    expect(await screen.findByText(/please tick the/i)).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
    expect(cloudflare.resets).toBe(0);

    act(() => cloudflare.box!.onSuccess('ticked'));
    await signIn();
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith(expect.objectContaining({ captchaToken: 'ticked' }));
  });

  it('waits for a box that is still checking', async () => {
    const login = vi.spyOn(authService, 'login').mockResolvedValue(signedIn);
    open('/login');
    await fillIn(/email/i, user.email);
    await fillIn(/^password/i, 'Password123!');
    await signIn();
    expect(login).not.toHaveBeenCalled();

    start('late');
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith(expect.objectContaining({ captchaToken: 'late' }));
  });

  it('gets a second answer for the sign-in that follows registering', async () => {
    const create = vi.spyOn(authService, 'register').mockResolvedValue(user);
    const login = vi.spyOn(authService, 'login').mockResolvedValue(signedIn);
    open('/register');
    start('for-register', 'for-login');
    await register();

    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ captchaToken: 'for-register' }));
    expect(login).toHaveBeenCalledWith(expect.objectContaining({ captchaToken: 'for-login' }));
  });

  it('sends a new citizen to the sign-in page when the second answer needs a tick', async () => {
    vi.spyOn(authService, 'register').mockResolvedValue(user);
    const login = vi.spyOn(authService, 'login').mockResolvedValue(signedIn);
    open('/register');
    start('for-register');
    await register();

    expect(await screen.findByRole('heading', { name: /sign in to/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toHaveValue(user.email);
    expect(login).not.toHaveBeenCalled();
  });

  it('is sent when a tester changes to another demo account', async () => {
    authStorage.setToken('key');
    authStorage.setUser(user);
    vi.spyOn(authService, 'fetchCurrentUser').mockResolvedValue(user);
    vi.spyOn(notificationService, 'getNotifications').mockResolvedValue([]);
    const login = vi.spyOn(authService, 'login').mockResolvedValue({ ...signedIn, user: { ...user, id: '2', role: 'worker' } });
    open('/header');
    await userEvent.click(await screen.findByRole('button', { name: /account menu/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Worker' }));

    expect(await screen.findByRole('heading', { name: /sign in to/i })).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
    start('for-the-switch');
    expect(await screen.findByText('Worker dashboard')).toBeInTheDocument();
    expect(login).toHaveBeenCalledTimes(1);
    expect(login).toHaveBeenCalledWith({ email: 'worker@example.com', password: DEMO_PASSWORD, captchaToken: 'for-the-switch' });
  });

  it('is sent when asking for a reset code', async () => {
    const forgot = vi.spyOn(authService, 'forgotPassword').mockResolvedValue('ok');
    open('/forgot-password');
    start('first');
    await fillIn(/email address/i, user.email);
    await userEvent.click(screen.getByRole('button', { name: /send the code/i }));
    expect(await screen.findByText('Code page')).toBeInTheDocument();
    expect(forgot).toHaveBeenCalledWith(user.email, 'first');
  });

  it('says so when the box is blocked', async () => {
    open('/login');
    act(() => cloudflare.box!.scriptOptions.onError());
    expect(screen.getByRole('alert')).toHaveTextContent(/ad blocker/i);
  });

  it('is not there without a key', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    const login = vi.spyOn(authService, 'login').mockResolvedValue(signedIn);
    open('/login');
    expect(screen.queryByTestId('box')).not.toBeInTheDocument();
    await fillIn(/email/i, user.email);
    await fillIn(/^password/i, 'Password123!');
    await signIn();
    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: user.email, password: 'Password123!', captchaToken: undefined }));
  });
});
