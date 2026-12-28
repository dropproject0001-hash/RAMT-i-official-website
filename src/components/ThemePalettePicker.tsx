import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Moon, Palette, Sparkles, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import {
  THEME_PALETTES,
  THEME_PALETTE_MAP,
  type ThemePaletteId,
} from '../lib/themePalettes';

interface ThemePalettePickerProps {
  className?: string;
  isCompact?: boolean;
  align?: 'left' | 'right';
  showModeToggle?: boolean;
}

export const ThemePalettePicker: React.FC<ThemePalettePickerProps> = ({
  className = '',
  isCompact = false,
  align = 'right',
  showModeToggle = true,
}) => {
  const { themeMode, isLight, paletteId, setThemeMode, setPaletteId } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentPalette = THEME_PALETTE_MAP[paletteId] || THEME_PALETTES[0];

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelectPalette = (id: ThemePaletteId) => {
    setPaletteId(id);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative inline-block text-left ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`Palette Theme: ${currentPalette.name} (${isLight ? 'Light' : 'Dark'} Mode)`}
        title={`Active Palette: ${currentPalette.name} — Click to switch color theme or mode`}
        data-testid="theme-palette-trigger"
        className={`inline-flex h-9 items-center gap-2 rounded-md border px-2.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
          isLight
            ? 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50 shadow-xs'
            : 'border-[var(--ramti-border)] bg-[var(--ramti-surface)] text-[var(--ramti-text)] hover:border-[var(--ramti-secondary)]/60'
        }`}
      >
        {/* Color Swatch Indicators */}
        <span className="flex items-center -space-x-1 shrink-0" aria-hidden="true">
          <span
            className="h-3 w-3 rounded-full border border-white/20 shadow-xs"
            style={{ backgroundColor: currentPalette.swatchPrimary }}
          />
          <span
            className="h-3 w-3 rounded-full border border-white/20 shadow-xs"
            style={{ backgroundColor: currentPalette.swatchSecondary }}
          />
        </span>

        {!isCompact && (
          <span className="hidden sm:inline font-medium tracking-tight">
            {currentPalette.name}
          </span>
        )}

        <ChevronDown
          className={`h-3.5 w-3.5 opacity-65 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Popover Dropdown */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Color Palette & Mode Selector"
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } mt-2 w-80 sm:w-88 rounded-xl border p-3.5 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150 backdrop-blur-md ${
            isLight
              ? 'border-slate-200 bg-white/95 text-slate-900 shadow-slate-400/20'
              : 'border-[var(--ramti-border)] bg-[#0C121E]/95 text-[#F4F8FD] shadow-black/60'
          }`}
        >
          {/* Header & Mode Switcher */}
          {showModeToggle && (
            <div className="mb-3.5 pb-3 border-b border-inherit">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider opacity-75 inline-flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5" style={{ color: currentPalette.swatchPrimary }} />
                  Display Theme
                </span>
                <span className="text-[11px] font-semibold text-[var(--ramti-muted)]">
                  {isLight ? 'Daylight Studio' : 'Diagnostic Bay'}
                </span>
              </div>

              {/* Mode Segmented Buttons */}
              <div
                className={`grid grid-cols-2 gap-1 p-1 rounded-lg border ${
                  isLight ? 'bg-slate-100 border-slate-200' : 'bg-black/30 border-white/10'
                }`}
                role="radiogroup"
                aria-label="Theme Mode Selection"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isLight}
                  onClick={() => setThemeMode('dark')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold transition-all ${
                    !isLight
                      ? 'bg-[var(--ramti-surface)] text-[var(--ramti-text)] shadow-xs border border-[var(--ramti-secondary)]/40 font-bold'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5 shrink-0" />
                  Dark Mode
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={isLight}
                  onClick={() => setThemeMode('light')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold transition-all ${
                    isLight
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-300 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  Light Mode
                </button>
              </div>
            </div>
          )}

          {/* Palette List Heading */}
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="text-xs font-bold tracking-tight opacity-90 inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[var(--ramti-secondary)]" />
              {isLight ? 'Light Mode Palettes' : 'Dark Mode Palettes'}
            </span>
            <span className="text-[10px] font-medium opacity-60">4 Color Combinations</span>
          </div>

          {/* 4 Palette Options */}
          <div className="space-y-1.5" role="listbox" aria-label="Available color palettes">
            {THEME_PALETTES.map((palette) => {
              const isSelected = palette.id === paletteId;
              const subtitle = isLight ? palette.lightSubtitle : palette.darkSubtitle;

              return (
                <button
                  key={palette.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => handleSelectPalette(palette.id)}
                  className={`w-full text-left flex items-center justify-between gap-3 p-2.5 rounded-lg border transition-all ${
                    isSelected
                      ? isLight
                        ? 'border-sky-500 bg-sky-50/70 shadow-xs ring-1 ring-sky-400/40'
                        : 'border-[var(--ramti-secondary)] bg-[var(--ramti-surface)]/80 shadow-xs ring-1 ring-[var(--ramti-secondary)]/40'
                      : isLight
                      ? 'border-slate-200/70 hover:border-slate-300 hover:bg-slate-50/80'
                      : 'border-white/5 hover:border-white/15 hover:bg-white/5'
                  }`}
                >
                  {/* Left: Swatches + Names */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center -space-x-1.5 shrink-0" aria-hidden="true">
                      <span
                        className="h-5 w-5 rounded-full border-2 border-white shadow-xs"
                        style={{ backgroundColor: palette.swatchPrimary }}
                      />
                      <span
                        className="h-5 w-5 rounded-full border-2 border-white shadow-xs"
                        style={{ backgroundColor: palette.swatchSecondary }}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold tracking-tight truncate">
                          {palette.name}
                        </span>
                        <span className="text-[10px] opacity-60 hidden sm:inline">
                          ({palette.accentLabel})
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--ramti-muted)] truncate">{subtitle}</p>
                    </div>
                  </div>

                  {/* Right: Checkmark for active */}
                  <div className="shrink-0">
                    {isSelected ? (
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: palette.swatchPrimary }}
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    ) : (
                      <span
                        className="h-4 w-4 rounded-full border border-inherit opacity-40"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quick Tip / Status Footer */}
          <div className="mt-3 pt-2.5 border-t border-inherit flex items-center justify-between text-[10px] text-[var(--ramti-muted)] px-1">
            <span>Synchronized across charts & tools</span>
            <span className="font-mono">Auto-Saved</span>
          </div>
        </div>
      )}
    </div>
  );
};
