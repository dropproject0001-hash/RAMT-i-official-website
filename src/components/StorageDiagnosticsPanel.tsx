import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  XCircle,
  Loader2,
  Clock,
  Shield,
  Copy,
  Check,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  HardDrive,
  AlertTriangle,
} from 'lucide-react';
import storageRulesRaw from '../../storage.rules?raw';
import storageCorsRaw from '../../storage.cors.json?raw';
import { firebaseProjectId, storageBucketName } from '../lib/firebase';
import {
  runStorageHealthCheck,
  type StorageHealthResult,
  type StorageHealthStep,
} from '../lib/mediaUtils';
import { useToast } from '../contexts/ToastContext';

const ZONE_POLICY_ROWS = [
  {
    zone: 'Project Logos, Banners & Albums',
    path: 'projects/{id}/{logos|banners|albums}/',
    access: 'Public read · Super Admin write',
    limit: 'Images ≤ 12 MB',
  },
  {
    zone: 'Project Demo Videos',
    path: 'projects/{id}/videos/',
    access: 'Public read · Super Admin write',
    limit: 'Video ≤ 80 MB',
  },
  {
    zone: 'Public Documents',
    path: 'projects/{id}/documents/public/',
    access: 'Public read · Super Admin write',
    limit: 'Docs/Images ≤ 25 MB',
  },
  {
    zone: 'Restricted Documents',
    path: 'projects/{id}/documents/restricted/',
    access: 'Verified auth read · Super Admin write',
    limit: 'Docs/Images ≤ 25 MB',
  },
  {
    zone: 'Private Vault Documents',
    path: 'projects/{id}/documents/private/',
    access: 'Super Admin only (no token URLs)',
    limit: 'Docs/Images ≤ 25 MB',
  },
  {
    zone: 'Site Branding & Reusable Media',
    path: 'site/{branding|banners|media}/',
    access: 'Public read · Super Admin write',
    limit: 'Images ≤ 12 MB',
  },
  {
    zone: 'Health-Check Probe Zone',
    path: '_healthcheck/',
    access: 'Super Admin only',
    limit: 'text/plain ≤ 4 KB',
  },
];

