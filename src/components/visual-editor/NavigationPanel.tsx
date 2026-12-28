import React from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import {
  INTERNAL_ROUTE_OPTIONS,
  VISUAL_ICON_OPTIONS,
  type VisualIconName,
  type VisualNavItemConfig,
} from '../../lib/visualConfig';

interface NavigationPanelProps {
  navItems: VisualNavItemConfig[];
  onChangeNavItems: (next: VisualNavItemConfig[]) => void;
}

export const NavigationPanel: React.FC<NavigationPanelProps> = ({
  navItems,
  onChangeNavItems,
}) => {
  const updateItem = (id: string, patch: Partial<VisualNavItemConfig>) => {
    onChangeNavItems(
      navItems.map((item) => {
        if (patch.isPrimaryCta === true) {
          return item.id === id ? { ...item, ...patch, isPrimaryCta: true } : { ...item, isPrimaryCta: false };
        }
        return item.id === id ? { ...item, ...patch } : item;
      }),
    );
  };

  const moveItem = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= navItems.length) return;
    const copy = navItems.slice();
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChangeNavItems(copy);
  };

  const addItem = () => {
    if (navItems.length >= 12) return;
    const id = `nav-${Date.now().toString(36)}`;
    onChangeNavItems([
      ...navItems,
      {
        id,
        label: 'New Link',
        href: '/projects',
        icon: 'arrow-right',
        visible: true,
        isExternal: false,
        openInNewTab: false,
      },
    ]);
  };

  const removeItem = (id: string) => {
    if (navItems.length <= 1) return;
    onChangeNavItems(navItems.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6E7C91]">
            Header Navigation ({navItems.length}/12)
          </div>
          <p className="mt-0.5 text-[11px] text-[#93A0B4]">
            Configure links, icons, destinations, and the primary CTA button.
          </p>
        </div>
        <button
          type="button"
          disabled={navItems.length >= 12}
          onClick={addItem}
          className="inline-flex items-center gap-1 rounded-md bg-[#2E8BFF] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </div>

      <div className="space-y-3">
        {navItems.map((item, idx) => (
          <div
            key={item.id}
            className={`rounded-lg border p-3 space-y-2.5 ${
              item.visible
                ? 'border-[#252D3C] bg-[#0B0E14]'
                : 'border-[#252D3C]/60 bg-[#0B0E14]/50 opacity-65'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono-nums text-[10px] text-[#6E7C91]">{idx + 1}</span>
                <span className="text-xs font-semibold text-[#F1F5FA] truncate">{item.label}</span>
                {item.isPrimaryCta && (
                  <span className="rounded bg-[#2E8BFF]/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#22D3EE]">
                    CTA
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="p-1 text-[#93A0B4] hover:text-white disabled:opacity-30"
                  title="Move up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === navItems.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="p-1 text-[#93A0B4] hover:text-white disabled:opacity-30"
                  title="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updateItem(item.id, { visible: !item.visible })}
                  className="p-1 text-[#93A0B4] hover:text-white"
                  title={item.visible ? 'Hide link' : 'Show link'}
                >
                  {item.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={navItems.length <= 1}
                  onClick={() => removeItem(item.id)}
                  className="p-1 text-red-400 hover:text-red-300 disabled:opacity-30"
                  title="Remove link"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[11px] text-[#93A0B4]">
                Label
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) => updateItem(item.id, { label: e.target.value })}
                  className="mt-1 w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2]"
                />
              </label>
              <label className="block text-[11px] text-[#93A0B4]">
                Icon
                <select
                  value={item.icon}
                  onChange={(e) => updateItem(item.id, { icon: e.target.value as VisualIconName })}
                  className="mt-1 w-full rounded border border-[#252D3C] bg-[#11151D] px-1.5 py-1 text-xs text-[#E8ECF2]"
                >
                  {VISUAL_ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-[11px] text-[#93A0B4]">
              Quick Internal Route
              <select
                value={INTERNAL_ROUTE_OPTIONS.some((r) => r.value === item.href) ? item.href : ''}
                onChange={(e) => {
                  if (e.target.value) updateItem(item.id, { href: e.target.value, isExternal: false });
                }}
                className="mt-1 w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2]"
              >
                <option value="">Custom URL…</option>
                {INTERNAL_ROUTE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-[11px] text-[#93A0B4]">
              Destination URL
              <input
                type="text"
                value={item.href}
                onChange={(e) => updateItem(item.id, { href: e.target.value })}
                placeholder="/projects or https://..."
                className="mt-1 w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2] font-mono-nums"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#C8D3E3]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(item.isPrimaryCta)}
                  onChange={(e) => updateItem(item.id, { isPrimaryCta: e.target.checked })}
                  className="accent-[#22D3EE]"
                />
                Primary CTA
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.isExternal}
                  onChange={(e) => updateItem(item.id, { isExternal: e.target.checked })}
                  className="accent-[#22D3EE]"
                />
                External
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.openInNewTab}
                  onChange={(e) => updateItem(item.id, { openInNewTab: e.target.checked })}
                  className="accent-[#22D3EE]"
                />
                New tab
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
