import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Cpu, Loader2, RotateCcw, Zap } from 'lucide-react';
import { useSound } from '../contexts/SoundContext';
import { useTheme } from '../contexts/ThemeContext';

type FlashStage = 'idle' | 'backup' | 'checksum' | 'write' | 'verified';

const STAGES: Array<{ id: Exclude<FlashStage, 'idle'>; label: string; detail: string; progress: number }> = [
  { id: 'backup', label: 'Backup', detail: 'Reading simulated stock calibration block', progress: 25 },
  { id: 'checksum', label: 'Checksum', detail: 'Verifying SHA-256 table integrity', progress: 55 },
  { id: 'write', label: 'Write', detail: 'Streaming fuel & timing demo map sectors', progress: 82 },
  { id: 'verified', label: 'Verified', detail: 'Simulated flash confirmed with zero mismatches', progress: 100 },
];

const ECU_TARGETS = [
  { id: 'sh7058', label: 'Transtron SH7058', arch: '32-bit SuperH · 1 MB Flash' },
  { id: 'mec11', label: 'Hitachi MEC11', arch: 'Automotive MCU · 512 KB Flash' },
  { id: 'edc17', label: 'Bosch EDC17', arch: 'TriCore · 2 MB Flash' },
];

export const SimulatedRemapCard: React.FC = () => {
  const { playSound, prefs } = useSound();
  const { isLight } = useTheme();
  const [targetId, setTargetId] = useState(ECU_TARGETS[0].id);
  const [stage, setStage] = useState<FlashStage>('idle');
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => clearTimers, []);

  const currentStageMeta = STAGES.find((s) => s.id === stage);
  const isRunning = stage === 'backup' || stage === 'checksum' || stage === 'write';
  const progress = stage === 'idle' ? 0 : currentStageMeta?.progress ?? 100;
  const activeTarget = ECU_TARGETS.find((t) => t.id === targetId) ?? ECU_TARGETS[0];

  const handleRunSimulation = () => {
    if (isRunning) return;
    clearTimers();
    playSound('diagnostic-click');
    setStage('backup');

    timersRef.current.push(
      window.setTimeout(() => setStage('checksum'), 650),
      window.setTimeout(() => setStage('write'), 1350),
      window.setTimeout(() => {
        setStage('verified');
        playSound('remap-success');
      }, 2150),
    );
  };

  const handleReset = () => {
    clearTimers();
    playSound('diagnostic-click');
    setStage('idle');
  };

  return (
    <section
      aria-label="Simulated ECU remap verification demo"
      data-testid="simulated-remap-card"
      className={`rounded-xl border overflow-hidden ${
        isLight ? 'border-[#C5D2E3] bg-white shadow-sm' : 'border-[#252D3C] bg-[#0B0F17]'
      }`}
    >
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b px-5 sm:px-6 py-4 ${
          isLight ? 'border-[#CBD5E1] bg-[#EEF3F9]' : 'border-[#1E2738] bg-[#0E131D]'
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className={`font-display text-lg sm:text-xl font-semibold ${isLight ? 'text-[#0F172A]' : 'text-[#F1F5FA]'}`}>
              ECU Remap Flash Verification
            </h2>
            <span className={isLight ? 'text-[#94A3B8]' : 'text-[#4A5A73]'} aria-hidden="true">·</span>
            <span className={`text-xs font-semibold ${isLight ? 'text-[#0369A1]' : 'text-[#22D3EE]'}`}>Simulated Demo</span>
          </div>
          <p className={`mt-1 text-xs sm:text-sm ${isLight ? 'text-[#334155]' : 'text-[#93A0B4]'}`}>
            Preview the staged backup, checksum, and verification flow. No real vehicle hardware is written.
          </p>
        </div>
        <div className={`text-xs shrink-0 ${isLight ? 'text-[#475569]' : 'text-[#7F90A8]'}`}>
          Audio cues:{' '}
          <span className={prefs.enabled ? (isLight ? 'text-[#047857] font-semibold' : 'text-[#00ffcc]') : isLight ? 'text-[#334155]' : 'text-[#93A0B4]'}>
            {prefs.enabled ? 'On' : 'Off'}
          </span>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {ECU_TARGETS.map((target) => {
              const active = target.id === targetId;
              return (
                <button
                  key={target.id}
                  type="button"
                  disabled={isRunning}
                  onClick={() => {
                    playSound('diagnostic-click');
                    setTargetId(target.id);
                    if (stage === 'verified') setStage('idle');
                  }}
                  aria-pressed={active}
                  className={`rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-60 ${
                    active
                      ? isLight
                        ? 'border-[#0B5ED7] bg-[#0B5ED7]/10 text-[#0F172A]'
                        : 'border-[#22D3EE]/70 bg-[#22D3EE]/12 text-[#F1F5FA]'
                      : isLight
                        ? 'border-[#CBD5E1] bg-[#F8FAFC] text-[#334155] hover:border-[#0B5ED7]/60'
                        : 'border-[#252D3C] bg-[#111722] text-[#93A0B4] hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                    <Cpu className={`h-3.5 w-3.5 ${isLight ? 'text-[#0B5ED7]' : 'text-[#22D3EE]'}`} />
                    {target.label}
                  </div>
                  <div className={`mt-0.5 font-mono-nums text-[10px] whitespace-nowrap ${isLight ? 'text-[#475569]' : 'text-[#7F90A8]'}`}>
                    {target.arch}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRunSimulation}
              disabled={isRunning}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-65 whitespace-nowrap shrink-0 ${
                isLight ? 'bg-[#0B5ED7] hover:bg-[#094BB0]' : 'bg-[#2E8BFF] hover:bg-[#52A0FF]'
              }`}
            >
              {isRunning ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Simulating Flash…
                </>
              ) : stage === 'verified' ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Run Demo Again
                </>
              ) : (
                <>
                  <Zap className="h-3.5 w-3.5" />
                  Run Simulated ECU Flash
                </>
              )}
            </button>
            {stage !== 'idle' && !isRunning && (
              <button
                type="button"
                onClick={handleReset}
                className={`rounded-md border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
                  isLight
                    ? 'border-[#CBD5E1] bg-white text-[#334155] hover:text-[#0F172A]'
                    : 'border-[#252D3C] bg-[#111722] text-[#93A0B4] hover:text-white'
                }`}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono-nums">
            <span className={isLight ? 'text-[#1E293B]' : 'text-[#C8D3E3]'}>
              {stage === 'idle'
                ? `Ready · Target ${activeTarget.label}`
                : stage === 'verified'
                  ? `Verified · ${activeTarget.label} simulation complete`
                  : `${currentStageMeta?.label} · ${currentStageMeta?.detail}`}
            </span>
            <span className={stage === 'verified' ? (isLight ? 'text-[#047857] font-bold' : 'text-[#00ffcc]') : isLight ? 'text-[#0B5ED7] font-bold' : 'text-[#22D3EE]'}>
              {progress}%
            </span>
          </div>
          <div className={`h-2 w-full overflow-hidden rounded-full border ${isLight ? 'bg-[#E2E8F0] border-[#CBD5E1]' : 'bg-[#131926] border-[#1E2738]'}`}>
            <div
              className="h-full transition-all duration-300 ease-out"
              style={{
                width: `${progress}%`,
                backgroundColor: stage === 'verified' ? (isLight ? '#047857' : '#00ffcc') : isLight ? '#0B5ED7' : '#2E8BFF',
              }}
            />
          </div>
        </div>

        {/* Stage Checklist */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {STAGES.map((item, idx) => {
            const activeIdx = STAGES.findIndex((s) => s.id === stage);
            const completed = stage === 'verified' || activeIdx > idx;
            const active = stage === item.id && stage !== 'verified';
            return (
              <div
                key={item.id}
                className={`rounded-lg border px-3.5 py-2.5 transition-colors ${
                  completed
                    ? isLight
                      ? 'border-emerald-500/60 bg-emerald-50'
                      : 'border-[#00ffcc]/40 bg-[#00ffcc]/8'
                    : active
                      ? isLight
                        ? 'border-[#0B5ED7]/60 bg-blue-50'
                        : 'border-[#2E8BFF]/60 bg-[#2E8BFF]/10'
                      : isLight
                        ? 'border-[#CBD5E1] bg-[#F8FAFC]'
                        : 'border-[#1E2738] bg-[#0E131D]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span
                    className={
                      completed
                        ? isLight
                          ? 'text-[#047857]'
                          : 'text-[#00ffcc]'
                        : active
                          ? isLight
                            ? 'text-[#0B5ED7]'
                            : 'text-[#7BC0FF]'
                          : isLight
                            ? 'text-[#334155]'
                            : 'text-[#93A0B4]'
                    }
                  >
                    {idx + 1}. {item.label}
                  </span>
                  {completed && <CheckCircle2 className={`h-3.5 w-3.5 ${isLight ? 'text-[#047857]' : 'text-[#00ffcc]'}`} />}
                  {active && <Loader2 className={`h-3.5 w-3.5 animate-spin ${isLight ? 'text-[#0B5ED7]' : 'text-[#7BC0FF]'}`} />}
                </div>
                <p className={`mt-1 text-[11px] leading-snug ${isLight ? 'text-[#475569]' : 'text-[#7F90A8]'}`}>{item.detail}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
