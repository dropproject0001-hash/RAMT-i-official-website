import React from 'react';
import { Sparkles } from 'lucide-react';
import type { VisualEffectsConfig } from '../../lib/visualConfig';

interface EffectsPanelProps {
  effects: VisualEffectsConfig;
  onChange: (patch: Partial<VisualEffectsConfig>) => void;
}

export const EffectsPanel: React.FC<EffectsPanelProps> = ({ effects, onChange }) => {
  const toggles: Array<{ key: keyof VisualEffectsConfig; label: string; desc: string }> = [
    { key: 'circuitGrid', label: 'Circuit Grid Drift', desc: 'Subtle moving engineering grid lines behind canvas.' },
    { key: 'ambientGlow', label: 'Ambient Lighting', desc: 'Soft electric blue & cyan radial studio lighting.' },
    { key: 'scanSweep', label: 'Digital Scan Beam', desc: 'Slow vertical holographic sweep across viewport.' },
    { key: 'cardLightSweep', label: 'Card Light Sweep', desc: 'Diagonal metallic sheen on platform card hover.' },
    { key: 'particles', label: 'Connected Particles', desc: 'Lightweight low-power canvas mesh (auto-scaled on mobile).' },
    { key: 'parallax', label: 'Parallax Depth', desc: 'Subtle depth separation on hero media framing.' },
    { key: 'buttonRipple', label: 'Button Glow & Ripple', desc: 'Tactile feedback transitions on interactive buttons.' },
  ];

  return (
    <div className="space-y-4 pb-8">
      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#22D3EE]">
          <Sparkles className="h-3.5 w-3.5" />
          Motion & Effects Control
        </div>
        <p className="mt-0.5 text-[11px] text-[#93A0B4]">
          Fine-tune GPU-friendly futuristic ambience. Respects OS reduced-motion automatically.
        </p>
      </div>

      <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-3 space-y-3">
        <label className="flex items-center justify-between gap-2 text-xs font-semibold text-[#F1F5FA] cursor-pointer">
          <span>Enable Futuristic Animations</span>
          <input
            type="checkbox"
            checked={effects.enabled}
            onChange={(e) => onChange({ enabled: e.target.checked })}
            className="accent-[#22D3EE]"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs text-[#C8D3E3] cursor-pointer">
          <span>Low-Effects / Battery Saver Mode</span>
          <input
            type="checkbox"
            checked={effects.lowEffectsMode}
            onChange={(e) => onChange({ lowEffectsMode: e.target.checked })}
            className="accent-[#22D3EE]"
          />
        </label>

        <label className="block text-[11px] text-[#C8D3E3]">
          <span className="flex justify-between mb-1">
            <span>Animation Speed</span>
            <span className="font-mono-nums text-[#22D3EE]">{effects.speed.toFixed(2)}×</span>
          </span>
          <input
            type="range"
            min={0.5}
            max={1.8}
            step={0.05}
            value={effects.speed}
            onChange={(e) => onChange({ speed: Number(e.target.value) })}
            className="w-full accent-[#22D3EE]"
          />
        </label>
      </div>

      <div className="space-y-2">
        {toggles.map((item) => {
          const val = Boolean(effects[item.key]);
          return (
            <label
              key={item.key}
              className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
                effects.enabled
                  ? 'border-[#252D3C] bg-[#0B0E14] hover:border-[#3A465C]'
                  : 'border-[#252D3C]/50 bg-[#0B0E14]/50 opacity-50'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#F1F5FA]">{item.label}</div>
                <div className="text-[10px] text-[#93A0B4] leading-snug">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                disabled={!effects.enabled}
                checked={val}
                onChange={(e) => onChange({ [item.key]: e.target.checked })}
                className="mt-0.5 accent-[#22D3EE] shrink-0"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
};
