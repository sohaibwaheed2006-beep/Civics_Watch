/** The email function for forgotten passwords (api/). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import nodemailer from 'nodemailer';
import { POST } from '../../api/password-reset-email';

const sendMail = vi.fn();
vi.mock('nodemailer', () => ({ default: { createTransport: vi.fn(() => ({ sendMail })) } }));

const body = { to: 'citizen@example.com', code: '7K3Q-9XPD-M2TW', minutes: 30 };
const ask = (content: unknown = body, secret = 'shared-secret') =>
  POST(
    new Request('https://site.example/api/password-reset-email', {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}` },
      body: typeof content === 'string' ? content : JSON.stringify(content),
    }),
  );

describe('forgot-password email function', () => {
  beforeEach(() => {
    vi.stubEnv('GMAIL_USER', 'sender@gmail.com');
    vi.stubEnv('GMAIL_APP_PASSWORD', 'abcd efgh ijkl mnop');
    vi.stubEnv('PASSWORD_RESET_EMAIL_SECRET', 'shared-secret');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sendMail.mockReset().mockResolvedValue({});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sends the code, and no link for Gmail to distrust', async () => {
    expect((await ask()).status).toBe(200);
    const [email] = sendMail.mock.calls[0];
    expect(email.to).toBe('citizen@example.com');
    expect(email.from.address).toBe('sender@gmail.com');
    expect(email.subject).toBe('Your CivicWatch code');
    for (const part of [email.text, email.html]) {
      expect(part).toContain('7K3Q-9XPD-M2TW');
      expect(part).not.toMatch(/https?:|href|www\./);
      expect(part).toContain('30 minutes');
    }
    // Google shows the app password with spaces that do not belong to it.
    expect(vi.mocked(nodemailer.createTransport)).toHaveBeenCalledWith(
      expect.objectContaining({ auth: { user: 'sender@gmail.com', pass: 'abcdefghijklmnop' } }),
    );
  });

  it('refuses anyone without the secret', async () => {
    expect((await ask(body, 'wrong')).status).toBe(401);
    expect((await ask(body, '')).status).toBe(401);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['not json'],
    [{ ...body, to: 'a@example.com, b@example.com' }],
    [{ ...body, to: 'a@example.com\nBcc: b@example.com' }],
    [{ ...body, code: '"><script>alert(1)</script>' }],
    [{ ...body, code: 'BUY-THIS-NOW https://bad.example' }],
    [{ ...body, minutes: 'soon' }],
  ])('refuses a bad request: %j', async (content) => {
    expect((await ask(content)).status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('says when it is not set up', async () => {
    vi.stubEnv('GMAIL_APP_PASSWORD', '');
    expect((await ask()).status).toBe(503);
  });

  it('reports a Gmail refusal without logging the address', async () => {
    sendMail.mockRejectedValue(Object.assign(new Error('bad login for sender@gmail.com'), { code: 'EAUTH' }));
    expect((await ask()).status).toBe(502);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).toContain('EAUTH');
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('@');
  });
});
