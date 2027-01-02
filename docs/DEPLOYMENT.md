# Deployment Guide — Frontend on Vercel, Backend on Render

This walks you through deploying the whole app for the first time:

- **Frontend** (Vite + React) → **Vercel**
- **Backend** (FastAPI) → **Render**
- **Database + photo storage** → **Supabase** (Postgres + Storage bucket)

```
  Browser ──> Vercel (React SPA) ──API calls──> Render (FastAPI) ──> Supabase Postgres
                                                     │
  Browser <────────── photo <img> ─────────────────-┴─> Supabase Storage (public bucket)
```

You need four free accounts: **GitHub**, **Supabase**, **Render**, **Vercel**.

> Deploy from the branch that actually has this code. If your work is on the
> `backend` branch, either merge it into `main` first or pick that branch in the
> Render/Vercel UI when prompted.

---

## Step 0 — Push to GitHub

```powershell
git add -A
git commit -m "Add deployment config (Vercel + Render) and Supabase photo storage"
git push
```

The repo already contains the deploy config this guide relies on: `vercel.json`,
`.vercelignore`, and `render.yaml`.

---

## Step 1 — Supabase (database + photo bucket)

1. Create a project at **supabase.com** → set a database password (save it).
2. **Database URL** — Project Settings → **Database** → *Connection string* →
   **Transaction** pooler (port **6543**). Copy it and change the prefix to the
   SQLAlchemy driver form:
   ```
   postgresql+psycopg2://postgres.<ref>:<your-password>@aws-0-<region>.pooler.supabase.com:6543/postgres
   ```
   (Use the *Transaction* pooler, not the direct 5432 connection — it's the one
   built for short-lived app connections.)
3. **API credentials** — Project Settings → **API**:
   - `Project URL` → `https://<project-id>.supabase.co`
   - `service_role` secret key (under Project API keys). **Server-side only.**
4. **Storage bucket for photos** — Storage → **New bucket**:
   - Name: `report-photos`
   - **Public bucket: ON** (so uploaded photos are viewable via a CDN URL)

Keep these three values handy: the `postgresql+psycopg2://…` URL, the project
URL, and the service-role key.

---

## Step 2 — Backend on Render

1. **render.com** → **New** → **Blueprint** → connect your GitHub repo.
2. Render reads `render.yaml` and creates a web service `nir-backend`. It will
   **prompt you for the secret env vars** (`sync: false`). Fill them in:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | the `postgresql+psycopg2://…` pooler URL from Step 1 |
   | `SUPABASE_URL` | `https://<project-id>.supabase.co` |
   | `SUPABASE_SECRET_KEY` | the service-role secret key |
   | `GEMINI_API_KEY` | the main AI that reads photos |
   | `GROQ_API_KEY` | the backup AI, asked only when Gemini does not answer. On a service that already exists, add it under **Environment**; Render does not ask again |
   | `CORS_ORIGINS` | *leave blank for now — set in Step 4* (e.g. `https://your-app.vercel.app`) |
   | `FRONTEND_BASE_URL` | *same as above, set in Step 4* |

   These are set for you automatically by `render.yaml`: `SECRET_KEY` (generated),
   `APP_ENV=production`, `DEBUG=false`, `PHOTO_STORAGE_BACKEND=supabase`,
   `SUPABASE_STORAGE_BUCKET=report-photos`, `PYTHON_VERSION`.

3. Click **Apply**. Render will:
   - `pip install -r requirements.txt`
   - run `alembic upgrade head` (creates all tables **and seeds the three
     departments + nine field-worker accounts**)
   - start `uvicorn app.main:app`
4. When it's live, copy the service URL, e.g. `https://nir-backend.onrender.com`.
   Verify it:
   - open `https://nir-backend.onrender.com/health` → should return a healthy JSON
   - open `https://nir-backend.onrender.com/docs` → interactive API docs

> **Free-tier note:** the service sleeps after ~15 min idle; the first request
> after that takes up to a minute. Normal for the free plan.

---

## Step 3 — Frontend on Vercel

