/**
 * The start of the website. index.html loads this file, and everything else
 * follows from here.
 *
 * Where to find things in src:
 * - app: what is around every page, and which address opens which page
 * - features: the pages, one folder for each role (citizen, worker, admin) or
 *   topic (auth, account, map, notifications)
 * - components: building blocks that several pages use (buttons, cards,
 *   tables, maps, emergency parts, the frame around the pages)
 * - services: every question to the server, one file for each topic
 * - hooks: small pieces of behaviour that pages share, such as "who is signed
 *   in"
 * - lib: helpers and fixed lists (names, colours, menus, who may do what)
 * - schemas: the rules a form checks before it is sent
 * - types: what the data from the server looks like
 * - styles: colours for light and dark, and the few styles Tailwind does not
 *   have
 * - test: the automatic tests
 *
 * Next to src:
 * - api: two small functions that run on Vercel and send the emails
 * - public: pictures, icons and sw.js, which shows the pop-ups
 * - shared: the emergency numbers and precautions, read by the website, the
 *   emails, the server and the phone app
 * - app: the server (Python), mobile: the phone app (Flutter)
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from '@/app/App';
import { AppErrorBoundary } from '@/components/error-boundary';
import { initObservability } from '@/lib/observability';
import { warmUpBackend } from '@/lib/api-client';
import '@fontsource-variable/inter/index.css';
import 'leaflet/dist/leaflet.css';
import '@/styles/index.css';

// Start error tracking before the app renders so startup errors are captured.
// No-op unless VITE_SENTRY_DSN is configured.
initObservability();

// Wake the (free-tier, sleep-when-idle) backend right away.
warmUpBackend();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
