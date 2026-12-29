import { computeFileSha256 } from './projectFiles';
import {
  buildStoragePaths,
  optimizeImageFile,
  removeFromStorage,
  sanitizeStorageFileName,
  uploadAlbumBlobToStorage,
  uploadBlobToStorage,
} from './mediaUtils';
import {
  buildDrivePublicImageUrl,
  ensureAlbumPhotoFolder,
  getInMemoryDriveToken,
  setDriveFileAnyoneRead,
  toGoogleDriveUri,
  uploadDriveFileWithProgress,
} from './googleDrive';
import {
  classifyStorageError,
  createDriveNotConnectedError,
  getPreferredStorageBackend,
  isDriveNotConnectedError,
} from './storageHelpers';
import { adminSaveMediaAsset, adminSavePhotoWithAlbumCount } from './repository';
import type { MediaAssetKind, PublicationStatus, VisibilityLevel } from './types';

export type StorageBackendUsed = 'firebase' | 'google_drive';

let firebaseBucketUnavailable = false;

export function resetFirebaseStorageBucketFlag(): void {
  firebaseBucketUnavailable = false;
}

export function isStorageBucketUnavailableError(err: unknown): boolean {
  const classified = classifyStorageError(err);
  return classified.kind === 'not_activated';
}

export function isStorageOrDriveSetupError(err: unknown): boolean {
  return isDriveNotConnectedError(err) || isStorageBucketUnavailableError(err);
}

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
  preferDriveFallback?: boolean;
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
  storageBackend: StorageBackendUsed;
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
  storageBackend: StorageBackendUsed;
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

async function uploadOptimizedPairToDrive(params: {
  token: string;
  folderKey: string;
  fileName: string;
  mainBlob: Blob;
  mainMime: string;
  thumbBlob: Blob;
  makePublic: boolean;
  onProgress: (pct: number) => void;
}): Promise<{
  url: string;
  thumbnailUrl: string;
  storagePath: string;
  thumbnailStoragePath: string;
}> {
  const folderId = await ensureAlbumPhotoFolder(params.token, params.folderKey);
  const baseName = sanitizeStorageFileName(params.fileName).replace(/\.[^.]+$/, '') || 'photo';
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const mainName = `${stamp}-${baseName}.webp`;
  const thumbName = `${stamp}-${baseName}-thumb.webp`;

  let mainPct = 0;
  let thumbPct = 0;
  const emitTransfer = () => {
    params.onProgress(14 + (mainPct / 100) * 60 + (thumbPct / 100) * 16);
  };

  const [mainItem, thumbItem] = await Promise.all([
    uploadDriveFileWithProgress(params.token, params.mainBlob, folderId, mainName, params.mainMime, {
      onProgress: (p) => {
        mainPct = p;
        emitTransfer();
      },
    }),
    uploadDriveFileWithProgress(params.token, params.thumbBlob, folderId, thumbName, 'image/webp', {
      onProgress: (p) => {
        thumbPct = p;
        emitTransfer();
      },
    }),
  ]);

  if (params.makePublic) {
    await Promise.allSettled([
      setDriveFileAnyoneRead(params.token, mainItem.id),
      setDriveFileAnyoneRead(params.token, thumbItem.id),
    ]);
  }

  return {
    url: buildDrivePublicImageUrl(mainItem.id, 1600),
    thumbnailUrl: buildDrivePublicImageUrl(thumbItem.id, 520),
    storagePath: toGoogleDriveUri(mainItem.id),
    thumbnailStoragePath: toGoogleDriveUri(thumbItem.id),
  };
}

