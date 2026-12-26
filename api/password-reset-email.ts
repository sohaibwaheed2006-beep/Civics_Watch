import { createHash, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';

/**
 * Sends the forgot-password email through Gmail. Runs on Vercel because the
 * API's host blocks Gmail's ports.
 *
 * Only the API may call it, and it can send this one email and nothing else:
 * the caller supplies an address and a code, never a subject or text.
 *
 * Settings (Vercel > Settings > Environment Variables):
 *   GMAIL_USER                   the Gmail address that sends
 *   GMAIL_APP_PASSWORD           its app password, not its normal password
 *   PASSWORD_RESET_EMAIL_SECRET  the same value as on the API
 */

const requestSchema = z.object({
  to: z.string().email().max(254),
  code: z.string().regex(/^[0-9A-Z]{4}(-[0-9A-Z]{1,4}){2,3}$/),
  minutes: z.number().int().positive(),
});

const answer = (status: number, message: string) => Response.json({ message }, { status });

/** Compares without giving away, through timing, how much of the value was right. */
function isSame(a: string, b: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export async function POST(request: Request): Promise<Response> {
  const { GMAIL_USER, GMAIL_APP_PASSWORD, PASSWORD_RESET_EMAIL_SECRET } = process.env;
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD || !PASSWORD_RESET_EMAIL_SECRET) {
    return answer(503, 'Email is not set up.');
  }
  if (!isSame(request.headers.get('authorization') ?? '', `Bearer ${PASSWORD_RESET_EMAIL_SECRET.trim()}`)) {
    return answer(401, 'Not allowed.');
  }

  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return answer(400, 'Expected an email address, a code and minutes.');
  const { to, code, minutes } = body.data;

  const gmail = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    // Google shows the app password in groups of four; the spaces are not part of it.
    auth: { user: GMAIL_USER.trim(), pass: GMAIL_APP_PASSWORD.replace(/\s/g, '') },
    connectionTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    await gmail.sendMail({
      from: { name: 'CivicWatch', address: GMAIL_USER.trim() },
      to,
      subject: 'Your CivicWatch code',
      text: asText(code, minutes),
      html: asHtml(code, minutes),
    });
  } catch (error) {
    // The code only: the full error can hold the address and the login.
    console.error('Password reset email failed:', (error as { code?: string }).code ?? 'unknown');
    return answer(502, 'Gmail did not accept the email.');
  }
  return answer(200, 'Sent.');
}

// No link, button or banner: Gmail files a "reset your password" message with a
// link, sent from a Gmail address, under spam as likely phishing.
const asText = (code: string, minutes: number) => `Hello,

Your CivicWatch code is ${code}

You asked for it because you forgot your password. Type it on the page where you asked, then choose a new password. It works once, for ${minutes} minutes.

If you did not ask for this, you can ignore this message. Your password stays the same.

CivicWatch
`;

const asHtml = (code: string, minutes: number) => `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b;">
  <p>Hello,</p>
  <p>Your CivicWatch code is<br><strong style="font-size:22px;letter-spacing:1px;color:#0f766e;">${code}</strong></p>
  <p>You asked for it because you forgot your password. Type it on the page where you asked, then choose a new password. It works once, for ${minutes} minutes.</p>
  <p>If you did not ask for this, you can ignore this message. Your password stays the same.</p>
  <p>CivicWatch</p>
</body>
</html>`;
