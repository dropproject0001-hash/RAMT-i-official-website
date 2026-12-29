import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';

export type PlatformModalType = 'lab' | 'remap' | null;

interface PlatformSimulatorModalProps {
  type: PlatformModalType;
  onClose: () => void;
}

const OFFICIAL_SITE_URL = 'https://ramti-official-website.vercel.app/';

export const PlatformSimulatorModal: React.FC<PlatformSimulatorModalProps> = ({
  type,
  onClose,
}) => {
  const { success } = useToast();
  const [amps, setAmps] = useState(18);
  const [checksumVerified, setChecksumVerified] = useState(false);

  useEffect(() => {
    setChecksumVerified(false);
  }, [type]);

  useEffect(() => {
    if (!type) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [type, onClose]);

  if (!type) return null;

  const mosfetTemp = Number((38 + amps * 1.35).toFixed(1));
  const isThrottling = mosfetTemp >= 85;

  return (
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/70 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={type === 'lab' ? 'Bench Thermal Load Simulator' : 'BMW N55 Ignition Timing Delta'}
      data-testid="platform-simulator-modal"
    >
      <div
        className="max-w-2xl w-full p-7 sm:p-9 shadow-2xl max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg-alt)',
          color: 'var(--ink)',
          border: '1px solid var(--rule)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-5 rule-b">
          <div>
            <div className="text-[12px] font-mono" style={{ color: 'var(--ink-subtle)' }}>
              {type === 'lab'
                ? '01 — Auto Electric Lab Pro Remastered'
                : '02 — RA MTI Remap'}
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-medium tracking-tight mt-1">
              {type === 'lab'
                ? 'Bench Thermal Load Simulator'
                : 'BMW N55 Ignition Timing Delta'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close simulator modal"
            className="inline-flex items-center gap-1.5 text-sm hover:opacity-60 transition-opacity shrink-0"
            style={{ color: 'var(--ink-muted)' }}
          >
            <span>Close</span>
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="py-6 space-y-6">
          {type === 'lab' ? (
            <>
              <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                Adjust bench current draw to test MOSFET junction heating and automatic thermal throttling behavior.
              </p>
              <div className="grid sm:grid-cols-2 gap-8 py-5 rule-t rule-b">
                <div>
                  <label htmlFor="sim-amps-slider" className="block text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                    Bench Load Current
                  </label>
                  <div className="font-display text-4xl font-medium tabular mt-1">
                    {amps.toFixed(1)} A
                  </div>
                  <input
                    id="sim-amps-slider"
                    type="range"
                    min={5}
                    max={45}
                    value={amps}
                    onChange={(e) => setAmps(Number(e.target.value))}
                    className="paper-slider mt-5"
                  />
                </div>
                <div>
                  <div className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                    MOSFET Junction Temperature
                  </div>
                  <div className="font-display text-4xl font-medium tabular mt-1">
                    {mosfetTemp.toFixed(1)} °C
                  </div>
                  <div
                    className="text-[12px] font-mono mt-4"
                    style={{ color: isThrottling ? '#c8371e' : '#15624a' }}
                    data-testid="thermal-guard-status"
                  >
                    {isThrottling
                      ? 'Thermal throttling engaged (≥ 85°C)'
                      : 'Nominal — below 85°C limit'}
                  </div>
                </div>
              </div>
              <div className="space-y-2 text-[13px] font-mono" style={{ color: 'var(--ink-muted)' }}>
                <div className="flex justify-between">
                  <span>23-Pin Reference</span>
                  <span style={{ color: 'var(--ink)' }}>Connected</span>
                </div>
                <div className="flex justify-between">
                  <span>CAN Termination</span>
                  <span style={{ color: 'var(--ink)' }}>60.2 Ω</span>
                </div>
                <div className="flex justify-between">
                  <span>Over-Current Cutoff</span>
                  <span style={{ color: 'var(--ink)' }}>40.0 A</span>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="text-[14px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                Comparison preview (degrees vs. OEM baseline) with mandatory checksum verification prior to flashing.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] font-mono tabular border-collapse">
                  <thead>
                    <tr className="rule-b" style={{ color: 'var(--ink-subtle)' }}>
                      <th className="text-left py-2.5 font-normal">RPM / Load</th>
                      <th className="text-right py-2.5 font-normal">40%</th>
                      <th className="text-right py-2.5 font-normal">60%</th>
                      <th className="text-right py-2.5 font-normal">80%</th>
                      <th className="text-right py-2.5 font-normal">100%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--rule)]">
                    <tr>
                      <td className="py-3">2500</td>
                      <td className="text-right py-3">+1.2°</td>
                      <td className="text-right py-3">+1.8°</td>
                      <td className="text-right py-3">+2.4°</td>
                      <td className="text-right py-3">+2.8°</td>
                    </tr>
                    <tr>
                      <td className="py-3">4500</td>
                      <td className="text-right py-3">+1.5°</td>
                      <td className="text-right py-3">+2.2°</td>
                      <td className="text-right py-3">+3.1°</td>
                      <td className="text-right py-3">+3.6°</td>
                    </tr>
                    <tr>
                      <td className="py-3">6000</td>
                      <td className="text-right py-3">+1.1°</td>
                      <td className="text-right py-3">+1.9°</td>
                      <td className="text-right py-3">+2.6°</td>
                      <td className="text-right py-3">+3.0°</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 rule-t">
                <div className="text-[13px]">
                  Baseline: <span className="font-mono font-medium">SHA-256 locked</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setChecksumVerified(true);
                    success('CRC32 verification passed');
                  }}
                  data-testid="verify-crc32-btn"
                  className="px-4 py-2 text-[12px] font-medium inline-flex items-center gap-1.5 transition-opacity hover:opacity-85 whitespace-nowrap"
                  style={{
                    backgroundColor: checksumVerified ? '#15624a' : 'var(--ink)',
                    color: '#f5f4f0',
                  }}
                >
                  {checksumVerified && <Check className="h-3.5 w-3.5" />}
                  <span>{checksumVerified ? 'Checksum verified' : 'Verify flash readiness'}</span>
                </button>
              </div>
            </>
          )}
        </div>

        <div className="pt-5 rule-t flex flex-wrap items-center justify-between gap-4">
          <span className="text-[12px] font-mono" style={{ color: 'var(--ink-subtle)' }}>
            ramti-official-website.vercel.app
          </span>
          <a
            href={OFFICIAL_SITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="link-line text-[13px] font-medium"
          >
            <span>Open authorized platform</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </div>
  );
};
