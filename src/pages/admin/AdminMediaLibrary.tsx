import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  FolderSync,
  HardDrive,
  Pause,
  Play,
  RotateCcw,
  Search,
  StopCircle,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { adminDeleteMediaAsset } from '../../lib/repository';
import { removeFromStorage } from '../../lib/mediaUtils';
import { computeFileSha256 } from '../../lib/projectFiles';
import {
  isStorageOrDriveSetupError,
  uploadMediaAssetSafely,
} from '../../lib/albumPhotoUpload';
import {
  findDuplicateMediaBySha256,
  runConcurrentQueue,
  type DuplicateCandidate,
  type DuplicateMatch,
} from '../../lib/mediaQueueHelpers';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type { MediaAssetKind, MediaAssetRecord, PhotoRecord, ProjectRecord } from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { useOptionalGoogleDrive } from '../../contexts/GoogleDriveContext';
import { SafeImage } from '../../components/SafeImage';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GoogleDriveBrowser } from '../../components/GoogleDriveBrowser';
import { DriveStorageQuotaWidget } from '../../components/DriveStorageQuotaWidget';

interface LibraryUploadItem {
  id: string;
  file: File;
  name: string;
  kind: MediaAssetKind;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error' | 'canceled';
  sha256?: string;
  duplicateMatch?: DuplicateMatch | null;
  error?: string;
}

