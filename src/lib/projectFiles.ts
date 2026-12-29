import {
  ensureProjectVaultFolder,
  toGoogleDriveUri,
  uploadDriveFileWithProgress,
} from './googleDrive';
import type {
  ProjectAlbumEntryRecord,
  ProjectFileCategory,
  ProjectFileRecord,
  ProjectFileVersionRecord,
  ProjectRecord,
  ProjectTimelineEventRecord,
  ProjectVisibilityTier,
} from './types';

export const MAX_PROJECT_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB per artifact

export const BINARY_PROTECTED_EXTENSIONS = new Set([
  'bin',
  'dat',
  'hex',
  'zip',
  'tar',
  'gz',
  '7z',
  'rar',
  'rom',
  'ecu',
  's19',
  'ori',
  'mod',
]);

export const VISUAL_ALBUM_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'mp4',
  'webm',
  'mov',
  'pdf',
]);

export function getFileExtension(filename: string): string {
  const clean = filename.trim();
  const idx = clean.lastIndexOf('.');
  if (idx <= 0 || idx === clean.length - 1) return '';
  return clean.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
}

export function isBinaryProtectedFile(filename: string): boolean {
  return BINARY_PROTECTED_EXTENSIONS.has(getFileExtension(filename));
}

export function isVisualAlbumCandidate(filename: string, mimeType = '', category?: ProjectFileCategory): boolean {
  if (isBinaryProtectedFile(filename)) return false;
  if (category === 'binary_ecu' || category === 'archive') return false;
  const mime = mimeType.toLowerCase();
  const ext = getFileExtension(filename);
  if (mime.startsWith('image/') || mime.startsWith('video/') || mime === 'application/pdf') {
    return true;
  }
  return VISUAL_ALBUM_EXTENSIONS.has(ext);
}

export function validateProjectUploadFile(file: {
  name: string;
  size: number;
  type?: string;
}): { ok: boolean; error?: string; extension: string; isBinaryProtected: boolean } {
  const name = file.name.trim();
  const extension = getFileExtension(name);
  const isBinaryProtected = isBinaryProtectedFile(name);

  if (!name || name.length > 260) {
    return {
      ok: false,
      error: 'Filename must be between 1 and 260 characters.',
      extension,
      isBinaryProtected,
    };
  }
  if (file.size <= 0) {
    return {
      ok: false,
      error: `${name} is empty (0 bytes) and cannot be archived.`,
      extension,
      isBinaryProtected,
    };
  }
  if (file.size > MAX_PROJECT_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `${name} exceeds the 50 MB workspace limit per upload.`,
      extension,
      isBinaryProtected,
    };
  }

  return {
    ok: true,
    extension,
    isBinaryProtected,
  };
}

export async function computeBytesSha256(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const subtle =
    typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle
      ? globalThis.crypto.subtle
      : null;

  if (!subtle) {
    throw new Error('Web Crypto SHA-256 digest API is unavailable in this environment.');
  }

  // Copy into a fresh ArrayBuffer so TypeScript/SubtleCrypto always accept a pure BufferSource
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  const digest = await subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeFileSha256(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  return computeBytesSha256(buffer);
}

export function findDuplicateBySha256(
  sha256: string,
  existingFiles: Array<{ fileId: string; projectId: string; checksumSha256: string; originalFilename: string }>,
): { fileId: string; projectId: string; originalFilename: string } | null {
  const target = sha256.trim().toLowerCase();
  if (!target) return null;
  const hit = existingFiles.find((f) => f.checksumSha256.toLowerCase() === target);
  return hit
    ? {
        fileId: hit.fileId,
        projectId: hit.projectId,
        originalFilename: hit.originalFilename,
      }
    : null;
}

export interface SafeFilePreviewExtract {
  previewTextSnippet: string;
  imageBase64?: string;
  imageMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  localPreviewUrl?: string;
}

const TEXT_SAFE_EXTENSIONS = new Set(['txt', 'md', 'json', 'csv', 'log', 'ini', 'yaml', 'yml']);

export async function extractSafeFilePreview(file: File): Promise<SafeFilePreviewExtract> {
  const ext = getFileExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  // Strictly avoid interpreting protected binaries/ECU files as text
  if (isBinaryProtectedFile(file.name)) {
    return { previewTextSnippet: '' };
  }

  if ((mime.startsWith('text/') || TEXT_SAFE_EXTENSIONS.has(ext)) && file.size <= 512 * 1024) {
    try {
      const text = await file.text();
      return { previewTextSnippet: text.slice(0, 3200) };
    } catch {
      return { previewTextSnippet: '' };
    }
  }

  if (
    (mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp') &&
    file.size <= 450 * 1024
  ) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);
      const localPreviewUrl = URL.createObjectURL(file);
      return {
        previewTextSnippet: '',
        imageBase64: base64,
        imageMimeType: mime as 'image/jpeg' | 'image/png' | 'image/webp',
        localPreviewUrl,
      };
    } catch {
      return { previewTextSnippet: '' };
    }
  }

  if (mime.startsWith('image/') || mime.startsWith('video/') || mime === 'application/pdf') {
    return {
      previewTextSnippet: '',
      localPreviewUrl: URL.createObjectURL(file),
    };
  }

  return { previewTextSnippet: '' };
}

