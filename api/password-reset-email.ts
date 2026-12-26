import { createHash, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';

/**
 * Sends the forgot-password email through Gmail. Runs on Vercel because the
 * API's host blocks Gmail's ports.
 *
 * Only the API may call it, and it can send this one email and nothing else:
 * the caller supplies an address and a token, never a subject, text or link.
 *
 * Settings (Vercel > Settings > Environment Variables):
 *   GMAIL_USER                   the Gmail address that sends
 *   GMAIL_APP_PASSWORD           its app password, not its normal password
 *   PASSWORD_RESET_EMAIL_SECRET  the same value as on the API
 */

const requestSchema = z.object({
  to: z.string().email().max(254),
  token: z.string().max(2000).regex(/^[\w-]+\.[\w-]+\.[\w-]+$/),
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
  if (!body.success) return answer(400, 'Expected an email address, a token and minutes.');
  const { to, token, minutes } = body.data;

  // This function is part of the website, so the page is on the same address.
  const link = `${new URL(request.url).origin}/reset-password?token=${token}`;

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
      subject: 'Reset your CivicWatch password',
      text: asText(link, minutes),
      html: asHtml(link, minutes),
    });
  } catch (error) {
    // The code only: the full error can hold the address and the login.
    console.error('Password reset email failed:', (error as { code?: string }).code ?? 'unknown');
    return answer(502, 'Gmail did not accept the email.');
  }
  return answer(200, 'Sent.');
}

const asText = (link: string, minutes: number) => `Hello,

Someone asked to reset the password of your CivicWatch account.

Choose a new password here. The link works once, for ${minutes} minutes:
${link}

If this was not you, ignore this email. Your password stays the same.
`;

// Tables and inline styles: many mail apps drop everything else.
const asHtml = (link: string, minutes: number) => `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#f1f5f9;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
          <tr>
            <td style="background-color:#0d9488;padding:20px 32px;color:#ffffff;font-size:17px;font-weight:700;">CivicWatch</td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:20px;color:#0f172a;">Reset your password</h1>
              <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">Someone asked to reset the password of your CivicWatch account. Press the button to choose a new one.</p>
              <a href="${link}" style="display:inline-block;padding:13px 28px;border-radius:10px;background-color:#0d9488;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Choose a new password</a>
              <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#64748b;">The link works once, for ${minutes} minutes. If this was not you, ignore this email. Your password stays the same.</p>
              <p style="margin:16px 0 0;font-size:12px;line-height:1.6;color:#64748b;word-break:break-all;">Button not working? Open this link:<br><a href="${link}" style="color:#0f766e;">${link}</a></p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">This is an automatic email. Please do not reply.</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
