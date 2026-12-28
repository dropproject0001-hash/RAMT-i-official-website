import React, { useState } from 'react';
import { Play, Volume2, VolumeX, X } from 'lucide-react';
import { useSound } from '../contexts/SoundContext';

export const SoundControlWidget: React.FC = () => {
  const { prefs, setEnabled, setMasterVolume, updatePrefs, previewSound } = useSound();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
        }}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors ${
          prefs.enabled
            ? 'border-[#22D3EE]/50 bg-[#22D3EE]/12 text-[#0891B2] dark:text-[#22D3EE]'
            : 'border-[var(--ramti-border)] bg-[var(--ramti-surface)] text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]'
        }`}
        aria-label={prefs.enabled ? 'Sound controls (Audio On)' : 'Sound controls (Audio Off)'}
        title={prefs.enabled ? 'Audio On — Click to adjust' : 'Audio Off — Click to enable'}
      >
        {prefs.enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </button>

      {open && (
        <div
          className="fixed sm:absolute right-4 sm:right-0 top-16 sm:top-11 z-50 w-72 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)]/98 p-4 shadow-2xl backdrop-blur-xl text-[var(--ramti-text)] space-y-3.5"
          role="dialog"
          aria-label="RAMTi Sound Controls"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {prefs.enabled ? (
                <Volume2 className="h-4 w-4 text-[var(--ramti-secondary)]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[var(--ramti-muted)]" />
              )}
              <span className="font-display text-xs font-bold tracking-wide uppercase">
                Interface Audio
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]"
              aria-label="Close audio panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="text-[11px] leading-snug text-[var(--ramti-muted)]">
            Off by default. Synthesized original interface cues saved locally to this browser.
          </p>

          <button
            type="button"
            onClick={() => setEnabled(!prefs.enabled)}
            className={`w-full rounded-md py-2 text-xs font-semibold transition-colors ${
              prefs.enabled
                ? 'bg-[var(--ramti-secondary)]/15 border border-[var(--ramti-secondary)]/55 text-[var(--ramti-secondary)]'
                : 'bg-[var(--ramti-primary)] text-white hover:opacity-90'
            }`}
          >
            {prefs.enabled ? 'Sound Enabled — Click to Mute' : 'Enable Futuristic Audio'}
          </button>

          <label className="block text-[11px] text-[var(--ramti-text)]">
            <span className="flex justify-between mb-1">
              <span>Master Volume</span>
              <span className="font-mono-nums text-[var(--ramti-secondary)]">{Math.round(prefs.masterVolume * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.masterVolume}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
              className="w-full accent-[#0284C7] dark:accent-[#22D3EE]"
            />
          </label>

          <div className="space-y-2 border-t border-[var(--ramti-border)] pt-3 text-xs">
            {[
              { key: 'interfaceSounds' as const, label: 'Interface Clicks & Nav', cue: 'nav' as const },
              { key: 'interfaceSounds' as const, label: 'Diagnostic Card Click', cue: 'diagnostic-click' as const },
              { key: 'systemSounds' as const, label: 'ECU Remap Confirmation', cue: 'remap-success' as const },
              { key: 'systemSounds' as const, label: 'Telemetry Threshold Warning', cue: 'threshold-alert' as const },
              { key: 'systemSounds' as const, label: 'System & Publish Feedback', cue: 'success' as const },
              { key: 'showcaseSounds' as const, label: 'Project Activation Cues', cue: 'activate' as const },
              { key: 'ambience' as const, label: 'Subtle Lab Ambience', cue: 'transition' as const },
            ].map((item) => (
              <div key={item.cue} className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer text-[var(--ramti-text)] min-w-0">
                  <input
                    type="checkbox"
                    checked={prefs[item.key]}
                    onChange={(e) => updatePrefs({ [item.key]: e.target.checked })}
                    className="accent-[#0284C7] dark:accent-[#22D3EE]"
                  />
                  <span className="truncate text-[11px]">{item.label}</span>
                </label>
                <button
                  type="button"
                  onClick={() => previewSound(item.cue)}
                  title={`Preview ${item.label}`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--ramti-border)] bg-[var(--ramti-bg)] text-[var(--ramti-secondary)] hover:border-[var(--ramti-secondary)] shrink-0"
                >
                  <Play className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
