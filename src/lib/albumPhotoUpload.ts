import { computeFileSha256 } from './projectFiles';
import {
  buildStoragePaths,
  optimizeImageFile,
  removeFromStorage,
  uploadAlbumBlobToStorage,
  uploadBlobToStorage,
} from './mediaUtils';
import { adminSaveMediaAsset, adminSavePhotoWithAlbumCount } from './repository';
import type { MediaAssetKind, PublicationStatus, VisibilityLevel } from './types';

export interface SafeAlbumPhotoUploadInput {
  file: File;
  projectId: string;
  albumId: string;
  visibility: VisibilityLevel;
  publicationStatus: PublicationStatus;
  caption?: string;
  altText?: string;
  order?: number;
  sha256?: string;
  maxDimension?: number;
  onProgress?: (pct: number) => void;
}

export interface SafeAlbumPhotoUploadResult {
  id: string;
  url: string;
  thumbnailUrl: string;
  storagePath: string;
  thumbnailStoragePath: string;
  sha256?: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  nextPhotoCount: number;
  coverUpdated: boolean;
}

export interface SafeMediaAssetUploadInput {
  file: File;
  label?: string;
  kind: MediaAssetKind;
  projectId?: string;
  sha256?: string;
  maxDimension?: number;
  onProgress?: (pct: number) => void;
}

export interface SafeMediaAssetUploadResult {
  id: string;
  url: string;
  thumbnailUrl: string;
  storagePath: string;
  thumbnailStoragePath: string;
  sha256?: string;
  sizeBytes: number;
  mimeType: string;
}

function defaultLabelFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || name;
}

async function resolveSha256(file: File, existing?: string): Promise<string | undefined> {
  const clean = (existing || '').trim().toLowerCase();
  if (/^[a-f0-9]{64}$/.test(clean)) return clean;
  try {
    const computed = await computeFileSha256(file);
    return /^[a-f0-9]{64}$/.test(computed) ? computed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Shared atomic album photo upload pipeline:
 * 1) Optimizes main + thumbnail blobs locally
 * 2) Computes SHA-256 digest (reusing precomputed hash when provided)
 * 3) Uploads both blobs to visibility-scoped Storage paths with Promise.allSettled
 * 4) Atomically saves Photo metadata + increments Album photoCount (and cover if empty)
 * 5) Rolls back BOTH Storage objects on any partial upload or Firestore save failure
 */
export async function uploadAlbumPhotoSafely(
  input: SafeAlbumPhotoUploadInput,
): Promise<SafeAlbumPhotoUploadResult> {
  const emit = (pct: number) => {
    input.onProgress?.(Math.max(0, Math.min(100, Math.round(pct))));
  };

  emit(4);
  const [opt, sha256] = await Promise.all([
    optimizeImageFile(input.file, input.maxDimension ?? 1800),
    resolveSha256(input.file, input.sha256),
  ]);
  emit(12);

  const paths = buildStoragePaths();
  const mainPath = paths.albumPhoto(input.projectId, input.albumId, input.file.name, input.visibility);
  const thumbPath = paths.albumThumb(input.projectId, input.albumId, input.file.name, input.visibility);

  let mainPct = 0;
  let thumbPct = 0;
  const emitTransferProgress = () => {
    // Main image 12..75%, thumbnail 75..92% (weighted together smoothly)
    const combined = 12 + (mainPct / 100) * 63 + (thumbPct / 100) * 17;
    emit(combined);
  };

  const [mainOutcome, thumbOutcome] = await Promise.allSettled([
    uploadAlbumBlobToStorage(mainPath, opt.blob, opt.mimeType, input.visibility, (p) => {
      mainPct = p;
      emitTransferProgress();
    }),
    uploadAlbumBlobToStorage(thumbPath, opt.thumbBlob, 'image/webp', input.visibility, (p) => {
      thumbPct = p;
      emitTransferProgress();
    }),
  ]);

  if (mainOutcome.status === 'rejected' || thumbOutcome.status === 'rejected') {
    await Promise.allSettled([
      mainOutcome.status === 'fulfilled' ? removeFromStorage(mainPath) : Promise.resolve(),
      thumbOutcome.status === 'fulfilled' ? removeFromStorage(thumbPath) : Promise.resolve(),
    ]);
    const reason =
      mainOutcome.status === 'rejected'
        ? mainOutcome.reason
        : thumbOutcome.status === 'rejected'
          ? thumbOutcome.reason
          : new Error('Upload failed.');
    throw reason;
  }

  const url = mainOutcome.value;
  const thumbnailUrl = thumbOutcome.value;
  emit(93);

  try {
    const caption = (input.caption ?? defaultLabelFromFileName(input.file.name)).trim();
    const saved = await adminSavePhotoWithAlbumCount({
      albumId: input.albumId,
      projectId: input.projectId,
      url,
      thumbnailUrl,
      storagePath: mainPath,
      thumbnailStoragePath: thumbPath,
      sha256,
      caption,
      altText: (input.altText ?? caption) || input.file.name,
      mimeType: opt.mimeType,
      sizeBytes: opt.blob.size,
      width: opt.width,
      height: opt.height,
      order: input.order,
      visibility: input.visibility,
      publicationStatus: input.publicationStatus,
    });
    emit(100);
    return {
      id: saved.id,
      url,
      thumbnailUrl,
      storagePath: mainPath,
      thumbnailStoragePath: thumbPath,
      sha256,
      width: opt.width,
      height: opt.height,
      sizeBytes: opt.blob.size,
      mimeType: opt.mimeType,
      nextPhotoCount: saved.nextPhotoCount,
      coverUpdated: saved.coverUpdated,
    };
  } catch (err) {
    // Roll back both Storage files so no orphan objects remain on Firestore failure
    await Promise.allSettled([removeFromStorage(mainPath), removeFromStorage(thumbPath)]);
    throw err;
  }
}

