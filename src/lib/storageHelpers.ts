import type { DocumentRecord, DocumentVisibility } from './types';

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];
export const ALLOWED_DOC_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
];

export const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB raw before optimization
export const MAX_VIDEO_BYTES = 80 * 1024 * 1024; // 80 MB video limit
export const MAX_DOC_BYTES = 25 * 1024 * 1024; // 25 MB document limit

export type StorageErrorKind =
  | 'not_activated'
  | 'unauthorized'
  | 'cors_or_network'
  | 'quota'
  | 'canceled'
  | 'unknown';

export interface StorageDiagnosticError {
  kind: StorageErrorKind;
  title: string;
  message: string;
  nextStep: string;
}

export function getDocumentStorageZone(visibility?: DocumentVisibility): DocumentVisibility {
  if (visibility === 'public' || visibility === 'restricted' || visibility === 'private') {
    return visibility;
  }
  return 'private';
}

export function isDocumentStoragePathAligned(
  storagePath: string | undefined,
  visibility: DocumentVisibility,
): boolean {
  if (!storagePath || !storagePath.trim()) return true;
  if (storagePath.trim().startsWith('gdrive://')) return true;
  const zone = getDocumentStorageZone(visibility);
  return new RegExp(`^projects/[^/]+/documents/${zone}/[^/]+$`).test(storagePath.trim());
}

export function detectStoragePathZone(storagePath?: string): DocumentVisibility | 'legacy' | 'none' {
  if (!storagePath || !storagePath.trim()) return 'none';
  if (storagePath.trim().startsWith('gdrive://')) return 'none';
  const match = storagePath.trim().match(/^projects\/[^/]+\/documents\/(public|restricted|private)\/[^/]+$/);
  if (match) return match[1] as DocumentVisibility;
  if (/^projects\/[^/]+\/documents\/[^/]+$/.test(storagePath.trim())) return 'legacy';
  return 'none';
}

export function requiresAuthenticatedStorageRead(
  docItem: Pick<DocumentRecord, 'visibility' | 'storagePath' | 'fileUrl'>,
): boolean {
  if (!docItem.storagePath) return false;
  if (docItem.storagePath.startsWith('gdrive://')) return false;
  return docItem.visibility !== 'public' || !docItem.fileUrl;
}

export function getAlbumStorageZone(visibility?: DocumentVisibility): DocumentVisibility {
  if (visibility === 'public' || visibility === 'restricted' || visibility === 'private') {
    return visibility;
  }
  return 'private';
}

export function detectAlbumStoragePathZone(storagePath?: string): DocumentVisibility | 'legacy' | 'none' {
  if (!storagePath || !storagePath.trim()) return 'none';
  const trimmed = storagePath.trim();
  if (trimmed.startsWith('gdrive://')) return 'none';
  const zoned = trimmed.match(/^projects\/[^/]+\/albums\/[^/]+\/(public|restricted|private)(?:\/thumbs)?\/[^/]+$/);
  if (zoned) return zoned[1] as DocumentVisibility;
  if (/^projects\/[^/]+\/albums\/[^/]+(?:\/thumbs)?\/[^/]+$/.test(trimmed)) return 'legacy';
  return 'none';
}

export function isAlbumStoragePathAligned(
  storagePath: string | undefined,
  visibility: DocumentVisibility,
): boolean {
  if (!storagePath || !storagePath.trim()) return true;
  if (storagePath.trim().startsWith('gdrive://')) return true;
  const zone = getAlbumStorageZone(visibility);
  return new RegExp(`^projects/[^/]+/albums/[^/]+/${zone}(?:/thumbs)?/[^/]+$`).test(storagePath.trim());
}

