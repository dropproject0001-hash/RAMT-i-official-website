import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Cpu,
  ListChecks,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { adminSaveAiRoutingSettingsToFirestore } from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';

interface AiModelEntry {
  modelId: string;
  displayName: string;
  provider: string;
  tier: 'free' | 'paid';
  modalities: string[];
  contextWindow: number;
  enabled: boolean;
  priority: number;
  availabilityStatus: 'active' | 'cooldown' | 'disabled' | 'quota_exhausted';
  cooldownUntilMs: number;
  successCount: number;
  failureCount: number;
  avgLatencyMs: number;
  lastErrorCode?: string;
}

interface AiSettingsState {
  paidFallbackEnabled: boolean;
  autoAttachConfidenceThreshold: number;
  cooldownSeconds: number;
  maxRetriesPerModel: number;
  autoPublishVisualUpdates: boolean;
}

interface AiRoutingLogRow {
  id: string;
  taskId: string;
  taskType: string;
  provider: string;
  modelId: string;
  selectionReason: string;
  fallbackChain: string[];
  retryCount: number;
  latencyMs: number;
  outcome: 'success' | 'failed' | 'queued';
  errorCode?: string;
  errorMessage?: string;
  createdAt: string;
}

interface AiQueueJobRow {
  jobId: string;
  taskType: string;
  projectId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed_non_ai' | 'cancelled';
  retryCount: number;
  maxRetries: number;
  nextAttemptAtMs: number;
  lastError: string;
  assignedModelId: string;
  createdAt: string;
}

