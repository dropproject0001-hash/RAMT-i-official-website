import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  INDUSTRIAL_FINISHES,
  useTheme,
  type IndustrialFinishId,
} from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import {
  readVisualFxEnabled,
  writeVisualFxEnabled,
} from './VisualEffectsLayer';

interface AppearanceDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const AppearanceDrawer: React.FC<AppearanceDrawerProps> = ({ open, onClose }) => {
  const { themeMode, finishId, setThemeMode, setFinishId } = useTheme();
  const { info } = useToast();
  const [fxEnabled, setFxEnabled] = useState<boolean>(readVisualFxEnabled);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFinishSelect = (id: IndustrialFinishId, label: string) => {
    setFinishId(id);
    info(`Finish set to ${label}`);
  };

  const handleToggleFx = () => {
    const next = !fxEnabled;
    setFxEnabled(next);
    writeVisualFxEnabled(next);
    info(next ? 'Visual effects enabled' : 'Visual effects reduced');
  };

  const isDark = themeMode === 'dark';

  return (
    <div
      className="fixed inset-0 z-[115] flex justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Appearance and industrial finishes"
      data-testid="appearance-drawer"
    >
      <div
        className="w-full max-w-sm h-full p-8 flex flex-col justify-between shadow-2xl overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg-alt)',
          color: 'var(--ink)',
          borderLeft: '1px solid var(--rule)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-10">
          <div className="flex items-center justify-between pb-4 rule-b">
            <h2 className="font-display text-xl font-medium tracking-[-0.02em]">
              Appearance
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close appearance drawer"
              className="inline-flex items-center gap-1.5 text-[13px] transition-opacity hover:opacity-60 whitespace-nowrap shrink-0"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span>Close</span>
              <X className="h-4 w-4" />
            </button>
          </div>

          <div>
            <div className="text-[12px] mb-3" style={{ color: 'var(--ink-muted)' }}>
              Surface Polarity
            </div>
            <div className="grid grid-cols-2 rule-all">
              <button
                type="button"
                onClick={() => setThemeMode('light')}
                data-testid="polarity-light"
                className="py-3 text-[13px] font-medium transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: !isDark ? 'var(--ink)' : 'transparent',
                  color: !isDark ? 'var(--bg-alt)' : 'var(--ink-muted)',
                }}
              >
                Light Paper
              </button>
              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                data-testid="polarity-dark"
                className="py-3 text-[13px] font-medium transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: isDark ? 'var(--ink)' : 'transparent',
                  color: isDark ? 'var(--bg-alt)' : 'var(--ink-muted)',
                }}
              >
                Studio Dark
              </button>
            </div>
          </div>

          <div>
            <div className="text-[12px] mb-3" style={{ color: 'var(--ink-muted)' }}>
              Signal Finish
            </div>
            <div className="divide-y divide-[var(--rule)] rule-t rule-b">
              {INDUSTRIAL_FINISHES.map((finish) => {
                const active = finish.id === finishId;
                const swatch = isDark ? finish.swatchDark : finish.swatchLight;
                return (
                  <button
                    key={finish.id}
                    type="button"
                    onClick={() => handleFinishSelect(finish.id, finish.label)}
                    data-testid={`finish-${finish.id}`}
                    className="w-full py-3.5 text-[14px] flex items-center justify-between transition-opacity hover:opacity-75"
                    style={{
                      color: active ? 'var(--ink)' : 'var(--ink-muted)',
                      fontWeight: active ? 600 : 400,
                    }}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <span>{finish.label}</span>
                      {active && <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                    </span>
                    <span
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        backgroundColor: swatch,
                        border: finish.id === 'graphite' ? '1px solid var(--rule-strong)' : 'none',
                      }}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[12px] mb-3" style={{ color: 'var(--ink-muted)' }}>
              Visual Effects
            </div>
            <button
              type="button"
              onClick={handleToggleFx}
              data-testid="toggle-visual-fx-btn"
              className="w-full py-3 px-4 border flex items-center justify-between text-[13px] font-medium transition-colors"
              style={{
                borderColor: 'var(--rule-strong)',
                backgroundColor: fxEnabled ? 'var(--bg)' : 'transparent',
              }}
            >
              <span>Cursor Light &amp; Scroll Track</span>
              <span className="font-mono text-[11px]" style={{ color: fxEnabled ? 'var(--accent)' : 'var(--ink-subtle)' }}>
                {fxEnabled ? 'Active' : 'Off'}
              </span>
            </button>
          </div>
        </div>

        <p className="text-[12px] leading-relaxed pt-8" style={{ color: 'var(--ink-subtle)' }}>
          Preferences save automatically and apply across all public pages and live 3D viewports.
        </p>
      </div>
    </div>
  );
};
