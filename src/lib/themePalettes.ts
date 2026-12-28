export type ThemePaletteId =
  | 'electric-cyan'
  | 'monza-red'
  | 'high-voltage-amber'
  | 'bavarian-ice-blue';

export interface PaletteThemeTokens {
  primaryColor: string;
  secondaryColor: string;
  bgBase: string;
  surfaceColor: string;
  elevatedColor: string;
  borderColor: string;
  textPrimary: string;
  textSecondary: string;
}

export interface PaletteDefinition {
  id: ThemePaletteId;
  name: string;
  darkSubtitle: string;
  lightSubtitle: string;
  accentLabel: string;
  swatchPrimary: string;
  swatchSecondary: string;
  dark: PaletteThemeTokens;
  light: PaletteThemeTokens;
}

export const DEFAULT_PALETTE_ID: ThemePaletteId = 'electric-cyan';
export const PALETTE_STORAGE_KEY = 'ramti_palette_pref_v1';

export const THEME_PALETTES: readonly PaletteDefinition[] = [
  {
    id: 'electric-cyan',
    name: 'Electric Cyan',
    darkSubtitle: 'RAMTi Cyber Diagnostic',
    lightSubtitle: 'Cleanroom Studio Silver',
    accentLabel: 'Azure & Cyan',
    swatchPrimary: '#2E8BFF',
    swatchSecondary: '#22D3EE',
    dark: {
      primaryColor: '#2E8BFF',
      secondaryColor: '#22D3EE',
      bgBase: '#060B14',
      surfaceColor: '#0D1524',
      elevatedColor: '#152238',
      borderColor: '#1F314D',
      textPrimary: '#F4F8FD',
      textSecondary: '#94A8C4',
    },
    light: {
      primaryColor: '#0284C7',
      secondaryColor: '#0EA5E9',
      bgBase: '#F8FAFC',
      surfaceColor: '#FFFFFF',
      elevatedColor: '#F1F5F9',
      borderColor: '#CBD5E1',
      textPrimary: '#0F172A',
      textSecondary: '#334155',
    },
  },
  {
    id: 'monza-red',
    name: 'Monza Red',
    darkSubtitle: 'Italian Supercar & Maranello',
    lightSubtitle: 'Grand Prix Cleanroom',
    accentLabel: 'Crimson & Coral',
    swatchPrimary: '#EF4444',
    swatchSecondary: '#F87171',
    dark: {
      primaryColor: '#EF4444',
      secondaryColor: '#F87171',
      bgBase: '#0B0708',
      surfaceColor: '#180F12',
      elevatedColor: '#25181C',
      borderColor: '#3D1F26',
      textPrimary: '#FFF1F2',
      textSecondary: '#FDA4AF',
    },
    light: {
      primaryColor: '#DC2626',
      secondaryColor: '#E11D48',
      bgBase: '#FFFBFB',
      surfaceColor: '#FFFFFF',
      elevatedColor: '#FEE2E2',
      borderColor: '#FECDD3',
      textPrimary: '#1C1917',
      textSecondary: '#44403C',
    },
  },
  {
    id: 'high-voltage-amber',
    name: 'High-Voltage Amber',
    darkSubtitle: 'ECU Dyno & Calibration',
    lightSubtitle: 'Engineering Draftsman',
    accentLabel: 'Dyno Amber & Gold',
    swatchPrimary: '#F59E0B',
    swatchSecondary: '#FBBF24',
    dark: {
      primaryColor: '#F59E0B',
      secondaryColor: '#FBBF24',
      bgBase: '#0C0A06',
      surfaceColor: '#1A160F',
      elevatedColor: '#292217',
      borderColor: '#3E321F',
      textPrimary: '#FFFBEB',
      textSecondary: '#FDE68A',
    },
    light: {
      primaryColor: '#D97706',
      secondaryColor: '#B45309',
      bgBase: '#FFFDF7',
      surfaceColor: '#FFFFFF',
      elevatedColor: '#FEF3C7',
      borderColor: '#FDE68A',
      textPrimary: '#1C1917',
      textSecondary: '#44403C',
    },
  },
  {
    id: 'bavarian-ice-blue',
    name: 'Bavarian Ice Blue',
    darkSubtitle: 'BMW M Specialist Precision',
    lightSubtitle: 'Alpine Frost & Titanium',
    accentLabel: 'M-Blue & Ice Blue',
    swatchPrimary: '#3B82F6',
    swatchSecondary: '#60A5FA',
    dark: {
      primaryColor: '#3B82F6',
      secondaryColor: '#60A5FA',
      bgBase: '#070A11',
      surfaceColor: '#0F172A',
      elevatedColor: '#1E293B',
      borderColor: '#25334D',
      textPrimary: '#F0F6FF',
      textSecondary: '#93C5FD',
    },
    light: {
      primaryColor: '#2563EB',
      secondaryColor: '#38BDF8',
      bgBase: '#F8FAFD',
      surfaceColor: '#FFFFFF',
      elevatedColor: '#EFF6FF',
      borderColor: '#BFDBFE',
      textPrimary: '#0F172A',
      textSecondary: '#334155',
    },
  },
];

export const THEME_PALETTE_MAP: Record<ThemePaletteId, PaletteDefinition> = {
  'electric-cyan': THEME_PALETTES[0],
  'monza-red': THEME_PALETTES[1],
  'high-voltage-amber': THEME_PALETTES[2],
  'bavarian-ice-blue': THEME_PALETTES[3],
};

export function isValidPaletteId(id: unknown): id is ThemePaletteId {
  return (
    typeof id === 'string' &&
    (id === 'electric-cyan' ||
      id === 'monza-red' ||
      id === 'high-voltage-amber' ||
      id === 'bavarian-ice-blue')
  );
}

export function resolvePaletteTokens(
  mode: 'dark' | 'light',
  paletteId: ThemePaletteId,
): PaletteThemeTokens {
  const definition = THEME_PALETTE_MAP[paletteId] || THEME_PALETTE_MAP[DEFAULT_PALETTE_ID];
  return mode === 'light' ? definition.light : definition.dark;
}

export function readStoredPalette(): ThemePaletteId {
  if (typeof window === 'undefined') return DEFAULT_PALETTE_ID;
  try {
    const stored = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    if (isValidPaletteId(stored)) return stored;
    return DEFAULT_PALETTE_ID;
  } catch {
    return DEFAULT_PALETTE_ID;
  }
}

export function writeStoredPalette(id: ThemePaletteId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PALETTE_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota errors
  }
}
