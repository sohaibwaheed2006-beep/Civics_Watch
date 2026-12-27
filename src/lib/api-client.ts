/**
 * The one way to the server. Every request of the website goes through
 * `apiClient`, which adds the address and the key of the person who is signed
 * in, translates names (the server writes full_name, the website fullName)
 * and tries once more when the connection was lost.
 */
import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import { API_BASE_URL } from './constants';

const TOKEN_STORAGE_KEY = 'nir_auth_token';
const USER_STORAGE_KEY = 'nir_auth_user';

// ---------------------------------------------------------------------------
// Case conversion between the backend (snake_case) and the frontend
// (camelCase). The backend returns `full_name`, `access_token`, `created_at`
// etc.; our components work with `fullName`, `accessToken`, `createdAt`.
// Rather than touch every call site, we normalise at the HTTP boundary.
// ---------------------------------------------------------------------------
function toCamelCaseKey(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

function toSnakeCaseKey(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    (value.constructor === Object || Object.getPrototypeOf(value) === null)
  );
}

function convertKeysDeep(
  input: unknown,
  convert: (key: string) => string
): unknown {
  if (Array.isArray(input)) {
    return input.map((item) => convertKeysDeep(item, convert));
  }
  if (isPlainObject(input)) {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      out[convert(key)] = convertKeysDeep(value, convert);
    }
    return out;
  }
  return input;
}

const toCamelCase = (v: unknown): unknown => convertKeysDeep(v, toCamelCaseKey);
const toSnakeCase = (v: unknown): unknown => convertKeysDeep(v, toSnakeCaseKey);

// ---------------------------------------------------------------------------
// Pagination envelope normaliser
// Backend returns { items: [...], meta: { page, pageSize, totalItems, ...} }.
// Frontend expects   { data: [...], total, page, limit, totalPages }.
// ---------------------------------------------------------------------------
function normalizePage(payload: unknown): unknown {
  if (!isPlainObject(payload)) return payload;
  if (!Array.isArray((payload as Record<string, unknown>).items)) return payload;
  const items = (payload as Record<string, unknown>).items as unknown[];
  const meta = ((payload as Record<string, unknown>).meta ?? {}) as Record<string, unknown>;
  const page = Number(meta.page ?? 1);
  const pageSize = Number(meta.pageSize ?? items.length ?? 0);
  const totalItems = Number(meta.totalItems ?? items.length ?? 0);
  const totalPages = Number(meta.totalPages ?? (pageSize > 0 ? Math.ceil(totalItems / pageSize) : 0));
  return {
    data: items,
    total: totalItems,
    page,
    limit: pageSize,
    totalPages,
  };
}

/**
 * The rows of a list the server sent, whether they came as a page or as a plain
 * list. An answer that is neither gives an empty list, not a crash.
 */
export function toList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  const data = (payload as { data?: unknown })?.data;
  return Array.isArray(data) ? (data as T[]) : [];
}

// The production backend runs on a free Render instance that sleeps when idle
// and needs ~30-50 s to wake up. A short timeout turned every first request
// after a quiet spell (login, photo analysis) into "Could not reach the
// server", so allow a full cold start.
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

// ---------------------------------------------------------------------------
// Backend wake-up
//
// Ping /health as soon as the app loads so the server is already waking while
// the user reads the login page or picks a photo, and keep pinging while the
// tab is visible so it does not fall asleep mid-session.
// ---------------------------------------------------------------------------
const KEEP_AWAKE_INTERVAL_MS = 10 * 60 * 1000;

function healthUrl(): string | null {
  try {
    return new URL('/health', new URL(API_BASE_URL, window.location.origin)).toString();
  } catch {
    return null;
  }
}

export function warmUpBackend(): void {
  const url = healthUrl();
  if (!url || typeof fetch === 'undefined') return;
  const ping = () => {
    if (document.visibilityState === 'hidden') return;
    fetch(url, { method: 'GET', mode: 'cors', cache: 'no-store' }).catch(() => {
      // Best effort: the real request will surface any error.
    });
  };
  ping();
  window.setInterval(ping, KEEP_AWAKE_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') ping();
  });
}

// Attach bearer token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Convert JSON request bodies to snake_case so the FastAPI schemas accept
    // them. FormData / Blob bodies are left untouched (multipart uploads).
    if (config.data && !(config.data instanceof FormData) && !(config.data instanceof Blob)) {
      config.data = toSnakeCase(config.data);
    }

    // For multipart uploads the browser MUST set the Content-Type itself so it
    // includes the `boundary=...` parameter. The instance default
    // ('application/json') and any hand-set 'multipart/form-data' header lack
    // the boundary and make the server reject the body with
    // "Missing boundary in multipart". Deleting the header here lets axios set
    // the correct one with the boundary.
    if (config.data instanceof FormData && config.headers) {
      const headers = config.headers as unknown as {
        delete?: (name: string) => void;
        [key: string]: unknown;
      };
      if (typeof headers.delete === 'function') {
        headers.delete('Content-Type');
      } else {
        delete headers['Content-Type'];
      }
    }

    // Query params also go through the snake_case converter.
    if (config.params) {
      config.params = toSnakeCase(config.params);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Normalise responses: snake_case -> camelCase, and {items,meta} -> {data,...}.
apiClient.interceptors.response.use(
  (response) => {
    if (response.data && typeof response.data === 'object') {
      const camel = toCamelCase(response.data);
      response.data = normalizePage(camel);
    }
    return response;
  },
  async (error: AxiosError) => {
    // No response at all (connection dropped while the server was waking,
    // flaky mobile network): retry once after a short pause. Timeouts are not
    // retried, since they already waited the full minute.
    const config = error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined;
    if (
      config &&
      !error.response &&
      !config._retried &&
      error.code !== 'ECONNABORTED' &&
      error.code !== 'ERR_CANCELED'
    ) {
      config._retried = true;
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return apiClient.request(config);
    }

    // The key has run out or is not accepted any more: forget it.
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;
      if (!currentPath.includes('/login') && !currentPath.includes('/register')) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(USER_STORAGE_KEY);
      }
    }
    // Still camelCase-normalise error payloads so parsers can read them.
    if (error.response?.data && typeof error.response.data === 'object') {
      error.response.data = toCamelCase(error.response.data) as typeof error.response.data;
    }
    return Promise.reject(error);
  }
);

/** The key and the person, kept in the browser between visits. */
export const authStorage = {
  getToken(): string | null {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  },
  setToken(token: string): void {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  },
  getUser<T>(): T | null {
    const userStr = localStorage.getItem(USER_STORAGE_KEY);
    if (!userStr) return null;
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  },
  setUser<T>(user: T): void {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  },
  clear(): void {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  },
};
