import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FolderPlus,
  FolderSync,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { adminSaveAlbum } from '../lib/repository';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from '../lib/mediaUtils';
import { computeFileSha256 } from '../lib/projectFiles';
import {
  isStorageOrDriveSetupError,
  uploadAlbumPhotoSafely,
} from '../lib/albumPhotoUpload';
import {
  findDuplicateMediaBySha256,
  normalizeAiConfidence,
  runConcurrentQueue,
  type AiConfidenceLevel,
  type DuplicateCandidate,
  type DuplicateMatch,
} from '../lib/mediaQueueHelpers';
import { formatUserFacingError } from '../lib/firestoreErrors';
import type { AlbumRecord, PhotoRecord, ProjectRecord } from '../lib/types';
import { useToast } from '../contexts/ToastContext';
import { useOptionalGoogleDrive } from '../contexts/GoogleDriveContext';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';

interface AiBulkUploadOrganizerProps {
  open: boolean;
  onClose: () => void;
  projects: ProjectRecord[];
  albums: AlbumRecord[];
  photos: PhotoRecord[];
  onRefresh: () => Promise<void>;
  initialFiles?: File[];
  onInitialFilesConsumed?: () => void;
}

interface StagedUploadRow {
  id: string;
  file: File;
  previewUrl: string;
  include: boolean;
  projectId: string;
  albumId: string; // '' means create new album
  newAlbumTitle: string;
  caption: string;
  rationale: string;
  confidenceLevel?: AiConfidenceLevel;
  confidenceScore?: number;
  sha256?: string;
  duplicateMatch?: DuplicateMatch | null;
  manualOverrides?: {
    project?: boolean;
    album?: boolean;
    caption?: boolean;
  };
  progress: number;
  analyzed: boolean;
  status: 'idle' | 'analyzing' | 'ready' | 'uploading' | 'saved' | 'error' | 'canceled';
  error?: string;
}

const AI_CHUNK_SIZE = 8;
const NEW_ALBUM_VALUE = '__create_new__';

