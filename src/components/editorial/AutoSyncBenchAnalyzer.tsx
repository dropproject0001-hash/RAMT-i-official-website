import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from '../../contexts/ThemeContext';

export type DriveMode = 'idle' | 'cruise' | 'dyno' | 'thermal' | 'manual';

interface CanFrameRow {
  id: number;
  hex: string;
  load: number;
}

const SCOPE_LEN = 100;

interface AutoSyncBenchAnalyzerProps {
  externalMode?: DriveMode | null;
}

function drawTrace(
  ctx: CanvasRenderingContext2D,
  buf: number[],
  W: number,
  H: number,
  min: number,
  max: number,
  color: string,
  lw: number,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let i = 0; i < buf.length; i++) {
    const x = (i / Math.max(1, buf.length - 1)) * W;
    const n = Math.max(0.05, Math.min(0.95, (buf[i] - min) / (max - min)));
    const y = H - n * (H - 20) - 10;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

export const AutoSyncBenchAnalyzer: React.FC<AutoSyncBenchAnalyzerProps> = ({ externalMode }) => {
  const { finishId, themeMode } = useTheme();
  const [driveMode, setDriveMode] = useState<DriveMode>('cruise');
  const [targetTps, setTargetTps] = useState(41);
  const [readout, setReadout] = useState({
    rpm: 3482,
    tps: 41,
    boost: '14.2',
    afr: '13.8',
    temp: '68.4',
  });
  const [canFrames, setCanFrames] = useState<CanFrameRow[]>([
    { id: 1, hex: '04 41 0C 0D 9A 68', load: 39 },
    { id: 2, hex: '04 41 0C 0D 92 68', load: 39 },
    { id: 3, hex: '04 41 0C 0D A1 68', load: 40 },
  ]);
  const [hoverText, setHoverText] = useState('Move cursor across trace to read sample');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    driveMode: 'cruise' as DriveMode,
    targetTps: 41,
    currentRpm: 3482,
    currentTemp: 68.4,
    canTick: 0,
    frameSeq: 10,
    rpmBuf: Array<number>(SCOPE_LEN).fill(3482),
    tpsBuf: Array<number>(SCOPE_LEN).fill(41),
    canBuf: Array<number>(SCOPE_LEN).fill(2.5),
    hoverX: null as number | null,
  });

  const applyMode = useCallback((mode: Exclude<DriveMode, 'manual'>) => {
    const nextTps = mode === 'idle' ? 8 : mode === 'cruise' ? 41 : mode === 'dyno' ? 96 : 78;
    setDriveMode(mode);
    setTargetTps(nextTps);
    stateRef.current.driveMode = mode;
    stateRef.current.targetTps = nextTps;
  }, []);

  useEffect(() => {
    if (externalMode && externalMode !== 'manual') {
      applyMode(externalMode);
    }
  }, [externalMode, applyMode]);

  const handleManualThrottle = (val: number) => {
    setDriveMode('manual');
    setTargetTps(val);
    stateRef.current.driveMode = 'manual';
    stateRef.current.targetTps = val;
  };

  useEffect(() => {
    const interval = window.setInterval(() => {
      const s = stateRef.current;
      const desiredRpm = 820 + s.targetTps * 62 + (Math.random() - 0.5) * 80;
      s.currentRpm = Math.round(s.currentRpm + (desiredRpm - s.currentRpm) * 0.14);
      const desiredTemp = s.driveMode === 'thermal' ? 84.9 : 54 + s.targetTps * 0.28;
      s.currentTemp = s.currentTemp + (desiredTemp - s.currentTemp) * 0.06;

      const boost = (-2.2 + (s.targetTps / 100) * 21.2 + (Math.random() - 0.5) * 0.3).toFixed(1);
      const afr = (14.7 - (s.targetTps / 100) * 2.6 + (Math.random() - 0.5) * 0.12).toFixed(1);
      const load = Math.min(89, Math.round(18 + s.targetTps * 0.52));

      s.rpmBuf.shift();
      s.rpmBuf.push(s.currentRpm);
      s.tpsBuf.shift();
      s.tpsBuf.push(s.targetTps);
      s.canBuf.shift();
      s.canBuf.push(2.5 + Math.sin(Date.now() * 0.02) * (0.3 + s.targetTps / 95));

      setReadout({
        rpm: s.currentRpm,
        tps: Math.round(s.targetTps),
        boost,
        afr,
        temp: s.currentTemp.toFixed(1),
      });

      s.canTick += 1;
      if (s.canTick % 3 === 0) {
        const hexRpm = s.currentRpm.toString(16).toUpperCase().padStart(4, '0');
        const hexTps = Math.round(s.targetTps * 2.55).toString(16).toUpperCase().padStart(2, '0');
        s.frameSeq += 1;
        const row: CanFrameRow = {
          id: s.frameSeq,
          hex: `04 41 0C ${hexRpm.slice(0, 2)} ${hexRpm.slice(2)} ${hexTps}`,
          load,
        };
        setCanFrames((prev) => [row, ...prev].slice(0, 7));
      }
    }, 180);

    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let rafId = 0;

    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const targetW = Math.floor(rect.width * dpr);
          const targetH = Math.floor(rect.height * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);
            const W = rect.width;
            const H = rect.height;
            ctx.clearRect(0, 0, W, H);

            // Subtle horizontal reference grid
            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.lineWidth = 1;
            for (let i = 1; i < 4; i++) {
              const y = (H / 4) * i;
              ctx.beginPath();
              ctx.moveTo(0, y);
              ctx.lineTo(W, y);
              ctx.stroke();
            }

            const rawAccent = getComputedStyle(document.documentElement)
              .getPropertyValue('--accent')
              .trim();
            const traceAccent =
              !rawAccent || rawAccent === '#111110' ? '#e5a93c' : rawAccent;

            const s = stateRef.current;
            drawTrace(ctx, s.rpmBuf, W, H, 600, 7500, '#f3f2ee', 1.75);
            drawTrace(ctx, s.tpsBuf, W, H, 0, 105, traceAccent, 1.5);
            drawTrace(ctx, s.canBuf, W, H, 0.5, 4.5, 'rgba(255,255,255,0.34)', 1);

            if (s.hoverX !== null) {
              const cx = s.hoverX * W;
              ctx.strokeStyle = 'rgba(255,255,255,0.38)';
              ctx.beginPath();
              ctx.moveTo(cx, 0);
              ctx.lineTo(cx, H);
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [finishId, themeMode]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const s = stateRef.current;
    s.hoverX = x;
    const idx = Math.round(x * (SCOPE_LEN - 1));
    setHoverText(
      `${s.rpmBuf[idx]} RPM  /  ${Math.round(s.tpsBuf[idx])}% TPS  /  ${s.canBuf[idx].toFixed(2)} V`,
    );
  };

  const handleMouseLeave = () => {
    stateRef.current.hoverX = null;
    setHoverText('Move cursor across trace to read sample');
  };

  const modes: Array<{ id: Exclude<DriveMode, 'manual'>; label: string }> = [
    { id: 'idle', label: 'Idle 850' },
    { id: 'cruise', label: 'Cruise' },
    { id: 'dyno', label: 'Full Load' },
    { id: 'thermal', label: 'Thermal Test' },
  ];

  return (
    <section
      id="telemetry"
      className="py-24 sm:py-32 px-5 sm:px-10 text-[#f3f2ee]"
      style={{ backgroundColor: 'var(--band-dark)' }}
      data-testid="autosync-bench"
    >
      <div className="max-w-[1440px] mx-auto">
        <div
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-10"
          style={{ borderBottom: '1px solid var(--band-dark-rule)' }}
        >
          <div>
            <div className="text-[12px] font-mono text-white/45 mb-3">
              Live Instrument Simulation
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em]">
              AutoSync Bench Analyzer
            </h2>
          </div>

          {/* Typographic Mode Selector */}
          <div className="flex flex-wrap items-center gap-6 text-[13px] font-medium">
            {modes.map((m) => {
              const active = driveMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => applyMode(m.id)}
                  data-testid={`bench-mode-${m.id}`}
                  className={`pb-1 transition-colors whitespace-nowrap ${
                    active ? 'text-white' : 'text-white/45 hover:text-white'
                  }`}
                  style={{
                    borderBottom: active ? '1px solid var(--accent)' : '1px solid transparent',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary Readout Row */}
        <div
          className="grid grid-cols-2 lg:grid-cols-5 py-8 gap-6"
          style={{ borderBottom: '1px solid var(--band-dark-rule)' }}
        >
          <div>
            <div className="text-[12px] text-white/45">Engine Speed</div>
            <div className="font-display text-4xl sm:text-5xl font-medium tabular mt-1">
              {readout.rpm}
            </div>
          </div>
          <div>
            <div className="text-[12px] text-white/45">Throttle</div>
            <div className="font-display text-4xl sm:text-5xl font-medium tabular mt-1">
              {readout.tps}
              <span className="text-xl text-white/40 ml-1">%</span>
            </div>
          </div>
          <div>
            <div className="text-[12px] text-white/45">Manifold Pressure</div>
            <div className="font-display text-4xl sm:text-5xl font-medium tabular mt-1">
              {readout.boost}
              <span className="text-lg text-white/40 ml-1">psi</span>
            </div>
          </div>
          <div>
            <div className="text-[12px] text-white/45">Air / Fuel Ratio</div>
            <div className="font-display text-4xl sm:text-5xl font-medium tabular mt-1">
              {readout.afr}
            </div>
          </div>
          <div>
            <div className="text-[12px] text-white/45">MOSFET Temp</div>
            <div className="font-display text-4xl sm:text-5xl font-medium tabular mt-1">
              {readout.temp}
              <span className="text-lg text-white/40 ml-1">°C</span>
            </div>
          </div>
        </div>

        {/* Oscilloscope & Packet Log Split */}
        <div className="grid lg:grid-cols-12 gap-10 pt-8">
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-4 text-[12px] font-mono text-white/50 mb-4">
              <div className="flex items-center gap-5">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-[1.5px] bg-white" aria-hidden="true" />
                  RPM
                </span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-3 h-[1.5px]"
                    style={{ backgroundColor: 'var(--accent)' }}
                    aria-hidden="true"
                  />
                  Throttle %
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-[1.5px] bg-white/35" aria-hidden="true" />
                  CAN-H Voltage
                </span>
              </div>
              <span className="tabular">{hoverText}</span>
            </div>
            <div
              className="h-64 sm:h-80 w-full relative"
              style={{
                backgroundColor: 'var(--band-dark-elev)',
                border: '1px solid var(--band-dark-rule)',
              }}
            >
              <canvas
                ref={canvasRef}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
                className="w-full h-full block cursor-crosshair"
              />
            </div>

            {/* Precision Fader */}
            <div className="pt-6 flex items-center gap-6">
              <label htmlFor="tps-slider" className="text-[12px] text-white/50 shrink-0 w-28">
                Manual throttle
              </label>
              <input
                type="range"
                id="tps-slider"
                min={5}
                max={100}
                value={targetTps}
                onChange={(e) => handleManualThrottle(Number(e.target.value))}
                className="studio-slider"
              />
              <span className="font-mono text-[13px] tabular w-10 text-right">
                {targetTps}%
              </span>
            </div>
          </div>

          {/* Right Column: Live CAN-FD Stream */}
          <div className="lg:col-span-4 flex flex-col justify-between">
            <div>
              <div
                className="flex items-center justify-between text-[12px] font-mono text-white/45 pb-3"
                style={{ borderBottom: '1px solid var(--band-dark-rule)' }}
              >
                <span>CAN-FD Frame Stream</span>
                <span>0x7E8</span>
              </div>
              <div className="divide-y divide-white/[0.06] font-mono text-[12px] text-white/75 tabular">
                {canFrames.map((frame) => (
                  <div key={frame.id} className="py-2.5 flex items-center justify-between">
                    <span className="text-white">0x7E8</span>
                    <span>{frame.hex}</span>
                    <span className="text-white/45">{frame.load}%</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="pt-6 text-[12px] text-white/45 leading-relaxed">
              Interactive simulation mirroring AutoSync’s hardware frame pipeline. Adjust throttle or switch load presets above to observe live response.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