// ─── Storage Abstraction Layer (Module 11) ──────────────────────────────────
export interface ProjectUploadTransferResult {
  storageProvider: 'google_drive' | 'external_ref';
  storageRef: string;
  driveFileId?: string;
  driveFolderId?: string;
  webViewLink?: string;
}

export interface ProjectStorageAdapter {
  readonly providerName: 'google_drive' | 'external_ref';
  uploadArtifact: (params: {
    file: File;
    projectTitle: string;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  }) => Promise<ProjectUploadTransferResult>;
}

export class GoogleDriveStorageAdapter implements ProjectStorageAdapter {
  public readonly providerName = 'google_drive' as const;
  constructor(private readonly accessToken: string) {}

  public async uploadArtifact(params: {
    file: File;
    projectTitle: string;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  }): Promise<ProjectUploadTransferResult> {
    const folderTree = await ensureProjectVaultFolder(this.accessToken, params.projectTitle);
    const uploaded = await uploadDriveFileWithProgress(
      this.accessToken,
      params.file,
      folderTree.projectFolderId,
      params.file.name,
      params.file.type || 'application/octet-stream',
      {
        onProgress: params.onProgress,
        signal: params.signal,
      },
    );
    return {
      storageProvider: 'google_drive',
      storageRef: toGoogleDriveUri(uploaded.id),
      driveFileId: uploaded.id,
      driveFolderId: folderTree.projectFolderId,
      webViewLink: uploaded.webViewLink,
    };
  }
}

export class MetadataRefStorageAdapter implements ProjectStorageAdapter {
  public readonly providerName = 'external_ref' as const;
  constructor(private readonly userId: string) {}

  public async uploadArtifact(params: {
    file: File;
    projectTitle: string;
    onProgress?: (percent: number) => void;
  }): Promise<ProjectUploadTransferResult> {
    params.onProgress?.(45);
    const slugProj = params.projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'project';
    const ref = `ramt-vault://${slugProj}/${this.userId.slice(0, 12)}/${Date.now()}/${encodeURIComponent(params.file.name)}`;
    params.onProgress?.(100);
    return {
      storageProvider: 'external_ref',
      storageRef: ref,
    };
  }
}

// ─── API Response Types matching /api/files/classify & summarize-update ─────
export interface FileClassificationResult {
  formatSummary: string;
  probableProjectId: string;
  projectMatchConfidence: number;
  category: ProjectFileCategory;
  suggestedFilename: string;
  extractedVersion: string;
  duplicateOfFileId: string;
  conciseDescription: string;
  recommendedDestination: string;
  rationale: string;
  shouldAutoAttach: boolean;
  requiresAdminApproval: boolean;
  isBinaryProtected: boolean;
  visualAlbumEligible: boolean;
  aiRoutedModelId: string;
  aiQueued: boolean;
  queueJob?: { jobId: string; status: string };
  routingSelectionReason: string;
}

export interface ProjectUpdateSummaryResult {
  proposedTitle: string;
  technicalSummary: string;
  suggestedStage: 'Concept' | 'In Development' | 'Prototype' | 'Release Candidate' | 'Production' | 'Maintenance';
  queued: boolean;
  modelId: string;
}

// ─── RBAC & Intelligent Global Search (Module 10) ───────────────────────────
export interface WorkspaceAccessContext {
  uid?: string | null;
  isSuperAdmin: boolean;
  hasActiveChatOrProSub: boolean;
  isProMember: boolean;
}

export function canUserViewVisibility(
  visibility: ProjectVisibilityTier,
  ownerId: string | undefined,
  ctx: WorkspaceAccessContext,
): boolean {
  if (ctx.isSuperAdmin) return true;
  if (ctx.uid && ownerId && ctx.uid === ownerId) return true;
  if (visibility === 'public') return true;
  if (visibility === 'member') return ctx.hasActiveChatOrProSub;
  if (visibility === 'pro_member') return ctx.isProMember;
  // 'internal' and 'restricted' stay hidden from regular members unless uploader or admin
  return false;
}