/**
 * Shared atomic album photo upload pipeline:
 * 1) Optimizes main + thumbnail blobs locally
 * 2) Computes SHA-256 digest (reusing precomputed hash when provided)
 * 3) Uploads both blobs to Firebase Storage visibility zones, OR falls back to
 *    Google Drive automatically when Firebase Storage bucket is unavailable (404)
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

  let url = '';
  let thumbnailUrl = '';
  let storagePath = '';
  let thumbnailStoragePath = '';
  let storageBackend: StorageBackendUsed = 'firebase';

  const driveToken = getInMemoryDriveToken();
  const useDrivePrimary =
    getPreferredStorageBackend() === 'google_drive' || Boolean(input.preferDriveFallback);

  if (useDrivePrimary && !driveToken) {
    throw createDriveNotConnectedError('upload album photos');
  }

  const skipFirebase =
    useDrivePrimary || (firebaseBucketUnavailable && Boolean(driveToken));

  if (!skipFirebase) {
    const paths = buildStoragePaths();
    const mainPath = paths.albumPhoto(input.projectId, input.albumId, input.file.name, input.visibility);
    const thumbPath = paths.albumThumb(input.projectId, input.albumId, input.file.name, input.visibility);

    let mainPct = 0;
    let thumbPct = 0;
    const emitTransferProgress = () => {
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

    if (mainOutcome.status === 'fulfilled' && thumbOutcome.status === 'fulfilled') {
      url = mainOutcome.value;
      thumbnailUrl = thumbOutcome.value;
      storagePath = mainPath;
      thumbnailStoragePath = thumbPath;
      storageBackend = 'firebase';
    } else {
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

      if (isStorageBucketUnavailableError(reason)) {
        firebaseBucketUnavailable = true;
        if (driveToken) {
          const driveRes = await uploadOptimizedPairToDrive({
            token: driveToken,
            folderKey: input.albumId,
            fileName: input.file.name,
            mainBlob: opt.blob,
            mainMime: opt.mimeType,
            thumbBlob: opt.thumbBlob,
            makePublic: input.visibility === 'public',
            onProgress: emit,
          });
          url = driveRes.url;
          thumbnailUrl = driveRes.thumbnailUrl;
          storagePath = driveRes.storagePath;
          thumbnailStoragePath = driveRes.thumbnailStoragePath;
          storageBackend = 'google_drive';
        } else {
          throw reason;
        }
      } else {
        throw reason;
      }
    }
  } else if (driveToken) {
    const driveRes = await uploadOptimizedPairToDrive({
      token: driveToken,
      folderKey: input.albumId,
      fileName: input.file.name,
      mainBlob: opt.blob,
      mainMime: opt.mimeType,
      thumbBlob: opt.thumbBlob,
      makePublic: input.visibility === 'public',
      onProgress: emit,
    });
    url = driveRes.url;
    thumbnailUrl = driveRes.thumbnailUrl;
    storagePath = driveRes.storagePath;
    thumbnailStoragePath = driveRes.thumbnailStoragePath;
    storageBackend = 'google_drive';
  }

  emit(93);

  try {
    const caption = (input.caption ?? defaultLabelFromFileName(input.file.name)).trim();
    const saved = await adminSavePhotoWithAlbumCount({
      albumId: input.albumId,
      projectId: input.projectId,
      url,
      thumbnailUrl,
      storagePath,
      thumbnailStoragePath,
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
      storagePath,
      thumbnailStoragePath,
      sha256,
      width: opt.width,
      height: opt.height,
      sizeBytes: opt.blob.size,
      mimeType: opt.mimeType,
      nextPhotoCount: saved.nextPhotoCount,
      coverUpdated: saved.coverUpdated,
      storageBackend,
    };
  } catch (err) {
    await Promise.allSettled([removeFromStorage(storagePath), removeFromStorage(thumbnailStoragePath)]);
    throw err;
  }
}

/**
 * Shared atomic media library asset upload pipeline with Promise.allSettled,
 * SHA-256 digest tracking, Google Drive fallback when Storage bucket is unavailable,
 * and rollback on failure.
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

  let url = '';
  let thumbnailUrl = '';
  let storagePath = '';
  let thumbnailStoragePath = '';
  let storageBackend: StorageBackendUsed = 'firebase';

  const driveToken = getInMemoryDriveToken();
  const useDrivePrimary = getPreferredStorageBackend() === 'google_drive';

  if (useDrivePrimary && !driveToken) {
    throw createDriveNotConnectedError('upload media assets');
  }

  const skipFirebase =
    useDrivePrimary || (firebaseBucketUnavailable && Boolean(driveToken));

  if (!skipFirebase) {
    const paths = buildStoragePaths();
    const mainPath = paths.siteMedia(input.file.name);
    const thumbPath = paths.siteMedia(`thumb-${input.file.name}`);

    let mainPct = 0;
    let thumbPct = 0;
    const emitTransferProgress = () => {
      emit(12 + (mainPct / 100) * 63 + (thumbPct / 100) * 17);
    };

    const [mainOutcome, thumbOutcome] = await Promise.allSettled([
      uploadBlobToStorage(mainPath, opt.blob, opt.mimeType, (p) => {
        mainPct = p;
        emitTransferProgress();
      }),
      uploadBlobToStorage(thumbPath, opt.thumbBlob, 'image/webp', (p) => {
        thumbPct = p;
        emitTransferProgress();
      }),
    ]);

    if (mainOutcome.status === 'fulfilled' && thumbOutcome.status === 'fulfilled') {
      url = mainOutcome.value;
      thumbnailUrl = thumbOutcome.value;
      storagePath = mainPath;
      thumbnailStoragePath = thumbPath;
      storageBackend = 'firebase';
    } else {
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

      if (isStorageBucketUnavailableError(reason)) {
        firebaseBucketUnavailable = true;
        if (driveToken) {
          const driveRes = await uploadOptimizedPairToDrive({
            token: driveToken,
            folderKey: input.projectId || 'media-library',
            fileName: input.file.name,
            mainBlob: opt.blob,
            mainMime: opt.mimeType,
            thumbBlob: opt.thumbBlob,
            makePublic: true,
            onProgress: emit,
          });
          url = driveRes.url;
          thumbnailUrl = driveRes.thumbnailUrl;
          storagePath = driveRes.storagePath;
          thumbnailStoragePath = driveRes.thumbnailStoragePath;
          storageBackend = 'google_drive';
        } else {
          throw reason;
        }
      } else {
        throw reason;
      }
    }
  } else if (driveToken) {
    const driveRes = await uploadOptimizedPairToDrive({
      token: driveToken,
      folderKey: input.projectId || 'media-library',
      fileName: input.file.name,
      mainBlob: opt.blob,
      mainMime: opt.mimeType,
      thumbBlob: opt.thumbBlob,
      makePublic: true,
      onProgress: emit,
    });
    url = driveRes.url;
    thumbnailUrl = driveRes.thumbnailUrl;
    storagePath = driveRes.storagePath;
    thumbnailStoragePath = driveRes.thumbnailStoragePath;
    storageBackend = 'google_drive';
  }

  emit(93);

  try {
    const id = await adminSaveMediaAsset({
      label: (input.label ?? defaultLabelFromFileName(input.file.name)).trim(),
      kind: input.kind,
      url,
      thumbnailUrl,
      storagePath,
      thumbnailStoragePath,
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
      thumbnailStoragePath,
      sha256,
      sizeBytes: opt.blob.size,
      mimeType: opt.mimeType,
      storageBackend,
    };
  } catch (err) {
    await Promise.allSettled([removeFromStorage(storagePath), removeFromStorage(thumbnailStoragePath)]);
    throw err;
  }
}

