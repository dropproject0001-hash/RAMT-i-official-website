import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Plus,
  Trash2,
  GitBranch,
  HardDrive,
  BellRing,
  CheckCircle2,
  XCircle,
  Copy,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  adminListSoftwareProducts,
  adminSaveSoftwareProduct,
  adminDeleteSoftwareProduct,
  adminListSoftwareSources,
  adminSaveSoftwareSource,
  adminDeleteSoftwareSource,
  adminListSoftwareReleases,
  adminUpdateSoftwareReleaseStatus,
  adminListSoftwareUpdateJobs,
} from '../../lib/repository';
import type {
  SoftwareProductRecord,
  SoftwareSourceRecord,
  SoftwareReleaseRecord,
  SoftwareUpdateJobRecord,
  SoftwareReleaseChannel,
  SoftwareSourceProvider,
} from '../../lib/types';

type TabKey = 'registry' | 'sources' | 'releases' | 'diagnostics';

interface ReadinessStatus {
  adminSdk: {
    initialized: boolean;
    projectConfigured: boolean;
    databaseIdConfigured: boolean;
    lastError?: string;
  };
  githubWebhookConfigured: boolean;
  driveOAuthConfigured: boolean;
  vapidConfigured: boolean;
  pollIntervalMinutes: number;
  pollerRunning: boolean;
  lastPollAt?: string;
}

const RELEASE_MANIFEST_TEMPLATE = `{
  "softwareId": "ramti-auto-sync",
  "version": "1.2.0",
  "channel": "stable",
  "releaseNotes": "Added improved CAN-FD stability and faster reconnects.",
  "assetFileId": "GOOGLE_DRIVE_FILE_ID",
  "sha256": "OPTIONAL_64_CHAR_HEX_SHA256"
}`;

