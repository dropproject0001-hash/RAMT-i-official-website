import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  getBlob,
  deleteObject,
} from 'firebase/storage';
import { storage } from './firebase';
import type { DocumentVisibility } from './types';
import {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  ALLOWED_DOC_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_DOC_BYTES,
  getDocumentStorageZone,
  getAlbumStorageZone,
  classifyStorageError,
  createDriveNotConnectedError,
  getPreferredStorageBackend,
  isDocumentStoragePath,
  isDriveNotConnectedError,
  isPublicStoragePath,
  type StorageErrorKind,
} from './storageHelpers';
import {
  buildDrivePublicDownloadUrl,
  buildDrivePublicImageUrl,
  ensureHubSubfolder,
  getInMemoryDriveToken,
  setDriveFileAnyoneRead,
  toGoogleDriveUri,
  uploadDriveFileWithProgress,
} from './googleDrive';

export {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  ALLOWED_DOC_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_DOC_BYTES,
};

export interface OptimizedImageResult {
  blob: Blob;
  thumbBlob: Blob;
  width: number;
  height: number;
  mimeType: string;
}

export interface StorageDocumentUploadResult {
  storagePath: string;
  fileUrl: string;
}

export type HealthStepStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped';

export interface StorageHealthStep {
  id: 'upload' | 'read' | 'cleanup';
  label: string;
  status: HealthStepStatus;
  detail?: string;
  durationMs?: number;
}

export interface StorageHealthResult {
  ok: boolean;
  statusKind?: StorageErrorKind;
  title: string;
  message: string;
  nextStep?: string;
  totalLatencyMs: number;
  checkedAt: string;
  steps: StorageHealthStep[];
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Image compression failed.'));
      },
      mimeType,
      quality,
    );
  });
}

export async function optimizeImageFile(
  file: File,
  maxDimension = 1800,
  thumbDimension = 520,
): Promise<OptimizedImageResult> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Only JPG, JPEG, PNG, and WEBP image files are supported.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 12 MB maximum upload size.');
  }

  const img = await loadImageElement(file);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const mainCanvas = document.createElement('canvas');
  mainCanvas.width = width;
  mainCanvas.height = height;
  const mainCtx = mainCanvas.getContext('2d');
  if (!mainCtx) throw new Error('Canvas context unavailable.');
  mainCtx.drawImage(img, 0, 0, width, height);

  const outputType = 'image/webp';
  const blob = await canvasToBlob(mainCanvas, outputType, 0.86);

  const tScale = Math.min(1, thumbDimension / Math.max(img.width, img.height));
  const tWidth = Math.max(1, Math.round(img.width * tScale));
  const tHeight = Math.max(1, Math.round(img.height * tScale));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = tWidth;
  thumbCanvas.height = tHeight;
  const thumbCtx = thumbCanvas.getContext('2d');
  if (!thumbCtx) throw new Error('Canvas context unavailable.');
  thumbCtx.drawImage(img, 0, 0, tWidth, tHeight);
  const thumbBlob = await canvasToBlob(thumbCanvas, 'image/webp', 0.76);

  return { blob, thumbBlob, width, height, mimeType: outputType };
}

export function sanitizeStorageFileName(name: string): string {
  const clean = name.toLowerCase().replace(/[^a-z0-9.\-_]/g, '-').replace(/-+/g, '-');
  return clean.slice(0, 80) || 'file';
}

function formatClassifiedError(err: unknown): Error {
  const info = classifyStorageError(err);
  const wrapped = new Error(`${info.title}: ${info.message} ${info.nextStep}`);
  if (typeof err === 'object' && err !== null && 'code' in err) {
    (wrapped as Error & { code?: unknown }).code = (err as { code?: unknown }).code;
  }
  return wrapped;
}

function putBlobRaw(
  storagePath: string,
  blob: Blob,
  contentType: string,
  onProgress?: (pct: number) => void,
): Promise<ReturnType<typeof ref>> {
  const storageRef = ref(storage, storagePath);
  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, blob, { contentType });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => {
        reject(err);
      },
      () => {
        resolve(task.snapshot.ref);
      },
    );
  });
}

function fileNameFromStoragePath(storagePath: string): string {
  const segments = (storagePath || '').split('/').filter(Boolean);
  return segments[segments.length - 1] || `upload-${Date.now()}`;
}

