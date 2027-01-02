# CivicWatch

People report problems on their street (potholes, dead streetlights, leaks,
garbage) with a photo and a pin on the map. City staff check each report and
give it to a field worker. Everyone can follow it until it is fixed. In a flood
or an earthquake CivicWatch warns every account and takes calls for help to the
nearest hospital.

The repository holds three programs that share one API:

| Part | Folder | Built with |
|---|---|---|
| Website | `src/` | React, TypeScript, Vite, Tailwind |
| API | `app/` | FastAPI, SQLAlchemy, Alembic |
| Phone app | `mobile/` | Flutter ([its own README](mobile/README.md)) |

## Run it on your computer

You need Python 3.12 or newer and Node 20 or newer. On Windows:

```bat
run-local.bat demo
```

This installs what is missing, makes a database with example reports, and starts
everything. It does not touch Supabase or Render.

Without `demo`, `run-local.bat` uses the real online database set in `.env`. What
you change there is changed for everyone.

- Website: http://localhost:5180
- API documentation: http://localhost:8000/docs
- Emails (demo only): http://localhost:5190. They are caught there and never sent.

| Sign in as | Email | Password |
|---|---|---|
| Citizen | `citizen@example.com` | `Try-CivicWatch-2749` |
| Field worker | `worker@example.com` | `Try-CivicWatch-2749` |
| Hospital | `hospital@example.com` | `Try-CivicWatch-2749` |
| Second hospital | `hospital2@example.com` | `Try-CivicWatch-2749` |
| Administrator | `admin@example.com` | `Try-CivicWatch-2749` |

The database and the photos are in `.local/`. Delete that folder to start again
with fresh examples.

On macOS or Linux, run the same steps by hand:

```sh
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && npm install
mkdir -p .local
export NIR_ENV_FILE=tools/local/local.env
.venv/bin/python -m alembic upgrade head
.venv/bin/python tools/local/seed_demo.py
node tools/local/mail_outbox.mjs &
.venv/bin/python -m uvicorn app.main:app --port 8000 &
npm run dev -- --port 5180
```

## What each person can do

- **Citizens** send in a report, follow its progress, support other people's
  reports, reopen one that was not really fixed, and rate the repair.
- **Field workers** see their jobs with the most urgent first, get directions,
  and finish a job with a note and a photo.
- **Hospital staff** are workers who belong to a hospital. They answer calls for
  help on their SOS Desk and see no repair work.
- **Administrators** check new reports, choose a worker, set priorities and
  deadlines, manage departments and accounts, and see how fast repairs are.

The photo step can fill in the kind of problem, the title and the description.
It needs `GEMINI_API_KEY`; when Gemini does not answer, `GROQ_API_KEY` is the
backup. Without a key people fill in the form themselves.

## Floods and earthquakes

The system runs by itself; an administrator only corrects it.

1. It reads the US Geological Survey, the Pakistan Meteorological Department and
   GDACS all day. Only they, or an administrator, can start an alert. The AI
   never does.
2. The AI writes the message from the official facts. A message that says
   anything else is thrown away and a fixed text is used.
3. Every account gets a notice in the app and an email. Hospitals are told to
   get ready.
4. A citizen sees the hospitals nearby and holds one button to send an SOS. It
   is rated and given to the nearest hospital with staff accounts. A hospital
   with many open calls counts as farther away.
5. A hospital that does not answer in time loses the call to the next one. When
   none is left, the caller is told to phone 1122 and the administrators get a
   notice.

A warning that is unclear, or marked as a test, waits for an administrator.
Nobody can predict earthquakes: those alerts come minutes after the shaking.

To see it happen, start the demo, sign in as administrator, open **Emergency
Control** and press one of the practice buttons. Online there are no such buttons.

## Settings

Copy `.env.example` to `.env`; every setting is explained there. The ones that
matter most:

| Setting | What it is for |
|---|---|
| `DATABASE_URL` | Postgres in production, SQLite for local work |
| `SECRET_KEY` | Signs the sign-in tokens. Use a new random value per server |
| `CORS_ORIGINS` | The website addresses that may call the API |
| `PHOTO_STORAGE_BACKEND` | `local` disk or a `supabase` bucket |
| `GEMINI_API_KEY` | Reading photos, optional |
| `GROQ_API_KEY` | Backup when Gemini does not answer, optional |
| `EMERGENCY_WATCH_ENABLED` | The flood and earthquake watch. On in production unless set to `false` |
| `PASSWORD_RESET_EMAIL_SECRET` | Emails through Gmail, optional. `SMTP_HOST` and friends are the other way |
| `TURNSTILE_SECRET_KEY` and `VITE_TURNSTILE_SITE_KEY` | The "verify you are human" box on sign-in, register and forgotten password, optional |
| `VITE_API_BASE_URL` | The API address the website uses, ending in `/api/v1` |
| `VITE_SHOW_DEMO_ACCOUNTS` | `true` shows the demo buttons on a live sign-in page. Off by default |

`run-local.bat demo` puts `tools/local/local.env` on top of `.env`, so your real
settings stay as they are.

## Checks

```sh
npm run typecheck
npm test                       # website
npm run build
.venv\Scripts\python -m pytest # API, on a temporary database
cd mobile && flutter test      # phone app
```

## Where things are

```
src/
  app/            routes and providers
  features/       one folder per area: auth, citizen, worker, admin, map, notifications, account
  components/ui/  buttons, fields, menus, tabs and other shared pieces
  services/       calls to the API
  styles/         colours, type and base styles
app/
  api/v1/         endpoints
  services/       the rules: who may do what, and which status follows which
  models/         database tables
  migrations/     Alembic
  tests/
api/              the website's email functions, which run on Vercel
tools/local/      example data, settings and mailbox for run-local.bat
docs/             API notes and the deployment guide
```

Colours are set once in `tailwind.config.js` and `src/styles/index.css`; the
phone app repeats them in `mobile/lib/ui/theme.dart`. Animation stops for people
who ask their device for less motion.

## Put it online

[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) goes through it step by step: the
website on Vercel, the API on Render (`render.yaml`), and the database and photos
on Supabase.

## Credits

Maps, place names and the hospital list come from
[OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the
Open Database License. The website's font is Inter, under the SIL Open Font License. Where
each photo comes from is in [docs/PHOTO_CREDITS.md](docs/PHOTO_CREDITS.md).