export const AdminSoftwareUpdateCenter: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const pushToast = (variant: 'success' | 'error' | 'info', message: string) => toast(message, variant);

  const [tab, setTab] = useState<TabKey>('registry');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [products, setProducts] = useState<SoftwareProductRecord[]>([]);
  const [sources, setSources] = useState<SoftwareSourceRecord[]>([]);
  const [releases, setReleases] = useState<SoftwareReleaseRecord[]>([]);
  const [jobs, setJobs] = useState<SoftwareUpdateJobRecord[]>([]);
  const [readiness, setReadiness] = useState<ReadinessStatus | null>(null);

  // New Product form
  const [prodName, setProdName] = useState('');
  const [prodPlatform, setProdPlatform] = useState('Windows Desktop');
  const [prodDesc, setProdDesc] = useState('');
  const [prodRepoUrl, setProdRepoUrl] = useState('');
  const [prodPublic, setProdPublic] = useState(true);

  // New Source form
  const [srcSoftwareId, setSrcSoftwareId] = useState('');
  const [srcProvider, setSrcProvider] = useState<SoftwareSourceProvider>('github');
  const [srcRepoOwner, setSrcRepoOwner] = useState('');
  const [srcRepoName, setSrcRepoName] = useState('');
  const [srcDriveFolderId, setSrcDriveFolderId] = useState('');
  const [srcManifestName, setSrcManifestName] = useState('release.json');
  const [srcInterval, setSrcInterval] = useState(10);
  const [srcChannels, setSrcChannels] = useState<SoftwareReleaseChannel[]>(['stable']);

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = await user?.getIdToken();
    return token ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } : {};
  }, [user]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, srcs, rels, jbs] = await Promise.all([
        adminListSoftwareProducts(),
        adminListSoftwareSources(),
        adminListSoftwareReleases(),
        adminListSoftwareUpdateJobs(),
      ]);
      setProducts(prods);
      setSources(srcs);
      setReleases(rels);
      setJobs(jbs);
      if (!srcSoftwareId && prods.length > 0) setSrcSoftwareId(prods[0].id);

      try {
        const headers = await authHeaders();
        const resp = await fetch('/api/software-updates/status', { headers });
        if (resp.ok) {
          setReadiness((await resp.json()) as ReadinessStatus);
        }
      } catch {
        // Ignore transient status fetch failure
      }
    } finally {
      setLoading(false);
    }
  }, [authHeaders, srcSoftwareId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodDesc.trim()) {
      pushToast('error', 'Software name and short description are required.');
      return;
    }
    setBusy(true);
    try {
      await adminSaveSoftwareProduct({
        name: prodName,
        slug: prodName,
        shortDescription: prodDesc,
        platform: prodPlatform || 'Windows Desktop',
        repositoryUrl: prodRepoUrl || undefined,
        publicVisible: prodPublic,
        status: 'active',
      });
      setProdName('');
      setProdDesc('');
      setProdRepoUrl('');
      pushToast('success', 'Software product registered.');
      await loadAll();
    } catch {
      pushToast('error', 'Failed to register software product.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProductVisibility = async (prod: SoftwareProductRecord) => {
    try {
      await adminSaveSoftwareProduct(
        {
          name: prod.name,
          slug: prod.slug,
          shortDescription: prod.shortDescription,
          currentStableVersion: prod.currentStableVersion,
          currentBetaVersion: prod.currentBetaVersion,
          latestReleaseId: prod.latestReleaseId,
          platform: prod.platform,
          repositoryUrl: prod.repositoryUrl,
          publicVisible: !prod.publicVisible,
          status: prod.status,
        },
        prod.id,
      );
      await loadAll();
    } catch {
      pushToast('error', 'Could not update visibility.');
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcSoftwareId) {
      pushToast('error', 'Register and select a software product first.');
      return;
    }
    if (srcProvider === 'github' && (!srcRepoOwner.trim() || !srcRepoName.trim())) {
      pushToast('error', 'GitHub owner and repository name are required.');
      return;
    }
    if (srcProvider === 'google_drive' && !srcDriveFolderId.trim()) {
      pushToast('error', 'Google Drive folder ID is required.');
      return;
    }
    setBusy(true);
    try {
      await adminSaveSoftwareSource({
        softwareId: srcSoftwareId,
        provider: srcProvider,
        enabled: true,
        repoOwner: srcProvider === 'github' ? srcRepoOwner : undefined,
        repoName: srcProvider === 'github' ? srcRepoName : undefined,
        driveFolderId: srcProvider === 'google_drive' ? srcDriveFolderId : undefined,
        manifestFileName: srcProvider === 'google_drive' ? srcManifestName : undefined,
        pollIntervalMinutes: srcInterval,
        allowedChannels: srcChannels.length ? srcChannels : ['stable'],
      });
      setSrcRepoOwner('');
      setSrcRepoName('');
      setSrcDriveFolderId('');
      pushToast('success', 'Release source connected.');
      await loadAll();
    } catch {
      pushToast('error', 'Could not save release source.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckDriveNow = async () => {
    setBusy(true);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/software-updates/drive/check', { method: 'POST', headers });
      const data = (await resp.json()) as { ok?: boolean; published?: number; skipped?: number; failed?: number; error?: string };
      if (!resp.ok || !data.ok) {
        pushToast('error', data.error || 'Google Drive check failed. Verify server OAuth refresh token vars.');
      } else {
        pushToast('success', `Drive check complete: ${data.published ?? 0} published, ${data.skipped ?? 0} skipped, ${data.failed ?? 0} failed.`);
      }
      await loadAll();
    } catch {
      pushToast('error', 'Could not reach the Drive check endpoint.');
    } finally {
      setBusy(false);
    }
  };

  const handleRetryJob = async (jobId: string) => {
    setBusy(true);
    try {
      const headers = await authHeaders();
      const resp = await fetch(`/api/software-updates/jobs/${encodeURIComponent(jobId)}/retry`, { method: 'POST', headers });
      const data = (await resp.json()) as { ok?: boolean; message?: string };
      pushToast(data.ok ? 'success' : 'error', data.message || 'Retry complete.');
      await loadAll();
    } finally {
      setBusy(false);
    }
  };

  const handleReNotify = async (releaseId: string) => {
    setBusy(true);
    try {
      const headers = await authHeaders();
      const resp = await fetch(`/api/software-updates/releases/${encodeURIComponent(releaseId)}/notify`, { method: 'POST', headers });
      const data = (await resp.json()) as { ok?: boolean; sent?: number; failed?: number; error?: string };
      if (data.ok) pushToast('success', `Push notice sent (${data.sent ?? 0} delivered, ${data.failed ?? 0} failed).`);
      else pushToast('error', data.error || 'Could not re-notify subscribers.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestPush = async () => {
    setBusy(true);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/software-updates/push/test', { method: 'POST', headers });
      const data = (await resp.json()) as { ok?: boolean; sent?: number; failed?: number; error?: string };
      if (data.ok) pushToast('success', `Test push sent (${data.sent ?? 0} delivered).`);
      else pushToast('error', data.error || 'Test push failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleChannel = (ch: SoftwareReleaseChannel) => {
    setSrcChannels((prev) =>
      prev.includes(ch)
        ? (prev.length > 1 ? prev.filter((c) => c !== ch) : prev)
        : [...prev, ch],
    );
  };

  const webhookEndpoint = typeof window !== 'undefined'
    ? `${window.location.origin}/api/webhooks/github`
    : '/api/webhooks/github';

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => pushToast('success', `${label} copied.`),
      () => pushToast('error', 'Clipboard unavailable.'),
    );
  };

  return (
    <div className="space-y-6 text-slate-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#252D3C] pb-5">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#2E8BFF]">
            Automated Release Control Plane
          </p>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">Software Update Center</h1>
          <p className="text-sm text-slate-400 mt-1">
            Register RAMTi apps, connect GitHub Release webhooks &amp; Google Drive folders, inspect releases, and monitor push alerts.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCheckDriveNow()}
            className="px-3.5 py-2 rounded-lg bg-[#2E8BFF] hover:bg-[#1f7ae8] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5" />
            Check Drive Now
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="px-3 py-2 rounded-lg border border-[#252D3C] bg-[#11151D] hover:border-slate-500 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#252D3C]">
        {([
          { id: 'registry', label: `Software Registry (${products.length})` },
          { id: 'sources', label: `Sources & Automation (${sources.length})` },
          { id: 'releases', label: `Releases Ledger (${releases.length})` },
          { id: 'diagnostics', label: `Jobs & Diagnostics (${jobs.length})` },
        ] as Array<{ id: TabKey; label: string }>).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === item.id
                ? 'border-[#2E8BFF] text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'registry' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateProduct} className="lg:col-span-4 rounded-xl border border-[#252D3C] bg-[#11151D] p-5 space-y-4">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#2E8BFF]" />
              Register Software
            </h2>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">App Name</label>
              <input
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="RAMTi AutoSync Desktop"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm focus:outline-none focus:border-[#2E8BFF]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Platform</label>
              <input
                value={prodPlatform}
                onChange={(e) => setProdPlatform(e.target.value)}
                placeholder="Windows / ESP32-S3"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm focus:outline-none focus:border-[#2E8BFF]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Short Description</label>
              <textarea
                rows={3}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Diagnostics & CAN-FD telemetry companion suite."
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm focus:outline-none focus:border-[#2E8BFF]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Repository URL (optional)</label>
              <input
                value={prodRepoUrl}
                onChange={(e) => setProdRepoUrl(e.target.value)}
                placeholder="https://github.com/org/repo"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm focus:outline-none focus:border-[#2E8BFF]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={prodPublic}
                onChange={(e) => setProdPublic(e.target.checked)}
              />
              Visible on public /software-updates page
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[#2E8BFF] hover:bg-[#1f7ae8] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              Save Software Product
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {products.length === 0 ? (
              <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-10 text-center text-sm text-slate-400">
                No software registered yet. Add your first RAMTi app to begin tracking releases.
              </div>
            ) : (
              products.map((p) => (
                <div key={p.id} className="rounded-xl border border-[#252D3C] bg-[#11151D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-sm truncate">{p.name}</h3>
                      <span className="font-mono text-[10px] text-slate-400">ID: {p.id}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-1">{p.shortDescription}</p>
                    <p className="font-mono text-[11px] text-slate-500 mt-1">
                      {p.platform} · Stable: {p.currentStableVersion ? `v${p.currentStableVersion}` : '—'} · Beta: {p.currentBetaVersion ? `v${p.currentBetaVersion}` : '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleProductVisibility(p)}
                      className="px-3 py-1.5 rounded-lg border border-[#252D3C] text-[11px] hover:border-slate-500 cursor-pointer"
                    >
                      {p.publicVisible ? 'Public' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void adminDeleteSoftwareProduct(p.id, p.name).then(loadAll)}
                      className="p-2 rounded-lg border border-[#252D3C] text-slate-400 hover:text-rose-400 cursor-pointer"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'sources' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateSource} className="lg:col-span-5 rounded-xl border border-[#252D3C] bg-[#11151D] p-5 space-y-4">
            <h2 className="text-sm font-semibold">Connect Release Source</h2>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Software Product</label>
              <select
                value={srcSoftwareId}
                onChange={(e) => setSrcSoftwareId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm"
              >
                <option value="">Select software…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.id})</option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSrcProvider('github')}
                className={`flex-1 py-2 rounded-lg border text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  srcProvider === 'github' ? 'border-[#2E8BFF] bg-[#2E8BFF]/10 text-white' : 'border-[#252D3C] text-slate-400'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" /> GitHub Releases
              </button>
              <button
                type="button"
                onClick={() => setSrcProvider('google_drive')}
                className={`flex-1 py-2 rounded-lg border text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  srcProvider === 'google_drive' ? 'border-[#2E8BFF] bg-[#2E8BFF]/10 text-white' : 'border-[#252D3C] text-slate-400'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5" /> Google Drive Folder
              </button>
            </div>

            {srcProvider === 'github' ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Owner / Org</label>
                  <input
                    value={srcRepoOwner}
                    onChange={(e) => setSrcRepoOwner(e.target.value)}
                    placeholder="dropproject0001-hash"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Repository</label>
                  <input
                    value={srcRepoName}
                    onChange={(e) => setSrcRepoName(e.target.value)}
                    placeholder="RAMT-i-official-website"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Google Drive Folder ID</label>
                  <input
                    value={srcDriveFolderId}
                    onChange={(e) => setSrcDriveFolderId(e.target.value)}
                    placeholder="1A2b3C4d5E6f..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Manifest Filename</label>
                    <input
                      value={srcManifestName}
                      onChange={(e) => setSrcManifestName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Poll Interval (min)</label>
                    <input
                      type="number"
                      min={2}
                      max={1440}
                      value={srcInterval}
                      onChange={(e) => setSrcInterval(Number(e.target.value) || 10)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-[#252D3C] text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <p className="text-[11px] text-slate-400 mb-2">Allowed Channels</p>
              <div className="flex gap-2">
                {(['stable', 'beta', 'rc'] as SoftwareReleaseChannel[]).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`px-3 py-1 rounded border text-[11px] font-mono uppercase cursor-pointer ${
                      srcChannels.includes(ch)
                        ? 'border-[#2E8BFF] bg-[#2E8BFF]/15 text-white'
                        : 'border-[#252D3C] text-slate-400'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[#2E8BFF] hover:bg-[#1f7ae8] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
            >
              Connect Source
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold">GitHub Webhook Endpoint</p>
                <button
                  type="button"
                  onClick={() => copyText(webhookEndpoint, 'Webhook URL')}
                  className="text-[11px] text-[#2E8BFF] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy URL
                </button>
              </div>
              <p className="font-mono text-[11px] text-slate-300 break-all bg-[#0B0E14] px-3 py-2 rounded border border-[#252D3C]">
                {webhookEndpoint}
              </p>
              <p className="text-[11px] text-slate-400">
                Set content type to <span className="font-mono">application/json</span>, subscribe to <span className="font-mono">Releases</span> only, and match the server <span className="font-mono">GITHUB_WEBHOOK_SECRET</span>.
              </p>
            </div>

            <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold">Google Drive <span className="font-mono">release.json</span> Template</p>
                <button
                  type="button"
                  onClick={() => copyText(RELEASE_MANIFEST_TEMPLATE, 'Manifest template')}
                  className="text-[11px] text-[#2E8BFF] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" /> Copy JSON
                </button>
              </div>
              <pre className="font-mono text-[11px] text-slate-300 bg-[#0B0E14] p-3 rounded border border-[#252D3C] overflow-x-auto">
                {RELEASE_MANIFEST_TEMPLATE}
              </pre>
            </div>

            {sources.map((src) => (
              <div key={src.id} className="rounded-xl border border-[#252D3C] bg-[#11151D] p-4 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {src.provider === 'github' ? `${src.repoOwner}/${src.repoName}` : `Drive Folder ${src.driveFolderId}`}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400 mt-1">
                    App: {src.softwareId} · Channels: {(src.allowedChannels || []).join(', ')} · {src.enabled ? 'Active' : 'Paused'}
                  </p>
                  {src.lastCheckedAt && (
                    <p className="font-mono text-[10px] text-slate-500 mt-1">
                      Last check: {src.lastCheckedAt}
                    </p>
                  )}
                  {src.lastError && (
                    <p className="text-[11px] text-rose-400 mt-1">{src.lastError}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void adminDeleteSoftwareSource(src.id).then(loadAll)}
                  className="p-2 rounded-lg border border-[#252D3C] text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                  aria-label="Delete source"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'releases' && (
        <div className="space-y-3">
          {releases.length === 0 ? (
            <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-10 text-center text-sm text-slate-400">
              No releases ingested yet.
            </div>
          ) : (
            releases.map((rel) => (
              <div key={rel.id} className="rounded-xl border border-[#252D3C] bg-[#11151D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">
                    {rel.softwareName} <span className="font-mono text-[#2E8BFF]">v{rel.version}</span>
                    <span className="ml-2 font-mono text-[10px] uppercase text-slate-400">{rel.releaseChannel} · {rel.sourceProvider}</span>
                  </p>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-1">{rel.releaseNotes}</p>
                  <p className="font-mono text-[10px] text-slate-500 mt-1">
                    Status: {rel.status} · Published: {rel.publishedAt}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReNotify(rel.id)}
                    className="px-3 py-1.5 rounded-lg border border-[#252D3C] text-[11px] hover:border-[#2E8BFF] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BellRing className="w-3 h-3" /> Push Alert
                  </button>
                  <button
                    type="button"
                    onClick={() => void adminUpdateSoftwareReleaseStatus(rel.id, rel.status === 'published' ? 'archived' : 'published').then(loadAll)}
                    className="px-3 py-1.5 rounded-lg border border-[#252D3C] text-[11px] hover:border-slate-500 cursor-pointer"
                  >
                    {rel.status === 'published' ? 'Archive' : 'Publish'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'diagnostics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Firebase Admin SDK', ok: Boolean(readiness?.adminSdk.initialized), note: readiness?.adminSdk.lastError || 'Server-side writer ready' },
              { label: 'GitHub Webhook HMAC', ok: Boolean(readiness?.githubWebhookConfigured), note: 'GITHUB_WEBHOOK_SECRET' },
              { label: 'Drive OAuth Polling', ok: Boolean(readiness?.driveOAuthConfigured), note: readiness?.pollerRunning ? `Every ${readiness.pollIntervalMinutes}m` : 'Server refresh token vars' },
              { label: 'Web Push (VAPID)', ok: Boolean(readiness?.vapidConfigured), note: 'VAPID_PUBLIC_KEY / PRIVATE_KEY' },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-[#252D3C] bg-[#11151D] p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium">{item.label}</p>
                  {item.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                </div>
                <p className="font-mono text-[10px] text-slate-400 mt-2 break-words">{item.note}</p>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent Ingestion &amp; Delivery Jobs</h3>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleTestPush()}
              className="px-3 py-1.5 rounded-lg border border-[#252D3C] bg-[#11151D] hover:border-[#2E8BFF] text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" />
              Send Test Push to My Device
            </button>
          </div>

          <div className="space-y-2">
            {jobs.length === 0 ? (
              <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-8 text-center text-sm text-slate-400">
                No ingestion jobs recorded yet.
              </div>
            ) : (
              jobs.map((job) => (
                <div key={job.id} className="rounded-xl border border-[#252D3C] bg-[#11151D] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-mono">
                      <span className={job.status === 'succeeded' ? 'text-emerald-400' : job.status === 'failed' ? 'text-rose-400' : 'text-amber-300'}>
                        {job.status.toUpperCase()}
                      </span>
                      {' · '}{job.softwareId}{' · '}{job.provider}{' · '}{job.trigger}
                      {job.versionCandidate ? ` · v${job.versionCandidate}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Attempts: {job.attempts} · Push sent: {job.pushSentCount ?? 0} · Failed: {job.pushFailedCount ?? 0}
                    </p>
                    {job.errorMessage && (
                      <p className="text-[11px] text-rose-400 mt-1">{job.errorMessage}</p>
                    )}
                  </div>
                  {(job.status === 'failed' || job.releaseId) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRetryJob(job.id)}
                      className="px-3 py-1.5 rounded-lg border border-[#252D3C] text-[11px] hover:border-[#2E8BFF] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Retry
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
