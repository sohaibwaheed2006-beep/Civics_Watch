/**
 * The email function for alerts and announcements (api/): who may use it, and
 * what the emails say.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../../api/emergency-alert-email';
import guide from '../../shared/emergency-guide.json';

const sendMail = vi.fn();
vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail, close: vi.fn() })) },
}));

const body = {
  to: ['a@mail.pk', 'b@mail.pk', 'c@mail.pk', 'd@mail.pk', 'e@mail.pk'],
  title: 'Flood warning: Punjab',
  message: 'Flooding is expected in Punjab. Move to higher ground now.',
  advice: ['Move to higher ground or a higher floor.', 'Do not walk through flood water.'],
  numbers: [
    { number: '1122', name: 'Rescue 1122', text: 'Ambulance, fire and flood rescue' },
    { number: '115', name: 'Edhi', text: 'Ambulance' },
    { number: '15', name: 'Police', text: 'Danger or crime' },
  ],
  source: 'Reported by the Pakistan Meteorological Department.',
};
const ask = (content: unknown = body, secret = 'shared-secret') =>
  POST(
    new Request('https://site.example/api/emergency-alert-email', {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}` },
      body: typeof content === 'string' ? content : JSON.stringify(content),
    }),
  );
/** Gmail accepts everybody except `address`. */
const refuse = (address: string, error: object) =>
  sendMail.mockImplementation(({ to }: { to: string }) =>
    to === address ? Promise.reject(Object.assign(new Error('no'), error)) : Promise.resolve({}),
  );

describe('emergency email function', () => {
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

  it('writes to each person alone, with no link', async () => {
    const response = await ask();
    expect(await response.json()).toEqual({ handled: 5, failed: 0, limit: false });
    expect(sendMail.mock.calls.map(([email]) => email.to)).toEqual(body.to);
    const [email] = sendMail.mock.calls[0];
    expect(email.subject).toBe(body.title);
    for (const part of [email.text, email.html]) {
      expect(part).toContain(body.message);
      for (const line of body.advice) expect(part).toContain(line);
      for (const { number, name } of body.numbers) {
        expect(part).toContain(number);
        expect(part).toContain(name);
      }
      expect(part).toContain(body.source);
      expect(part).not.toMatch(/https?:|href|www\./);
    }
  });

  it('names 1122 even if the API sends no numbers', async () => {
    const { numbers: _numbers, ...older } = body;
    expect((await ask(older)).status).toBe(200);
    expect(sendMail.mock.calls[0][0].html).toContain('1122');
  });

  it.each(Object.entries(guide.kinds))('accepts the whole guide for: %s', async (_kind, { precautions }) => {
    expect((await ask({ ...body, advice: precautions, numbers: guide.numbers })).status).toBe(200);
  });

  it('sends an announcement without a word about emergencies', async () => {
    const { advice: _advice, numbers: _numbers, ...news } = body;
    const message = 'We meet at 9 AM.\n\nBring <gloves>.';
    expect((await ask({ ...news, title: 'Clean-up day', message })).status).toBe(200);
    const [email] = sendMail.mock.calls[0];
    expect(email.priority).toBe('normal');
    expect(email.text).toContain(message);
    expect(email.html).toContain('We meet at 9 AM.<br><br>Bring &#60;gloves&#62;.');
    for (const part of [email.text, email.html]) {
      expect(part).toContain(body.source);
      expect(part).not.toMatch(/1122|sos|emergency|what to do|https?:|href/i);
    }
  });

  it('shows text as text', async () => {
    await ask({ ...body, message: '<script>alert("1")</script> & water' });
    const [email] = sendMail.mock.calls[0];
    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&#60;script&#62;');
  });

  it('refuses anyone without the secret', async () => {
    expect((await ask(body, 'wrong')).status).toBe(401);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['not json'],
    [{ ...body, to: [] }],
    [{ ...body, to: Array(26).fill('a@mail.pk') }],
    [{ ...body, to: ['a@mail.pk\nBcc: b@mail.pk'] }],
    [{ ...body, title: 'Flood\nBcc: b@mail.pk' }],
    [{ ...body, message: 'x'.repeat(1001) }],
  ])('refuses a bad request: %j', async (content) => {
    expect((await ask(content)).status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('skips an address that does not exist', async () => {
    refuse('b@mail.pk', { code: 'EENVELOPE', command: 'RCPT TO', responseCode: 550, response: '550 5.1.1 no such user' });
    expect(await (await ask()).json()).toEqual({ handled: 5, failed: 1, limit: false });
  });

  it("stops at Gmail's daily limit and says where", async () => {
    refuse('c@mail.pk', {
      code: 'EENVELOPE',
      command: 'RCPT TO',
      responseCode: 550,
      response: '550-5.4.5 Daily user sending limit exceeded.',
    });
    expect(await (await ask()).json()).toEqual({ handled: 2, failed: 0, limit: true });
  });

  it('stops when Gmail cannot be reached, without logging the address', async () => {
    sendMail.mockRejectedValue(Object.assign(new Error('bad login for sender@gmail.com'), { code: 'EAUTH' }));
    expect(await (await ask()).json()).toEqual({ handled: 0, failed: 0, limit: false });
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain('EAUTH');
    expect(logged).not.toContain('@');
  });

  it('says when it is not set up', async () => {
    vi.stubEnv('GMAIL_USER', '');
    expect((await ask()).status).toBe(503);
  });
});
