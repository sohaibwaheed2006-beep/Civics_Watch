import { createHash, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';

/**
 * Sends one alert about a disaster, or one announcement by an administrator,
 * to a small batch of accounts through Gmail. Runs on Vercel because the API's
 * host blocks Gmail's ports.
 *
 * Only the API may call it. It uses the same settings as
 * password-reset-email.ts, and shares no code with it on purpose: a mistake
 * here can then never break the forgot-password email.
 */

export const maxDuration = 60;

const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !/[\r\n]/.test(value));

const requestSchema = z.object({
  to: z.array(z.string().email().max(254)).min(1).max(25),
  title: line(160),
  message: z.string().trim().min(1).max(1000),
  /** Every precaution, from shared/emergency-guide.json. Without any it is an announcement. */
  advice: z.array(line(200)).min(1).max(6).optional(),
  /** The API sends them all. Whatever happens, 1122 is in the email. */
  numbers: z
    .array(z.object({ number: line(20), name: line(60), text: line(100) }))
    .min(1)
    .max(6)
    .default([{ number: '1122', name: 'Rescue 1122', text: 'Ambulance, fire and flood rescue' }]),
  source: line(200),
});
type Content = z.infer<typeof requestSchema>;
type Alert = Content & { advice: string[] };
const isAlert = (content: Content): content is Alert => content.advice !== undefined;

const answer = (status: number, message: string) => Response.json({ message }, { status });

/** Compares without giving away, through timing, how much of the value was right. */
function isSame(a: string, b: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

interface MailError {
  code?: string;
  command?: string;
  response?: string;
  responseCode?: number;
}

/** Gmail's answer when an account has sent all it may for today. */
const isLimit = ({ response = '' }: MailError) =>
  /\b(5\.4\.5|4\.7\.0|4\.7\.28|4\.2\.1)\b|sending limit|quota/i.test(response);

/** This one address does not exist, for good. The others can still get theirs. */
const isBadAddress = ({ code, command, responseCode = 550 }: MailError) =>
  code === 'EENVELOPE' && command !== 'MAIL FROM' && command !== 'DATA' && responseCode >= 500;

export async function POST(request: Request): Promise<Response> {
  const { GMAIL_USER, GMAIL_APP_PASSWORD, PASSWORD_RESET_EMAIL_SECRET } = process.env;
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !PASSWORD_RESET_EMAIL_SECRET) {
    return answer(503, 'Email is not set up.');
  }
  if (!isSame(request.headers.get('authorization') ?? '', `Bearer ${PASSWORD_RESET_EMAIL_SECRET.trim()}`)) {
    return answer(401, 'Not allowed.');
  }

  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return answer(400, 'Expected addresses, a title, a message and a source.');
  const content = body.data;
  const [text, html] = isAlert(content)
    ? [alertText(content), alertHtml(content)]
    : [newsText(content), newsHtml(content)];

  const gmail = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    // Google shows the app password in groups of four; the spaces are not part of it.
    auth: { user: GMAIL_USER.trim(), pass: GMAIL_APP_PASSWORD.replace(/\s/g, '') },
    pool: true,
    maxConnections: 3,
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });

  const done: ('sent' | 'refused' | undefined)[] = content.to.map(() => undefined);
  let next = 0;
  let stopped: 'limit' | 'error' | null = null;

  const sendTheRest = async () => {
    while (stopped === null && next < content.to.length) {
      const index = next++;
      try {
        await gmail.sendMail({
          from: { name: 'CivicWatch', address: GMAIL_USER.trim() },
          // One person per email: nobody sees who else has an account.
          to: content.to[index],
          subject: content.title,
          text,
          html,
          priority: isAlert(content) ? 'high' : 'normal',
        });
        done[index] = 'sent';
      } catch (error) {
        const problem = error as MailError;
        if (!isLimit(problem) && isBadAddress(problem)) {
          done[index] = 'refused';
          continue;
        }
        stopped = isLimit(problem) ? 'limit' : 'error';
        // The code only: the full error can hold the address and the login.
        console.error('Emergency email failed:', problem.code ?? 'unknown');
      }
    }
  };
  await Promise.all([sendTheRest(), sendTheRest(), sendTheRest()]);
  gmail.close();

  // The API goes on from the first address that is still open.
  const firstOpen = done.indexOf(undefined);
  const handled = firstOpen === -1 ? done.length : firstOpen;
  return Response.json({
    handled,
    failed: done.slice(0, handled).filter((result) => result === 'refused').length,
    limit: stopped === 'limit',
  });
}

const HELP_TITLE = 'Injured, trapped or in any difficulty? Call now';
const SOS = 'You can also send an SOS to a hospital near you in CivicWatch, under Emergency.';
const PASS_ON = 'Not there yourself? Please tell the people you know in that area.';
const REASON = 'You get this because you have a CivicWatch account.';

// No link, as in the forgot-password email: Gmail distrusts those from a Gmail address.
const alertText = ({ message, advice, numbers, source }: Alert) => `${message}

WHAT TO DO NOW
${advice.map((item, i) => `${i + 1}. ${item}`).join('\n')}

${HELP_TITLE.toUpperCase()}
${numbers.map(({ number, name, text }) => `${number}  ${name}. ${text}`).join('\n')}

${SOS}
${PASS_ON}

${source}
${REASON}
`;

const newsText = ({ message, source }: Content) => `${message}

${source}
${REASON}
`;

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** The frame both emails share. `inside` and `kind` are HTML of our own. */
const page = ({ title, message, source }: Content, kind: string, color: string, inside = '') => `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title></head>
<body style="margin:0;padding:16px 8px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#1e293b;">
<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
  <div style="background:${color};color:#ffffff;padding:20px 24px;">
    <p style="margin:0;font-size:14px;">${kind}</p>
    <h1 style="margin:4px 0 0;font-size:22px;line-height:1.3;">${escape(title)}</h1>
  </div>
  <div style="padding:24px;">
    <p style="margin:0;">${escape(message).replace(/\r?\n/g, '<br>')}</p>${inside}
    <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;color:#64748b;">${escape(source)}<br>${REASON}</p>
  </div>
</div>
</body>
</html>`;

const newsHtml = (content: Content) => page(content, 'CivicWatch announcement', '#0f766e');

const alertHtml = (alert: Alert) => page(alert, 'CivicWatch emergency alert', '#b91c1c', `
    <h2 style="margin:24px 0 8px;font-size:18px;">What to do now</h2>
    <ol style="margin:0;padding-left:24px;">${alert.advice.map((item) => `<li style="margin:0 0 8px;">${escape(item)}</li>`).join('')}</ol>
    <div style="margin:24px 0;padding:16px 20px;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;">
      <h2 style="margin:0 0 8px;font-size:18px;color:#991b1b;">${HELP_TITLE}</h2>
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${alert.numbers
        .map(
          ({ number, name, text }) =>
            `<tr><td style="padding:6px 16px 6px 0;font-size:24px;font-weight:bold;color:#b91c1c;">${escape(number)}</td><td style="padding:6px 0;font-size:15px;line-height:1.4;"><strong>${escape(name)}</strong><br>${escape(text)}</td></tr>`,
        )
        .join('')}</table>
      <p style="margin:12px 0 0;font-size:15px;">${SOS}</p>
    </div>
    <p style="margin:0;">${PASS_ON}</p>`);