export interface ProjectSearchFilter {
  query?: string;
  projectId?: string;
  category?: ProjectFileCategory | 'all';
  fileExtension?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface ProjectSearchHits {
  projects: ProjectRecord[];
  files: ProjectFileRecord[];
  albumEntries: ProjectAlbumEntryRecord[];
  timelineEvents: ProjectTimelineEventRecord[];
  versions: ProjectFileVersionRecord[];
}

function toMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return (val as { seconds: number }).seconds * 1000;
  }
  return null;
}

export function searchProjectWorkspace(
  catalog: {
    projects: ProjectRecord[];
    files: ProjectFileRecord[];
    albumEntries: ProjectAlbumEntryRecord[];
    timelineEvents: ProjectTimelineEventRecord[];
    versions: ProjectFileVersionRecord[];
  },
  filter: ProjectSearchFilter,
  access: WorkspaceAccessContext,
): ProjectSearchHits {
  const q = (filter.query || '').trim().toLowerCase();
  const extFilter = (filter.fileExtension || '').trim().toLowerCase().replace(/^\./, '');
  const fromMs = filter.dateFrom ? Date.parse(filter.dateFrom) : null;
  const toMsLimit = filter.dateTo ? Date.parse(filter.dateTo) + 86_400_000 : null;

  const matchesDate = (ts: unknown) => {
    if (!fromMs && !toMsLimit) return true;
    const ms = toMs(ts);
    if (!ms) return true;
    if (fromMs && ms < fromMs) return false;
    if (toMsLimit && ms > toMsLimit) return false;
    return true;
  };

  const projects = catalog.projects.filter((p) => {
    if (filter.projectId && filter.projectId !== 'all' && p.id !== filter.projectId) return false;
    if (!q) return true;
    const hay = `${p.title} ${p.categoryName} ${p.tagline || ''} ${p.shortDescription} ${p.versionLabel || ''} ${p.ownerName || ''}`.toLowerCase();
    return hay.includes(q);
  });

  const files = catalog.files.filter((f) => {
    if (!canUserViewVisibility(f.visibility, f.uploaderId, access)) return false;
    if (filter.projectId && filter.projectId !== 'all' && f.projectId !== filter.projectId) return false;
    if (filter.category && filter.category !== 'all' && f.category !== filter.category) return false;
    if (extFilter && (f.fileExtension || getFileExtension(f.originalFilename)) !== extFilter) return false;
    if (!matchesDate(f.uploadedAt || f.createdAt)) return false;
    if (!q) return true;
    const hay = `${f.originalFilename} ${f.suggestedTitle || ''} ${f.category} ${f.aiDescription || ''} ${f.aiExtractedVersion || ''} ${f.checksumSha256} ${f.projectTitle || ''} ${f.uploaderName}`.toLowerCase();
    return hay.includes(q);
  });

  const albumEntries = catalog.albumEntries.filter((a) => {
    if (!canUserViewVisibility(a.visibility, a.uploadedBy, access)) return false;
    if (!access.isSuperAdmin && a.publicationStatus !== 'published' && a.uploadedBy !== access.uid) return false;
    if (filter.projectId && filter.projectId !== 'all' && a.projectId !== filter.projectId) return false;
    if (!matchesDate(a.createdAt)) return false;
    if (!q) return true;
    const hay = `${a.title} ${a.description || ''} ${a.projectVersion || ''} ${a.developmentStage} ${a.projectTitle || ''}`.toLowerCase();
    return hay.includes(q);
  });

  const timelineEvents = catalog.timelineEvents.filter((ev) => {
    if (!canUserViewVisibility(ev.visibility, ev.actorId, access)) return false;
    if (filter.projectId && filter.projectId !== 'all' && ev.projectId !== filter.projectId) return false;
    if (!matchesDate(ev.createdAt)) return false;
    if (!q) return true;
    const hay = `${ev.title} ${ev.description || ''} ${ev.actorName}`.toLowerCase();
    return hay.includes(q);
  });

  const allowedFileIds = new Set(files.map((f) => f.fileId));
  const versions = catalog.versions.filter((v) => {
    if (!access.isSuperAdmin && !access.hasActiveChatOrProSub && v.uploadedBy !== access.uid) return false;
    if (filter.projectId && filter.projectId !== 'all' && v.projectId !== filter.projectId) return false;
    if (q && !allowedFileIds.has(v.fileId)) {
      const hay = `${v.originalFilename} ${v.checksumSha256} ${v.changeSummary || ''} v${v.versionNumber}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  return { projects, files, albumEntries, timelineEvents, versions };
}
