import React from 'react';
import { Download, ExternalLink, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';

export interface WebAppInstallTarget {
  name: string;
  subtitle: string;
  url: string;
  badge: string;
  description: string;
}

export const RAMTI_DIRECT_APPS: WebAppInstallTarget[] = [
  {
    name: 'Autoelectric Lab Pro Remastered Executive EDITION',
    subtitle: 'ECU Diagnostics, Bench MNA & 3D EMS Digital Twin',
    url: 'https://ecu-lab-advance.vercel.app/',
    badge: 'Executive Flagship',
    description: 'Direct installer link for the full offline-capable executive workstation with 118 OEM waveforms and pinout catalogs.',
  },
  {
    name: 'RAMTi-Remap',
    subtitle: 'ECU Calibration & Professional Remapping Suite',
    url: 'https://ramti-ecu-remapping-pro-advancetools.ai.studio/',
    badge: 'Pro Suite',
    description: 'Instant Progressive Web App launcher and direct download for ECU remapping tables, checksum correction, and live diagnostics.',
  },
  {
    name: 'RAMTi-AutoSync',
    subtitle: 'Automotive Telemetry & Cloud Sync Hub',
    url: 'https://remix-ramti-autosync-5683.ai.studio/',
    badge: 'Cloud Sync',
    description: 'Direct app shortcut for live vehicle telemetry monitoring, multi-device workshop synchronization, and live data logger.',
  },
];

interface DirectAppDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSubscription?: () => void;
}

export const DirectAppDownloadModal: React.FC<DirectAppDownloadModalProps> = ({
  isOpen,
  onClose,
  onOpenSubscription,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl rounded-2xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-6 sm:p-8 shadow-2xl shadow-black text-[var(--ramti-text)] my-8 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--ramti-border)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--ramti-primary)]/20 text-[var(--ramti-primary)]">
              <Download className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-mono-nums font-bold uppercase tracking-wider text-[var(--ramti-secondary)]">
                Direct Web App Installer &amp; Shortcuts
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                RAMTi Executive Ecosystem — Direct Launch &amp; Install
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-[var(--ramti-muted)] hover:bg-[var(--ramti-bg)] hover:text-[var(--ramti-text)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[var(--ramti-muted)]">
          Clicking any application below will instantly direct-launch or trigger the progressive web app (PWA) standalone installer window without navigating through standard web browser chrome.
        </p>

        {/* App List */}
        <div className="space-y-4">
          {RAMTI_DIRECT_APPS.map((app, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-5 space-y-3 hover:border-[var(--ramti-primary)]/70 transition-all shadow-md"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[var(--ramti-primary)]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ramti-primary)]">
                      {app.badge}
                    </span>
                    <span className="text-xs font-mono-nums text-[var(--ramti-muted)]">Verified Secure WebApp</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[var(--ramti-text)] mt-1">
                    {app.name}
                  </h3>
                  <p className="text-xs font-medium text-[var(--ramti-secondary)]">
                    {app.subtitle}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={app.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--ramti-primary)] px-4 py-2.5 text-xs font-bold text-white shadow-md hover:opacity-90 transition-opacity"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Install / Launch App (Direct)
                  </a>
                </div>
              </div>
              <p className="text-xs text-[var(--ramti-muted)] leading-relaxed">
                {app.description}
              </p>
            </div>
          ))}
        </div>

        {/* Executive Pro Subscription banner */}
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <div className="text-xs font-bold text-amber-400 uppercase tracking-wider">
              Need Executive Pro Access &amp; Offline License?
            </div>
            <div className="text-xs text-[var(--ramti-text)]">
              Unlock 100% offline workbench features, ECUs, and direct GCash subscription passes.
            </div>
          </div>
          {onOpenSubscription && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSubscription();
              }}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-black shadow hover:opacity-90 whitespace-nowrap shrink-0"
            >
              Open GCash Subscription QR
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
