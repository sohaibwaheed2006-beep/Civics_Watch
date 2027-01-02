/**
 * Light or dark. The choice is remembered in this browser; without one the
 * site follows the device. index.html sets it before the first paint, so
 * nothing flashes.
 */
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

type Theme = 'light' | 'dark';

const THEME_EVENT = 'app:theme-change';

// The inline script in index.html has already applied the right class before
// paint, so read it back instead of working it out again.
const currentTheme = (): Theme =>
  document.documentElement.classList.contains('dark') ? 'dark' : 'light';

function hasSavedTheme(): boolean {
  try {
    return localStorage.getItem('theme') !== null;
  } catch {
    return false;
  }
}

/** Apply a theme to <html>. Only an explicit user choice is persisted. */
function applyTheme(theme: Theme, persist: boolean) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  // Keeps the mobile browser chrome in step with the page.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#00120d' : '#0d9488');
  if (persist) {
    try {
      localStorage.setItem('theme', theme);
    } catch {
      // Storage can be blocked in private mode; the choice then lasts the visit.
    }
  }
  // Several toggles can be mounted at once; keep them in step.
  window.dispatchEvent(new CustomEvent<Theme>(THEME_EVENT, { detail: theme }));
}

export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  useEffect(() => {
    const onThemeEvent = (e: Event) => setTheme((e as CustomEvent<Theme>).detail);
    window.addEventListener(THEME_EVENT, onThemeEvent);

    // Until someone picks a theme themselves, follow the OS setting live.
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSystemChange = (e: MediaQueryListEvent) => {
      if (!hasSavedTheme()) applyTheme(e.matches ? 'dark' : 'light', false);
    };
    media?.addEventListener?.('change', onSystemChange);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'theme' && (e.newValue === 'dark' || e.newValue === 'light')) {
        applyTheme(e.newValue, false);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onThemeEvent);
      media?.removeEventListener?.('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return [theme, (next) => applyTheme(next, true)];
}

export function ThemeToggle({ showLabel = false, className }: { showLabel?: boolean; className?: string }) {
  const [theme, setTheme] = useTheme();
  const dark = theme === 'dark';
  return (
    <Switch
      checked={dark}
      onChange={(on) => setTheme(on ? 'dark' : 'light')}
      label="Dark mode"
      showLabel={showLabel}
      className={className}
      icon={dark ? <Moon className="h-3 w-3" strokeWidth={2.6} /> : <Sun className="h-3 w-3" strokeWidth={2.6} />}
    />
  );
}
