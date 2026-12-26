import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError, AxiosHeaders } from 'axios';
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page';
import { authService } from '@/services/auth-service';

const failure = (status: number, code: string, message: string) => {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError(message, undefined, config, null, {
    status, statusText: '', headers: {}, config, data: { error: { code, message, details: [] } },
  });
};

async function askForLink() {
  render(<MemoryRouter><ForgotPasswordPage /></MemoryRouter>);
  await userEvent.type(screen.getByLabelText(/email address/i), 'citizen@example.com');
  await userEvent.click(screen.getByRole('button', { name: /send reset link/i }));
}

describe('ForgotPasswordPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks for a link and says to check the inbox', async () => {
    const forgot = vi.spyOn(authService, 'forgotPassword').mockResolvedValue('ok');
    await askForLink();
    expect(await screen.findByRole('heading', { name: /check your inbox/i })).toBeInTheDocument();
    expect(forgot).toHaveBeenCalledWith('citizen@example.com');
  });

  it('says so when the server cannot send email', async () => {
    vi.spyOn(authService, 'forgotPassword').mockRejectedValue(failure(503, 'service_unavailable', 'No email.'));
    await askForLink();
    expect(await screen.findByRole('heading', { name: /password reset unavailable/i })).toBeInTheDocument();
  });

  it('keeps the form and shows any other problem', async () => {
    vi.spyOn(authService, 'forgotPassword').mockRejectedValue(failure(500, 'internal_error', 'Something broke.'));
    await askForLink();
    expect(await screen.findByText('Something broke.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send reset link/i })).toBeInTheDocument();
  });
});