export const AdminAiRouterConsole: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<'models' | 'monitor' | 'queue'>('models');
  const [loading, setLoading] = useState(true);
  const [models, setModels] = useState<AiModelEntry[]>([]);
  const [settings, setSettings] = useState<AiSettingsState>({
    paidFallbackEnabled: false,
    autoAttachConfidenceThreshold: 82,
    cooldownSeconds: 120,
    maxRetriesPerModel: 1,
    autoPublishVisualUpdates: false,
  });
  const [logs, setLogs] = useState<AiRoutingLogRow[]>([]);
  const [queue, setQueue] = useState<AiQueueJobRow[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmPaidOptInOpen, setConfirmPaidOptInOpen] = useState(false);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      if (!user) throw new Error('Super Admin authentication required.');
      const token = await user.getIdToken();
      const headers = new Headers(init?.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const resp = await fetch(url, { ...init, headers });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error((data as { error?: string }).error || `Request failed (${resp.status})`);
      }
      return data;
    },
    [user],
  );

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const data = (await authFetch('/api/ai/router/status')) as {
        models: AiModelEntry[];
        settings: AiSettingsState;
        logs: AiRoutingLogRow[];
        queue: AiQueueJobRow[];
      };
      setModels(data.models || []);
      if (data.settings) setSettings(data.settings);
      setLogs(data.logs || []);
      setQueue(data.queue || []);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setLoading(false);
    }
  }, [authFetch, toast]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleDiscover = async () => {
    setBusyAction('discover');
    try {
      const data = (await authFetch('/api/ai/router/discover', { method: 'POST' })) as {
        discoveredCount: number;
        models: AiModelEntry[];
      };
      setModels(data.models || []);
      toast.success(`Gemini live discovery refreshed (${data.discoveredCount} models checked).`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handlePatchModel = async (
    modelId: string,
    patch: { enabled?: boolean; priority?: number; resetCooldown?: boolean },
  ) => {
    setBusyAction(`model:${modelId}`);
    try {
      const data = (await authFetch(`/api/ai/router/models/${encodeURIComponent(modelId)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })) as { models: AiModelEntry[] };
      setModels(data.models || []);
      toast.success(`Updated model ${modelId}.`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const saveSettings = async (next: AiSettingsState) => {
    setBusyAction('settings');
    try {
      await authFetch('/api/ai/router/settings', {
        method: 'POST',
        body: JSON.stringify(next),
      });
      await adminSaveAiRoutingSettingsToFirestore(next);
      setSettings(next);
      toast.success('AI Auto-Routing & Fallback policy updated.');
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleProcessQueue = async (forceNonAiFallback: boolean) => {
    setBusyAction(forceNonAiFallback ? 'queue-non-ai' : 'queue-ai');
    try {
      const data = (await authFetch('/api/ai/queue/process', {
        method: 'POST',
        body: JSON.stringify({ forceNonAiFallback }),
      })) as { processed: Array<{ jobId: string; status: string }>; queue: AiQueueJobRow[] };
      setQueue(data.queue || []);
      toast.success(`Processed ${data.processed.length} queued job(s).`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    setBusyAction(`cancel:${jobId}`);
    try {
      const data = (await authFetch(`/api/ai/queue/${encodeURIComponent(jobId)}/cancel`, {
        method: 'POST',
      })) as { queue: AiQueueJobRow[] };
      setQueue(data.queue || []);
      toast.success(`Cancelled queue job ${jobId}.`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const freeActiveCount = models.filter(
    (m) => m.tier === 'free' && m.enabled && m.availabilityStatus === 'active',
  ).length;
  const queuedJobsCount = queue.filter((j) => j.status === 'queued').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F1F5FA] flex items-center gap-2.5">
            <Cpu className="h-6 w-6 text-[#52A0FF]" />
            Gemini Free-Tier Auto-Router &amp; Queue Console
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Free-tier-first model routing compliant with official Google API limits. Automatically switches across compatible free models on 429/503 outages without silent paid charges.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={busyAction === 'discover'}
            onClick={() => void handleDiscover()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-3.5 py-2 text-xs font-semibold text-[#E8ECF2] hover:border-[#2E8BFF]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'discover' ? 'animate-spin' : ''}`} />
            Discover Models
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-4">
          <div className="text-[11px] font-mono-nums text-[#6E7C91]">ACTIVE FREE-TIER MODELS</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-emerald-400">
            {freeActiveCount}
          </div>
        </div>
        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-4">
          <div className="text-[11px] font-mono-nums text-[#6E7C91]">PAID FALLBACK POLICY</div>
          <div
            className={`mt-1 font-display text-lg font-bold ${
              settings.paidFallbackEnabled ? 'text-amber-300' : 'text-emerald-400'
            }`}
          >
            {settings.paidFallbackEnabled ? 'Admin Opt-In ON' : 'Strictly OFF'}
          </div>
        </div>
        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-4">
          <div className="text-[11px] font-mono-nums text-[#6E7C91]">ROUTED EVENTS LOGGED</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#F1F5FA]">
            {logs.length}
          </div>
        </div>
        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-4">
          <div className="text-[11px] font-mono-nums text-[#6E7C91]">DEFERRED QUEUE JOBS</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#52A0FF]">
            {queuedJobsCount}
          </div>
        </div>
      </div>

      {/* Console Switcher */}
      <div className="inline-flex rounded-md border border-[#252D3C] bg-[#11151D] p-1">
        {[
          { id: 'models', label: 'AI Model Management', icon: Bot },
          { id: 'monitor', label: `Routing Activity (${logs.length})`, icon: Activity },
          { id: 'queue', label: `Processing Queue (${queuedJobsCount})`, icon: ListChecks },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === item.id ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="h-48 rounded-lg border border-[#252D3C] bg-[#11151D] animate-pulse" />
      ) : tab === 'models' ? (
        <div className="space-y-6">
          {/* Routing Thresholds & Paid-Tier Cost Guard */}
          <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5FA]">
                <SlidersHorizontal className="h-4 w-4 text-[#52A0FF]" />
                Routing Policy &amp; Paid-Tier Safeguard
              </div>
              <span className="font-mono-nums text-[11px] text-[#6E7C91]">
                Official Gemini limits honored · No key rotation bypass
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block text-[#93A0B4] mb-1">Auto-Attach Confidence (%)</label>
                <input
                  type="number"
                  min={50}
                  max={100}
                  value={settings.autoAttachConfidenceThreshold}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      autoAttachConfidenceThreshold: Number(e.target.value) || 82,
                    }))
                  }
                  className="w-full rounded border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-[#E8ECF2] font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[#93A0B4] mb-1">Quota Cooldown (seconds)</label>
                <input
                  type="number"
                  min={10}
                  max={3600}
                  value={settings.cooldownSeconds}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, cooldownSeconds: Number(e.target.value) || 120 }))
                  }
                  className="w-full rounded border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-[#E8ECF2] font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-[#93A0B4] mb-1">Max Retries / Model</label>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={settings.maxRetriesPerModel}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, maxRetriesPerModel: Number(e.target.value) || 1 }))
                  }
                  className="w-full rounded border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-[#E8ECF2] font-mono-nums"
                />
              </div>
              <div className="flex flex-col justify-end">
                <button
                  type="button"
                  disabled={busyAction === 'settings'}
                  onClick={() => void saveSettings(settings)}
                  className="rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-50"
                >
                  Save Routing Policy
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#252D3C] text-xs">
              <div className="flex items-start gap-2.5 text-[#93A0B4]">
                <ShieldAlert className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#F1F5FA]">Paid Fallback Toggle:</strong> Locked OFF by default. When all Free-Tier models reach rate/quota limits, tasks enqueue cleanly until cooldown expires unless you explicitly opt in.
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (settings.paidFallbackEnabled) {
                    void saveSettings({ ...settings, paidFallbackEnabled: false });
                  } else {
                    setConfirmPaidOptInOpen(true);
                  }
                }}
                className={`rounded-md border px-3.5 py-1.5 font-mono-nums text-xs font-semibold shrink-0 ${
                  settings.paidFallbackEnabled
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                }`}
              >
                {settings.paidFallbackEnabled ? 'Disable Paid Fallback' : 'Paid Fallback: OFF'}
              </button>
            </div>
          </div>

          {/* Registered Gemini Models */}
          <div className="rounded-lg border border-[#252D3C] bg-[#11151D] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#252D3C] bg-[#0B0E14] font-mono-nums text-[11px] text-[#93A0B4]">
                  <tr>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3">Tier &amp; Modalities</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Telemetry</th>
                    <th className="px-4 py-3 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#252D3C]">
                  {models.map((m) => (
                    <tr key={m.modelId} className="hover:bg-[#171C26]/50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#F1F5FA]">{m.displayName}</div>
                        <div className="font-mono-nums text-[11px] text-[#6E7C91]">{m.modelId}</div>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <span
                          className={`inline-block rounded border px-2 py-0.5 font-mono-nums text-[10px] font-semibold uppercase ${
                            m.tier === 'free'
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                              : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                          }`}
                        >
                          {m.tier}-tier
                        </span>
                        <div className="font-mono-nums text-[10px] text-[#93A0B4]">
                          {m.modalities.join(', ')}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          defaultValue={m.priority}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val !== m.priority) {
                              void handlePatchModel(m.modelId, { priority: val });
                            }
                          }}
                          className="w-20 rounded border border-[#252D3C] bg-[#0B0E14] px-2 py-1 font-mono-nums text-xs text-[#E8ECF2]"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono-nums text-[11px]">
                        <div
                          className={
                            m.availabilityStatus === 'active'
                              ? 'text-emerald-400'
                              : m.availabilityStatus === 'disabled'
                                ? 'text-[#6E7C91]'
                                : 'text-amber-300'
                          }
                        >
                          {m.availabilityStatus}
                        </div>
                        {m.lastErrorCode && (
                          <div className="text-[10px] text-[#6E7C91]">{m.lastErrorCode}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono-nums tabular-nums text-[11px] text-[#93A0B4]">
                        {m.successCount} ok / {m.failureCount} fail · {m.avgLatencyMs}ms
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        {m.availabilityStatus !== 'active' && m.enabled && (
                          <button
                            type="button"
                            disabled={busyAction === `model:${m.modelId}`}
                            onClick={() => void handlePatchModel(m.modelId, { resetCooldown: true })}
                            className="inline-flex items-center gap-1 rounded border border-[#252D3C] px-2 py-1 text-[11px] text-[#52A0FF]"
                          >
                            <RotateCcw className="h-3 w-3" /> Reset
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyAction === `model:${m.modelId}`}
                          onClick={() => void handlePatchModel(m.modelId, { enabled: !m.enabled })}
                          className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                            m.enabled
                              ? 'border-[#252D3C] text-[#E8ECF2] hover:border-red-400'
                              : 'border-emerald-500/40 text-emerald-300'
                          }`}
                        >
                          {m.enabled ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'monitor' ? (
        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] overflow-hidden">
          {logs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#93A0B4]">
              No routing decisions logged yet. Upload a project file or ask RAMT AI to populate live telemetry.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#252D3C] bg-[#0B0E14] font-mono-nums text-[11px] text-[#93A0B4]">
                  <tr>
                    <th className="px-4 py-3">Task &amp; Outcome</th>
                    <th className="px-4 py-3">Selected Model</th>
                    <th className="px-4 py-3">Fallback Chain</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#252D3C]">
                  {logs.map((row) => (
                    <tr key={row.id} className="hover:bg-[#171C26]/50">
                      <td className="px-4 py-3 font-mono-nums">
                        <div className="text-[#F1F5FA] font-semibold">{row.taskType}</div>
                        <div
                          className={`text-[10px] ${
                            row.outcome === 'success'
                              ? 'text-emerald-400'
                              : row.outcome === 'queued'
                                ? 'text-amber-300'
                                : 'text-red-400'
                          }`}
                        >
                          {row.outcome} · {row.retryCount} retries
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-nums text-[#52A0FF]">{row.modelId}</td>
                      <td className="px-4 py-3 font-mono-nums text-[11px] text-[#93A0B4]">
                        {(row.fallbackChain || []).join(' -> ')}
                      </td>
                      <td className="px-4 py-3 text-[#93A0B4] max-w-sm truncate">
                        {row.selectionReason}
                      </td>
                      <td className="px-4 py-3 font-mono-nums tabular-nums text-[#93A0B4]">
                        {row.latencyMs}ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busyAction !== null || queuedJobsCount === 0}
              onClick={() => void handleProcessQueue(false)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5" />
              Process Queue via Free Models
            </button>
            <button
              type="button"
              disabled={busyAction !== null || queuedJobsCount === 0}
              onClick={() => void handleProcessQueue(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-4 py-2 text-xs font-semibold text-[#E8ECF2] hover:border-[#2E8BFF] disabled:opacity-45"
            >
              Run Deterministic Non-AI Classifier
            </button>
          </div>

          <div className="rounded-lg border border-[#252D3C] bg-[#11151D] overflow-hidden">
            {queue.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#93A0B4]">
                Processing queue is clear. Tasks only queue when all Gemini Free-Tier models are simultaneously in cooldown or quota limit.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#252D3C] bg-[#0B0E14] font-mono-nums text-[11px] text-[#93A0B4]">
                    <tr>
                      <th className="px-4 py-3">Job ID &amp; Task</th>
                      <th className="px-4 py-3">Project</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Last Error / Model</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252D3C]">
                    {queue.map((j) => (
                      <tr key={j.jobId} className="hover:bg-[#171C26]/50">
                        <td className="px-4 py-3 font-mono-nums">
                          <div className="text-[#F1F5FA]">{j.taskType}</div>
                          <div className="text-[10px] text-[#6E7C91]">{j.jobId}</div>
                        </td>
                        <td className="px-4 py-3 text-[#93A0B4]">{j.projectId || 'Auto'}</td>
                        <td className="px-4 py-3 font-mono-nums text-[11px]">
                          <span className="text-amber-300">{j.status}</span> · {j.retryCount}/{j.maxRetries}
                        </td>
                        <td className="px-4 py-3 text-[#93A0B4] max-w-xs truncate">
                          {j.assignedModelId || j.lastError || 'Waiting for free-tier slot'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {j.status === 'queued' && (
                            <button
                              type="button"
                              disabled={busyAction === `cancel:${j.jobId}`}
                              onClick={() => void handleCancelJob(j.jobId)}
                              className="inline-flex items-center gap-1 rounded border border-red-500/35 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/15"
                            >
                              <XCircle className="h-3 w-3" /> Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmPaidOptInOpen}
        title="Enable Admin-Authorized Paid Fallback?"
        description="Free-Tier Gemini models are strictly prioritized first. Enabling paid fallback authorizes the router to invoke billing-enabled Gemini models ONLY after every free-tier model is exhausted or in cooldown. Leave OFF to strictly hold tasks in queue with zero paid charges."
        confirmLabel="Enable Paid Fallback"
        destructive
        busy={busyAction === 'settings'}
        onConfirm={() => {
          setConfirmPaidOptInOpen(false);
          void saveSettings({ ...settings, paidFallbackEnabled: true });
        }}
        onCancel={() => setConfirmPaidOptInOpen(false)}
      />
    </div>
  );
};