async function uploadSingleBlobToDrive(params: {
  token: string;
  storagePath: string;
  blob: Blob;
  contentType: string;
  makePublic: boolean;
  folderKind: 'mediaLibrary' | 'documents' | 'photoImports';
  onProgress?: (pct: number) => void;
}): Promise<{ fileId: string; storageUri: string; url: string }> {
  const folderId = await ensureHubSubfolder(params.token, params.folderKind);
  const fileName = fileNameFromStoragePath(params.storagePath);
  const uploaded = await uploadDriveFileWithProgress(
    params.token,
    params.blob,
    folderId,
    fileName,
    params.contentType || params.blob.type || 'application/octet-stream',
    { onProgress: params.onProgress },
  );
  if (params.makePublic) {
    await setDriveFileAnyoneRead(params.token, uploaded.id).catch((err) => {
      console.warn('Could not mark Drive file publicly readable:', err);
    });
  }
  const isImage = (params.contentType || params.blob.type || '').toLowerCase().startsWith('image/');
  const url = params.makePublic
    ? isImage
      ? buildDrivePublicImageUrl(uploaded.id, 1600)
      : buildDrivePublicDownloadUrl(uploaded.id)
    : '';
  return {
    fileId: uploaded.id,
    storageUri: toGoogleDriveUri(uploaded.id),
    url,
  };
}

function isNotActivatedError(err: unknown): boolean {
  return classifyStorageError(err).kind === 'not_activated';
}

export async function uploadBlobToStorage(
  storagePath: string,
  blob: Blob,
  contentType: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const driveToken = getInMemoryDriveToken();
  const makePublic = isPublicStoragePath(storagePath);
  const folderKind = isDocumentStoragePath(storagePath) ? 'documents' : 'mediaLibrary';

  if (getPreferredStorageBackend() === 'google_drive') {
    if (!driveToken) {
      throw createDriveNotConnectedError('upload media files');
    }
    const res = await uploadSingleBlobToDrive({
      token: driveToken,
      storagePath,
      blob,
      contentType,
      makePublic,
      folderKind,
      onProgress,
    });
    return res.url || (contentType.startsWith('image/') ? buildDrivePublicImageUrl(res.fileId, 1600) : buildDrivePublicDownloadUrl(res.fileId));
  }

  try {
    const uploadedRef = await putBlobRaw(storagePath, blob, contentType, onProgress);
    return await getDownloadURL(uploadedRef);
  } catch (err) {
    if (isNotActivatedError(err) && driveToken) {
      const res = await uploadSingleBlobToDrive({
        token: driveToken,
        storagePath,
        blob,
        contentType,
        makePublic,
        folderKind,
        onProgress,
      });
      return res.url || buildDrivePublicImageUrl(res.fileId, 1600);
    }
    if (isDriveNotConnectedError(err)) throw err;
    throw formatClassifiedError(err);
  }
}

export async function uploadDocumentToStorage(
  storagePath: string,
  blob: Blob,
  contentType: string,
  visibility: DocumentVisibility,
  onProgress?: (pct: number) => void,
): Promise<StorageDocumentUploadResult> {
  const driveToken = getInMemoryDriveToken();
  const makePublic = visibility === 'public';

  if (getPreferredStorageBackend() === 'google_drive') {
    if (!driveToken) {
      throw createDriveNotConnectedError('upload documents');
    }
    const res = await uploadSingleBlobToDrive({
      token: driveToken,
      storagePath,
      blob,
      contentType,
      makePublic,
      folderKind: 'documents',
      onProgress,
    });
    return {
      storagePath: res.storageUri,
      // Never generate public download links for private or restricted documents.
      fileUrl: makePublic ? buildDrivePublicDownloadUrl(res.fileId) : '',
    };
  }

  try {
    const uploadedRef = await putBlobRaw(storagePath, blob, contentType, onProgress);
    // Never generate tokenized public download URLs for private or restricted documents.
    const fileUrl = visibility === 'public' ? await getDownloadURL(uploadedRef) : '';
    return { storagePath, fileUrl };
  } catch (err) {
    if (isNotActivatedError(err) && driveToken) {
      const res = await uploadSingleBlobToDrive({
        token: driveToken,
        storagePath,
        blob,
        contentType,
        makePublic,
        folderKind: 'documents',
        onProgress,
      });
      return {
        storagePath: res.storageUri,
        fileUrl: makePublic ? buildDrivePublicDownloadUrl(res.fileId) : '',
      };
    }
    throw formatClassifiedError(err);
  }
}

export async function fetchStorageBlob(storagePath: string): Promise<Blob> {
  try {
    return await getBlob(ref(storage, storagePath));
  } catch (err) {
    throw formatClassifiedError(err);
  }
}

export async function relocateStorageDocument(
  oldPath: string,
  projectId: string,
  fileName: string,
  contentType: string,
  nextVisibility: DocumentVisibility,
): Promise<StorageDocumentUploadResult> {
  const blob = await fetchStorageBlob(oldPath);
  const resolvedType = contentType || blob.type || 'application/octet-stream';
  const nextPath = buildStoragePaths().projectDocument(projectId, fileName || 'document', nextVisibility);
  const uploaded = await uploadDocumentToStorage(nextPath, blob, resolvedType, nextVisibility);
  await removeFromStorage(oldPath);
  return uploaded;
}

