import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { getPublishedVisualConfig } from '../lib/repository';
import {
  buildVisualCssVariables,
  DEFAULT_VISUAL_CONFIG,
  type VisualSiteConfig,
} from '../lib/visualConfig';

import { useTheme, HIGH_CONTRAST_LIGHT_TOKENS } from './ThemeContext';

interface VisualConfigContextValue {
  config: VisualSiteConfig;
  revisionNumber: number;
  loading: boolean;
  isPreviewMode: boolean;
  selectedSectionId: string | null;
  previewViewport: 'desktop' | 'tablet' | 'mobile';
  reloadPublished: () => Promise<void>;
  onSelectSection?: (sectionId: string) => void;
  onQuickAction?: (action: 'up' | 'down' | 'duplicate' | 'toggle' | 'delete', sectionId: string) => void;
}

const VisualConfigContext = createContext<VisualConfigContextValue>({
  config: DEFAULT_VISUAL_CONFIG,
  revisionNumber: 0,
  loading: false,
  isPreviewMode: false,
  selectedSectionId: null,
  previewViewport: 'desktop',
  reloadPublished: async () => {},
});

export const VisualConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeTokens } = useTheme();
  const [config, setConfig] = useState<VisualSiteConfig>(DEFAULT_VISUAL_CONFIG);
  const [revisionNumber, setRevisionNumber] = useState(0);
  const [loading, setLoading] = useState(true);

  const reloadPublished = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPublishedVisualConfig();
      setConfig(res.config);
      setRevisionNumber(res.revisionNumber);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadPublished();
  }, [reloadPublished]);

  const effectiveConfig = useMemo<VisualSiteConfig>(() => {
    return {
      ...config,
      theme: {
        ...config.theme,
        primaryColor: activeTokens.primaryColor,
        secondaryColor: activeTokens.secondaryColor,
        bgBase: activeTokens.bgBase,
        surfaceColor: activeTokens.surfaceColor,
        borderColor: activeTokens.borderColor,
        textPrimary: activeTokens.textPrimary,
        textSecondary: activeTokens.textSecondary,
      },
    };
  }, [config, activeTokens]);

  // Apply active published CSS custom properties to document root synchronously before paint
  useLayoutEffect(() => {
    const vars = buildVisualCssVariables(effectiveConfig);
    const root = document.documentElement;
    for (const [key, val] of Object.entries(vars)) {
      if (
        key.startsWith('--') &&
        typeof val === 'string' &&
        key !== '--ramti-font-display' &&
        key !== '--ramti-font-body' &&
        key !== '--ramti-card-radius'
      ) {
        root.style.setProperty(key, val);
      }
    }
    // Synchronize foundational canvas & editorial accent tokens with active theme + industrial finish
    root.style.setProperty('--bg-canvas', effectiveConfig.theme.bgBase);
    root.style.setProperty('--bg-surface', effectiveConfig.theme.surfaceColor);
    root.style.setProperty('--bg-elevated', activeTokens.elevatedColor);
    root.style.setProperty('--border-subtle', effectiveConfig.theme.borderColor);
    root.style.setProperty('--text-primary', effectiveConfig.theme.textPrimary);
    root.style.setProperty('--text-secondary', effectiveConfig.theme.textSecondary);
    root.style.setProperty('--accent-electric', effectiveConfig.theme.primaryColor);
    root.style.setProperty('--accent', effectiveConfig.theme.primaryColor);
  }, [effectiveConfig, activeTokens]);

  const value = useMemo<VisualConfigContextValue>(
    () => ({
      config: effectiveConfig,
      revisionNumber,
      loading,
      isPreviewMode: false,
      selectedSectionId: null,
      previewViewport: 'desktop',
      reloadPublished,
    }),
    [effectiveConfig, revisionNumber, loading, reloadPublished],
  );

  return <VisualConfigContext.Provider value={value}>{children}</VisualConfigContext.Provider>;
};

export const VisualPreviewOverrideProvider: React.FC<{
  config: VisualSiteConfig;
  selectedSectionId: string | null;
  previewViewport: 'desktop' | 'tablet' | 'mobile';
  onSelectSection: (sectionId: string) => void;
  onQuickAction: (action: 'up' | 'down' | 'duplicate' | 'toggle' | 'delete', sectionId: string) => void;
  children: React.ReactNode;
}> = ({
  config,
  selectedSectionId,
  previewViewport,
  onSelectSection,
  onQuickAction,
  children,
}) => {
  const cssVars = useMemo(() => buildVisualCssVariables(config), [config]);

  const value = useMemo<VisualConfigContextValue>(
    () => ({
      config,
      revisionNumber: 0,
      loading: false,
      isPreviewMode: true,
      selectedSectionId,
      previewViewport,
      reloadPublished: async () => {},
      onSelectSection,
      onQuickAction,
    }),
    [config, selectedSectionId, previewViewport, onSelectSection, onQuickAction],
  );

  return (
    <VisualConfigContext.Provider value={value}>
      <div
        style={{
          ...cssVars,
          backgroundColor: config.theme.bgBase,
          color: config.theme.textPrimary,
          fontFamily: `var(--ramti-font-body, "Manrope", system-ui, sans-serif)`,
        }}
        className="w-full min-h-full"
      >
        {children}
      </div>
    </VisualConfigContext.Provider>
  );
};

export function useVisualConfig(): VisualConfigContextValue {
  return useContext(VisualConfigContext);
}