export function validateUploadSpec(
  kind: 'image' | 'video' | 'document',
  mimeType: string,
  sizeBytes: number,
  fileName = '',
): { ok: true } | { ok: false; error: string } {
  const normalizedMime = (mimeType || '').toLowerCase();
  const lowerName = fileName.toLowerCase();

  if (sizeBytes <= 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }

  if (kind === 'image') {
    if (!ALLOWED_IMAGE_TYPES.includes(normalizedMime)) {
      return { ok: false, error: 'Only JPG, JPEG, PNG, and WEBP image files are supported.' };
    }
    if (sizeBytes > MAX_IMAGE_BYTES) {
      return { ok: false, error: 'Image exceeds the 12 MB maximum upload size.' };
    }
    return { ok: true };
  }

  if (kind === 'video') {
    if (!ALLOWED_VIDEO_TYPES.includes(normalizedMime) && !/\.(mp4|webm|ogg|mov)$/.test(lowerName)) {
      return { ok: false, error: 'Only MP4, WebM, OGG, and MOV video files are supported.' };
    }
    if (sizeBytes > MAX_VIDEO_BYTES) {
      return { ok: false, error: 'Video exceeds the 80 MB maximum upload size.' };
    }
    return { ok: true };
  }

  const allowedDocExtension = /\.(pdf|doc|docx|xls|xlsx|txt|csv|md|png|jpe?g|webp)$/.test(lowerName);
  if (!ALLOWED_DOC_TYPES.includes(normalizedMime) && !allowedDocExtension) {
    return {
      ok: false,
      error: 'Unsupported document format. Use PDF, DOC/DOCX, XLS/XLSX, TXT, CSV, MD, or images.',
    };
  }
  if (sizeBytes > MAX_DOC_BYTES) {
    return { ok: false, error: 'Document exceeds the 25 MB maximum upload size.' };
  }
  return { ok: true };
}

export function classifyStorageError(err: unknown): StorageDiagnosticError {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  const lower = msg.toLowerCase();

  if (code === 'storage/canceled') {
    return {
      kind: 'canceled',
      title: 'Upload Canceled',
      message: 'The file transfer was canceled before completion.',
      nextStep: 'Retry the upload when ready.',
    };
  }

  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found' || lower.includes('404') || lower.includes('not found')) {
    return {
      kind: 'not_activated',
      title: 'Bucket Not Activated',
      message: 'Firebase Storage bucket was not found (HTTP 404).',
      nextStep: 'Open Firebase Console → Build → Storage, click Get Started to activate the bucket, then publish storage.rules.',
    };
  }

  if (code === 'storage/unauthorized' || code === 'storage/unauthenticated' || lower.includes('403') || lower.includes('permission')) {
    return {
      kind: 'unauthorized',
      title: 'Rules Denied Access',
      message: 'Storage security rules rejected this request.',
      nextStep: 'Publish the hardened storage.rules file in Firebase Console → Storage → Rules and confirm you are signed in as the verified Super Admin.',
    };
  }

  if (code === 'storage/quota-exceeded') {
    return {
      kind: 'quota',
      title: 'Storage Quota Exceeded',
      message: 'The Firebase Storage bucket has reached its configured quota.',
      nextStep: 'Review usage or remove unused assets in Firebase Console → Storage.',
    };
  }

  if (
    code === 'storage/retry-limit-exceeded' ||
    lower.includes('cors') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('preflight')
  ) {
    return {
      kind: 'cors_or_network',
      title: 'CORS or Network Blocked',
      message: 'Browser could not reach Firebase Storage due to CORS policy or connectivity.',
      nextStep: 'Apply storage.cors.json to your bucket using gsutil/gcloud, or verify your network connection and retry.',
    };
  }

  if (code === 'storage/unknown' && (lower.includes('bucket') || lower.includes('server'))) {
    return {
      kind: 'not_activated',
      title: 'Bucket Unavailable',
      message: 'Firebase Storage returned an unknown server error—the bucket may not be activated yet.',
      nextStep: 'Enable Storage in Firebase Console → Build → Storage and publish storage.rules.',
    };
  }

  return {
    kind: 'unknown',
    title: 'Storage Error',
    message: msg || 'Unexpected Firebase Storage error.',
    nextStep: 'Verify Firebase Storage is enabled, storage.rules is published, and your session is active.',
  };
}