export async function uploadAlbumBlobToStorage(
  storagePath: string,
  blob: Blob,
  contentType: string,
  visibility: DocumentVisibility,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const driveToken = getInMemoryDriveToken();
  const makePublic = visibility === 'public';

  if (getPreferredStorageBackend() === 'google_drive') {
    if (!driveToken) {
      throw createDriveNotConnectedError('upload album photos');
    }
    const res = await uploadSingleBlobToDrive({
      token: driveToken,
      storagePath,
      blob,
      contentType,
      makePublic,
      folderKind: 'photoImports',
      onProgress,
    });
    return makePublic ? buildDrivePublicImageUrl(res.fileId, 1600) : res.storageUri;
  }

  try {
    const uploadedRef = await putBlobRaw(storagePath, blob, contentType, onProgress);
    if (visibility === 'public') {
      return await getDownloadURL(uploadedRef);
    }
    return `storage://${storagePath}`;
  } catch (err) {
    if (isNotActivatedError(err) && driveToken) {
      const res = await uploadSingleBlobToDrive({
        token: driveToken,
        storagePath,
        blob,
        contentType,
        makePublic,
        folderKind: 'photoImports',
        onProgress,
      });
      return makePublic ? buildDrivePublicImageUrl(res.fileId, 1600) : res.storageUri;
    }
    throw formatClassifiedError(err);
  }
}

export async function relocateAlbumPhotoAssets(input: {
  oldStoragePath?: string;
  oldThumbPath?: string;
  projectId: string;
  albumId: string;
  fileName: string;
  nextVisibility: DocumentVisibility;
}): Promise<{
  storagePath: string;
  thumbnailStoragePath?: string;
  url: string;
  thumbnailUrl?: string;
}> {
  if (!input.oldStoragePath || input.oldStoragePath.startsWith('gdrive://')) {
    return {
      storagePath: input.oldStoragePath || '',
      thumbnailStoragePath: input.oldThumbPath,
      url: '',
      thumbnailUrl: undefined,
    };
  }
  const paths = buildStoragePaths();
  const mainBlob = await fetchStorageBlob(input.oldStoragePath);
  const nextMainPath = paths.albumPhoto(input.projectId, input.albumId, input.fileName, input.nextVisibility);
  const nextMainUrl = await uploadAlbumBlobToStorage(
    nextMainPath,
    mainBlob,
    mainBlob.type || 'image/webp',
    input.nextVisibility,
  );

  let nextThumbPath: string | undefined;
  let nextThumbUrl: string | undefined;
  if (input.oldThumbPath && !input.oldThumbPath.startsWith('gdrive://')) {
    try {
      const thumbBlob = await fetchStorageBlob(input.oldThumbPath);
      nextThumbPath = paths.albumThumb(input.projectId, input.albumId, input.fileName, input.nextVisibility);
      nextThumbUrl = await uploadAlbumBlobToStorage(
        nextThumbPath,
        thumbBlob,
        thumbBlob.type || 'image/webp',
        input.nextVisibility,
      );
    } catch (err) {
      console.warn('Thumbnail relocation skipped:', err);
    }
  }

  await Promise.allSettled([
    removeFromStorage(input.oldStoragePath),
    input.oldThumbPath ? removeFromStorage(input.oldThumbPath) : Promise.resolve(),
  ]);

  return {
    storagePath: nextMainPath,
    thumbnailStoragePath: nextThumbPath,
    url: nextMainUrl,
    thumbnailUrl: nextThumbUrl,
  };
}

export async function removeFromStorage(storagePath?: string): Promise<void> {
  if (!storagePath || storagePath.startsWith('gdrive://')) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    console.warn('Storage delete skipped:', err);
  }
}

