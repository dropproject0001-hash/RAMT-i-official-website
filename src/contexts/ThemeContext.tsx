import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_PALETTE_ID,
  readStoredPalette,
  resolvePaletteTokens,
  writeStoredPalette,
  type PaletteThemeTokens,
  type ThemePaletteId,
} from '../lib/themePalettes';

export type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'ramti_theme_mode_v1';

// Backwards-compatible export mapping to the default light palette
export const HIGH_CONTRAST_LIGHT_TOKENS = {
  primaryColor: '#0284C7',
  secondaryColor: '#0EA5E9',
  bgBase: '#F8FAFC',
  surfaceColor: '#FFFFFF',
  elevatedColor: '#F1F5F9',
  borderColor: '#CBD5E1',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
} as const;

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
    return 'dark';
  } catch {
    return 'dark';
  }
}

export interface ThemeContextValue {
  themeMode: ThemeMode;
  isLight: boolean;
  paletteId: ThemePaletteId;
  activeTokens: PaletteThemeTokens;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  setPaletteId: (id: ThemePaletteId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'dark',
  isLight: false,
  paletteId: DEFAULT_PALETTE_ID,
  activeTokens: resolvePaletteTokens('dark', DEFAULT_PALETTE_ID),
  setThemeMode: () => {},
  toggleTheme: () => {},
  setPaletteId: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readInitialTheme);
  const [paletteId, setPaletteIdState] = useState<ThemePaletteId>(readStoredPalette);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const setPaletteId = useCallback((id: ThemePaletteId) => {
    setPaletteIdState(id);
    writeStoredPalette(id);
  }, []);

  const activeTokens = useMemo<PaletteThemeTokens>(() => {
    return resolvePaletteTokens(themeMode, paletteId);
  }, [themeMode, paletteId]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(themeMode);
    root.dataset.theme = themeMode;
    root.dataset.palette = paletteId;
    root.style.colorScheme = themeMode;
  }, [themeMode, paletteId]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeMode,
      isLight: themeMode === 'light',
      paletteId,
      activeTokens,
      setThemeMode,
      toggleTheme,
      setPaletteId,
    }),
    [themeMode, paletteId, activeTokens, setThemeMode, toggleTheme, setPaletteId],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