1. **vercel.com** → **Add New** → **Project** → import the same GitHub repo.
2. Vercel auto-detects **Vite** (build `npm run build`, output `dist` — already
   pinned in `vercel.json`). Leave the build settings as-is.
3. Add **Environment Variables**:

   | Variable | Value |
   |---|---|
   | `VITE_API_BASE_URL` | `https://nir-backend.onrender.com/api/v1` |
   | `VITE_ENABLE_MOCK_FALLBACK` | `false` |
   | `VITE_APP_NAME` | `Neighborhood Issue Reporter` |

   > Important: include the `/api/v1` suffix on `VITE_API_BASE_URL`, and set
   > `VITE_ENABLE_MOCK_FALLBACK=false` so the app talks to the real backend
   > instead of silently using demo data.

4. **Deploy.** You'll get `https://your-app.vercel.app`.

---

## Step 4 — Connect the two origins (CORS)

The backend must allow the browser origin that Vercel gave you.

1. In **Render** → `nir-backend` → **Environment**, set:
   - `CORS_ORIGINS` = `https://your-app.vercel.app`
   - `FRONTEND_BASE_URL` = `https://your-app.vercel.app`  *(no trailing slash)*
2. Save → Render redeploys automatically.

(If you later add a custom domain, put both origins comma-separated:
`CORS_ORIGINS=https://your-app.vercel.app,https://www.yourdomain.com`.)

---

## Step 5 — First login & creating an admin

After `alembic upgrade head`, these **worker** accounts exist immediately
(password `Try-CivicWatch-2749` for all): `worker@example.com`, `adrian.worker@example.com`,
`emeka.worker@example.com`, … (nine total).

There is **no admin or citizen seeded**. To create them:

- **Citizen:** just use **Register** in the app.
- **Admin:** register normally, then promote the account in **Supabase → SQL
  Editor**:
  ```sql
  update users
  set role = 'admin', is_verified = true
  where email = 'you@example.com';
  ```
  Log out and back in — you now have the admin portal.

Test the full loop: sign in, file a report **with a photo**, and confirm the
photo displays (it's served from the Supabase public bucket, so its URL looks
like `https://<project>.supabase.co/storage/v1/object/public/report-photos/…`).

---

## Step 6 — Emails through Gmail (optional)

CivicWatch sends two emails: the code for a forgotten password, and flood and
earthquake alerts. They have no link on purpose: Gmail filed the version with a
link under spam. The API asks the website to send them (the functions in `api/`),
because Render's free plan blocks Gmail's ports. Without these settings the
forgot-password page says that email is unavailable, and alerts only show up in
the app.

1. Make a Gmail account just for the app. Turn on **2-Step Verification**, then
   create an app password at https://myaccount.google.com/apppasswords.
2. Think of a long random value: the secret that lets the API, and nobody else,
   use the website's email function.
3. **Vercel** -> project -> **Settings** -> **Environment Variables**, for
   Production:

   | Variable | Value |
   |---|---|
   | `GMAIL_USER` | the Gmail address |
   | `GMAIL_APP_PASSWORD` | the 16-letter app password, not the normal one |
   | `PASSWORD_RESET_EMAIL_SECRET` | the secret |

4. **Render** -> `nir-backend` -> **Environment**: `PASSWORD_RESET_EMAIL_SECRET`
   with the same secret. `FRONTEND_BASE_URL` must be the website's address.
5. Deploy both again. New settings only count from the next deploy.

A personal Gmail account can send about 500 emails a day. One account gets at
most three reset emails an hour. An alert for more accounts than that goes on the
next day; the notice in the app reaches everybody at once.

---

## Step 7 — Floods and earthquakes

The watch starts with the API in production. There is nothing to switch on.

1. **Change the administrator's password** if it is still the example one. Until
   then the server keeps an administrator out of the calls for help, manual
   alerts and hospital accounts. Automatic alerts work anyway.
2. **Add hospital staff:** User Directory -> **Add Worker** -> **A hospital (SOS
   calls)**. A hospital only gets calls once somebody there has an account.
   Without one nearby, callers are told to phone 1122.
3. **Keep the API awake.** Render's free plan stops it after 15 minutes without a
   visitor, and the watch stops with it. Let something open
   `https://<render>/health` every 10 minutes, or use a paid plan.

