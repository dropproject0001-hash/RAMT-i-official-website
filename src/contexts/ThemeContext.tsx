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

export type IndustrialFinishId =
  | 'vermilion'
  | 'cobalt'
  | 'forest'
  | 'brass'
  | 'graphite';

export interface IndustrialFinishDefinition {
  id: IndustrialFinishId;
  label: string;
  swatchLight: string;
  swatchDark: string;
}

export const INDUSTRIAL_FINISHES: readonly IndustrialFinishDefinition[] = [
  { id: 'vermilion', label: 'Signal Vermilion', swatchLight: '#c8371e', swatchDark: '#c8371e' },
  { id: 'cobalt', label: 'Technical Cobalt', swatchLight: '#1d4ed8', swatchDark: '#60a5fa' },
  { id: 'forest', label: 'British Racing Green', swatchLight: '#15624a', swatchDark: '#34d399' },
  { id: 'brass', label: 'Machined Brass', swatchLight: '#9a6513', swatchDark: '#e5a93c' },
  { id: 'graphite', label: 'Pure Monochrome', swatchLight: '#111110', swatchDark: '#f3f2ee' },
] as const;

export const DEFAULT_FINISH_ID: IndustrialFinishId = 'vermilion';

const THEME_STORAGE_KEY = 'ramti_editorial_theme_v2';
const FINISH_STORAGE_KEY = 'ramti_editorial_finish_v1';

// Backwards-compatible export mapping to the default light editorial paper surface
export const HIGH_CONTRAST_LIGHT_TOKENS = {
  primaryColor: '#c8371e',
  secondaryColor: '#c8371e',
  bgBase: '#f5f4f0',
  surfaceColor: '#ffffff',
  elevatedColor: '#eceae3',
  borderColor: 'rgba(17, 17, 16, 0.14)',
  textPrimary: '#111110',
  textSecondary: '#5a5954',
} as const;

function isValidFinishId(id: unknown): id is IndustrialFinishId {
  return (
    id === 'vermilion' ||
    id === 'cobalt' ||
    id === 'forest' ||
    id === 'brass' ||
    id === 'graphite'
  );
}

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
    return 'light';
  } catch {
    return 'light';
  }
}

function readInitialFinish(): IndustrialFinishId {
  if (typeof window === 'undefined') return DEFAULT_FINISH_ID;
  try {
    const stored = window.localStorage.getItem(FINISH_STORAGE_KEY);
    if (isValidFinishId(stored)) return stored;
    return DEFAULT_FINISH_ID;
  } catch {
    return DEFAULT_FINISH_ID;
  }
}

export interface ThemeContextValue {
  themeMode: ThemeMode;
  isLight: boolean;
  paletteId: ThemePaletteId;
  finishId: IndustrialFinishId;
  activeTokens: PaletteThemeTokens;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  setPaletteId: (id: ThemePaletteId) => void;
  setFinishId: (id: IndustrialFinishId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'light',
  isLight: true,
  paletteId: DEFAULT_PALETTE_ID,
  finishId: DEFAULT_FINISH_ID,
  activeTokens: resolvePaletteTokens('light', DEFAULT_PALETTE_ID),
  setThemeMode: () => {},
  toggleTheme: () => {},
  setPaletteId: () => {},
  setFinishId: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readInitialTheme);
  const [paletteId, setPaletteIdState] = useState<ThemePaletteId>(readStoredPalette);
  const [finishId, setFinishIdState] = useState<IndustrialFinishId>(readInitialFinish);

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

  const setFinishId = useCallback((id: IndustrialFinishId) => {
    setFinishIdState(id);
    try {
      window.localStorage.setItem(FINISH_STORAGE_KEY, id);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const activeTokens = useMemo<PaletteThemeTokens>(() => {
    const base = resolvePaletteTokens(themeMode, paletteId);
    const def = INDUSTRIAL_FINISHES.find((f) => f.id === finishId) || INDUSTRIAL_FINISHES[0];
    const accent = themeMode === 'dark' ? def.swatchDark : def.swatchLight;
    if (themeMode === 'light') {
      return {
        ...base,
        primaryColor: accent,
        secondaryColor: accent,
        bgBase: '#f5f4f0',
        surfaceColor: '#ffffff',
        elevatedColor: '#eceae3',
        borderColor: '#d9d6ce',
        textPrimary: '#111110',
        textSecondary: '#5a5954',
      };
    }
    return {
      ...base,
      primaryColor: accent,
      secondaryColor: accent,
      bgBase: '#0f0f10',
      surfaceColor: '#161618',
      elevatedColor: '#1e1e21',
      borderColor: '#2c2c30',
      textPrimary: '#f3f2ee',
      textSecondary: '#a3a29c',
    };
  }, [themeMode, paletteId, finishId]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light', 'theme-dark', 'theme-light');
    root.classList.add(themeMode, `theme-${themeMode}`);
    INDUSTRIAL_FINISHES.forEach((f) => root.classList.remove(`finish-${f.id}`));
    root.classList.add(`finish-${finishId}`);
    root.dataset.theme = themeMode;
    root.dataset.palette = paletteId;
    root.dataset.finish = finishId;
    root.style.colorScheme = themeMode;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', themeMode === 'light' ? '#f5f4f0' : '#0f0f10');
    }
  }, [themeMode, paletteId, finishId]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeMode,
      isLight: themeMode === 'light',
      paletteId,
      finishId,
      activeTokens,
      setThemeMode,
      toggleTheme,
      setPaletteId,
      setFinishId,
    }),
    [themeMode, paletteId, finishId, activeTokens, setThemeMode, toggleTheme, setPaletteId, setFinishId],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
