import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  FUSE_LAB_TARGETS,
  clampEditedByte,
  computeBytesCrc32,
  countModifiedBytes,
  flattenSectorsBytes,
  formatByteHex,
  getFuseLabTarget,
  type FuseLabTargetId,
} from '../lib/fuseLabEngine';
import { useToast } from '../contexts/ToastContext';

interface FuseLabHighlightSectionProps {
  onInspectFuseLab3D: () => void;
}

export const FuseLabHighlightSection: React.FC<FuseLabHighlightSectionProps> = ({
  onInspectFuseLab3D,
}) => {
  const { success, info } = useToast();
  const [targetId, setTargetId] = useState<FuseLabTargetId>('bmw-mevd17');
  const profile = useMemo(() => getFuseLabTarget(targetId), [targetId]);

  const [editedSectors, setEditedSectors] = useState<number[][]>(() =>
    profile.sectors.map((s) => [...s.stockBytes]),
  );
  const [isolatedSlots, setIsolatedSlots] = useState<Record<string, boolean>>({});
  const [isReading, setIsReading] = useState(false);
  const [lastReadStatus, setLastReadStatus] = useState<string>('Synced from bench ROM buffer');

  const handleSelectTarget = (nextId: FuseLabTargetId) => {
    const next = getFuseLabTarget(nextId);
    setTargetId(nextId);
    setEditedSectors(next.sectors.map((s) => [...s.stockBytes]));
    setIsolatedSlots({});
    setLastReadStatus(`Loaded ${next.ecuName} live bench buffer`);
  };

  const stockCrc = useMemo(
    () => computeBytesCrc32(profile.sectors.flatMap((s) => s.stockBytes)),
    [profile],
  );
  const liveCrc = useMemo(
    () => computeBytesCrc32(flattenSectorsBytes(editedSectors.map((bytes) => ({ bytes })))),
    [editedSectors],
  );
  const modifiedCount = useMemo(
    () => countModifiedBytes(profile.sectors, editedSectors),
    [profile, editedSectors],
  );

  const adjustByte = (sectorIdx: number, byteIdx: number, delta: number) => {
    setEditedSectors((prev) =>
      prev.map((row, r) =>
        r === sectorIdx
          ? row.map((val, c) => (c === byteIdx ? clampEditedByte(val + delta) : val))
          : row,
      ),
    );
  };

  const handleReadEcu = () => {
    if (isReading) return;
    setIsReading(true);
    setLastReadStatus(`Scanning ${profile.ecuName} sectors over ${profile.protocol}...`);
    window.setTimeout(() => {
      setIsReading(false);
      setLastReadStatus(`Live ECU Read verified · ${profile.sectors.length * 8} bytes captured cleanly`);
      success(`Fuse Lab read complete for ${profile.ecuName}`);
    }, 520);
  };

  const handleRevertStock = () => {
    setEditedSectors(profile.sectors.map((s) => [...s.stockBytes]));
    setLastReadStatus('Restored locked OEM baseline bytes');
    info('Reverted edited cells to OEM baseline');
  };

  const handleCommitCalibration = () => {
    success(
      modifiedCount > 0
        ? `CRC32 ${liveCrc} staged for ${modifiedCount} modified byte${modifiedCount === 1 ? '' : 's'}`
        : `CRC32 ${liveCrc} verified against baseline`,
    );
    setLastReadStatus(`Checksum ${liveCrc} validated for safe bench write`);
  };

  return (
    <section
      id="fuse-lab"
      data-testid="fuse-lab-highlight"
      className="scroll-mt-16 py-24 sm:py-32 px-5 sm:px-10 rule-t"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)' }}
    >
      <div className="max-w-[1440px] mx-auto space-y-12">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-10 rule-b">
          <div className="max-w-3xl space-y-3">
            <div
              className="text-[12px] font-mono inline-flex items-center gap-2"
              style={{ color: 'var(--accent)' }}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Featured Capability · Fuse Lab Engineering</span>
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.06]">
              Fuse Lab — Live ECU Reading &amp; Editing
            </h2>
            <p className="text-[15px] leading-relaxed max-w-2xl" style={{ color: 'var(--ink-muted)' }}>
              Co-engineered with Fuse Lab Engineer Sean Schultz (BMWnerd), uniting real-time blade fuse current telemetry with non-destructive live ECU memory reading, hex editing, and CRC32 verification.
            </p>
          </div>

          <button
            type="button"
            onClick={onInspectFuseLab3D}
            data-testid="inspect-fuselab-3d-btn"
            className="link-line text-[14px] font-medium self-start lg:self-auto whitespace-nowrap shrink-0"
          >
            <span>Inspect Fuse Lab 3D rig</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>

        {/* Vehicle / ECU Target Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Fuse Lab target ECU">
            {FUSE_LAB_TARGETS.map((target) => {
              const active = target.id === targetId;
              return (
                <button
                  key={target.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectTarget(target.id)}
                  data-testid={`fuselab-target-${target.id}`}
                  className="px-4 py-2.5 text-left border transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--ink)' : 'var(--bg-alt)',
                    color: active ? 'var(--bg-alt)' : 'var(--ink)',
                    borderColor: active ? 'var(--ink)' : 'var(--rule-strong)',
                  }}
                >
                  <div className="text-[12px] font-medium">{target.name}</div>
                  <div className="text-[11px] font-mono opacity-75">{target.ecuName}</div>
                </button>
              );
            })}
          </div>

          <div className="text-[12px] font-mono" style={{ color: 'var(--ink-muted)' }}>
            {profile.architecture} · {profile.specialistNote}
          </div>
        </div>

        {/* Split Interactive Bench: Left = Live Fuse Rail Monitor | Right = Live ECU Read/Edit Hex Matrix */}
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left 5 Cols: Smart Blade Fuse Current Bench */}
          <div
            className="lg:col-span-5 border p-6 space-y-5"
            style={{ backgroundColor: 'var(--bg-alt)', borderColor: 'var(--rule)' }}
          >
            <div className="flex items-center justify-between pb-3 rule-b">
              <div>
                <div className="text-[12px] font-mono" style={{ color: 'var(--ink-subtle)' }}>
                  Smart Junction Box
                </div>
                <h3 className="font-display text-xl font-medium tracking-[-0.02em]">
                  Live Fuse Rail Matrix
                </h3>
              </div>
              <span className="font-mono text-[11px] tabular" style={{ color: 'var(--accent)' }}>
                {profile.protocol}
              </span>
            </div>

            <div className="divide-y divide-[var(--rule)]">
              {profile.circuits.map((row) => {
                const isIsolated = Boolean(isolatedSlots[row.slot]);
                const effectiveAmps = isIsolated ? 0 : row.liveAmps;
                const utilPct = Math.min(100, Math.round((effectiveAmps / row.ratingAmps) * 100));
                return (
                  <div key={row.slot} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <div className="min-w-0">
                        <span className="font-mono font-semibold mr-2" style={{ color: 'var(--accent)' }}>
                          {row.slot}
                        </span>
                        <span className="font-medium">{row.label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setIsolatedSlots((prev) => ({
                            ...prev,
                            [row.slot]: !prev[row.slot],
                          }))
                        }
                        className="px-2 py-0.5 text-[11px] font-mono border shrink-0 whitespace-nowrap"
                        style={{
                          borderColor: 'var(--rule-strong)',
                          color: isIsolated ? 'var(--accent)' : 'var(--ink-muted)',
                        }}
                      >
                        {isIsolated ? 'Restore' : 'Isolate'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular" style={{ color: 'var(--ink-muted)' }}>
                      <span>
                        {effectiveAmps.toFixed(1)} A / {row.ratingAmps} A rated
                      </span>
                      <span>
                        {isIsolated ? '0.0 V (Isolated)' : `${row.voltage.toFixed(1)} V`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden" style={{ backgroundColor: 'var(--bg)' }}>
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${utilPct}%`,
                          backgroundColor: isIsolated
                            ? 'var(--ink-subtle)'
                            : row.status === 'elevated'
                              ? 'var(--accent)'
                              : 'var(--ink)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 7 Cols: Interactive Live ECU Reading & Hex Editing Console */}
          <div
            className="lg:col-span-7 border p-6 space-y-6"
            style={{ backgroundColor: 'var(--bg-alt)', borderColor: 'var(--rule)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 rule-b">
              <div>
                <div className="text-[12px] font-mono inline-flex items-center gap-1.5" style={{ color: 'var(--ink-subtle)' }}>
                  <Cpu className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Live ECU Memory Read &amp; Hex Editor</span>
                </div>
                <h3 className="font-display text-xl font-medium tracking-[-0.02em] mt-0.5">
                  {profile.ecuName} Calibration Buffer
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleReadEcu}
                  disabled={isReading}
                  data-testid="fuselab-read-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[12px] font-medium border transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--ink)',
                    color: 'var(--bg-alt)',
                    borderColor: 'var(--ink)',
                  }}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isReading ? 'animate-spin' : ''}`} />
                  <span>{isReading ? 'Reading ROM…' : 'Live ECU Read'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRevertStock}
                  disabled={modifiedCount === 0}
                  data-testid="fuselab-revert-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium border disabled:opacity-45 transition-opacity whitespace-nowrap"
                  style={{ borderColor: 'var(--rule-strong)' }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>OEM Stock</span>
                </button>
              </div>
            </div>

            {/* Interactive Calibration Sectors */}
            <div className="space-y-4">
              {profile.sectors.map((sector, sIdx) => {
                const rowBytes = editedSectors[sIdx] || sector.stockBytes;
                return (
                  <div
                    key={sector.address}
                    className="p-4 border space-y-3"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--rule)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-mono">
                      <span className="font-semibold">
                        {sector.address} · {sector.label}
                      </span>
                      <span style={{ color: 'var(--ink-subtle)' }}>
                        Click - / + on any byte to live-edit
                      </span>
                    </div>

                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                      {rowBytes.map((byteVal, bIdx) => {
                        const isChanged = byteVal !== sector.stockBytes[bIdx];
                        return (
                          <div
                            key={bIdx}
                            className="border p-1.5 text-center transition-colors"
                            style={{
                              backgroundColor: isChanged ? 'var(--bg-alt)' : 'transparent',
                              borderColor: isChanged ? 'var(--accent)' : 'var(--rule)',
                            }}
                          >
                            <div
                              className="font-mono text-[13px] font-semibold tabular"
                              style={{ color: isChanged ? 'var(--accent)' : 'var(--ink)' }}
                              data-testid={`hex-cell-${sIdx}-${bIdx}`}
                            >
                              {formatByteHex(byteVal)}
                            </div>
                            <div className="mt-1 flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => adjustByte(sIdx, bIdx, -1)}
                                aria-label={`Decrement byte ${sector.address} offset ${bIdx}`}
                                className="p-0.5 border hover:opacity-75"
                                style={{ borderColor: 'var(--rule)' }}
                              >
                                <Minus className="h-2.5 w-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => adjustByte(sIdx, bIdx, 1)}
                                aria-label={`Increment byte ${sector.address} offset ${bIdx}`}
                                className="p-0.5 border hover:opacity-75"
                                style={{ borderColor: 'var(--rule)' }}
                              >
                                <Plus className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live Checksum & Flash Readiness Bar */}
            <div className="pt-4 rule-t flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 text-[12px] font-mono tabular">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Stock CRC32: <strong style={{ color: 'var(--ink)' }}>{stockCrc}</strong>
                  </span>
                  <span>
                    Live CRC32:{' '}
                    <strong
                      data-testid="fuselab-live-crc"
                      style={{ color: modifiedCount > 0 ? 'var(--accent)' : 'var(--ink)' }}
                    >
                      {liveCrc}
                    </strong>
                  </span>
                  <span data-testid="fuselab-modified-count" style={{ color: 'var(--ink-muted)' }}>
                    {modifiedCount} {modifiedCount === 1 ? 'byte' : 'bytes'} edited
                  </span>
                </div>
                <div style={{ color: 'var(--ink-subtle)' }}>{lastReadStatus}</div>
              </div>

              <button
                type="button"
                onClick={handleCommitCalibration}
                data-testid="fuselab-verify-btn"
                className="inline-flex items-center gap-2 px-4 py-2 text-[12px] font-medium whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                }}
              >
                {modifiedCount > 0 ? <ShieldCheck className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>Verify Checksum &amp; Stage Edit</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
