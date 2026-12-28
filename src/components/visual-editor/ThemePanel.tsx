import React from 'react';
import { Image as ImageIcon, RotateCcw } from 'lucide-react';
import {
  VISUAL_THEME_PRESETS,
  type VisualBrandConfig,
  type VisualCardLayout,
  type VisualFontBody,
  type VisualFontDisplay,
  type VisualGradientStyle,
  type VisualNavStyle,
  type VisualShadowStyle,
  type VisualSiteConfig,
  type VisualThemeTokens,
  type VisualButtonStyle,
  type VisualButtonHover,
} from '../../lib/visualConfig';
import { THEME_PALETTES } from '../../lib/themePalettes';

interface ThemePanelProps {
  config: VisualSiteConfig;
  onChangeTheme: (patch: Partial<VisualThemeTokens>, presetName?: string) => void;
  onChangeBrand: (patch: Partial<VisualBrandConfig>) => void;
  onPickLogo: () => void;
}

const ColorField: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
}> = ({ label, value, onChange }) => (
  <label className="flex items-center justify-between gap-2 rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-2 text-xs">
    <span className="text-[#C8D3E3] truncate">{label}</span>
    <span className="flex items-center gap-1.5 shrink-0">
      <input
        type="color"
        value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#2E8BFF'}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="h-5 w-6 cursor-pointer rounded border border-[#252D3C] bg-transparent p-0"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          if (/^#?[0-9a-fA-F]{0,6}$/.test(v)) {
            onChange(v.startsWith('#') ? v.toUpperCase() : `#${v.toUpperCase()}`);
          }
        }}
        className="w-[68px] bg-transparent font-mono-nums text-[11px] text-[#E8ECF2] focus:outline-none"
      />
    </span>
  </label>
);