/**
 * Shared atomic media library asset upload pipeline with Promise.allSettled,
 * SHA-256 digest tracking, thumbnail path persistence, and rollback on failure.
 */
export async function uploadMediaAssetSafely(
  input: SafeMediaAssetUploadInput,
): Promise<SafeMediaAssetUploadResult> {
  const emit = (pct: number) => {
    input.onProgress?.(Math.max(0, Math.min(100, Math.round(pct))));
  };

  emit(4);
  const maxDim = input.maxDimension ?? (input.kind === 'Logo' ? 640 : 1800);
  const [opt, sha256] = await Promise.all([
    optimizeImageFile(input.file, maxDim),
    resolveSha256(input.file, input.sha256),
  ]);
  emit(12);

  const paths = buildStoragePaths();
  const storagePath = paths.siteMedia(input.file.name);
  const thumbPath = paths.siteMedia(`thumb-${input.file.name}`);

  let mainPct = 0;
  let thumbPct = 0;
  const emitTransferProgress = () => {
    emit(12 + (mainPct / 100) * 63 + (thumbPct / 100) * 17);
  };

  const [mainOutcome, thumbOutcome] = await Promise.allSettled([
    uploadBlobToStorage(storagePath, opt.blob, opt.mimeType, (p) => {
      mainPct = p;
      emitTransferProgress();
    }),
    uploadBlobToStorage(thumbPath, opt.thumbBlob, 'image/webp', (p) => {
      thumbPct = p;
      emitTransferProgress();
    }),
  ]);

  if (mainOutcome.status === 'rejected' || thumbOutcome.status === 'rejected') {
    await Promise.allSettled([
      mainOutcome.status === 'fulfilled' ? removeFromStorage(storagePath) : Promise.resolve(),
      thumbOutcome.status === 'fulfilled' ? removeFromStorage(thumbPath) : Promise.resolve(),
    ]);
    const reason =
      mainOutcome.status === 'rejected'
        ? mainOutcome.reason
        : thumbOutcome.status === 'rejected'
          ? thumbOutcome.reason
          : new Error('Upload failed.');
    throw reason;
  }

  const url = mainOutcome.value;
  const thumbnailUrl = thumbOutcome.value;
  emit(93);

  try {
    const id = await adminSaveMediaAsset({
      label: (input.label ?? defaultLabelFromFileName(input.file.name)).trim(),
      kind: input.kind,
      url,
      thumbnailUrl,
      storagePath,
      thumbnailStoragePath: thumbPath,
      sha256,
      mimeType: opt.mimeType,
      sizeBytes: opt.blob.size,
      projectId: input.projectId,
    });
    emit(100);
    return {
      id,
      url,
      thumbnailUrl,
      storagePath,
      thumbnailStoragePath: thumbPath,
      sha256,
      sizeBytes: opt.blob.size,
      mimeType: opt.mimeType,
    };
  } catch (err) {
    await Promise.allSettled([removeFromStorage(storagePath), removeFromStorage(thumbPath)]);
    throw err;
  }
}
