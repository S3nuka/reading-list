import * as SystemUI from 'expo-system-ui';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { dbGetSetting, dbSetSetting } from '@/src/db/database';
import { type AppThemeColors, DARK_COLORS, LIGHT_COLORS } from '@/src/theme/colors';
import type { ThemeMode } from '@/src/types/book';

const THEME_KEY = 'theme_mode';

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: AppThemeColors;
  ready: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'dark',
  isDark: true,
  colors: DARK_COLORS,
  ready: false,
  setThemeMode: () => {},
  toggleTheme: () => {},
});

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('dark');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = await dbGetSetting(THEME_KEY);
        if (active && (saved === 'dark' || saved === 'light')) {
          setModeState(saved);
        }
      } catch {
        // Default to dark mode
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const colors = mode === 'dark' ? DARK_COLORS : LIGHT_COLORS;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});
  }, [colors.bg]);

  const setThemeMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    dbSetSetting(THEME_KEY, next).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      dbSetSetting(THEME_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      mode,
      isDark: mode === 'dark',
      colors,
      ready,
      setThemeMode,
      toggleTheme,
    }),
    [mode, colors, ready, setThemeMode, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
