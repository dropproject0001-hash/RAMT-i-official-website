import React from 'react';
import { Play, Volume2 } from 'lucide-react';
import type { VisualSoundConfig } from '../../lib/visualConfig';
import { useSound } from '../../contexts/SoundContext';
import type { SoundCueId } from '../../lib/soundManager';

interface SoundPanelProps {
  sound: VisualSoundConfig;
  onChange: (patch: Partial<VisualSoundConfig>) => void;
}

const PREVIEW_CUES: Array<{ id: SoundCueId; label: string; group: string }> = [
  { id: 'click', label: 'Soft Digital Click', group: 'Interface' },
  { id: 'nav', label: 'Navigation Select', group: 'Interface' },
  { id: 'menu-open', label: 'Menu Open', group: 'Interface' },
  { id: 'card-hover', label: 'Card Feedback', group: 'Interface' },
  { id: 'success', label: 'Success Confirmation', group: 'System' },
  { id: 'notify', label: 'Notification Ping', group: 'System' },
  { id: 'publish', label: 'Publish Live Sweep', group: 'System' },
  { id: 'error', label: 'Warning / Error Tone', group: 'System' },
  { id: 'activate', label: 'Project Activation', group: 'Showcase' },
  { id: 'transition', label: 'Section Transition', group: 'Showcase' },
];

export const SoundPanel: React.FC<SoundPanelProps> = ({ sound, onChange }) => {
  const { previewSound } = useSound();

  return (
    <div className="space-y-4 pb-8">
      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#22D3EE]">
          <Volume2 className="h-3.5 w-3.5" />
          Sound Design Control
        </div>
        <p className="mt-0.5 text-[11px] text-[#93A0B4]">
          100% original synthesized Web Audio cues. Audio always starts OFF for visitors until they opt in.
        </p>
      </div>

      <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-3 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#C8D3E3]">Visitor Default State</span>
          <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
            OFF (Autoplay Safe)
          </span>
        </div>

        <label className="block text-[11px] text-[#C8D3E3]">
          <span className="flex justify-between mb-1">
            <span>Suggested Master Volume</span>
            <span className="font-mono-nums text-[#22D3EE]">{Math.round(sound.masterVolume * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={sound.masterVolume}
            onChange={(e) => onChange({ masterVolume: Number(e.target.value) })}
            className="w-full accent-[#22D3EE]"
          />
        </label>

        <div className="space-y-2 border-t border-[#1F314D] pt-2.5 text-xs text-[#C8D3E3]">
          {[
            { key: 'interfaceSounds' as const, label: 'Interface sounds (clicks, nav, menu)' },
            { key: 'systemSounds' as const, label: 'System sounds (success, publish, errors)' },
            { key: 'showcaseSounds' as const, label: 'Showcase sounds (project activation)' },
            { key: 'ambience' as const, label: 'Subtle ambient technology pad' },
          ].map((item) => (
            <label key={item.key} className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[11px]">{item.label}</span>
              <input
                type="checkbox"
                checked={sound[item.key]}
                onChange={(e) => onChange({ [item.key]: e.target.checked })}
                className="accent-[#22D3EE]"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6E7C91]">
          Sound Cue Previews
        </div>
        {PREVIEW_CUES.map((cue) => (
          <div
            key={cue.id}
            className="flex items-center justify-between gap-2 rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-2"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#F1F5FA] truncate">{cue.label}</div>
              <div className="text-[10px] text-[#6E7C91]">{cue.group}</div>
            </div>
            <button
              type="button"
              onClick={() => previewSound(cue.id)}
              className="inline-flex items-center gap-1 rounded border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-2.5 py-1 text-[10px] font-semibold text-[#22D3EE] hover:bg-[#22D3EE]/20 shrink-0"
            >
              <Play className="h-3 w-3" />
              Play
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
