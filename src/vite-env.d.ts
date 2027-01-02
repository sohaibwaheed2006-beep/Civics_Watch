/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_MAP_DEFAULT_LAT: string;
  readonly VITE_MAP_DEFAULT_LNG: string;
  readonly VITE_MAP_DEFAULT_ZOOM: string;
  readonly VITE_SENTRY_DSN?: string;
  /** Public key of the "verify you are human" box. Empty: no box. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
  /** 'true' shows the demo accounts on the sign-in page outside development. */
  readonly VITE_SHOW_DEMO_ACCOUNTS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