export function buildStoragePaths() {
  return {
    projectLogo: (projectId: string, fileName: string) =>
      `projects/${projectId}/logos/${Date.now()}-${sanitizeStorageFileName(fileName)}.webp`,
    projectBanner: (projectId: string, fileName: string) =>
      `projects/${projectId}/banners/${Date.now()}-${sanitizeStorageFileName(fileName)}.webp`,
    projectVideo: (projectId: string, fileName: string) =>
      `projects/${projectId}/videos/${Date.now()}-${sanitizeStorageFileName(fileName)}`,
    albumPhoto: (projectId: string, albumId: string, fileName: string, visibility: DocumentVisibility = 'private') => {
      const zone = getAlbumStorageZone(visibility);
      const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return `projects/${projectId}/albums/${albumId}/${zone}/${unique}-${sanitizeStorageFileName(fileName)}.webp`;
    },
    albumThumb: (projectId: string, albumId: string, fileName: string, visibility: DocumentVisibility = 'private') => {
      const zone = getAlbumStorageZone(visibility);
      const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return `projects/${projectId}/albums/${albumId}/${zone}/thumbs/${unique}-${sanitizeStorageFileName(fileName)}.webp`;
    },
    projectDocument: (projectId: string, fileName: string, visibility: DocumentVisibility = 'private') => {
      const zone = getDocumentStorageZone(visibility);
      return `projects/${projectId}/documents/${zone}/${Date.now()}-${sanitizeStorageFileName(fileName)}`;
    },
    siteBranding: (fileName: string) =>
      `site/branding/${Date.now()}-${sanitizeStorageFileName(fileName)}.webp`,
    siteBanner: (fileName: string) =>
      `site/banners/${Date.now()}-${sanitizeStorageFileName(fileName)}.webp`,
    siteMedia: (fileName: string) => {
      const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return `site/media/${unique}-${sanitizeStorageFileName(fileName)}.webp`;
    },
    healthcheckProbe: (fileName = 'probe.txt') =>
      `_healthcheck/${Date.now()}-${sanitizeStorageFileName(fileName)}`,
  };
}

export async function runStorageHealthCheck(
  onStep?: (steps: StorageHealthStep[]) => void,
): Promise<StorageHealthResult> {
  const startTotal = performance.now();
  const steps: StorageHealthStep[] = [
    { id: 'upload', label: 'Upload Probe', status: 'pending' },
    { id: 'read', label: 'Authenticated Read-Back', status: 'pending' },
    { id: 'cleanup', label: 'Cleanup Probe', status: 'pending' },
  ];
  const emit = () => {
    onStep?.(steps.map((s) => ({ ...s })));
  };

  const probePath = buildStoragePaths().healthcheckProbe('health-probe.txt');
  const probePayload = `pih-storage-probe:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`;
  const probeBlob = new Blob([probePayload], { type: 'text/plain' });
  const probeRef = ref(storage, probePath);

  let uploadSucceeded = false;
  let primaryError: unknown = null;

  try {
    steps[0].status = 'running';
    emit();
    const t0 = performance.now();
    await putBlobRaw(probePath, probeBlob, 'text/plain');
    uploadSucceeded = true;
    steps[0].status = 'passed';
    steps[0].durationMs = Math.round(performance.now() - t0);
    steps[0].detail = `Wrote ${probeBlob.size} B to _healthcheck/`;
    emit();

    steps[1].status = 'running';
    emit();
    const t1 = performance.now();
    const readBlob = await getBlob(probeRef);
    const readText = await readBlob.text();
    if (readText !== probePayload) {
      throw new Error('Read-back payload mismatch.');
    }
    steps[1].status = 'passed';
    steps[1].durationMs = Math.round(performance.now() - t1);
    steps[1].detail = 'Verified exact byte match via getBlob()';
    emit();
  } catch (err) {
    primaryError = err;
    const classified = classifyStorageError(err);
    const activeIndex = steps[0].status === 'running' ? 0 : 1;
    steps[activeIndex].status = 'failed';
    steps[activeIndex].detail = classified.message;
    if (activeIndex === 0) {
      steps[1].status = 'skipped';
      steps[1].detail = 'Skipped because upload probe failed.';
    }
    emit();
  } finally {
    if (uploadSucceeded) {
      steps[2].status = 'running';
      emit();
      const t2 = performance.now();
      try {
        await deleteObject(probeRef);
        steps[2].status = 'passed';
        steps[2].durationMs = Math.round(performance.now() - t2);
        steps[2].detail = 'Temporary probe removed.';
      } catch (cleanupErr) {
        if (!primaryError) primaryError = cleanupErr;
        const classified = classifyStorageError(cleanupErr);
        steps[2].status = 'failed';
        steps[2].detail = classified.message;
      }
      emit();
    } else {
      steps[2].status = 'skipped';
      steps[2].detail = 'No probe file created.';
      emit();
    }
  }

  const totalLatencyMs = Math.round(performance.now() - startTotal);
  const checkedAt = new Date().toISOString();

  if (primaryError) {
    const classified = classifyStorageError(primaryError);
    return {
      ok: false,
      statusKind: classified.kind,
      title: classified.title,
      message: classified.message,
      nextStep: classified.nextStep,
      totalLatencyMs,
      checkedAt,
      steps,
    };
  }

  return {
    ok: true,
    title: 'Bucket Healthy',
    message: 'Upload, authenticated read-back, and cleanup probes passed against Firebase Storage.',
    totalLatencyMs,
    checkedAt,
    steps,
  };
}
