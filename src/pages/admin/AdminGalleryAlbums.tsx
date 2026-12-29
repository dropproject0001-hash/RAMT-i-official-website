import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  UploadCloud,
  ArrowLeft,
  ArrowRight,
  Image as ImageIcon,
  X,
  Star,
  Globe,
  EyeOff,
  Lock,
  FolderOpen,
  CheckSquare,
  Square,
  GripVertical,
  Sparkles,
  FolderSync,
  Pause,
  Play,
  StopCircle,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import {
  adminSaveAlbum,
  adminDeleteAlbum,
  adminSavePhoto,
  adminSavePhotoWithAlbumCount,
  adminDeletePhotoWithAlbumCount,
  adminReorderPhotos,
} from '../../lib/repository';
import { classifyMediaOrientation, reorderItemsByIndex } from '../../lib/hubUtils';
import {
  relocateAlbumPhotoAssets,
  removeFromStorage,
} from '../../lib/mediaUtils';
import {
  detectAlbumStoragePathZone,
  isAlbumStoragePathAligned,
} from '../../lib/storageHelpers';
import { computeFileSha256 } from '../../lib/projectFiles';
import {
  isStorageOrDriveSetupError,
  uploadAlbumPhotoSafely,
} from '../../lib/albumPhotoUpload';
import { useOptionalGoogleDrive } from '../../contexts/GoogleDriveContext';
import {
  findDuplicateMediaBySha256,
  runConcurrentQueue,
  type DuplicateCandidate,
  type DuplicateMatch,
} from '../../lib/mediaQueueHelpers';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type {
  AlbumRecord,
  MediaAssetRecord,
  PhotoRecord,
  ProjectRecord,
  PublicationStatus,
  VisibilityLevel,
} from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { SafeImage } from '../../components/SafeImage';
import { MediaPickerModal } from '../../components/MediaPickerModal';
import { AiBulkUploadOrganizer } from '../../components/AiBulkUploadOrganizer';
import { GoogleDrivePickerModal } from '../../components/GoogleDrivePickerModal';

interface AdminGalleryAlbumsProps {
  mode: 'albums' | 'gallery';
  albums: AlbumRecord[];
  photos: PhotoRecord[];
  projects: ProjectRecord[];
  mediaAssets: MediaAssetRecord[];
  onRefresh: () => Promise<void>;
}

interface UploadQueueItem {
  id: string;
  file: File;
  name: string;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error' | 'canceled';
  sha256?: string;
  duplicateMatch?: DuplicateMatch | null;
  error?: string;
}