interface AdminMediaLibraryProps {
  mediaAssets: MediaAssetRecord[];
  photos: PhotoRecord[];
  projects: ProjectRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminMediaLibrary: React.FC<AdminMediaLibraryProps> = ({
  mediaAssets,
  photos,
  projects,
  onRefresh,
}) => {
  const toast = useToast();
  const drive = useOptionalGoogleDrive();
  const [activeTab, setActiveTab] = useState<'local' | 'drive'>('local');
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [uploadKind, setUploadKind] = useState<MediaAssetKind>('Branding');
  const [uploading, setUploading] = useState(false);
  const [uploadPaused, setUploadPaused] = useState(false);
  const [drivePromptNeeded, setDrivePromptNeeded] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<LibraryUploadItem[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const pausedRef = useRef(false);
  const canceledRef = useRef(false);
  const driveTrippedRef = useRef(false);

  const items = useMemo(() => {
    const out: Array<{
      id: string;
      url: string;
      label: string;
      kind: string;
      standaloneAsset?: MediaAssetRecord;
    }> = [];
    for (const m of mediaAssets) {
      out.push({ id: `asset-${m.id}`, url: m.url, label: m.label, kind: m.kind, standaloneAsset: m });
    }
    for (const p of projects) {
      if (p.logoUrl) out.push({ id: `logo-${p.id}`, url: p.logoUrl, label: `${p.title} Logo`, kind: 'Logo' });
      if (p.bannerUrl) out.push({ id: `ban-${p.id}`, url: p.bannerUrl, label: `${p.title} Banner`, kind: 'Banner' });
    }
    for (const ph of photos) {
      out.push({ id: `ph-${ph.id}`, url: ph.url, label: ph.caption || ph.altText || ph.id, kind: 'Photo' });
    }
    const seen = new Set<string>();
    const q = search.trim().toLowerCase();
    return out.filter((item) => {
      if (seen.has(item.url)) return false;
      seen.add(item.url);
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (q && !`${item.label} ${item.kind}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [mediaAssets, photos, projects, kindFilter, search]);

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Asset URL copied to clipboard.');
    } catch {
      toast.error('Clipboard access denied.');
    }
  };

  const executeQueueUpload = async (items: LibraryUploadItem[]) => {
    if (items.length === 0) return;
    pausedRef.current = false;
    canceledRef.current = false;
    driveTrippedRef.current = false;
    setDrivePromptNeeded(false);
    setUploadPaused(false);
    setUploading(true);

    const targetIds = new Set(items.map((i) => i.id));
    setUploadQueue((prev) =>
      prev.map((q) =>
        targetIds.has(q.id) ? { ...q, status: 'pending', progress: 0, error: undefined } : q,
      ),
    );

    const outcome = await runConcurrentQueue(items, {
      concurrency: 3,
      isPaused: () => pausedRef.current,
      isCanceled: () => canceledRef.current,
      worker: async (item) => {
        if (driveTrippedRef.current) {
          throw new Error('Paused: Connect Google Drive (Free · 15 GB) to continue.');
        }
        setUploadQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'uploading', progress: 2, error: undefined } : q)),
        );
        try {
          const result = await uploadMediaAssetSafely({
            file: item.file,
            kind: item.kind,
            sha256: item.sha256,
            onProgress: (pct) => {
              setUploadQueue((prev) =>
                prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q)),
              );
            },
          });
          setUploadQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: 'done', progress: 100, sha256: result.sha256 || q.sha256 }
                : q,
            ),
          );
        } catch (err) {
          if (isStorageOrDriveSetupError(err)) {
            driveTrippedRef.current = true;
            canceledRef.current = true;
            setDrivePromptNeeded(true);
            setUploadQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? {
                      ...q,
                      status: 'error',
                      error: 'Connect your free Google Drive (15 GB, no Firebase billing required) to upload.',
                    }
                  : q,
              ),
            );
            throw err;
          }
          const message = formatUserFacingError(err);
          setUploadQueue((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, status: 'error', error: message } : q)),
          );
          throw err;
        }
      },
    });

    if (canceledRef.current) {
      setUploadQueue((prev) =>
        prev.map((q) =>
          targetIds.has(q.id) && q.status !== 'done' && q.status !== 'error'
            ? { ...q, status: 'canceled', progress: 0 }
            : q,
        ),
      );
    }

    if (outcome.completed > 0) {
      const parts = [
        `Uploaded ${outcome.completed} of ${outcome.total} asset${outcome.total === 1 ? '' : 's'} via Google Drive (Free)`,
        outcome.failed > 0 ? `${outcome.failed} failed` : '',
        outcome.canceled > 0 ? `${outcome.canceled} canceled` : '',
      ].filter(Boolean);
      toast.success(`${parts.join(' · ')}.`);
      await onRefresh();
    } else if (driveTrippedRef.current) {
      toast.error('Connect Google Drive (Free · 15 GB) to upload assets with no billing required.');
    } else if (outcome.canceled > 0 && outcome.failed === 0) {
      toast.info('Upload queue canceled.');
    } else {
      toast.error('No assets uploaded. Check queue status details below.');
    }

    pausedRef.current = false;
    canceledRef.current = false;
    setUploadPaused(false);
    setUploading(false);
  };

  const handleConnectDriveAndRetryQueue = async () => {
    if (!drive || uploading) return;
    const token = drive.connected && drive.accessToken
      ? drive.accessToken
      : await drive.connectDrive();
    if (!token) {
      toast.error('Google Drive connection cancelled or denied.');
      return;
    }
    const pending = uploadQueue.filter((q) => q.status === 'error' || q.status === 'canceled' || q.status === 'pending');
    if (pending.length > 0) {
      await executeQueueUpload(pending);
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    const existingCandidates: DuplicateCandidate[] = [
      ...mediaAssets
        .filter((m) => Boolean(m.sha256))
        .map((m) => ({ sha256: m.sha256, label: m.label, source: 'library' as const })),
      ...photos
        .filter((p) => Boolean(p.sha256))
        .map((p) => ({ sha256: p.sha256, label: p.caption || p.altText || p.id, source: 'gallery' as const })),
    ];
    const seenQueueCandidates: DuplicateCandidate[] = [];
    const hydratedQueue: LibraryUploadItem[] = [];

    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      let sha256: string | undefined;
      try {
        sha256 = await computeFileSha256(file);
      } catch {
        sha256 = undefined;
      }
      const duplicateMatch = findDuplicateMediaBySha256(sha256, [
        ...existingCandidates,
        ...seenQueueCandidates,
      ]);
      if (sha256) {
        seenQueueCandidates.push({ sha256, label: file.name, source: 'queue' });
      }
      hydratedQueue.push({
        id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        name: file.name,
        kind: uploadKind,
        progress: 0,
        status: 'pending',
        sha256,
        duplicateMatch,
      });
    }

    setUploadQueue(hydratedQueue);
    await executeQueueUpload(hydratedQueue);
  };

  const handleRetryQueueItem = async (item: LibraryUploadItem) => {
    if (uploading) return;
    await executeQueueUpload([item]);
  };

  const handleRetryFailedQueue = async () => {
    if (uploading) return;
    const failed = uploadQueue.filter((q) => q.status === 'error' || q.status === 'canceled');
    if (failed.length === 0) return;
    await executeQueueUpload(failed);
  };

  const handleToggleUploadPause = () => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setUploadPaused(next);
  };

  const handleCancelUploadQueue = () => {
    canceledRef.current = true;
    pausedRef.current = false;
    setUploadPaused(false);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await adminDeleteMediaAsset(deleteTarget.id, deleteTarget.label);
      await Promise.allSettled([
        removeFromStorage(deleteTarget.storagePath),
        removeFromStorage(deleteTarget.thumbnailStoragePath),
      ]);
      toast.success(`Deleted "${deleteTarget.label}".`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Media Library
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            {activeTab === 'local'
              ? (
                <>
                  Unified asset inventory across standalone branding uploads, project logos, banners, and gallery photos (<span className="font-mono-nums">{items.length}</span> shown).
                </>
              )
              : 'Browse, upload, organize, rename, preview, and trash assets inside your dedicated RAMTi Innovation Hub Google Drive folder.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-md border border-[#252D3C] bg-[#0B0E14] p-0.5 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('local')}
              data-testid="media-tab-local"
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'local' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              Local Library
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('drive')}
              data-testid="media-tab-drive"
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'drive' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
              }`}
            >
              <FolderSync className="h-3.5 w-3.5" />
              Google Drive
            </button>
          </div>

          {activeTab === 'local' && (
            <>
              {drive && !drive.connected && (
                <button
                  type="button"
                  onClick={() => void drive.connectDrive()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/45 bg-emerald-500/12 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                >
                  <FolderSync className="h-3.5 w-3.5" />
                  Connect Drive (Free)
                </button>
              )}
              <select
                value={uploadKind}
                onChange={(e) => setUploadKind(e.target.value as MediaAssetKind)}
                aria-label="Asset kind for upload"
                className="rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-2 text-xs text-[#E8ECF2]"
              >
                <option value="Branding">Branding</option>
                <option value="Logo">Logo</option>
                <option value="Banner">Banner</option>
                <option value="Photo">Photo</option>
              </select>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0">
                <UploadCloud className="h-4 w-4" />
                {uploading ? 'Uploading…' : 'Upload Assets'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => void handleUploadFiles(e.target.files)}
                />
              </label>
            </>
          )}
        </div>
      </div>

      {activeTab === 'drive' ? (
        <div className="space-y-4">
          <DriveStorageQuotaWidget />
          <GoogleDriveBrowser defaultFolder="mediaLibrary" />
        </div>
      ) : (
        <>

      {/* Upload Queue */}
      {uploadQueue.length > 0 && (
        <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#E8ECF2]">
            <span>
              Upload Queue ({uploadQueue.filter((q) => q.status === 'done').length} / {uploadQueue.length}) · 3 concurrent
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {uploading && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleUploadPause}
                    className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/12 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-500/20"
                  >
                    {uploadPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    {uploadPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelUploadQueue}
                    className="inline-flex items-center gap-1 rounded border border-red-500/45 bg-red-500/12 px-2 py-1 text-[11px] text-red-200 hover:bg-red-500/20"
                  >
                    <StopCircle className="h-3 w-3" />
                    Cancel
                  </button>
                </>
              )}
              {!uploading && uploadQueue.some((q) => q.status === 'error' || q.status === 'canceled') && (
                <button
                  type="button"
                  onClick={() => void handleRetryFailedQueue()}
                  className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/12 px-2 py-1 text-[11px] text-amber-200 hover:bg-amber-500/20"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry Failed
                </button>
              )}
              {!uploading && (
                <button
                  type="button"
                  onClick={() => {
                    setUploadQueue([]);
                    setDrivePromptNeeded(false);
                  }}
                  className="text-[#93A0B4] hover:text-white"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
          {drivePromptNeeded && !uploading && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs space-y-2.5">
              <div className="flex items-start gap-2 text-emerald-200">
                <FolderSync className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
                <div className="space-y-1">
                  <p className="font-semibold">Use Free Google Drive Storage (15 GB · No Billing Required)</p>
                  <p className="text-emerald-100/80 leading-relaxed">
                    Uploads are routed to your Google Drive for free instead of paid Firebase Storage. Connect your Drive account below to upload the queued assets.
                  </p>
                </div>
              </div>
              {drive && (
                <div className="pl-6">
                  <button
                    type="button"
                    onClick={() => void handleConnectDriveAndRetryQueue()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-medium text-white cursor-pointer"
                  >
                    <FolderSync className="h-3.5 w-3.5" />
                    {drive.connected ? 'Upload All via Google Drive (Free)' : 'Connect Google Drive & Upload All'}
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {uploadQueue.map((item) => (
              <div key={item.id} className="text-xs space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-[#C2CBD8]">{item.name}</span>
                    {item.duplicateMatch && (
                      <span
                        className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/12 px-1.5 py-0.5 text-[10px] text-amber-300 shrink-0"
                        title={`Matches ${item.duplicateMatch.source}: ${item.duplicateMatch.label}`}
                      >
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Dup ({item.duplicateMatch.source})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(item.status === 'error' || item.status === 'canceled') && !uploading && (
                      <button
                        type="button"
                        onClick={() => void handleRetryQueueItem(item)}
                        className="inline-flex items-center gap-1 text-[10px] text-[#7BC0FF] hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" /> Retry
                      </button>
                    )}
                    <span
                      className={`font-mono-nums ${
                        item.status === 'done'
                          ? 'text-emerald-400'
                          : item.status === 'error'
                            ? 'text-red-400'
                            : item.status === 'canceled'
                              ? 'text-amber-300'
                              : 'text-[#52A0FF]'
                      }`}
                    >
                      {item.status === 'done'
                        ? 'Done'
                        : item.status === 'error'
                          ? 'Failed'
                          : item.status === 'canceled'
                            ? 'Canceled'
                            : item.status === 'uploading'
                              ? `${item.progress}%`
                              : 'Queued'}
                    </span>
                  </div>
                </div>
                <div className="h-1 w-full rounded bg-[#171C26] overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      item.status === 'error'
                        ? 'bg-red-500'
                        : item.status === 'canceled'
                          ? 'bg-amber-400'
                          : item.status === 'done'
                            ? 'bg-emerald-400'
                            : 'bg-[#2E8BFF]'
                    }`}
                    style={{ width: `${item.status === 'error' ? 100 : item.progress}%` }}
                  />
                </div>
                {item.error && <div className="text-[11px] text-red-400">{item.error}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E7C91]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search media labels..."
            className="w-full rounded-md border border-[#252D3C] bg-[#11151D] pl-9 pr-3 py-2 text-sm text-[#E8ECF2] placeholder:text-[#6E7C91] focus:border-[#2E8BFF] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {['all', 'Branding', 'Logo', 'Banner', 'Photo'].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                kindFilter === k
                  ? 'bg-[#2E8BFF] text-white'
                  : 'border border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-white'
              }`}
            >
              {k === 'all' ? 'All' : k}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-12 text-center text-sm text-[#93A0B4]">
          No media assets match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {items.map((item) => (
            <div key={item.id} className="overflow-hidden rounded-lg border border-[#252D3C] bg-[#11151D] flex flex-col">
              <div className="aspect-[4/3] overflow-hidden border-b border-[#252D3C] bg-[#07090D]">
                <SafeImage src={item.url} alt={item.label} className="h-full w-full object-cover" />
              </div>
              <div className="p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#E8ECF2] truncate">{item.label}</div>
                  <div className="text-[11px] text-[#6E7C91]">{item.kind}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void copyUrl(item.url)}
                    className="p-1.5 rounded text-[#93A0B4] hover:text-white hover:bg-[#252D3C]"
                    title="Copy URL"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {item.standaloneAsset && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item.standaloneAsset!)}
                      className="p-1.5 rounded text-[#93A0B4] hover:text-red-400 hover:bg-[#252D3C]"
                      title="Delete uploaded asset"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Media Asset"
        description={`Delete "${deleteTarget?.label || ''}" from the standalone Media Library?`}
        confirmLabel="Delete Asset"
        destructive
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
