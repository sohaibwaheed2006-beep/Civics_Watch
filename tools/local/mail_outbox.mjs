/**
 * A stand-in mailbox for "run-local.bat demo".
 *
 * It runs the real email functions from /api, but where they would hand the
 * finished email to Gmail it keeps it and shows it on http://localhost:5190.
 * Nothing leaves this computer.
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import nodemailer from 'nodemailer';

const PORT = 5190;
const WEBSITE = 'http://localhost:5180';

const settings = readFileSync(new URL('./local.env', import.meta.url), 'utf8');
process.env.PASSWORD_RESET_EMAIL_SECRET = /^PASSWORD_RESET_EMAIL_SECRET=(.+)$/m.exec(settings)?.[1].trim();
process.env.GMAIL_USER = 'civicwatch@example.com';
process.env.GMAIL_APP_PASSWORD = 'not-a-real-password';

const caught = [];
nodemailer.createTransport = () => ({
  async sendMail({ to, subject, html, text }) {
    await new Promise((done) => setTimeout(done, 150));
    caught.unshift({ id: caught.length + 1, to: String(to), subject, html, text, at: Date.now() });
  },
  close() {},
});

// Loaded after the line above, so they get the stand-in and not Gmail.
const functions = {
  '/api/emergency-alert-email': await import('../../api/emergency-alert-email.ts'),
  '/api/password-reset-email': await import('../../api/password-reset-email.ts'),
};

const PAGE = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Caught emails</title>
<style>
  * { box-sizing: border-box; margin: 0 }
  body { font: 15px/1.5 system-ui, sans-serif; color: #0f172a; background: #f1f5f9; height: 100vh; display: flex; flex-direction: column }
  header { background: #0f766e; color: #fff; padding: 14px 20px }
  h1 { font-size: 18px }
  header p { font-size: 14px; opacity: .9 }
  main { flex: 1; min-height: 0; display: flex }
  ul { list-style: none; padding: 0; width: 340px; overflow: auto; background: #fff; border-right: 1px solid #cbd5e1 }
  button { font: inherit; color: inherit; text-align: left; width: 100%; padding: 12px 16px; border: 0; border-bottom: 1px solid #e2e8f0; background: none; cursor: pointer }
  button:hover { background: #f0fdfa }
  button[aria-current=true] { background: #ccfbf1 }
  button strong, button span { display: block; overflow-wrap: anywhere }
  button span { font-size: 13px; color: #475569 }
  iframe { flex: 1; border: 0; background: #fff }
  #none { padding: 24px 16px; color: #475569 }
  @media (max-width: 700px) { main { flex-direction: column } ul { width: auto; max-height: 40vh; border-right: 0; border-bottom: 1px solid #cbd5e1 } }
</style>
<header><h1>Caught emails: <span id="count">0</span></h1><p>The emails the demo website would have sent. They stay on this computer.</p></header>
<main><ul id="list"><li id="none">No emails yet. Start a practice alert on the admin's Emergency Control page.</li></ul><iframe id="mail" title="Email" sandbox></iframe></main>
<script>
  const list = document.getElementById('list');
  let known = 0;
  let open = null;
  function show(mail) {
    open = mail.id;
    document.getElementById('mail').srcdoc = mail.html;
    for (const button of list.querySelectorAll('button')) button.setAttribute('aria-current', button.dataset.id == open);
  }
  async function refresh() {
    const mails = await fetch('/emails').then((r) => r.json()).catch(() => null);
    if (!mails || mails.length === known) return;
    known = mails.length;
    document.getElementById('count').textContent = known;
    list.replaceChildren(...mails.map((mail) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      const subject = document.createElement('strong');
      const line = document.createElement('span');
      subject.textContent = mail.subject;
      line.textContent = 'To ' + mail.to + ', ' + new Date(mail.at).toLocaleTimeString();
      button.append(subject, line);
      button.dataset.id = mail.id;
      button.onclick = () => show(mail);
      item.append(button);
      return item;
    }));
    show(mails.find((mail) => mail.id === open) ?? mails[0]);
  }
  refresh();
  setInterval(refresh, 2000);
</script>
</html>`;

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, `http://localhost:${PORT}`);
  const answer = (status, type, body) => response.writeHead(status, { 'Content-Type': type }).end(body);
  try {
    if (request.method === 'POST' && functions[pathname]) {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const result = await functions[pathname].POST(
        new Request(`http://localhost:${PORT}${pathname}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: request.headers.authorization ?? '' },
          body: Buffer.concat(chunks),
        })
      );
      return answer(result.status, 'application/json', await result.text());
    }
    if (pathname === '/') return answer(200, 'text/html; charset=utf-8', PAGE);
    if (pathname === '/emails') return answer(200, 'application/json', JSON.stringify(caught));
    // A link inside an email points at the website.
    response.writeHead(302, { Location: `${WEBSITE}${request.url}` }).end();
  } catch (error) {
    console.error(error);
    answer(500, 'application/json', '{}');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Caught emails: http://localhost:${PORT}`));
