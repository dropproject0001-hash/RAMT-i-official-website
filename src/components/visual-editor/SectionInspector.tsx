import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Monitor,
  Plus,
  RotateCcw,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import {
  INTERNAL_ROUTE_OPTIONS,
  VISUAL_ICON_OPTIONS,
  type VisualAlignment,
  type VisualBackgroundStyle,
  type VisualBorderStyle,
  type VisualButtonConfig,
  type VisualButtonVariant,
  type VisualIconName,
  type VisualMaxWidth,
  type VisualMediaConfig,
  type VisualPaddingY,
  type VisualSectionConfig,
  type VisualShadowStyle,
} from '../../lib/visualConfig';

interface SectionInspectorProps {
  section: VisualSectionConfig | null;
  sectionIndex: number;
  totalSections: number;
  onUpdate: (patch: Partial<VisualSectionConfig>) => void;
  onUpdateMedia: (patch: Partial<VisualMediaConfig>) => void;
  onOpenMediaLibrary: () => void;
  onQuickAction: (action: 'up' | 'down' | 'duplicate' | 'toggle' | 'delete') => void;
}

export const SectionInspector: React.FC<SectionInspectorProps> = ({
  section,
  sectionIndex,
  totalSections,
  onUpdate,
  onUpdateMedia,
  onOpenMediaLibrary,
  onQuickAction,
}) => {
  if (!section) {
    return (
      <div className="p-6 text-center text-xs text-[#93A0B4]">
        Select any homepage section in the preview or Sections list to edit its content, buttons, media, and styling.
      </div>
    );
  }

  const updateButton = (id: string, patch: Partial<VisualButtonConfig>) => {
    onUpdate({
      buttons: section.buttons.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  };

  const addButton = () => {
    if (section.buttons.length >= 6) return;
    onUpdate({
      buttons: [
        ...section.buttons,
        {
          id: `btn-${Date.now().toString(36)}`,
          label: 'Learn More',
          href: '/projects',
          icon: 'arrow-right',
          variant: section.buttons.length === 0 ? 'primary' : 'secondary',
          visible: true,
          isExternal: false,
          openInNewTab: false,
        },
      ],
    });
  };

  const removeButton = (id: string) => {
    onUpdate({ buttons: section.buttons.filter((b) => b.id !== id) });
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header & Quick Actions */}
      <div className="space-y-2 border-b border-[#252D3C] pb-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#22D3EE]">
              Section #{sectionIndex + 1} · {section.type}
            </div>
            <div className="text-sm font-semibold text-[#F1F5FA] truncate">{section.label}</div>
          </div>
          <button
            type="button"
            onClick={() => onQuickAction('toggle')}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
              section.visible
                ? 'border-[#252D3C] bg-[#11151D] text-[#E8ECF2]'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            }`}
          >
            {section.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            {section.visible ? 'Shown' : 'Hidden'}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={sectionIndex === 0}
            onClick={() => onQuickAction('up')}
            className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-[#252D3C] bg-[#0B0E14] py-1.5 text-[11px] text-[#C8D3E3] hover:border-[#3A465C] disabled:opacity-35"
          >
            <ArrowUp className="h-3 w-3" /> Up
          </button>
          <button
            type="button"
            disabled={sectionIndex === totalSections - 1}
            onClick={() => onQuickAction('down')}
            className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-[#252D3C] bg-[#0B0E14] py-1.5 text-[11px] text-[#C8D3E3] hover:border-[#3A465C] disabled:opacity-35"
          >
            <ArrowDown className="h-3 w-3" /> Down
          </button>
          <button
            type="button"
            onClick={() => onQuickAction('duplicate')}
            title="Duplicate section"
            className="inline-flex items-center justify-center rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-[#C8D3E3] hover:border-[#3A465C]"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={totalSections <= 1}
            onClick={() => onQuickAction('delete')}
            title="Delete section"
            className="inline-flex items-center justify-center rounded border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-red-300 hover:bg-red-500/20 disabled:opacity-35"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Content Fields */}
      <div className="space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
          Text & Copy
        </div>
        <label className="block text-[11px] text-[#93A0B4]">
          Section Label (Editor)
          <input
            type="text"
            value={section.label}
            onChange={(e) => onUpdate({ label: e.target.value })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block text-[11px] text-[#93A0B4]">
          Kicker / Eyebrow
          <input
            type="text"
            value={section.kicker || ''}
            onChange={(e) => onUpdate({ kicker: e.target.value })}
            placeholder="Optional small label"
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block text-[11px] text-[#93A0B4]">
          Heading
          <input
            type="text"
            value={section.heading}
            onChange={(e) => onUpdate({ heading: e.target.value })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="block text-[11px] text-[#93A0B4]">
          Accent Highlight Text (Cyan/Blue)
          <input
            type="text"
            value={section.headingAccent || ''}
            onChange={(e) => onUpdate({ headingAccent: e.target.value })}
            placeholder="Optional highlighted phrase"
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        <label className="flex items-center justify-between text-xs text-[#C8D3E3] cursor-pointer">
          <span>Italic Display Headline</span>
          <input
            type="checkbox"
            checked={Boolean(section.headingItalic)}
            onChange={(e) => onUpdate({ headingItalic: e.target.checked })}
            className="accent-[#22D3EE]"
          />
        </label>
        <label className="block text-[11px] text-[#93A0B4]">
          Subheading
          <textarea
            rows={2}
            value={section.subheading || ''}
            onChange={(e) => onUpdate({ subheading: e.target.value })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
          />
        </label>
        {(section.type === 'intro' || section.type === 'about_cta' || section.type === 'custom_showcase' || section.type === 'custom_banner') && (
          <label className="block text-[11px] text-[#93A0B4]">
            Body Paragraph
            <textarea
              rows={4}
              value={section.body || ''}
              onChange={(e) => onUpdate({ body: e.target.value })}
              className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
            />
          </label>
        )}
      </div>

      {/* Inline Media */}
      {section.media && (
        <div className="space-y-2.5 border-t border-[#252D3C] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
              Section Image
            </span>
            <div className="flex items-center gap-1.5">
              {section.media.originalUrl && section.media.url !== section.media.originalUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateMedia({ url: section.media!.originalUrl, focalX: 50, focalY: 50, zoom: 1 })}
                  className="text-[11px] text-[#93A0B4] hover:text-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              )}
              <button
                type="button"
                onClick={onOpenMediaLibrary}
                className="inline-flex items-center gap-1 rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-[11px] font-medium text-[#22D3EE] hover:border-[#22D3EE]"
              >
                <ImageIcon className="h-3 w-3" /> Change
              </button>
            </div>
          </div>

          <label className="block text-[11px] text-[#93A0B4]">
            Alt Text
            <input
              type="text"
              value={section.media.alt}
              onChange={(e) => onUpdateMedia({ alt: e.target.value })}
              className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1 text-xs text-[#E8ECF2]"
            />
          </label>

          {section.type === 'hero' && (
            <div className="grid grid-cols-1 gap-2 rounded-md border border-[#252D3C] bg-[#0B0E14] p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E7C91]">
                Hero Caption Strip
              </div>
              <input
                type="text"
                value={section.media.captionDate || ''}
                onChange={(e) => onUpdateMedia({ captionDate: e.target.value })}
                placeholder="Date label (e.g. December 2026)"
                className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2]"
              />
              <input
                type="text"
                value={section.media.captionTitle || ''}
                onChange={(e) => onUpdateMedia({ captionTitle: e.target.value })}
                placeholder="Announcement headline"
                className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={section.media.captionActionLabel || ''}
                  onChange={(e) => onUpdateMedia({ captionActionLabel: e.target.value })}
                  placeholder="Button label"
                  className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2]"
                />
                <input
                  type="text"
                  value={section.media.captionActionHref || ''}
                  onChange={(e) => onUpdateMedia({ captionActionHref: e.target.value })}
                  placeholder="/contact"
                  className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2] font-mono-nums"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-[11px] text-[#93A0B4]">
            <label>
              Overlay Opacity ({Math.round(section.media.overlayOpacity * 100)}%)
              <input
                type="range"
                min={0}
                max={0.95}
                step={0.05}
                value={section.media.overlayOpacity}
                onChange={(e) => onUpdateMedia({ overlayOpacity: Number(e.target.value) })}
                className="mt-1 w-full accent-[#22D3EE]"
              />
            </label>
            <label>
              Zoom ({section.media.zoom.toFixed(2)}×)
              <input
                type="range"
                min={1}
                max={2}
                step={0.02}
                value={section.media.zoom}
                onChange={(e) => onUpdateMedia({ zoom: Number(e.target.value) })}
                className="mt-1 w-full accent-[#22D3EE]"
              />
            </label>
          </div>
        </div>
      )}

      {/* Layout & Styling */}
      <div className="space-y-3 border-t border-[#252D3C] pt-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
          Layout & Surface
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] text-[#93A0B4]">
          <label>
            Alignment
            <select
              value={section.alignment}
              onChange={(e) => onUpdate({ alignment: e.target.value as VisualAlignment })}
              className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="split">Split</option>
            </select>
          </label>
          <label>
            Spacing (Y)
            <select
              value={section.paddingY}
              onChange={(e) => onUpdate({ paddingY: e.target.value as VisualPaddingY })}
              className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="compact">Compact</option>
              <option value="standard">Standard</option>
              <option value="spacious">Spacious</option>
            </select>
          </label>
          <label>
            Max Width
            <select
              value={section.maxWidth}
              onChange={(e) => onUpdate({ maxWidth: e.target.value as VisualMaxWidth })}
              className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="normal">Normal</option>
              <option value="wide">Wide</option>
              <option value="full">Full</option>
            </select>
          </label>
          <label>
            Grid Columns
            <select
              value={section.columns}
              onChange={(e) => onUpdate({ columns: Number(e.target.value) as 1 | 2 | 3 | 4 })}
              className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value={1}>1 Column</option>
              <option value={2}>2 Columns</option>
              <option value={3}>3 Columns</option>
              <option value={4}>4 Columns</option>
            </select>
          </label>
          <label>
            Background
            <select
              value={section.backgroundStyle}
              onChange={(e) => onUpdate({ backgroundStyle: e.target.value as VisualBackgroundStyle })}
              className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="canvas">Canvas</option>
              <option value="navy-gradient">Navy/Cyan Glow</option>
              <option value="graphite">Surface</option>
              <option value="carbon-weave">Carbon Weave</option>
              <option value="custom">Custom Color</option>
            </select>
          </label>
          <label>
            Border
            <select
              value={section.borderStyle}
              onChange={(e) => onUpdate({ borderStyle: e.target.value as VisualBorderStyle })}
              className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
            >
              <option value="none">None</option>
              <option value="hairline">Hairline</option>
              <option value="metallic">Metallic</option>
              <option value="card">Card Frame</option>
            </select>
          </label>
        </div>

        {section.backgroundStyle === 'custom' && (
          <label className="flex items-center justify-between rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#C8D3E3]">
            <span>Custom Background Color</span>
            <input
              type="color"
              value={section.customBgColor || '#0D1524'}
              onChange={(e) => onUpdate({ customBgColor: e.target.value.toUpperCase() })}
              className="h-5 w-7 rounded border border-[#252D3C] bg-transparent p-0"
            />
          </label>
        )}

        <label className="block text-[11px] text-[#93A0B4]">
          Shadow Elevation
          <select
            value={section.shadowStyle}
            onChange={(e) => onUpdate({ shadowStyle: e.target.value as VisualShadowStyle })}
            className="mt-1 w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1.5 text-xs text-[#E8ECF2]"
          >
            <option value="none">None</option>
            <option value="subtle">Subtle</option>
            <option value="elevated">Elevated</option>
            <option value="glow">Electric Glow</option>
          </select>
        </label>

        {/* Responsive Visibility */}
        <div>
          <div className="text-[11px] text-[#93A0B4] mb-1.5">Device Visibility</div>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { key: 'desktop' as const, label: 'Desktop', icon: Monitor },
              { key: 'tablet' as const, label: 'Tablet', icon: Tablet },
              { key: 'mobile' as const, label: 'Mobile', icon: Smartphone },
            ].map(({ key, label, icon: Icon }) => {
              const active = section.responsive[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    onUpdate({ responsive: { ...section.responsive, [key]: !active } })
                  }
                  className={`flex items-center justify-center gap-1 rounded border py-1.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-[#22D3EE]/50 bg-[#22D3EE]/12 text-[#22D3EE]'
                      : 'border-[#252D3C] bg-[#0B0E14] text-[#6E7C91] line-through'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Buttons CRUD */}
      <div className="space-y-3 border-t border-[#252D3C] pt-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
            Section Buttons ({section.buttons.length}/6)
          </span>
          <button
            type="button"
            disabled={section.buttons.length >= 6}
            onClick={addButton}
            className="inline-flex items-center gap-1 rounded bg-[#2E8BFF] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-40"
          >
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>

        {section.buttons.length === 0 ? (
          <p className="text-[11px] text-[#6E7C91]">No buttons in this section yet.</p>
        ) : (
          <div className="space-y-2.5">
            {section.buttons.map((btn) => (
              <div key={btn.id} className="rounded-md border border-[#252D3C] bg-[#0B0E14] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={btn.label}
                    onChange={(e) => updateButton(btn.id, { label: e.target.value })}
                    className="flex-1 rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2]"
                    placeholder="Button text"
                  />
                  <button
                    type="button"
                    onClick={() => updateButton(btn.id, { visible: !btn.visible })}
                    className="p-1 text-[#93A0B4] hover:text-white"
                    title="Toggle visibility"
                  >
                    {btn.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeButton(btn.id)}
                    className="p-1 text-red-400 hover:text-red-300"
                    title="Remove button"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={btn.variant}
                    onChange={(e) => updateButton(btn.id, { variant: e.target.value as VisualButtonVariant })}
                    className="rounded border border-[#252D3C] bg-[#11151D] px-1.5 py-1 text-[11px] text-[#E8ECF2]"
                  >
                    <option value="primary">Primary</option>
                    <option value="secondary">Secondary</option>
                    <option value="outline">Outline</option>
                    <option value="ghost">Text Link</option>
                  </select>
                  <select
                    value={btn.icon}
                    onChange={(e) => updateButton(btn.id, { icon: e.target.value as VisualIconName })}
                    className="rounded border border-[#252D3C] bg-[#11151D] px-1.5 py-1 text-[11px] text-[#E8ECF2]"
                  >
                    {VISUAL_ICON_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  value={INTERNAL_ROUTE_OPTIONS.some((r) => r.value === btn.href) ? btn.href : ''}
                  onChange={(e) => {
                    if (e.target.value) updateButton(btn.id, { href: e.target.value, isExternal: false });
                  }}
                  className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-[11px] text-[#E8ECF2]"
                >
                  <option value="">Pick route or enter custom…</option>
                  <option value="#search">Open Hub Search (#search)</option>
                  {INTERNAL_ROUTE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={btn.href}
                  onChange={(e) => updateButton(btn.id, { href: e.target.value })}
                  placeholder="/projects or https://..."
                  className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-[11px] text-[#E8ECF2] font-mono-nums"
                />

                <div className="flex items-center gap-3 text-[11px] text-[#C8D3E3]">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={btn.isExternal}
                      onChange={(e) => updateButton(btn.id, { isExternal: e.target.checked })}
                      className="accent-[#22D3EE]"
                    />
                    External
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={btn.openInNewTab}
                      onChange={(e) => updateButton(btn.id, { openInNewTab: e.target.checked })}
                      className="accent-[#22D3EE]"
                    />
                    New tab
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
