import { describe, expect, it } from 'vitest';
import {
  getNextTheme,
  parseStoredTheme,
  resolveInitialTheme,
  THEME_COLORS,
  THEME_STORAGE_KEY,
} from './theme.js';

describe('theme utilities', () => {
  it('uses the tracker-theme storage key from specs/003-sprint2.md', () => {
    expect(THEME_STORAGE_KEY).toBe('tracker-theme');
    expect(THEME_COLORS).toEqual({
      light: '#F4F0E8',
      dark: '#1D1D1C',
    });
  });

  it('parses valid stored theme values and ignores invalid ones', () => {
    expect(parseStoredTheme('light')).toBe('light');
    expect(parseStoredTheme('dark')).toBe('dark');
    expect(parseStoredTheme('system')).toBeNull();
    expect(parseStoredTheme(null)).toBeNull();
  });

  it('prioritizes stored theme over prefers-color-scheme and defaults to light', () => {
    expect(resolveInitialTheme({ storedValue: 'dark', prefersDark: false })).toBe('dark');
    expect(resolveInitialTheme({ storedValue: 'light', prefersDark: true })).toBe('light');
    expect(resolveInitialTheme({ storedValue: null, prefersDark: true })).toBe('dark');
    expect(resolveInitialTheme({ storedValue: null, prefersDark: false })).toBe('light');
    expect(resolveInitialTheme()).toBe('light');
  });

  it('toggles between light and dark themes', () => {
    expect(getNextTheme('light')).toBe('dark');
    expect(getNextTheme('dark')).toBe('light');
  });
});