export const AdminGalleryAlbums: React.FC<AdminGalleryAlbumsProps> = ({
  mode,
  albums,
  photos,
  projects,
  mediaAssets,
  onRefresh,
}) => {
  const toast = useToast();
  const drive = useOptionalGoogleDrive();
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>(albums[0]?.id || '');
  const [editingAlbum, setEditingAlbum] = useState<Partial<AlbumRecord> | null>(null);
  const [deleteAlbumTarget, setDeleteAlbumTarget] = useState<AlbumRecord | null>(null);
  const [deletePhotoTarget, setDeletePhotoTarget] = useState<PhotoRecord | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [manualCaption, setManualCaption] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPaused, setUploadPaused] = useState(false);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [aiOrganizerOpen, setAiOrganizerOpen] = useState(false);
  const [drivePickerMode, setDrivePickerMode] = useState<'organizer' | 'album' | null>(null);
  const [stagedDriveFiles, setStagedDriveFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragPhotoIdx, setDragPhotoIdx] = useState<number | null>(null);
  const [dragOverPhotoIdx, setDragOverPhotoIdx] = useState<number | null>(null);
  const pausedRef = useRef(false);
  const canceledRef = useRef(false);
  const bucketTrippedRef = useRef(false);

  const activeAlbum = useMemo(
    () => albums.find((a) => a.id === selectedAlbumId) || albums[0] || null,
    [albums, selectedAlbumId],
  );

  const albumPhotos = useMemo(
    () =>
      activeAlbum
        ? photos
            .filter((p) => p.albumId === activeAlbum.id)
            .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        : [],
    [photos, activeAlbum],
  );

  const handleSaveAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAlbum?.title?.trim()) {
      toast.error('Album title is required.');
      return;
    }
    const proj = projects.find((p) => p.id === editingAlbum.projectId) || projects[0];
    if (!proj) {
      toast.error('Create a project first before creating an album.');
      return;
    }
    setBusy(true);
    try {
      const id = await adminSaveAlbum(
        {
          title: editingAlbum.title.trim(),
          description: editingAlbum.description || '',
          projectId: proj.id,
          projectTitle: proj.title,
          coverUrl: editingAlbum.coverUrl || '',
          visibility: editingAlbum.visibility || 'public',
          publicationStatus: editingAlbum.publicationStatus || 'draft',
          featured: Boolean(editingAlbum.featured),
          photoCount: editingAlbum.photoCount || 0,
        },
        editingAlbum.id,
      );
      toast.success(editingAlbum.id ? 'Album updated.' : 'Album created.');
      setSelectedAlbumId(id);
      setEditingAlbum(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const quickToggleAlbumStatus = async (album: AlbumRecord) => {
    const nextStatus: PublicationStatus = album.publicationStatus === 'published' ? 'draft' : 'published';
    try {
      await adminSaveAlbum({ ...album, publicationStatus: nextStatus }, album.id);
      toast.success(`Album "${album.title}" set to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    }
  };

  const relocatePhotoIfZoned = async (
    photo: PhotoRecord,
    nextVis: VisibilityLevel,
  ): Promise<Partial<PhotoRecord>> => {
    const zone = detectAlbumStoragePathZone(photo.storagePath);
    if (zone === 'none' || zone === 'legacy') return {};
    if (isAlbumStoragePathAligned(photo.storagePath, nextVis)) return {};
    const moved = await relocateAlbumPhotoAssets({
      oldStoragePath: photo.storagePath,
      oldThumbPath: photo.thumbnailStoragePath,
      projectId: photo.projectId,
      albumId: photo.albumId,
      fileName: photo.altText || photo.caption || photo.id,
      nextVisibility: nextVis,
    });
    if (!moved.storagePath || !moved.url) return {};
    return {
      storagePath: moved.storagePath,
      thumbnailStoragePath: moved.thumbnailStoragePath,
      url: moved.url,
      thumbnailUrl: moved.thumbnailUrl || moved.url,
    };
  };

  const quickToggleAlbumVisibility = async (album: AlbumRecord) => {
    const nextVis: VisibilityLevel = album.visibility === 'public' ? 'private' : 'public';
    setBusy(true);
    try {
      const targetPhotos = photos.filter((p) => p.albumId === album.id);
      let nextCoverUrl = album.coverUrl || '';
      let relocatedCount = 0;

      for (const photo of targetPhotos) {
        const movedPatch = await relocatePhotoIfZoned(photo, nextVis);
        if (movedPatch.url && album.coverUrl === photo.url) {
          nextCoverUrl = movedPatch.url;
        }
        if (movedPatch.storagePath) {
          relocatedCount += 1;
        }
        if (movedPatch.storagePath || photo.visibility !== nextVis) {
          await adminSavePhoto(
            {
              ...photo,
              ...movedPatch,
              visibility: nextVis,
            },
            photo.id,
          );
        }
      }

      await adminSaveAlbum(
        { ...album, visibility: nextVis, coverUrl: nextCoverUrl },
        album.id,
      );
      toast.success(
        `Album "${album.title}" set to ${nextVis}${relocatedCount > 0 ? ` (${relocatedCount} zoned asset${relocatedCount === 1 ? '' : 's'} relocated)` : ''}.`,
      );
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const executeQueueUpload = async (
    items: UploadQueueItem[],
    targetAlbum: AlbumRecord,
    opts?: { preferDriveFallback?: boolean },
  ) => {
    if (items.length === 0) return;
    pausedRef.current = false;
    canceledRef.current = false;
    bucketTrippedRef.current = false;
    setStorageUnavailable(false);
    setUploadPaused(false);
    setUploading(true);

    let driveUploadedCount = 0;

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
        if (bucketTrippedRef.current) {
          throw new Error('Paused: Connect Google Drive (Free · 15 GB) to continue uploading.');
        }
        setUploadQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'uploading', progress: 2, error: undefined } : q)),
        );
        try {
          const result = await uploadAlbumPhotoSafely({
            file: item.file,
            projectId: targetAlbum.projectId,
            albumId: targetAlbum.id,
            visibility: targetAlbum.visibility,
            publicationStatus: targetAlbum.publicationStatus,
            sha256: item.sha256,
            preferDriveFallback: opts?.preferDriveFallback,
            onProgress: (pct) => {
              setUploadQueue((prev) =>
                prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q)),
              );
            },
          });
          if (result.storageBackend === 'google_drive') {
            driveUploadedCount += 1;
          }
          setUploadQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: 'done', progress: 100, sha256: result.sha256 || q.sha256 }
                : q,
            ),
          );
        } catch (err) {
          if (isStorageOrDriveSetupError(err)) {
            // Circuit-break immediately so a 91-photo queue stops instead of throwing 91 identical errors.
            bucketTrippedRef.current = true;
            canceledRef.current = true;
            setStorageUnavailable(true);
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
      const backendNote = driveUploadedCount > 0 ? ' via Google Drive (Free)' : '';
      const parts = [
        `Uploaded ${outcome.completed} of ${outcome.total} photograph${outcome.total === 1 ? '' : 's'}${backendNote}`,
        outcome.failed > 0 ? `${outcome.failed} failed` : '',
        outcome.canceled > 0 ? `${outcome.canceled} canceled` : '',
      ].filter(Boolean);
      toast.success(`${parts.join(' · ')}.`);
      await onRefresh();
    } else if (bucketTrippedRef.current) {
      toast.error('Connect Google Drive (Free · 15 GB) to upload your queued photos with no billing required.');
    } else if (outcome.canceled > 0 && outcome.failed === 0) {
      toast.info('Upload queue canceled.');
    } else {
      toast.error('No photographs uploaded. Check queue status details below.');
    }

    pausedRef.current = false;
    canceledRef.current = false;
    setUploadPaused(false);
    setUploading(false);
  };

  const handleConnectDriveAndRetryQueue = async () => {
    if (!activeAlbum || !drive || uploading) return;
    const token = drive.connected && drive.accessToken
      ? drive.accessToken
      : await drive.connectDrive();
    if (!token) {
      toast.error('Google Drive connection cancelled or denied.');
      return;
    }
    const pendingItems = uploadQueue.filter((q) => q.status === 'error' || q.status === 'canceled' || q.status === 'pending');
    if (pendingItems.length > 0) {
      await executeQueueUpload(pendingItems, activeAlbum, { preferDriveFallback: true });
    }
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    if (!activeAlbum) {
      toast.error('Select or create an album first.');
      return;
    }
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const initialQueue: UploadQueueItem[] = files.map((f, i) => ({
      id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      file: f,
      name: f.name,
      progress: 0,
      status: 'pending',
    }));

    // Pre-compute SHA-256 digests so duplicate warnings show immediately (never skip automatically)
    const galleryCandidates: DuplicateCandidate[] = photos
      .filter((p) => Boolean(p.sha256))
      .map((p) => ({
        sha256: p.sha256,
        label: p.caption || p.altText || p.id,
        source: 'gallery' as const,
      }));
    const seenQueueCandidates: DuplicateCandidate[] = [];
    const hydratedQueue: UploadQueueItem[] = [];

    for (const item of initialQueue) {
      let sha256: string | undefined;
      try {
        sha256 = await computeFileSha256(item.file);
      } catch {
        sha256 = undefined;
      }
      const duplicateMatch = findDuplicateMediaBySha256(sha256, [
        ...galleryCandidates,
        ...seenQueueCandidates,
      ]);
      if (sha256) {
        seenQueueCandidates.push({ sha256, label: item.name, source: 'queue' });
      }
      hydratedQueue.push({ ...item, sha256, duplicateMatch });
    }

    setUploadQueue(hydratedQueue);
    await executeQueueUpload(hydratedQueue, activeAlbum);
  };

  const handleRetryQueueItem = async (item: UploadQueueItem) => {
    if (!activeAlbum || uploading) return;
    await executeQueueUpload([item], activeAlbum);
  };

  const handleRetryFailedQueue = async () => {
    if (!activeAlbum || uploading) return;
    const failedItems = uploadQueue.filter((q) => q.status === 'error' || q.status === 'canceled');
    if (failedItems.length === 0) return;
    await executeQueueUpload(failedItems, activeAlbum);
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

  const handleAddByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAlbum || !manualUrl.trim()) return;
    setBusy(true);
    try {
      await adminSavePhotoWithAlbumCount({
        albumId: activeAlbum.id,
        projectId: activeAlbum.projectId,
        url: manualUrl.trim(),
        thumbnailUrl: manualUrl.trim(),
        caption: manualCaption.trim(),
        altText: manualCaption.trim() || activeAlbum.title,
        visibility: activeAlbum.visibility,
        publicationStatus: activeAlbum.publicationStatus,
      });
      setManualUrl('');
      setManualCaption('');
      toast.success('Photograph added to album.');
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSetCover = async (photo: PhotoRecord) => {
    if (!activeAlbum) return;
    try {
      await adminSaveAlbum({ ...activeAlbum, coverUrl: photo.url }, activeAlbum.id);
      toast.success('Album cover updated.');
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    }
  };

  const handleUpdateCaption = async (photo: PhotoRecord, caption: string) => {
    try {
      await adminSavePhoto({ ...photo, caption }, photo.id);
      toast.success('Caption saved.');
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    }
  };

  const quickTogglePhotoVisibility = async (photo: PhotoRecord) => {
    const nextVis: VisibilityLevel = photo.visibility === 'public' ? 'private' : 'public';
    setBusy(true);
    try {
      const movedPatch = await relocatePhotoIfZoned(photo, nextVis);
      await adminSavePhoto(
        {
          ...photo,
          ...movedPatch,
          visibility: nextVis,
          publicationStatus: nextVis === 'public' ? 'published' : 'private',
        },
        photo.id,
      );
      if (activeAlbum && movedPatch.url && activeAlbum.coverUrl === photo.url) {
        await adminSaveAlbum({ ...activeAlbum, coverUrl: movedPatch.url }, activeAlbum.id);
      }
      toast.success(`Photo marked ${nextVis}.`);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkVisibility = async (nextVis: VisibilityLevel) => {
    if (selectedPhotoIds.length === 0) return;
    setBusy(true);
    try {
      const targets = albumPhotos.filter((p) => selectedPhotoIds.includes(p.id));
      let nextCoverUrl = activeAlbum?.coverUrl || '';
      for (const photo of targets) {
        const movedPatch = await relocatePhotoIfZoned(photo, nextVis);
        if (movedPatch.url && activeAlbum && activeAlbum.coverUrl === photo.url) {
          nextCoverUrl = movedPatch.url;
        }
        await adminSavePhoto(
          {
            ...photo,
            ...movedPatch,
            visibility: nextVis,
            publicationStatus: nextVis === 'public' ? 'published' : 'private',
          },
          photo.id,
        );
      }
      if (activeAlbum && nextCoverUrl && nextCoverUrl !== activeAlbum.coverUrl) {
        await adminSaveAlbum({ ...activeAlbum, coverUrl: nextCoverUrl }, activeAlbum.id);
      }
      toast.success(`Updated ${targets.length} photograph${targets.length === 1 ? '' : 's'} to ${nextVis}.`);
      setSelectedPhotoIds([]);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmBulkDeletePhotos = async () => {
    if (!activeAlbum || selectedPhotoIds.length === 0) return;
    setBusy(true);
    try {
      const targets = albumPhotos.filter((p) => selectedPhotoIds.includes(p.id));
      for (const photo of targets) {
        const deleted = await adminDeletePhotoWithAlbumCount(photo.id);
        await Promise.allSettled([
          removeFromStorage(deleted.storagePath || photo.storagePath),
          removeFromStorage(deleted.thumbnailStoragePath || photo.thumbnailStoragePath),
        ]);
      }
      toast.success(`Deleted ${targets.length} photograph${targets.length === 1 ? '' : 's'}.`);
      setSelectedPhotoIds([]);
      setBulkDeleteConfirm(false);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const commitPhotoReorder = async (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= albumPhotos.length) return;
    const reordered = reorderItemsByIndex(albumPhotos, fromIdx, toIdx);
    const updates = reordered.map((p, i) => ({ id: p.id, order: i + 1 }));
    setBusy(true);
    try {
      await adminReorderPhotos(updates);
      toast.success('Photograph order saved.');
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReorderPhoto = async (index: number, delta: number) => {
    await commitPhotoReorder(index, index + delta);
  };

  const confirmDeletePhoto = async () => {
    if (!deletePhotoTarget || !activeAlbum) return;
    setBusy(true);
    try {
      const deleted = await adminDeletePhotoWithAlbumCount(deletePhotoTarget.id);
      await Promise.allSettled([
        removeFromStorage(deleted.storagePath || deletePhotoTarget.storagePath),
        removeFromStorage(deleted.thumbnailStoragePath || deletePhotoTarget.thumbnailStoragePath),
      ]);
      toast.success('Photograph deleted.');
      setDeletePhotoTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteAlbum = async () => {
    if (!deleteAlbumTarget) return;
    setBusy(true);
    try {
      await adminDeleteAlbum(deleteAlbumTarget.id, deleteAlbumTarget.title);
      toast.success(`Deleted album "${deleteAlbumTarget.title}".`);
      setDeleteAlbumTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const togglePhotoSelection = (photoId: string) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(photoId) ? prev.filter((id) => id !== photoId) : [...prev, photoId],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            {mode === 'albums' ? 'Album Management' : 'Photo Gallery Management'}
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Create public or private albums, queue multi-file uploads, edit captions, set covers, and bulk-manage visibility.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDrivePickerMode('organizer')}
            data-testid="gallery-import-drive-organizer"
            className="inline-flex items-center gap-2 rounded-md border border-[#2E8BFF]/45 bg-[#2E8BFF]/12 px-4 py-2 text-xs font-semibold text-[#7BC0FF] hover:bg-[#2E8BFF]/20 whitespace-nowrap shrink-0"
          >
            <FolderSync className="h-4 w-4" />
            Import from Drive
          </button>
          <button
            type="button"
            onClick={() => setAiOrganizerOpen(true)}
            data-testid="open-ai-bulk-organizer"
            className="inline-flex items-center gap-2 rounded-md border border-[#22D3EE]/50 bg-[#22D3EE]/12 px-4 py-2 text-xs font-semibold text-[#7CEBFF] hover:bg-[#22D3EE]/20 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            AI Bulk Organizer
          </button>
          <button
            type="button"
            onClick={() =>
              setEditingAlbum({
                title: '',
                description: '',
                projectId: projects[0]?.id || '',
                coverUrl: '',
                visibility: 'public',
                publicationStatus: 'draft',
                featured: false,
                photoCount: 0,
              })
            }
            className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Album
          </button>
        </div>
      </div>

      {/* Album Selector Row with Inline Quick Toggles */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {albums.map((album) => {
          const isActive = activeAlbum?.id === album.id;
          const count = photos.filter((p) => p.albumId === album.id).length;
          return (
            <div
              key={album.id}
              className={`rounded-lg border overflow-hidden transition-colors cursor-pointer ${
                isActive
                  ? 'border-[#2E8BFF] bg-[#171C26]'
                  : 'border-[#252D3C] bg-[#11151D] hover:border-[#3E4C63]'
              }`}
              onClick={() => {
                setSelectedAlbumId(album.id);
                setSelectedPhotoIds([]);
              }}
            >
              <div className="flex gap-3 p-3.5 items-center">
                <div className="h-14 w-16 rounded overflow-hidden border border-[#252D3C] bg-[#07090D] shrink-0">
                  <SafeImage src={album.coverUrl} alt={album.title} className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm text-[#F1F5FA] truncate">{album.title}</div>
                  <div className="text-[11px] text-[#93A0B4] truncate">
                    {album.projectTitle || 'Portfolio'} · <span className="font-mono-nums">{count}</span> photos
                  </div>
                  <div className="text-[11px] mt-0.5 flex items-center gap-1.5">
                    <span className={album.visibility === 'public' ? 'text-[#52A0FF]' : 'text-amber-300'}>
                      {album.visibility}
                    </span>
                    <span className="text-[#3F4D63]">·</span>
                    <span className={album.publicationStatus === 'published' ? 'text-emerald-400' : 'text-[#93A0B4]'}>
                      {album.publicationStatus}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void quickToggleAlbumStatus(album)}
                      className={`p-1 rounded ${
                        album.publicationStatus === 'published'
                          ? 'text-emerald-400 hover:bg-[#252D3C]'
                          : 'text-[#93A0B4] hover:text-emerald-400 hover:bg-[#252D3C]'
                      }`}
                      title={album.publicationStatus === 'published' ? 'Unpublish album' : 'Publish album'}
                      aria-label="Toggle album publication status"
                    >
                      {album.publicationStatus === 'published' ? (
                        <Globe className="h-3.5 w-3.5" />
                      ) : (
                        <EyeOff className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void quickToggleAlbumVisibility(album)}
                      className={`p-1 rounded ${
                        album.visibility === 'private'
                          ? 'text-amber-300 hover:bg-[#252D3C]'
                          : 'text-[#93A0B4] hover:text-amber-300 hover:bg-[#252D3C]'
                      }`}
                      title={album.visibility === 'public' ? 'Make album private' : 'Make album public'}
                      aria-label="Toggle album visibility"
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingAlbum(album)}
                      className="p-1 text-[#93A0B4] hover:text-white"
                      aria-label="Edit album"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteAlbumTarget(album)}
                      className="p-1 text-[#93A0B4] hover:text-red-400"
                      aria-label="Delete album"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Album Upload & Photo Grid */}
      {activeAlbum ? (
        <div className="space-y-6 rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#252D3C] pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#F1F5FA]">
                {activeAlbum.title}
              </h2>
              <p className="text-xs text-[#93A0B4]">
                {activeAlbum.visibility} · {activeAlbum.publicationStatus} · {albumPhotos.length} photographs
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {drive && !drive.connected && (
                <button
                  type="button"
                  onClick={() => void drive.connectDrive()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/45 bg-emerald-500/12 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                >
                  <FolderSync className="h-3.5 w-3.5" />
                  Connect Drive (Free · 15 GB)
                </button>
              )}
              {drive?.connected && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-2 text-[11px] font-medium text-emerald-300 whitespace-nowrap">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Drive Storage Active (Free)
                </span>
              )}
              <button
                type="button"
                disabled={uploading}
                onClick={() => setDrivePickerMode('album')}
                className="inline-flex items-center gap-2 rounded-md border border-[#2E8BFF]/45 bg-[#2E8BFF]/12 px-3.5 py-2 text-xs font-semibold text-[#7BC0FF] hover:bg-[#2E8BFF]/20 disabled:opacity-50 whitespace-nowrap"
              >
                <FolderSync className="h-4 w-4" />
                Add from Drive
              </button>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0">
                <UploadCloud className="h-4 w-4" />
                {uploading ? 'Uploading Queue…' : 'Bulk Upload Photos'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => e.target.files && void handleUploadFiles(e.target.files)}
                />
              </label>
            </div>
          </div>

          {/* Drag-and-Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files?.length) void handleUploadFiles(e.dataTransfer.files);
            }}
            className={`rounded-lg border border-dashed p-6 text-center transition-colors ${
              dragging
                ? 'border-[#2E8BFF] bg-[#2E8BFF]/10'
                : 'border-[#334055] bg-[#0B0E14]'
            }`}
          >
            <ImageIcon className="h-6 w-6 text-[#6E7C91] mx-auto mb-2" />
            <p className="text-xs text-[#C2CBD8]">
              Drag and drop multiple JPG, JPEG, PNG, or WEBP images here (auto-optimized with per-file progress queue).
            </p>
          </div>

          {/* Per-File Upload Queue */}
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
                        setStorageUnavailable(false);
                      }}
                      className="text-[#93A0B4] hover:text-white"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
              {storageUnavailable && !uploading && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs space-y-2.5">
                  <div className="flex items-start gap-2 text-emerald-200">
                    <FolderSync className="h-4 w-4 shrink-0 mt-0.5 text-emerald-300" />
                    <div className="space-y-1">
                      <p className="font-semibold">Use Free Google Drive Storage (15 GB · No Billing Required)</p>
                      <p className="text-emerald-100/80 leading-relaxed">
                        Firebase Storage requires paid billing, so RAMTi automatically hosts your uploads in your Google Drive for free. Queue paused after the first check so no files are lost—connect Google Drive below to upload everything now.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    {drive && (
                      <button
                        type="button"
                        onClick={() => void handleConnectDriveAndRetryQueue()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-medium text-white cursor-pointer"
                      >
                        <FolderSync className="h-3.5 w-3.5" />
                        {drive.connected ? 'Upload All via Google Drive (Free)' : 'Connect Google Drive & Upload All'}
                      </button>
                    )}
                  </div>
                </div>
              )}
              <div className="space-y-2 max-h-52 overflow-y-auto">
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
                            Dup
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

          {/* Manual HTTPS URL alternative */}
          <form onSubmit={(e) => void handleAddByUrl(e)} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <input
              type="url"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="Or add verified image URL (https://...)"
              className="md:col-span-5 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
            />
            <input
              value={manualCaption}
              onChange={(e) => setManualCaption(e.target.value)}
              placeholder="Image caption"
              className="md:col-span-5 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
            />
            <button
              type="submit"
              disabled={busy || !manualUrl.trim()}
              className="md:col-span-2 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 disabled:opacity-40"
            >
              Add URL
            </button>
          </form>

          {/* Bulk Selection Toolbar */}
          {albumPhotos.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-b border-[#252D3C] py-3 text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPhotoIds(
                      selectedPhotoIds.length === albumPhotos.length
                        ? []
                        : albumPhotos.map((p) => p.id),
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-1.5 text-[#E8ECF2] hover:border-[#2E8BFF]/60"
                >
                  {selectedPhotoIds.length === albumPhotos.length ? (
                    <CheckSquare className="h-3.5 w-3.5 text-[#52A0FF]" />
                  ) : (
                    <Square className="h-3.5 w-3.5" />
                  )}
                  {selectedPhotoIds.length === albumPhotos.length ? 'Clear Selection' : 'Select All'}
                </button>
                {selectedPhotoIds.length > 0 && (
                  <span className="font-mono-nums text-[#93A0B4]">
                    {selectedPhotoIds.length} selected
                  </span>
                )}
              </div>

              {selectedPhotoIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBulkVisibility('public')}
                    className="rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-[#E8ECF2] hover:border-emerald-400/60"
                  >
                    Set Public
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleBulkVisibility('private')}
                    className="rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-[#E8ECF2] hover:border-amber-400/60"
                  >
                    Set Private
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setBulkDeleteConfirm(true)}
                    className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-red-300 hover:bg-red-500/20"
                  >
                    Delete Selected
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Photos Grid */}
          {albumPhotos.length === 0 ? (
            <p className="text-sm text-[#93A0B4] py-8 text-center">No photographs in this album yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {albumPhotos.map((photo, idx) => {
                const isSelected = selectedPhotoIds.includes(photo.id);
                const orientation = classifyMediaOrientation(photo);
                const isDragTarget =
                  dragOverPhotoIdx === idx && dragPhotoIdx !== null && dragPhotoIdx !== idx;
                return (
                  <div
                    key={photo.id}
                    draggable={!busy}
                    onDragStart={() => setDragPhotoIdx(idx)}
                    onDragOver={(e) => {
                      if (dragPhotoIdx === null) return;
                      e.preventDefault();
                      setDragOverPhotoIdx(idx);
                    }}
                    onDragLeave={() => {
                      if (dragOverPhotoIdx === idx) setDragOverPhotoIdx(null);
                    }}
                    onDrop={(e) => {
                      if (dragPhotoIdx === null) return;
                      e.preventDefault();
                      const from = dragPhotoIdx;
                      setDragPhotoIdx(null);
                      setDragOverPhotoIdx(null);
                      void commitPhotoReorder(from, idx);
                    }}
                    onDragEnd={() => {
                      setDragPhotoIdx(null);
                      setDragOverPhotoIdx(null);
                    }}
                    className={`rounded-lg border bg-[#0B0E14] overflow-hidden flex flex-col transition-colors ${
                      isDragTarget
                        ? 'border-[#52A0FF] ring-1 ring-[#2E8BFF]'
                        : isSelected
                          ? 'border-[#2E8BFF]'
                          : 'border-[#252D3C]'
                    }`}
                  >
                    <div className="relative aspect-[4/3] overflow-hidden border-b border-[#252D3C] bg-[#07090D]">
                      <SafeImage
                        src={photo.thumbnailUrl || photo.url}
                        alt={photo.altText || photo.caption || 'Album photo'}
                        className={`h-full w-full ${
                          orientation === 'portrait' ? 'object-contain py-2' : 'object-cover'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => togglePhotoSelection(photo.id)}
                        aria-label={`Select photo ${photo.caption || idx + 1}`}
                        className="absolute top-2 left-2 rounded bg-[#07090D]/80 p-1 text-white border border-[#252D3C] hover:border-[#2E8BFF]"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4 text-[#52A0FF]" />
                        ) : (
                          <Square className="h-4 w-4 text-[#93A0B4]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void quickTogglePhotoVisibility(photo)}
                        className={`absolute top-2 right-2 rounded px-2 py-0.5 text-[11px] font-medium border ${
                          photo.visibility === 'public'
                            ? 'bg-[#07090D]/85 border-emerald-500/40 text-emerald-300'
                            : 'bg-[#07090D]/85 border-amber-500/40 text-amber-300'
                        }`}
                        title="Click to toggle public/private visibility"
                      >
                        {photo.visibility}
                      </button>
                    </div>
                    <div className="px-3 pt-2 flex items-center justify-between text-[11px] text-[#7E8DA3]">
                      <span className="inline-flex items-center gap-1 cursor-grab active:cursor-grabbing">
                        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-mono-nums">#{idx + 1}</span>
                      </span>
                      <span className="capitalize">{orientation}</span>
                    </div>
                    <div className="p-3 pt-2 space-y-2.5 flex-1 flex flex-col">
                      <input
                        defaultValue={photo.caption || ''}
                        placeholder="Add caption..."
                        onBlur={(e) => {
                          if (e.target.value !== (photo.caption || '')) {
                            void handleUpdateCaption(photo, e.target.value);
                          }
                        }}
                        className="w-full rounded border border-[#252D3C] bg-[#11151D] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
                      />
                      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void handleReorderPhoto(idx, -1)}
                            className="p-1 text-[#93A0B4] hover:text-white disabled:opacity-30"
                            title="Move left"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === albumPhotos.length - 1}
                            onClick={() => void handleReorderPhoto(idx, 1)}
                            className="p-1 text-[#93A0B4] hover:text-white disabled:opacity-30"
                            title="Move right"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleSetCover(photo)}
                            className={`p-1 rounded ${
                              activeAlbum.coverUrl === photo.url
                                ? 'text-[#52A0FF]'
                                : 'text-[#93A0B4] hover:text-white'
                            }`}
                            title="Set as album cover"
                          >
                            <Star className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletePhotoTarget(photo)}
                            className="p-1 text-[#93A0B4] hover:text-red-400"
                            title="Delete photograph"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-12 text-center text-sm text-[#93A0B4]">
          Create your first album to start organizing photographs.
        </div>
      )}

      {/* Album Editor Modal */}
      {editingAlbum && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
                {editingAlbum.id ? 'Edit Album' : 'New Album'}
              </h2>
              <button type="button" onClick={() => setEditingAlbum(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveAlbum(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Album Title *</label>
                <input
                  required
                  value={editingAlbum.title || ''}
                  onChange={(e) => setEditingAlbum({ ...editingAlbum, title: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Associated Project</label>
                <select
                  value={editingAlbum.projectId || ''}
                  onChange={(e) => setEditingAlbum({ ...editingAlbum, projectId: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Cover Image URL</label>
                <div className="flex gap-2">
                  <input
                    value={editingAlbum.coverUrl || ''}
                    onChange={(e) => setEditingAlbum({ ...editingAlbum, coverUrl: e.target.value })}
                    placeholder="https://... or browse media"
                    className="flex-1 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-2 text-xs text-[#52A0FF] hover:border-[#2E8BFF]/60 shrink-0"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Browse
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingAlbum.description || ''}
                  onChange={(e) => setEditingAlbum({ ...editingAlbum, description: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Visibility</label>
                  <select
                    value={editingAlbum.visibility || 'public'}
                    onChange={(e) =>
                      setEditingAlbum({ ...editingAlbum, visibility: e.target.value as VisibilityLevel })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private (Admin only)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Publication Status</label>
                  <select
                    value={editingAlbum.publicationStatus || 'draft'}
                    onChange={(e) =>
                      setEditingAlbum({
                        ...editingAlbum,
                        publicationStatus: e.target.value as PublicationStatus,
                      })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  >
                    <option value="draft">Draft</option>
                    <option value="private">Private</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingAlbum.featured)}
                  onChange={(e) => setEditingAlbum({ ...editingAlbum, featured: e.target.checked })}
                  className="accent-[#2E8BFF]"
                />
                <span>Feature on Public Homepage</span>
              </label>
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setEditingAlbum(null)} className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white">
                  {busy ? 'Saving…' : 'Save Album'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteAlbumTarget)}
        title="Delete Album"
        description={`Delete album "${deleteAlbumTarget?.title || ''}"?`}
        confirmLabel="Delete Album"
        destructive
        busy={busy}
        onConfirm={() => void confirmDeleteAlbum()}
        onCancel={() => setDeleteAlbumTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deletePhotoTarget)}
        title="Delete Photograph"
        description="Permanently delete this photograph from the album?"
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={() => void confirmDeletePhoto()}
        onCancel={() => setDeletePhotoTarget(null)}
      />

      <ConfirmDialog
        open={bulkDeleteConfirm}
        title="Delete Selected Photographs"
        description={`Permanently delete ${selectedPhotoIds.length} selected photograph${selectedPhotoIds.length === 1 ? '' : 's'} from this album?`}
        confirmLabel="Delete Selected"
        destructive
        busy={busy}
        onConfirm={() => void confirmBulkDeletePhotos()}
        onCancel={() => setBulkDeleteConfirm(false)}
      />

      <MediaPickerModal
        open={pickerOpen}
        title="Select Album Cover"
        mediaAssets={mediaAssets}
        photos={photos}
        projects={projects}
        defaultKind="Photo"
        onSelect={(url) => setEditingAlbum((prev) => (prev ? { ...prev, coverUrl: url } : prev))}
        onClose={() => setPickerOpen(false)}
        onAssetsUpdated={onRefresh}
      />

      <AiBulkUploadOrganizer
        open={aiOrganizerOpen}
        onClose={() => setAiOrganizerOpen(false)}
        projects={projects}
        albums={albums}
        photos={photos}
        onRefresh={onRefresh}
        initialFiles={stagedDriveFiles}
        onInitialFilesConsumed={() => setStagedDriveFiles([])}
      />

      <GoogleDrivePickerModal
        open={drivePickerMode !== null}
        onClose={() => setDrivePickerMode(null)}
        title={
          drivePickerMode === 'album'
            ? `Add Drive Photos to "${activeAlbum?.title || 'Album'}"`
            : 'Import Drive Photos into AI Organizer'
        }
        description="Browse RAMTi Innovation Hub/Photo Imports or any subfolder and choose images to import."
        defaultFolder="photoImports"
        kindFilter="images"
        selectionMode="multiple"
        confirmLabel={
          drivePickerMode === 'album' ? 'Upload to Active Album' : 'Open in AI Organizer'
        }
        onImportFiles={async (files) => {
          if (drivePickerMode === 'album') {
            await handleUploadFiles(files);
          } else {
            setStagedDriveFiles(files);
            setAiOrganizerOpen(true);
            toast.success(`Loaded ${files.length} photo${files.length === 1 ? '' : 's'} from Google Drive into AI Bulk Organizer.`);
          }
        }}
      />
    </div>
  );
};
