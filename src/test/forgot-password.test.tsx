/** Both steps of a forgotten password. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AxiosError, AxiosHeaders } from 'axios';
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page';
import { ResetPasswordPage } from '@/features/auth/reset-password-page';
import { ToastProvider } from '@/hooks/use-toast';
import { authService } from '@/services/auth-service';

const failure = (status: number, code: string, message: string) => {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError(message, undefined, config, null, {
    status, statusText: '', headers: {}, config, data: { error: { code, message, details: [] } },
  });
};

const open = (path: string) =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/login" element={<p>Sign-in page</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );

async function choosePassword() {
  await userEvent.type(screen.getByLabelText(/^new password/i), 'New-password-2');
  await userEvent.type(screen.getByLabelText(/^confirm new password/i), 'New-password-2');
  await userEvent.click(screen.getByRole('button', { name: /save new password/i }));
}

async function askForCode() {
  open('/forgot-password');
  await userEvent.type(screen.getByLabelText(/email address/i), 'citizen@example.com');
  await userEvent.click(screen.getByRole('button', { name: /send the code/i }));
}

describe('ForgotPasswordPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks for a code, then takes the code and a new password', async () => {
    const forgot = vi.spyOn(authService, 'forgotPassword').mockResolvedValue('ok');
    const reset = vi.spyOn(authService, 'resetPassword').mockResolvedValue('ok');
    await askForCode();
    expect(await screen.findByRole('heading', { name: /check your inbox/i })).toBeInTheDocument();
    expect(forgot).toHaveBeenCalledWith('citizen@example.com', undefined);

    await choosePassword();
    expect(await screen.findByText(/type the whole code/i)).toBeInTheDocument();
    expect(reset).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText(/code from the email/i), ' 7k3q-9xpd-m2tw ');
    await userEvent.click(screen.getByRole('button', { name: /save new password/i }));
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(reset).toHaveBeenCalledWith('7k3q-9xpd-m2tw', 'New-password-2');
  });

  it('takes the code from a link when there is one', async () => {
    const reset = vi.spyOn(authService, 'resetPassword').mockResolvedValue('ok');
    open('/reset-password?token=7K3Q-9XPD-M2TW');
    expect(screen.queryByLabelText(/code from the email/i)).not.toBeInTheDocument();
    await choosePassword();
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(reset).toHaveBeenCalledWith('7K3Q-9XPD-M2TW', 'New-password-2');
  });

  it('says so when the server cannot send email', async () => {
    vi.spyOn(authService, 'forgotPassword').mockRejectedValue(failure(503, 'service_unavailable', 'No email.'));
    await askForCode();
    expect(await screen.findByRole('heading', { name: /password reset unavailable/i })).toBeInTheDocument();
  });

  it('keeps the form and shows any other problem', async () => {
    vi.spyOn(authService, 'forgotPassword').mockRejectedValue(failure(500, 'internal_error', 'Something broke.'));
    await askForCode();
    expect(await screen.findByText('Something broke.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send the code/i })).toBeInTheDocument();
  });
});