export const ThemePanel: React.FC<ThemePanelProps> = ({
  config,
  onChangeTheme,
  onChangeBrand,
  onPickLogo,
}) => {
  const { theme, brand } = config;

  return (
    <div className="space-y-6 pb-8">
      {/* Presets */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91] mb-2.5">
          RAMTi Color Presets
        </div>
        <div className="space-y-2">
          {VISUAL_THEME_PRESETS.map((preset) => {
            const active = config.presetName === preset.name;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChangeTheme(preset.theme, preset.name)}
                className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#22D3EE] bg-[#22D3EE]/10'
                    : 'border-[#252D3C] bg-[#0B0E14] hover:border-[#3A465C]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F1F5FA]">{preset.name}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span
                      className="h-3 w-3 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.theme.bgBase }}
                    />
                    <span
                      className="h-3 w-3 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.theme.primaryColor }}
                    />
                    <span
                      className="h-3 w-3 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.theme.secondaryColor }}
                    />
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#93A0B4] leading-snug">{preset.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cleanroom Light Mode Palettes */}
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91] mb-2.5">
          Cleanroom Light Mode Palettes (4 Choices)
        </div>
        <div className="grid grid-cols-2 gap-2">
          {THEME_PALETTES.map((p) => {
            const lightTokens = p.light;
            const active = config.presetName === `${p.name} (Light)`;
            return (
              <button
                key={`light-${p.id}`}
                type="button"
                onClick={() => onChangeTheme(lightTokens, `${p.name} (Light)`)}
                className={`rounded-lg border p-2 text-left transition-colors ${
                  active
                    ? 'border-sky-400 bg-sky-500/10'
                    : 'border-[#252D3C] bg-[#0B0E14] hover:border-[#3A465C]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[11px] font-semibold text-[#F1F5FA] truncate">{p.name}</span>
                  <span className="flex items-center -space-x-1 shrink-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/20"
                      style={{ backgroundColor: lightTokens.primaryColor }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/20"
                      style={{ backgroundColor: lightTokens.secondaryColor }}
                    />
                  </span>
                </div>
                <p className="text-[10px] text-[#93A0B4] truncate">{p.lightSubtitle}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Colors */}
      <div className="space-y-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
          Palette & Surfaces
        </div>
        <ColorField label="Primary Accent" value={theme.primaryColor} onChange={(v) => onChangeTheme({ primaryColor: v })} />
        <ColorField label="Secondary / Highlight" value={theme.secondaryColor} onChange={(v) => onChangeTheme({ secondaryColor: v })} />
        <ColorField label="Canvas Background" value={theme.bgBase} onChange={(v) => onChangeTheme({ bgBase: v })} />
        <ColorField label="Card / Surface" value={theme.surfaceColor} onChange={(v) => onChangeTheme({ surfaceColor: v })} />
        <ColorField label="Border Line" value={theme.borderColor} onChange={(v) => onChangeTheme({ borderColor: v })} />
        <ColorField label="Primary Text" value={theme.textPrimary} onChange={(v) => onChangeTheme({ textPrimary: v })} />
        <ColorField label="Secondary Text" value={theme.textSecondary} onChange={(v) => onChangeTheme({ textSecondary: v })} />
      </div>

      {/* Typography & Gradient */}
      <div className="space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
          Typography & Ambience
        </div>
        <label className="block text-xs text-[#C8D3E3]">
          Display Font
          <select
            value={theme.fontDisplay}
            onChange={(e) => onChangeTheme({ fontDisplay: e.target.value as VisualFontDisplay })}
            className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-2 text-xs text-[#E8ECF2] focus:border-[#22D3EE] focus:outline-none"
          >
            <option value="Archivo">Archivo (Executive)</option>
            <option value="Barlow Condensed">Barlow Condensed (Motorsport)</option>
            <option value="Outfit">Outfit (Modern Tech)</option>
            <option value="Manrope">Manrope (Clean Geometric)</option>
          </select>
        </label>
        <label className="block text-xs text-[#C8D3E3]">
          Body Font
          <select
            value={theme.fontBody}
            onChange={(e) => onChangeTheme({ fontBody: e.target.value as VisualFontBody })}
            className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-2 text-xs text-[#E8ECF2] focus:border-[#22D3EE] focus:outline-none"
          >
            <option value="Manrope">Manrope</option>
            <option value="DM Sans">DM Sans</option>
            <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
          </select>
        </label>
        <label className="block text-xs text-[#C8D3E3]">
          <span className="flex justify-between">
            <span>Base Font Scale</span>
            <span className="font-mono-nums text-[#22D3EE]">{Math.round(theme.baseFontScale * 100)}%</span>
          </span>
          <input
            type="range"
            min={0.9}
            max={1.15}
            step={0.01}
            value={theme.baseFontScale}
            onChange={(e) => onChangeTheme({ baseFontScale: Number(e.target.value) })}
            className="mt-1.5 w-full accent-[#22D3EE]"
          />
        </label>
        <label className="block text-xs text-[#C8D3E3]">
          Gradient Atmosphere
          <select
            value={theme.gradientStyle}
            onChange={(e) => onChangeTheme({ gradientStyle: e.target.value as VisualGradientStyle })}
            className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-2 text-xs text-[#E8ECF2] focus:border-[#22D3EE] focus:outline-none"
          >
            <option value="ramti-navy-cyan">RAMTi Navy & Cyan</option>
            <option value="executive-blue">Executive Electric Blue</option>
            <option value="obsidian-silver">Obsidian Metallic Silver</option>
            <option value="flat">Flat Minimal</option>
          </select>
        </label>
      </div>

      {/* Buttons & Cards */}
      <div className="space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
          Buttons & Card Geometry
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-[#C8D3E3]">
            Button Shape
            <select
              value={theme.buttonStyle}
              onChange={(e) => onChangeTheme({ buttonStyle: e.target.value as VisualButtonStyle })}
              className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="rounded">Rounded</option>
              <option value="pill">Pill</option>
              <option value="solid">Sharp Solid</option>
              <option value="outline">Outline</option>
            </select>
          </label>
          <label className="block text-xs text-[#C8D3E3]">
            Hover Effect
            <select
              value={theme.buttonHoverEffect}
              onChange={(e) => onChangeTheme({ buttonHoverEffect: e.target.value as VisualButtonHover })}
              className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="glow">Electric Glow</option>
              <option value="lift">Subtle Lift</option>
              <option value="scale">Scale Pulse</option>
              <option value="none">None</option>
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-[#C8D3E3]">
            Featured Layout
            <select
              value={theme.cardLayout}
              onChange={(e) => onChangeTheme({ cardLayout: e.target.value as VisualCardLayout })}
              className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="bento">Asymmetric Bento</option>
              <option value="grid-2">2-Column Grid</option>
              <option value="grid-3">3-Column Grid</option>
            </select>
          </label>
          <label className="block text-xs text-[#C8D3E3]">
            Card Shadow
            <select
              value={theme.cardShadow}
              onChange={(e) => onChangeTheme({ cardShadow: e.target.value as VisualShadowStyle })}
              className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="none">None</option>
              <option value="subtle">Subtle</option>
              <option value="elevated">Elevated</option>
              <option value="glow">Electric Glow</option>
            </select>
          </label>
        </div>
        <label className="block text-xs text-[#C8D3E3]">
          <span className="flex justify-between">
            <span>Card Border Radius</span>
            <span className="font-mono-nums text-[#22D3EE]">{theme.cardRadius}px</span>
          </span>
          <input
            type="range"
            min={6}
            max={24}
            step={1}
            value={theme.cardRadius}
            onChange={(e) => onChangeTheme({ cardRadius: Number(e.target.value) })}
            className="mt-1.5 w-full accent-[#22D3EE]"
          />
        </label>
      </div>

      {/* Header, Branding & Footer */}
      <div className="space-y-3 border-t border-[#252D3C] pt-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
          Brand Header & Footer
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-[#C8D3E3]">
            Wordmark
            <input
              type="text"
              value={brand.wordmark}
              onChange={(e) => onChangeBrand({ wordmark: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
            />
          </label>
          <label className="block text-xs text-[#C8D3E3]">
            Hub Prefix
            <input
              type="text"
              value={brand.hubPrefix}
              onChange={(e) => onChangeBrand({ hubPrefix: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs text-[#C8D3E3]">
            Hub Accent Word
            <input
              type="text"
              value={brand.hubAccent}
              onChange={(e) => onChangeBrand({ hubAccent: e.target.value })}
              className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
            />
          </label>
          <label className="block text-xs text-[#C8D3E3]">
            Header Bar Style
            <select
              value={brand.navStyle}
              onChange={(e) => onChangeBrand({ navStyle: e.target.value as VisualNavStyle })}
              className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="blur">Glass Blur</option>
              <option value="solid">Solid Dark</option>
              <option value="bordered">Accent Border</option>
            </select>
          </label>
        </div>
        <label className="block text-xs text-[#C8D3E3]">
          Brand Subtitle
          <input
            type="text"
            value={brand.wordmarkSubtitle}
            onChange={(e) => onChangeBrand({ wordmarkSubtitle: e.target.value })}
            className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPickLogo}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#22D3EE]"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[#22D3EE]" />
            {brand.logoUrl ? 'Change Brand Logo' : 'Use Image Logo'}
          </button>
          {brand.logoUrl && (
            <button
              type="button"
              onClick={() => onChangeBrand({ logoUrl: brand.originalLogoUrl || '' })}
              title="Restore text wordmark"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <label className="flex items-center justify-between text-xs text-[#C8D3E3] cursor-pointer">
          <span>Show subtitle under wordmark</span>
          <input
            type="checkbox"
            checked={brand.showWordmarkSubtitle}
            onChange={(e) => onChangeBrand({ showWordmarkSubtitle: e.target.checked })}
            className="accent-[#22D3EE]"
          />
        </label>
        <label className="flex items-center justify-between text-xs text-[#C8D3E3] cursor-pointer">
          <span>Sticky header navigation</span>
          <input
            type="checkbox"
            checked={brand.headerSticky}
            onChange={(e) => onChangeBrand({ headerSticky: e.target.checked })}
            className="accent-[#22D3EE]"
          />
        </label>
        <label className="flex items-center justify-between text-xs text-[#C8D3E3] cursor-pointer">
          <span>Mobile bottom quick-nav bar</span>
          <input
            type="checkbox"
            checked={brand.showMobileBottomNav}
            onChange={(e) => onChangeBrand({ showMobileBottomNav: e.target.checked })}
            className="accent-[#22D3EE]"
          />
        </label>
        <label className="flex items-center justify-between text-xs text-[#C8D3E3] cursor-pointer">
          <span>Show Admin Portal link in footer</span>
          <input
            type="checkbox"
            checked={brand.footerShowAdminLink}
            onChange={(e) => onChangeBrand({ footerShowAdminLink: e.target.checked })}
            className="accent-[#22D3EE]"
          />
        </label>
        <label className="block text-xs text-[#C8D3E3]">
          Footer Description
          <textarea
            rows={3}
            value={brand.footerTagline}
            onChange={(e) => onChangeBrand({ footerTagline: e.target.value })}
            className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block text-xs text-[#C8D3E3]">
          Footer Copyright Note
          <input
            type="text"
            value={brand.footerCopyright}
            onChange={(e) => onChangeBrand({ footerCopyright: e.target.value })}
            className="mt-1 w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
      </div>
    </div>
  );
};