async function fileToAiThumbnailBase64(file: File): Promise<{ mimeType: 'image/jpeg'; base64Data: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to read image "${file.name}".`));
      el.src = objectUrl;
    });
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable for thumbnail preview.');
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    const base64Data = dataUrl.split(',')[1] || '';
    if (!base64Data) throw new Error(`Failed to prepare preview for "${file.name}".`);
    return { mimeType: 'image/jpeg', base64Data };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const AiBulkUploadOrganizer: React.FC<AiBulkUploadOrganizerProps> = ({
  open,
  onClose,
  projects,
  albums,
  photos,
  onRefresh,
  initialFiles,
  onInitialFilesConsumed,
}) => {
  const toast = useToast();
  const drive = useOptionalGoogleDrive();
  const [rows, setRows] = useState<StagedUploadRow[]>([]);
  const [language, setLanguage] = useState<'en' | 'taglish'>('en');
  const [dragging, setDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState('');
  const [analyzeError, setAnalyzeError] = useState('');
  const [routingSummary, setRoutingSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const [drivePromptNeeded, setDrivePromptNeeded] = useState(false);
  const [saveSummary, setSaveSummary] = useState('');
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const rowsRef = useRef<StagedUploadRow[]>(rows);
  rowsRef.current = rows;
  const pausedRef = useRef(false);
  const canceledRef = useRef(false);
  const driveTrippedRef = useRef(false);

  // Revoke any object URLs on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      for (const r of rowsRef.current) {
        URL.revokeObjectURL(r.previewUrl);
      }
    };
  }, []);

  const defaultProjectId = projects[0]?.id || '';

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      if (p.categoryId && !map.has(p.categoryId)) {
        map.set(p.categoryId, p.categoryName || p.title);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [projects]);

  const includedRows = useMemo(
    () => rows.filter((r) => r.include && r.status !== 'saved'),
    [rows],
  );

  const failedRows = useMemo(
    () => rows.filter((r) => r.status === 'error' || r.status === 'canceled'),
    [rows],
  );

  const duplicateCount = useMemo(
    () => rows.filter((r) => Boolean(r.duplicateMatch) && r.status !== 'saved').length,
    [rows],
  );

  const handleAddFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    if (projects.length === 0) {
      toast.error('Create at least one project before organizing uploads.');
      return;
    }

    const accepted: StagedUploadRow[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        rejected.push(`${file.name} (unsupported type)`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        rejected.push(`${file.name} (exceeds 12 MB)`);
        continue;
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const fallbackCaption = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      accepted.push({
        id,
        file,
        previewUrl: URL.createObjectURL(file),
        include: true,
        projectId: defaultProjectId,
        albumId: albums.find((a) => a.projectId === defaultProjectId)?.id || '',
        newAlbumTitle: '',
        caption: fallbackCaption,
        rationale: '',
        progress: 0,
        analyzed: false,
        status: 'idle',
      });
    }

    if (rejected.length > 0) {
      toast.error(`Skipped ${rejected.length} file(s): ${rejected.slice(0, 2).join(', ')}`);
    }
    if (accepted.length > 0) {
      setRows((prev) => [...prev, ...accepted]);
      setAnalyzeError('');
      setSaveSummary('');

      // Compute SHA-256 digests asynchronously and flag duplicates (warn only, never auto-skip)
      void (async () => {
        const computedEntries = await Promise.all(
          accepted.map(async (item) => {
            try {
              const sha256 = await computeFileSha256(item.file);
              return { id: item.id, sha256 };
            } catch {
              return { id: item.id, sha256: undefined };
            }
          }),
        );
        const hashById = new Map(computedEntries.map((e) => [e.id, e.sha256]));
        setRows((prev) => {
          const galleryCandidates: DuplicateCandidate[] = photos
            .filter((p) => Boolean(p.sha256))
            .map((p) => ({
              sha256: p.sha256,
              label: p.caption || p.altText || p.id,
              source: 'gallery' as const,
            }));

          const nextRows = prev.map((r) => {
            const newHash = hashById.get(r.id);
            return newHash ? { ...r, sha256: newHash } : r;
          });

          return nextRows.map((r, idx) => {
            if (!hashById.has(r.id) || !r.sha256) return r;
            const earlierQueueCandidates: DuplicateCandidate[] = nextRows
              .slice(0, idx)
              .filter((other) => Boolean(other.sha256))
              .map((other) => ({
                sha256: other.sha256,
                label: other.file.name,
                source: 'queue' as const,
              }));
            const match = findDuplicateMediaBySha256(r.sha256, [
              ...galleryCandidates,
              ...earlierQueueCandidates,
            ]);
            return { ...r, duplicateMatch: match };
          });
        });
      })();
    }
  };

  useEffect(() => {
    if (open && initialFiles && initialFiles.length > 0) {
      handleAddFiles(initialFiles);
      onInitialFilesConsumed?.();
    }
  }, [open, initialFiles]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRemoveRow = (id: string) => {
    setRows((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((r) => r.id !== id);
    });
  };

  const handleClearAll = () => {
    for (const r of rows) URL.revokeObjectURL(r.previewUrl);
    setRows([]);
    setAnalyzeError('');
    setRoutingSummary('');
    setSaveSummary('');
  };

  const updateRow = (id: string, patch: Partial<StagedUploadRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleAnalyzeWithAi = async () => {
    const targets = rows.filter((r) => r.status !== 'saved');
    if (targets.length === 0) {
      toast.error('Drop one or more photos first.');
      return;
    }
    if (projects.length === 0) {
      toast.error('No projects available to classify into.');
      return;
    }

    setAnalyzing(true);
    setAnalyzeError('');
    setRoutingSummary('');
    setSaveSummary('');

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Active Super Admin session required.');

      const projectCatalog = projects.slice(0, 80).map((p) => ({
        id: p.id,
        title: p.title,
        categoryName: p.categoryName || '',
        shortDescription: (p.shortDescription || '').slice(0, 300),
      }));
      const albumCatalog = albums.slice(0, 120).map((a) => ({
        id: a.id,
        title: a.title,
        projectId: a.projectId,
        description: (a.description || '').slice(0, 220),
      }));

      const totalBatches = Math.ceil(targets.length / AI_CHUNK_SIZE);
      let processed = 0;
      const usedProviders = new Set<string>();
      const usedModels = new Set<string>();
      let usedFallback = false;

      for (let b = 0; b < totalBatches; b += 1) {
        const chunk = targets.slice(b * AI_CHUNK_SIZE, (b + 1) * AI_CHUNK_SIZE);
        setAnalyzeProgress(`Analyzing batch ${b + 1} of ${totalBatches} (${chunk.length} photo${chunk.length === 1 ? '' : 's'})…`);
        setRows((prev) =>
          prev.map((r) =>
            chunk.some((c) => c.id === r.id) ? { ...r, status: 'analyzing', error: undefined } : r,
          ),
        );

        const items = await Promise.all(
          chunk.map(async (row) => {
            const thumb = await fileToAiThumbnailBase64(row.file);
            return {
              id: row.id,
              fileName: row.file.name,
              mimeType: thumb.mimeType,
              base64Data: thumb.base64Data,
            };
          }),
        );

        const resp = await fetch('/api/ai/organize-uploads', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            language,
            categories,
            projects: projectCatalog,
            albums: albumCatalog,
            items,
          }),
        });

        const payload = (await resp.json()) as {
          error?: string;
          routedProvider?: string;
          routedModelId?: string;
          fallbackUsed?: boolean;
          suggestions?: Array<{
            itemId: string;
            projectId: string;
            albumId: string;
            suggestedNewAlbumTitle: string;
            caption: string;
            rationale: string;
            confidenceScore?: number;
            confidence?: string;
          }>;
        };

        if (!resp.ok || !Array.isArray(payload.suggestions)) {
          const msg = payload.error || 'AI analysis failed for this batch.';
          setRows((prev) =>
            prev.map((r) =>
              chunk.some((c) => c.id === r.id) ? { ...r, status: 'error', error: msg } : r,
            ),
          );
          throw new Error(msg);
        }

        if (payload.routedProvider) usedProviders.add(payload.routedProvider);
        if (payload.routedModelId) usedModels.add(payload.routedModelId);
        if (payload.fallbackUsed) usedFallback = true;

        const suggestionMap = new Map(payload.suggestions.map((s) => [s.itemId, s]));
        setRows((prev) =>
          prev.map((r) => {
            const sug = suggestionMap.get(r.id);
            if (!sug) return r;
            const overrides = r.manualOverrides || {};
            const normConf = normalizeAiConfidence(sug.confidenceScore, sug.confidence);
            const nextProjectId = overrides.project ? r.projectId : sug.projectId || r.projectId;
            const keepAlbum = overrides.album || (overrides.project && sug.projectId !== r.projectId);
            return {
              ...r,
              projectId: nextProjectId,
              albumId: keepAlbum ? r.albumId : sug.albumId || '',
              newAlbumTitle: keepAlbum
                ? r.newAlbumTitle
                : sug.albumId
                  ? ''
                  : sug.suggestedNewAlbumTitle || 'New Project Album',
              caption: overrides.caption ? r.caption : sug.caption || r.caption,
              rationale: sug.rationale || '',
              confidenceLevel: normConf.level,
              confidenceScore: normConf.score,
              analyzed: true,
              status: 'ready',
              error: undefined,
            };
          }),
        );
        processed += chunk.length;
      }

      const providerLabel =
        usedProviders.has('openrouter') && usedProviders.has('gemini')
          ? 'Gemini + OpenRouter fallback'
          : usedProviders.has('openrouter')
            ? 'OpenRouter fallback'
            : usedProviders.has('gemini')
              ? 'Gemini'
              : 'AI router';
      const modelNote = usedModels.size > 0 ? Array.from(usedModels).slice(0, 2).join(', ') : '';
      setRoutingSummary(
        `Analyzed via ${providerLabel}${modelNote ? ` · ${modelNote}` : ''}${usedFallback && !usedProviders.has('openrouter') ? ' · fallback model used' : ''}`,
      );

      toast.success(
        `Analyzed ${processed} photo${processed === 1 ? '' : 's'} via ${providerLabel} in ${language === 'taglish' ? 'Taglish' : 'English'}. Review below before uploading.`,
      );
    } catch (err) {
      const msg = formatUserFacingError(err);
      setAnalyzeError(msg);
      toast.error(msg);
    } finally {
      setAnalyzing(false);
      setAnalyzeProgress('');
    }
  };

  const executeUploadRows = async (targetRows: StagedUploadRow[]) => {
    if (targetRows.length === 0) {
      toast.error('Select at least one photo to approve and upload.');
      return;
    }

    for (const row of targetRows) {
      if (!row.projectId) {
        toast.error(`Select a project for "${row.file.name}".`);
        return;
      }
      if (!row.albumId && !row.newAlbumTitle.trim()) {
        toast.error(`Enter a new album title (or select an existing album) for "${row.file.name}".`);
        return;
      }
    }

    pausedRef.current = false;
    canceledRef.current = false;
    setPaused(false);
    driveTrippedRef.current = false;
    setDrivePromptNeeded(false);
    setSaving(true);
    setSaveSummary('');

    const albumById = new Map<string, AlbumRecord>(albums.map((a) => [a.id, a]));
    const newAlbumPromiseMap = new Map<string, Promise<AlbumRecord>>();
    let createdAlbumsCount = 0;

    // Reset targeted rows back to ready/queued state before starting workers
    const targetIds = new Set(targetRows.map((r) => r.id));
    setRows((prev) =>
      prev.map((r) =>
        targetIds.has(r.id) ? { ...r, status: 'ready', progress: 0, error: undefined } : r,
      ),
    );

    const resolveAlbumForRow = async (row: StagedUploadRow): Promise<AlbumRecord> => {
      if (row.albumId) {
        const existing = albumById.get(row.albumId);
        if (existing) return existing;
      }
      const cleanTitle = row.newAlbumTitle.trim();
      const key = `${row.projectId}::${cleanTitle.toLowerCase()}`;
      const existingPromise = newAlbumPromiseMap.get(key);
      if (existingPromise) return existingPromise;

      const proj = projects.find((p) => p.id === row.projectId);
      const createPromise = (async (): Promise<AlbumRecord> => {
        const newId = await adminSaveAlbum({
          title: cleanTitle,
          description: `Organized via AI Bulk Upload (${language === 'taglish' ? 'Taglish' : 'English'}).`,
          projectId: row.projectId,
          projectTitle: proj?.title || 'Portfolio',
          coverUrl: '',
          visibility: 'public',
          publicationStatus: 'draft',
          featured: false,
          photoCount: 0,
        });
        createdAlbumsCount += 1;
        const uid = auth.currentUser?.uid || '';
        const createdRecord: AlbumRecord = {
          id: newId,
          title: cleanTitle,
          description: '',
          projectId: row.projectId,
          projectTitle: proj?.title || 'Portfolio',
          coverUrl: '',
          visibility: 'public',
          publicationStatus: 'draft',
          featured: false,
          photoCount: 0,
          createdBy: uid,
          updatedBy: uid,
        };
        albumById.set(newId, createdRecord);
        return createdRecord;
      })();

      newAlbumPromiseMap.set(key, createPromise);
      try {
        return await createPromise;
      } catch (err) {
        newAlbumPromiseMap.delete(key);
        throw err;
      }
    };

    const outcome = await runConcurrentQueue(targetRows, {
      concurrency: 3,
      isPaused: () => pausedRef.current,
      isCanceled: () => canceledRef.current,
      worker: async (row) => {
        if (driveTrippedRef.current) {
          throw new Error('Paused: Connect Google Drive (Free · 15 GB) to continue uploading.');
        }
        updateRow(row.id, { status: 'uploading', progress: 2, error: undefined });
        try {
          const targetAlbum = await resolveAlbumForRow(row);
          const result = await uploadAlbumPhotoSafely({
            file: row.file,
            projectId: row.projectId,
            albumId: targetAlbum.id,
            visibility: targetAlbum.visibility,
            publicationStatus: targetAlbum.publicationStatus,
            caption: row.caption.trim(),
            altText: row.caption.trim() || row.file.name,
            sha256: row.sha256,
            onProgress: (pct) => updateRow(row.id, { progress: pct }),
          });
          updateRow(row.id, {
            status: 'saved',
            progress: 100,
            albumId: targetAlbum.id,
            sha256: result.sha256 || row.sha256,
            error: undefined,
          });
        } catch (err) {
          if (isStorageOrDriveSetupError(err)) {
            driveTrippedRef.current = true;
            canceledRef.current = true;
            setDrivePromptNeeded(true);
            updateRow(row.id, {
              status: 'error',
              error: 'Connect your free Google Drive (15 GB, no Firebase billing required) to upload.',
            });
            throw err;
          }
          updateRow(row.id, {
            status: 'error',
            error: formatUserFacingError(err),
          });
          throw err;
        }
      },
    });

    if (canceledRef.current) {
      setRows((prev) =>
        prev.map((r) =>
          targetIds.has(r.id) && r.status !== 'saved' && r.status !== 'error'
            ? { ...r, status: 'canceled', progress: 0 }
            : r,
        ),
      );
    }

    if (outcome.completed > 0) {
      await onRefresh();
      const parts = [
        `Saved ${outcome.completed} photo${outcome.completed === 1 ? '' : 's'} via Google Drive (Free)`,
        createdAlbumsCount > 0
          ? `created ${createdAlbumsCount} new album${createdAlbumsCount === 1 ? '' : 's'}`
          : '',
        outcome.failed > 0 ? `${outcome.failed} failed` : '',
        outcome.canceled > 0 ? `${outcome.canceled} canceled` : '',
      ].filter(Boolean);
      const summary = `${parts.join(' · ')}.`;
      setSaveSummary(summary);
      toast.success(summary);
    } else if (driveTrippedRef.current) {
      toast.error('Connect Google Drive (Free · 15 GB) to save your organized photos with no billing required.');
    } else if (outcome.canceled > 0 && outcome.failed === 0) {
      setSaveSummary(`Upload canceled (${outcome.canceled} remaining).`);
      toast.info('Upload queue canceled.');
    } else {
      toast.error('No photographs could be saved. Check the row error details and retry.');
    }

    pausedRef.current = false;
    canceledRef.current = false;
    setPaused(false);
    setSaving(false);
  };

  const handleConnectDriveAndRetry = async () => {
    if (!drive || saving || analyzing) return;
    const token = drive.connected && drive.accessToken
      ? drive.accessToken
      : await drive.connectDrive();
    if (!token) {
      toast.error('Google Drive connection cancelled or denied.');
      return;
    }
    const pending = rows.filter((r) => r.include && r.status !== 'saved');
    if (pending.length > 0) {
      await executeUploadRows(pending);
    }
  };

  const handleApproveAndUpload = async () => {
    const toSave = rows.filter((r) => r.include && r.status !== 'saved');
    await executeUploadRows(toSave);
  };

  const handleRetryRow = async (row: StagedUploadRow) => {
    if (saving || analyzing) return;
    await executeUploadRows([row]);
  };

  const handleRetryFailed = async () => {
    if (saving || analyzing || failedRows.length === 0) return;
    await executeUploadRows(failedRows);
  };

  const handleTogglePause = () => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
  };

  const handleCancelQueue = () => {
    canceledRef.current = true;
    pausedRef.current = false;
    setPaused(false);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/82 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="AI Bulk Upload Organizer"
      data-testid="ai-bulk-organizer-modal"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col rounded-xl border border-[#252D3C] bg-[#0F141D] text-[#E8ECF2] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252D3C] bg-[#0B0F17] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#52A0FF] shrink-0" />
              <h2 className="font-display text-lg font-bold text-[#F1F5FA] truncate">
                AI Bulk Upload Organizer & Caption Assistant
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#93A0B4]">
              Drop unsorted photos, let AI suggest matching projects, albums, and captions, then review and edit every row before uploading.
            </p>
          </div>
          <button
            type="button"
            disabled={analyzing || saving}
            onClick={onClose}
            className="rounded-md p-1.5 text-[#93A0B4] hover:bg-[#1E2532] hover:text-white disabled:opacity-40"
            aria-label="Close AI bulk upload organizer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2738] bg-[#11151D] px-5 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-md border border-[#252D3C] bg-[#0B0E14] p-0.5 text-xs">
              <button
                type="button"
                disabled={analyzing || saving}
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  language === 'en' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
                }`}
              >
                Professional English
              </button>
              <button
                type="button"
                disabled={analyzing || saving}
                onClick={() => setLanguage('taglish')}
                aria-pressed={language === 'taglish'}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  language === 'taglish' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
                }`}
              >
                Taglish
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60">
              <UploadCloud className="h-3.5 w-3.5 text-[#52A0FF]" />
              Add Photos
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={analyzing || saving}
                onChange={(e) => {
                  if (e.target.files) handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>

            <button
              type="button"
              disabled={analyzing || saving}
              onClick={() => setDrivePickerOpen(true)}
              data-testid="organizer-import-drive-btn"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2E8BFF]/40 bg-[#2E8BFF]/10 px-3 py-1.5 text-xs font-medium text-[#7BC0FF] hover:bg-[#2E8BFF]/20 disabled:opacity-40"
            >
              <FolderSync className="h-3.5 w-3.5" />
              Import from Drive
            </button>

            {rows.length > 0 && (
              <button
                type="button"
                disabled={analyzing || saving}
                onClick={handleClearAll}
                className="text-xs text-[#93A0B4] hover:text-red-400 disabled:opacity-40"
              >
                Clear Queue ({rows.length})
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={analyzing || saving || rows.filter((r) => r.status !== 'saved').length === 0}
            onClick={() => void handleAnalyzeWithAi()}
            className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {analyzing ? analyzeProgress || 'Analyzing…' : 'Analyze Uploads with AI'}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {analyzeError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/45 bg-red-500/12 px-4 py-3 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
              <span>{analyzeError}</span>
            </div>
          )}

          {routingSummary && !analyzeError && (
            <div
              data-testid="organizer-routing-summary"
              className="flex items-center gap-2 rounded-lg border border-[#252D3C] bg-[#11151D] px-4 py-2.5 text-xs text-[#93A0B4]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#52A0FF]" />
              <span>{routingSummary}</span>
            </div>
          )}

          {duplicateCount > 0 && (
            <div
              data-testid="organizer-duplicate-warning"
              className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                {duplicateCount} potential duplicate{duplicateCount === 1 ? '' : 's'} detected by SHA-256 fingerprint. Nothing is skipped automatically—uncheck any row you do not want to re-upload.
              </span>
            </div>
          )}

          {drivePromptNeeded && !saving && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs space-y-2.5">
              <div className="flex items-start gap-2 text-emerald-200">
                <FolderSync className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
                <div className="space-y-1">
                  <p className="font-semibold">Use Free Google Drive Storage (15 GB · No Billing Required)</p>
                  <p className="text-emerald-100/80 leading-relaxed">
                    Your AI-organized captions and album assignments are still safe. Connect your Google Drive below to save every selected photo for free without enabling paid Firebase Storage.
                  </p>
                </div>
              </div>
              {drive && (
                <div className="pl-6">
                  <button
                    type="button"
                    onClick={() => void handleConnectDriveAndRetry()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-medium text-white cursor-pointer"
                  >
                    <FolderSync className="h-3.5 w-3.5" />
                    {drive.connected ? 'Upload All via Google Drive (Free)' : 'Connect Google Drive & Upload All'}
                  </button>
                </div>
              )}
            </div>
          )}

          {saveSummary && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
              <span>{saveSummary}</span>
            </div>
          )}

          {rows.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (e.dataTransfer.files?.length) handleAddFiles(e.dataTransfer.files);
              }}
              className={`rounded-xl border-2 border-dashed p-12 text-center transition-colors ${
                dragging ? 'border-[#2E8BFF] bg-[#2E8BFF]/10' : 'border-[#2E384B] bg-[#0B0E14]'
              }`}
            >
              <UploadCloud className="mx-auto h-10 w-10 text-[#52A0FF] mb-3" />
              <p className="text-sm font-semibold text-[#F1F5FA]">
                Drop a random batch of photos here
              </p>
              <p className="mt-1.5 text-xs text-[#93A0B4] max-w-md mx-auto">
                Supports JPG, JPEG, PNG, and WEBP (up to 12 MB each). Preview thumbnails are resized locally and analyzed in batches of {AI_CHUNK_SIZE}. Nothing is uploaded until you click Approve &amp; Upload.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]">
                  <UploadCloud className="h-4 w-4" />
                  Select Images from Device
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) handleAddFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setDrivePickerOpen(true)}
                  className="inline-flex items-center gap-2 rounded-md border border-[#2E8BFF]/50 bg-[#2E8BFF]/12 px-4 py-2 text-xs font-semibold text-[#7BC0FF] hover:bg-[#2E8BFF]/20"
                >
                  <FolderSync className="h-4 w-4" />
                  Import from Google Drive
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#0B0E14]">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-[#252D3C] bg-[#11151D] text-[11px] font-semibold text-[#93A0B4]">
                  <tr>
                    <th className="w-10 px-3 py-2.5">Use</th>
                    <th className="w-44 px-3 py-2.5">Photo</th>
                    <th className="w-48 px-3 py-2.5">Project / Category</th>
                    <th className="w-56 px-3 py-2.5">Target Album</th>
                    <th className="px-3 py-2.5">Caption &amp; AI Note</th>
                    <th className="w-24 px-3 py-2.5">Status</th>
                    <th className="w-10 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2738]">
                  {rows.map((row) => {
                    const projectAlbums = albums.filter((a) => a.projectId === row.projectId);
                    const disabledRow = analyzing || saving || row.status === 'saved';
                    return (
                      <tr key={row.id} className={row.include ? 'bg-transparent' : 'opacity-50'}>
                        <td className="px-3 py-3 align-top">
                          <input
                            type="checkbox"
                            checked={row.include}
                            disabled={disabledRow}
                            onChange={(e) => updateRow(row.id, { include: e.target.checked })}
                            className="mt-1 accent-[#2E8BFF]"
                            aria-label={`Include ${row.file.name}`}
                          />
                        </td>
                        <td className="px-3 py-3 align-top">
                          <div className="flex items-start gap-2.5">
                            <img
                              src={row.previewUrl}
                              alt={row.file.name}
                              className="h-14 w-16 rounded border border-[#252D3C] object-cover bg-[#07090D] shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-medium text-[#E8ECF2] max-w-[110px]" title={row.file.name}>
                                {row.file.name}
                              </div>
                              <div className="font-mono-nums text-[10px] text-[#7F90A8] mt-0.5">
                                {(row.file.size / 1024).toFixed(0)} KB
                              </div>
                              {row.duplicateMatch && (
                                <div
                                  className="mt-1 inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/12 px-1.5 py-0.5 text-[10px] text-amber-300"
                                  title={`Matches ${row.duplicateMatch.source}: ${row.duplicateMatch.label}`}
                                >
                                  <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                  Dup ({row.duplicateMatch.source})
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          <select
                            value={row.projectId}
                            disabled={disabledRow}
                            onChange={(e) => {
                              const nextProj = e.target.value;
                              const firstAlbum = albums.find((a) => a.projectId === nextProj);
                              updateRow(row.id, {
                                projectId: nextProj,
                                albumId: firstAlbum?.id || '',
                                newAlbumTitle: firstAlbum ? '' : row.newAlbumTitle,
                                manualOverrides: { ...row.manualOverrides, project: true },
                              });
                            }}
                            className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-xs text-[#E8ECF2]"
                          >
                            {projects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                          {row.manualOverrides?.project && (
                            <div className="mt-1 text-[10px] text-[#7F90A8]">Manual pick kept on re-analyze</div>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top space-y-1.5">
                          <select
                            value={row.albumId || NEW_ALBUM_VALUE}
                            disabled={disabledRow}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === NEW_ALBUM_VALUE) {
                                updateRow(row.id, {
                                  albumId: '',
                                  newAlbumTitle: row.newAlbumTitle || 'New Project Album',
                                  manualOverrides: { ...row.manualOverrides, album: true },
                                });
                              } else {
                                updateRow(row.id, {
                                  albumId: val,
                                  newAlbumTitle: '',
                                  manualOverrides: { ...row.manualOverrides, album: true },
                                });
                              }
                            }}
                            className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1.5 text-xs text-[#E8ECF2]"
                          >
                            {projectAlbums.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.title}
                              </option>
                            ))}
                            <option value={NEW_ALBUM_VALUE}>+ Create new album</option>
                          </select>
                          {!row.albumId && (
                            <div className="flex items-center gap-1.5">
                              <FolderPlus className="h-3.5 w-3.5 text-[#52A0FF] shrink-0" />
                              <input
                                value={row.newAlbumTitle}
                                disabled={disabledRow}
                                onChange={(e) =>
                                  updateRow(row.id, {
                                    newAlbumTitle: e.target.value,
                                    manualOverrides: { ...row.manualOverrides, album: true },
                                  })
                                }
                                placeholder="New album title…"
                                className="w-full rounded border border-[#2E8BFF]/45 bg-[#0F1726] px-2 py-1 text-[11px] text-[#E8ECF2]"
                              />
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top space-y-1">
                          <textarea
                            rows={2}
                            value={row.caption}
                            disabled={disabledRow}
                            onChange={(e) =>
                              updateRow(row.id, {
                                caption: e.target.value,
                                manualOverrides: { ...row.manualOverrides, caption: true },
                              })
                            }
                            placeholder="Photo caption…"
                            className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2 py-1 text-xs text-[#E8ECF2] leading-snug"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            {row.confidenceLevel && (
                              <span
                                data-testid="organizer-confidence-badge"
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                  row.confidenceLevel === 'high'
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                    : row.confidenceLevel === 'low'
                                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                                      : 'border-[#2E8BFF]/40 bg-[#2E8BFF]/10 text-[#7BC0FF]'
                                }`}
                              >
                                {row.confidenceLevel === 'high'
                                  ? 'High'
                                  : row.confidenceLevel === 'low'
                                    ? 'Low'
                                    : 'Medium'}
                                {typeof row.confidenceScore === 'number' ? ` · ${row.confidenceScore}%` : ''}
                              </span>
                            )}
                            {row.manualOverrides?.caption && (
                              <span className="text-[10px] text-[#7F90A8]">Caption edited</span>
                            )}
                          </div>
                          {row.rationale && (
                            <p className="text-[10px] text-[#7BC0FF] leading-snug">
                              AI: {row.rationale}
                            </p>
                          )}
                          {row.error && (
                            <p className="text-[10px] text-red-400 leading-snug">{row.error}</p>
                          )}
                        </td>
                        <td className="px-3 py-3 align-top space-y-1">
                          {row.status === 'analyzing' && (
                            <span className="inline-flex items-center gap-1 text-[#52A0FF]">
                              <Loader2 className="h-3 w-3 animate-spin" /> AI…
                            </span>
                          )}
                          {row.status === 'uploading' && (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 text-amber-300 font-mono-nums">
                                <Loader2 className="h-3 w-3 animate-spin" /> {row.progress}%
                              </span>
                              <div className="h-1 w-full rounded bg-[#171C26] overflow-hidden">
                                <div
                                  className="h-full bg-[#2E8BFF] transition-all"
                                  style={{ width: `${row.progress}%` }}
                                />
                              </div>
                            </div>
                          )}
                          {row.status === 'ready' && (
                            <span className="text-[#22D3EE] font-medium">Review</span>
                          )}
                          {row.status === 'saved' && (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                            </span>
                          )}
                          {(row.status === 'error' || row.status === 'canceled') && (
                            <div className="space-y-1">
                              <span className={row.status === 'error' ? 'text-red-400 font-medium' : 'text-amber-300 font-medium'}>
                                {row.status === 'error' ? 'Error' : 'Canceled'}
                              </span>
                              {!saving && !analyzing && (
                                <button
                                  type="button"
                                  onClick={() => void handleRetryRow(row)}
                                  className="inline-flex items-center gap-1 text-[10px] text-[#7BC0FF] hover:text-white"
                                >
                                  <RotateCcw className="h-3 w-3" /> Retry
                                </button>
                              )}
                            </div>
                          )}
                          {row.status === 'idle' && (
                            <span className="text-[#7F90A8]">Pending</span>
                          )}
                        </td>
                        <td className="px-2 py-3 align-top">
                          {row.status !== 'saved' && (
                            <button
                              type="button"
                              disabled={analyzing || saving}
                              onClick={() => handleRemoveRow(row.id)}
                              className="p-1 text-[#7F90A8] hover:text-red-400 disabled:opacity-30"
                              aria-label={`Remove ${row.file.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#252D3C] bg-[#0B0F17] px-5 py-3.5">
          <div className="text-xs text-[#93A0B4]">
            {includedRows.length > 0 ? (
              <>
                <span className="font-mono-nums text-[#F1F5FA] font-semibold">{includedRows.length}</span>{' '}
                photo{includedRows.length === 1 ? '' : 's'} selected to upload &amp; organize (new albums start as Draft until published).
              </>
            ) : (
              'Add photos and click Analyze Uploads with AI to get started.'
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {saving && (
              <>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/45 bg-amber-500/12 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
                >
                  {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {paused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={handleCancelQueue}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-500/45 bg-red-500/12 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-500/20"
                >
                  <Square className="h-3 w-3" />
                  Cancel
                </button>
              </>
            )}
            {!saving && failedRows.length > 0 && (
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void handleRetryFailed()}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/45 bg-amber-500/12 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Failed ({failedRows.length})
              </button>
            )}
            <button
              type="button"
              disabled={analyzing || saving}
              onClick={onClose}
              className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#3E4C63] disabled:opacity-40"
            >
              Close
            </button>
            <button
              type="button"
              disabled={analyzing || saving || includedRows.length === 0}
              onClick={() => void handleApproveAndUpload()}
              className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              {saving
                ? paused
                  ? 'Paused (3 workers)'
                  : 'Uploading (3 concurrent)…'
                : `Approve & Upload (${includedRows.length})`}
            </button>
          </div>
        </div>
      </div>

      <GoogleDrivePickerModal
        open={drivePickerOpen}
        onClose={() => setDrivePickerOpen(false)}
        title="Import Photos from Google Drive"
        description="Select one or more images from RAMTi Innovation Hub/Photo Imports to stage into the AI Bulk Upload Organizer."
        defaultFolder="photoImports"
        kindFilter="images"
        selectionMode="multiple"
        confirmLabel="Add to AI Organizer"
        onImportFiles={(files) => {
          handleAddFiles(files);
          toast.success(`Imported ${files.length} photo${files.length === 1 ? '' : 's'} from Google Drive into the organizer queue.`);
        }}
      />
    </div>
  );
};