---

## Step 8 — "Verify you are human" (optional)

A box from Cloudflare Turnstile on the sign-in, register and forgotten password
forms keeps robots out. It is off until both keys are set.

**Keep this order.** With the secret key on Render and no box on the website,
nobody can sign in.

1. **Cloudflare** -> **Turnstile** -> **Add widget**. Hostname: the website's
   address without `https://`, e.g. `your-app.vercel.app`. Mode: Managed.
2. **Vercel** -> project -> **Settings** -> **Environment Variables**:
   `VITE_TURNSTILE_SITE_KEY` = the **site key**. Then **Deployments** -> newest
   -> **Redeploy**.
3. Open the sign-in page and check that the box is there.
4. **Render** -> `nir-backend` -> **Environment**: `TURNSTILE_SECRET_KEY` = the
   **secret key**. Save; Render deploys again.
5. Sign in once, in a private window.

To switch it off, empty `TURNSTILE_SECRET_KEY` on Render first.

The phone app in `mobile/` signs in through the same API and has no box, so it
cannot sign in while the check is on.

---

## Everyday workflow after setup

- **Push to the deployed branch** → Vercel and Render both auto-rebuild.
- **Backend logs / errors:** Render dashboard → Logs.
- **Frontend build logs:** Vercel dashboard → Deployments.
- **Change a secret:** update it in the Render/Vercel dashboard (not in git).

---

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Frontend loads but every API call fails / CORS error in console | `CORS_ORIGINS` on Render doesn't match the Vercel URL exactly (scheme + host, no trailing slash). Fix and redeploy. |
| App shows data but it's obviously fake / never changes | `VITE_ENABLE_MOCK_FALLBACK` is `true`, or `VITE_API_BASE_URL` is unset/misspelled. It must point at `https://<render>/api/v1`. |
| 404s on refresh of a deep link (e.g. `/admin/reports`) | `vercel.json` rewrite missing — it's included here; make sure it was committed. |
| Backend deploy fails on `alembic upgrade head` | `DATABASE_URL` wrong. It must start with `postgresql+psycopg2://` and use the **pooler** host on port 6543. |
| Uploaded photos don't appear | Bucket not **public**, or its name ≠ `SUPABASE_STORAGE_BUCKET` (`report-photos`), or `SUPABASE_SECRET_KEY`/`SUPABASE_URL` not set on Render. |
| Reset emails do not arrive | Look in spam first. Then Render -> Logs, "Password reset email ... failed": 401 means the two secrets differ, 502 means Gmail refused the login (see Vercel -> Logs), 503 means a setting is missing on Vercel. |
| "The human check did not go through" for everybody | Render -> Logs, "Human check refused": `invalid-input-secret` means `TURNSTILE_SECRET_KEY` is wrong, `invalid-input-response` that the two keys are not from the same widget. Nothing there means the website sends no answer: `VITE_TURNSTILE_SITE_KEY` is missing on Vercel, or it was not deployed again. |
| The box on the sign-in page shows an error | The website's address is not among the widget's hostnames in Cloudflare. |
| A flood or an earthquake gave no alert | Admin -> Emergency Control shows when each source last answered. "Not asked yet" long after a start means the API sleeps (Step 7). A yellow card at the top of that page is an alert that waits for your decision. |
| First request after idle is slow | Render free-tier cold start — expected. Upgrade the plan to keep it warm. |
| Can't log in as admin | No admin is seeded; register, then run the promote-to-admin SQL above. |

---

## What's configured in the repo (reference)

- `vercel.json` — Vite build + SPA rewrite for client-side routes.
- `.vercelignore` — keeps the Python backend out of the frontend deploy.
- `render.yaml` — the FastAPI web service: build/start commands, health check,
  and the env-var contract (secrets prompted, non-secrets preset).
- `PHOTO_STORAGE_BACKEND=supabase` (set on Render) switches photo storage from
  local disk to the Supabase bucket, so uploads survive restarts and their URLs
  work from any origin. Locally it defaults to `local`, so nothing changes for
  development.
