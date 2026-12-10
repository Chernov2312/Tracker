import { useCallback, useEffect, useState } from 'react';
import { applyTheme, getNextTheme, resolveInitialTheme, type Theme } from './theme.js';

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => resolveInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setTheme = useCallback((nextTheme: Theme) => {
    setThemeState(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => getNextTheme(prev));
  }, []);

  return {
    theme,
    setTheme,
    toggleTheme,
  };
}