export const StorageDiagnosticsPanel: React.FC = () => {
  const toast = useToast();
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<StorageHealthStep[]>([]);
  const [result, setResult] = useState<StorageHealthResult | null>(null);
  const [openRules, setOpenRules] = useState(false);
  const [openCors, setOpenCors] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<'rules' | 'cors' | null>(null);

  const consoleStorageUrl = `https://console.firebase.google.com/project/${firebaseProjectId}/storage`;

  const handleRunProbe = async () => {
    setRunning(true);
    setResult(null);
    setSteps([
      { id: 'upload', label: 'Upload Probe', status: 'pending' },
      { id: 'read', label: 'Authenticated Read-Back', status: 'pending' },
      { id: 'cleanup', label: 'Cleanup Probe', status: 'pending' },
    ]);
    try {
      const outcome = await runStorageHealthCheck((nextSteps) => {
        setSteps(nextSteps);
      });
      setResult(outcome);
      if (outcome.ok) {
        toast.success(`Storage bucket passed all checks in ${outcome.totalLatencyMs} ms.`);
      } else {
        toast.error(`${outcome.title}: ${outcome.message}`);
      }
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = async (target: 'rules' | 'cors', content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedTarget(target);
      toast.success(target === 'rules' ? 'Copied storage.rules.' : 'Copied storage.cors.json.');
      window.setTimeout(() => setCopiedTarget((prev) => (prev === target ? null : prev)), 2000);
    } catch {
      toast.error('Clipboard copy unavailable in this browser context.');
    }
  };

  const renderStepIcon = (status: StorageHealthStep['status']) => {
    if (status === 'passed') return <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />;
    if (status === 'failed') return <XCircle className="h-4 w-4 text-red-400 shrink-0" />;
    if (status === 'running') return <Loader2 className="h-4 w-4 text-[#52A0FF] animate-spin shrink-0" />;
    return <Clock className="h-4 w-4 text-[#6E7C91] shrink-0" />;
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-[#252D3C] bg-[#11151D] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#252D3C] bg-[#0B0E14] px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <HardDrive className="h-5 w-5 text-[#52A0FF] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#F1F5FA]">
                Firebase Storage Bucket & Diagnostics
              </h2>
              <p className="mt-0.5 font-mono-nums text-xs text-[#93A0B4] break-all">
                {storageBucketName}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={consoleStorageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Firebase Storage
            </a>
            <button
              type="button"
              disabled={running}
              onClick={() => void handleRunProbe()}
              className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-60 transition-colors"
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Activity className="h-3.5 w-3.5" />
              )}
              {running ? 'Running Probe…' : 'Run Bucket Health Check'}
            </button>
          </div>
        </div>

        {/* Probe Steps & Outcome */}
        <div className="p-5 space-y-4">
          {steps.length === 0 ? (
            <p className="text-xs text-[#93A0B4]">
              Runs a live Super Admin round-trip test against <span className="font-mono-nums text-[#E8ECF2]">_healthcheck/</span>:
              uploads a temporary text probe, verifies exact read-back with <span className="font-mono-nums text-[#E8ECF2]">getBlob()</span>, and deletes the probe afterward.
            </p>
          ) : (
            <div className="divide-y divide-[#1F2736] rounded-md border border-[#252D3C] bg-[#0B0E14]">
              {steps.map((step) => (
                <div key={step.id} className="flex items-start justify-between gap-3 px-4 py-3 text-xs">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {renderStepIcon(step.status)}
                    <div className="min-w-0">
                      <div className="font-medium text-[#F1F5FA]">{step.label}</div>
                      {step.detail && (
                        <div className="mt-0.5 text-[#93A0B4] break-words">{step.detail}</div>
                      )}
                    </div>
                  </div>
                  {typeof step.durationMs === 'number' && (
                    <span className="font-mono-nums text-[#6E7C91] shrink-0">
                      {step.durationMs} ms
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {result && (
            <div
              className={`rounded-md border p-4 text-xs space-y-2 ${
                result.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-100'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-semibold">
                  {result.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  )}
                  <span>{result.title}</span>
                </div>
                <span className="font-mono-nums opacity-80">{result.totalLatencyMs} ms</span>
              </div>
              <p className="leading-relaxed opacity-90">{result.message}</p>
              {result.nextStep && (
                <p className="leading-relaxed text-[#E8ECF2]">
                  Next step: {result.nextStep}
                </p>
              )}
              {!result.ok && (
                <a
                  href={consoleStorageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 pt-1 text-[#52A0FF] hover:text-white font-medium"
                >
                  Open Firebase Storage Console
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Isolation Zones Summary */}
          <div className="pt-2">
            <div className="flex items-center gap-2 mb-3">
              <Shield className="h-4 w-4 text-[#52A0FF]" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#93A0B4]">
                Configured Isolation Zones
              </h3>
            </div>
            <div className="overflow-x-auto rounded-md border border-[#252D3C]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0B0E14] text-[#93A0B4] border-b border-[#252D3C]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Zone</th>
                    <th className="px-3 py-2 font-medium hidden md:table-cell">Path</th>
                    <th className="px-3 py-2 font-medium">Access</th>
                    <th className="px-3 py-2 font-medium hidden sm:table-cell">Limit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F2736] bg-[#0B0E14]/50">
                  {ZONE_POLICY_ROWS.map((row) => (
                    <tr key={row.path}>
                      <td className="px-3 py-2 text-[#F1F5FA]">{row.zone}</td>
                      <td className="px-3 py-2 font-mono-nums text-[#6E7C91] hidden md:table-cell">
                        {row.path}
                      </td>
                      <td className="px-3 py-2 text-[#93A0B4]">{row.access}</td>
                      <td className="px-3 py-2 font-mono-nums text-[#93A0B4] hidden sm:table-cell">
                        {row.limit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Copyable Security Rules */}
          <div className="space-y-2 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#252D3C] bg-[#0B0E14] px-4 py-2.5">
              <button
                type="button"
                onClick={() => setOpenRules((prev) => !prev)}
                className="flex items-center gap-2 text-xs font-medium text-[#F1F5FA] hover:text-[#52A0FF]"
              >
                {openRules ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                <span>Storage Security Rules (<span className="font-mono-nums">storage.rules</span>)</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy('rules', storageRulesRaw)}
                className="inline-flex items-center gap-1.5 rounded border border-[#252D3C] bg-[#171C26] px-2.5 py-1 text-[11px] font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60"
              >
                {copiedTarget === 'rules' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedTarget === 'rules' ? 'Copied' : 'Copy Rules'}
              </button>
            </div>
            {openRules && (
              <pre className="max-h-72 overflow-auto rounded-md border border-[#252D3C] bg-[#07090D] p-4 font-mono-nums text-[11px] leading-relaxed text-[#E8ECF2]">
                {storageRulesRaw}
              </pre>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#252D3C] bg-[#0B0E14] px-4 py-2.5">
              <button
                type="button"
                onClick={() => setOpenCors((prev) => !prev)}
                className="flex items-center gap-2 text-xs font-medium text-[#F1F5FA] hover:text-[#52A0FF]"
              >
                {openCors ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                <span>Bucket CORS Config (<span className="font-mono-nums">storage.cors.json</span>)</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy('cors', storageCorsRaw)}
                className="inline-flex items-center gap-1.5 rounded border border-[#252D3C] bg-[#171C26] px-2.5 py-1 text-[11px] font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60"
              >
                {copiedTarget === 'cors' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedTarget === 'cors' ? 'Copied' : 'Copy CORS'}
              </button>
            </div>
            {openCors && (
              <pre className="max-h-60 overflow-auto rounded-md border border-[#252D3C] bg-[#07090D] p-4 font-mono-nums text-[11px] leading-relaxed text-[#E8ECF2]">
                {storageCorsRaw}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
