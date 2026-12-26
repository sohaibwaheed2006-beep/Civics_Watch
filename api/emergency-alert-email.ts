import { createHash, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';

/**
 * Sends one flood or earthquake alert to a small batch of accounts through
 * Gmail. Runs on Vercel because the API's host blocks Gmail's ports.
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
  advice: z.array(line(200)).min(1).max(6),
  source: line(200),
});
type Alert = z.infer<typeof requestSchema>;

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
  if (!body.success) return answer(400, 'Expected addresses, a title, a message, advice and a source.');
  const alert = body.data;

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

  const done: ('sent' | 'refused' | undefined)[] = alert.to.map(() => undefined);
  let next = 0;
  let stopped: 'limit' | 'error' | null = null;

  const sendTheRest = async () => {
    while (stopped === null && next < alert.to.length) {
      const index = next++;
      try {
        await gmail.sendMail({
          from: { name: 'CivicWatch', address: GMAIL_USER.trim() },
          // One person per email: nobody sees who else has an account.
          to: alert.to[index],
          subject: alert.title,
          text: asText(alert),
          html: asHtml(alert),
          priority: 'high',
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

const HELP =
  'If somebody is hurt, call 1122. You can also send an SOS to a nearby hospital in the CivicWatch app or website, under Emergency.';
const REASON = 'You get this because you have a CivicWatch account.';

// No link, as in the forgot-password email: Gmail distrusts those from a Gmail address.
const asText = ({ message, advice, source }: Alert) => `${message}

What to do:
${advice.map((item) => `- ${item}`).join('\n')}

${HELP}

${source}
${REASON}
`;

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const asHtml = ({ title, message, advice, source }: Alert) => `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b;">
  <p style="font-size:18px;color:#b91c1c;"><strong>${escape(title)}</strong></p>
  <p>${escape(message)}</p>
  <p><strong>What to do</strong></p>
  <ul>${advice.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>
  <p>${HELP}</p>
  <p style="font-size:13px;color:#64748b;">${escape(source)}<br>${REASON}</p>
</body>
</html>`;
