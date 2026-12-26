/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_APP_NAME: string;
  readonly VITE_MAP_DEFAULT_LAT: string;
  readonly VITE_MAP_DEFAULT_LNG: string;
  readonly VITE_MAP_DEFAULT_ZOOM: string;
  readonly VITE_ENABLE_MOCK_FALLBACK: string;
  readonly VITE_SENTRY_DSN?: string;
  /** 'true' shows the demo accounts on the sign-in page outside development. */
  readonly VITE_SHOW_DEMO_ACCOUNTS?: string;
  /** Where the Android app can be downloaded. The link is hidden without it. */
  readonly VITE_ANDROID_APK_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
