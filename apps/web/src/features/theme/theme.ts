export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tracker-theme';

export const THEME_COLORS: Record<Theme, string> = {
  light: '#F4F0E8',
  dark: '#1D1D1C',
};

export function parseStoredTheme(value: string | null | undefined): Theme | null {
  if (value === 'light' || value === 'dark') {
    return value;
  }
  return null;
}

export function resolveInitialTheme(options?: {
  storedValue?: string | null;
  prefersDark?: boolean;
}): Theme {
  if (options) {
    const parsed = parseStoredTheme(options.storedValue);
    if (parsed) {
      return parsed;
    }
    return options.prefersDark ? 'dark' : 'light';
  }

  if (typeof window === 'undefined') {
    return 'light';
  }

  try {
    const stored = parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
    if (stored) {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }

  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return 'dark';
  }

  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  return 'light';
}

export function applyTheme(theme: Theme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_COLORS[theme]);
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors.
    }
  }
}

export function getNextTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}
