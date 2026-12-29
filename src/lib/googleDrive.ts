/**
 * Client-side Google Drive REST v3 helper & pure utilities.
 *
 * Security notes:
 * - OAuth access tokens are cached strictly IN MEMORY (never localStorage or sessionStorage).
 * - Public Hub routes never call these helpers; only Super Admin HQ mounts GoogleDriveProvider.
 */

export const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
export const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const DRIVE_HUB_ROOT_NAME = 'RAMTi Innovation Hub';

export const DRIVE_SUBFOLDER_NAMES = {
  mediaLibrary: 'Media Library',
  photoImports: 'Photo Imports',
  documents: 'Documents',
  backups: 'Backups',
} as const;

export const GDRIVE_URI_PREFIX = 'gdrive://';

export type DriveFileKind = 'folder' | 'image' | 'document' | 'json' | 'other';
export type DriveFilterKind = 'all' | 'images' | 'documents' | 'json';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  createdTime?: string;
  parents?: string[];
  webViewLink?: string;
  webContentLink?: string;
  thumbnailLink?: string;
  iconLink?: string;
  trashed?: boolean;
}

export interface DriveHubFolderTree {
  rootId: string;
  mediaLibraryId: string;
  photoImportsId: string;
  documentsId: string;
  backupsId: string;
}

export interface DriveApiErrorInfo {
  status: number;
  requiresReconnect: boolean;
  message: string;
}

export class DriveApiError extends Error {
  status: number;
  requiresReconnect: boolean;

  constructor(info: DriveApiErrorInfo) {
    super(info.message);
    this.name = 'DriveApiError';
    this.status = info.status;
    this.requiresReconnect = info.requiresReconnect;
  }
}

// ─── In-memory OAuth token store (NEVER persisted to web storage) ───────────
let inMemoryAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

export function setInMemoryDriveToken(token: string | null): void {
  inMemoryAccessToken = token && token.trim() ? token.trim() : null;
  for (const listener of tokenListeners) {
    listener(inMemoryAccessToken);
  }
}

export function getInMemoryDriveToken(): string | null {
  return inMemoryAccessToken;
}

export function clearInMemoryDriveToken(): void {
  setInMemoryDriveToken(null);
}

export function subscribeDriveToken(listener: (token: string | null) => void): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

// ─── Pure Helpers (unit-tested via node:test) ────────────────────────────────

export function isGoogleDrivePath(storagePath?: string | null): boolean {
  return Boolean(storagePath && storagePath.startsWith(GDRIVE_URI_PREFIX));
}

export function extractDriveFileId(storagePath?: string | null): string | null {
  if (!isGoogleDrivePath(storagePath)) return null;
  const id = storagePath!.slice(GDRIVE_URI_PREFIX.length).trim();
  return id ? id : null;
}

export function toGoogleDriveUri(fileId: string): string {
  return `${GDRIVE_URI_PREFIX}${fileId.trim()}`;
}

export function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function classifyDriveFileKind(mimeType = '', fileName = ''): DriveFileKind {
  const mime = mimeType.toLowerCase();
  const lower = fileName.toLowerCase();

  if (mime === DRIVE_FOLDER_MIME) return 'folder';
  if (mime.startsWith('image/') || /\.(jpe?g|png|webp|gif|svg)$/.test(lower)) return 'image';
  if (mime === 'application/json' || lower.endsWith('.json')) return 'json';
  if (
    mime === 'application/pdf' ||
    mime === 'application/vnd.google-apps.document' ||
    mime === 'application/vnd.google-apps.spreadsheet' ||
    mime === 'application/vnd.google-apps.presentation' ||
    mime.includes('wordprocessingml') ||
    mime.includes('spreadsheetml') ||
    mime === 'application/msword' ||
    mime === 'application/vnd.ms-excel' ||
    mime.startsWith('text/') ||
    /\.(pdf|docx?|xlsx?|csv|txt|md)$/.test(lower)
  ) {
    return 'document';
  }
  return 'other';
}

export function formatDriveBytes(size?: string | number): string {
  const n = typeof size === 'string' ? Number(size) : size;
  if (!n || !Number.isFinite(n) || n <= 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function mapDriveApiError(status: number, bodyText = ''): DriveApiErrorInfo {
  let detail = '';
  if (bodyText) {
    try {
      const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
      detail = parsed?.error?.message || '';
    } catch {
      detail = bodyText.slice(0, 180);
    }
  }

  if (status === 401) {
    return {
      status,
      requiresReconnect: true,
      message: 'Google Drive session expired. Please reconnect your Google account to continue.',
    };
  }
  if (status === 403) {
    return {
      status,
      requiresReconnect: false,
      message: detail || 'Google Drive denied access to this file or scope. Confirm the authorized Super Admin account is signed in.',
    };
  }
  if (status === 404) {
    return {
      status,
      requiresReconnect: false,
      message: 'The requested Google Drive file or folder was not found.',
    };
  }
  if (status === 429) {
    return {
      status,
      requiresReconnect: false,
      message: 'Google Drive rate limit reached. Wait a moment and retry.',
    };
  }
  return {
    status,
    requiresReconnect: false,
    message: detail || `Google Drive API request failed (HTTP ${status}).`,
  };
}

export function buildDriveFolderQuery(opts: {
  parentId?: string;
  query?: string;
  kind?: DriveFilterKind;
  includeFoldersWhenFiltered?: boolean;
}): string {
  const parts: string[] = ['trashed = false'];
  if (opts.parentId) {
    parts.push(`'${escapeDriveQuery(opts.parentId)}' in parents`);
  }
  const q = opts.query?.trim();
  if (q) {
    parts.push(`name contains '${escapeDriveQuery(q)}'`);
  }

  const kind = opts.kind || 'all';
  const includeFolders = opts.includeFoldersWhenFiltered !== false;
  if (kind !== 'all') {
    const typeClauses: string[] = [];
    if (includeFolders) {
      typeClauses.push(`mimeType = '${DRIVE_FOLDER_MIME}'`);
    }
    if (kind === 'images') {
      typeClauses.push("mimeType contains 'image/'");
    } else if (kind === 'documents') {
      typeClauses.push(
        "mimeType = 'application/pdf'",
        "mimeType = 'application/vnd.google-apps.document'",
        "mimeType = 'application/vnd.google-apps.spreadsheet'",
        "mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'",
        "mimeType = 'application/msword'",
        "mimeType contains 'text/'",
      );
    } else if (kind === 'json') {
      typeClauses.push("mimeType = 'application/json'", "name contains '.json'");
    }
    if (typeClauses.length > 0) {
      parts.push(`(${typeClauses.join(' or ')})`);
    }
  }

  return parts.join(' and ');
}

export function buildBackupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}`;
  return `innovation-hub-backup-${stamp}.json`;
}

// ─── REST v3 Client ──────────────────────────────────────────────────────────

const FILE_FIELDS =
  'id,name,mimeType,size,modifiedTime,createdTime,parents,webViewLink,webContentLink,thumbnailLink,iconLink,trashed';

async function driveFetch(token: string, url: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const resp = await fetch(url, { ...init, headers });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    const info = mapDriveApiError(resp.status, text);
    if (info.requiresReconnect) {
      clearInMemoryDriveToken();
    }
    throw new DriveApiError(info);
  }
  return resp;
}

async function findFolderByName(
  token: string,
  name: string,
  parentId?: string,
): Promise<DriveFileItem | null> {
  const clauses = [
    `name = '${escapeDriveQuery(name)}'`,
    `mimeType = '${DRIVE_FOLDER_MIME}'`,
    'trashed = false',
  ];
  if (parentId) {
    clauses.push(`'${escapeDriveQuery(parentId)}' in parents`);
  }
  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: `files(${FILE_FIELDS})`,
    pageSize: '10',
    orderBy: 'createdTime asc',
    supportsAllDrives: 'true',
  });
  const resp = await driveFetch(token, `${DRIVE_API_BASE}/files?${params.toString()}`);
  const data = (await resp.json()) as { files?: DriveFileItem[] };
  return data.files?.[0] || null;
}

export async function createDriveFolder(
  token: string,
  name: string,
  parentId?: string,
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: name.trim(),
    mimeType: DRIVE_FOLDER_MIME,
  };
  if (parentId) {
    metadata.parents = [parentId];
  }
  const params = new URLSearchParams({ fields: FILE_FIELDS });
  const resp = await driveFetch(token, `${DRIVE_API_BASE}/files?${params.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(metadata),
  });
  return (await resp.json()) as DriveFileItem;
}

export async function ensureHubFolderTree(token: string): Promise<DriveHubFolderTree> {
  let root = await findFolderByName(token, DRIVE_HUB_ROOT_NAME);
  if (!root) {
    root = await createDriveFolder(token, DRIVE_HUB_ROOT_NAME);
  }

  const ensureChild = async (name: string): Promise<string> => {
    const existing = await findFolderByName(token, name, root!.id);
    if (existing) return existing.id;
    const created = await createDriveFolder(token, name, root!.id);
    return created.id;
  };

  const [mediaLibraryId, photoImportsId, documentsId, backupsId] = await Promise.all([
    ensureChild(DRIVE_SUBFOLDER_NAMES.mediaLibrary),
    ensureChild(DRIVE_SUBFOLDER_NAMES.photoImports),
    ensureChild(DRIVE_SUBFOLDER_NAMES.documents),
    ensureChild(DRIVE_SUBFOLDER_NAMES.backups),
  ]);

  return {
    rootId: root.id,
    mediaLibraryId,
    photoImportsId,
    documentsId,
    backupsId,
  };
}

export async function listDriveFiles(
  token: string,
  opts: {
    parentId?: string;
    query?: string;
    kind?: DriveFilterKind;
    includeFoldersWhenFiltered?: boolean;
    pageToken?: string;
    pageSize?: number;
  } = {},
): Promise<{ files: DriveFileItem[]; nextPageToken?: string }> {
  const q = buildDriveFolderQuery({
    parentId: opts.parentId,
    query: opts.query,
    kind: opts.kind,
    includeFoldersWhenFiltered: opts.includeFoldersWhenFiltered,
  });
  const params = new URLSearchParams({
    q,
    fields: `nextPageToken,files(${FILE_FIELDS})`,
    pageSize: String(opts.pageSize || 50),
    orderBy: 'folder,modifiedTime desc',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  if (opts.pageToken) {
    params.set('pageToken', opts.pageToken);
  }
  const resp = await driveFetch(token, `${DRIVE_API_BASE}/files?${params.toString()}`);
  const data = (await resp.json()) as { files?: DriveFileItem[]; nextPageToken?: string };
  return {
    files: data.files || [],
    nextPageToken: data.nextPageToken,
  };
}

export async function uploadDriveFile(
  token: string,
  file: Blob,
  parentId: string,
  fileName: string,
  mimeType?: string,
): Promise<DriveFileItem> {
  const resolvedMime = mimeType || file.type || 'application/octet-stream';
  const metadata = {
    name: fileName,
    parents: parentId ? [parentId] : undefined,
    mimeType: resolvedMime,
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file, fileName);

  const params = new URLSearchParams({
    uploadType: 'multipart',
    fields: FILE_FIELDS,
  });
  const resp = await driveFetch(token, `${DRIVE_UPLOAD_BASE}/files?${params.toString()}`, {
    method: 'POST',
    body: form,
  });
  return (await resp.json()) as DriveFileItem;
}

export async function renameDriveFile(
  token: string,
  fileId: string,
  newName: string,
): Promise<DriveFileItem> {
  const params = new URLSearchParams({ fields: FILE_FIELDS });
  const resp = await driveFetch(
    token,
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim() }),
    },
  );
  return (await resp.json()) as DriveFileItem;
}

export async function trashDriveFile(token: string, fileId: string): Promise<DriveFileItem> {
  const params = new URLSearchParams({ fields: FILE_FIELDS });
  const resp = await driveFetch(
    token,
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    },
  );
  return (await resp.json()) as DriveFileItem;
}

export async function downloadDriveFileBlob(
  token: string,
  fileId: string,
  exportMimeType?: string,
): Promise<Blob> {
  const url = exportMimeType
    ? `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent(exportMimeType)}`
    : `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`;
  const resp = await driveFetch(token, url);
  return await resp.blob();
}

export async function downloadDriveFileText(token: string, fileId: string): Promise<string> {
  const blob = await downloadDriveFileBlob(token, fileId);
  return await blob.text();
}

export async function driveFileToFileObject(token: string, item: DriveFileItem): Promise<File> {
  const blob = await downloadDriveFileBlob(token, item.id);
  const resolvedType = item.mimeType || blob.type || 'application/octet-stream';
  return new File([blob], item.name, { type: resolvedType });
}

export async function ensureProjectVaultFolder(
  token: string,
  projectTitle: string,
): Promise<{ rootId: string; vaultId: string; projectFolderId: string }> {
  let root = await findFolderByName(token, DRIVE_HUB_ROOT_NAME);
  if (!root) {
    root = await createDriveFolder(token, DRIVE_HUB_ROOT_NAME);
  }
  let vault = await findFolderByName(token, 'Projects Vault', root.id);
  if (!vault) {
    vault = await createDriveFolder(token, 'Projects Vault', root.id);
  }
  const cleanTitle = projectTitle.trim().replace(/[\\/]/g, '-').slice(0, 120) || 'General Project';
  let projFolder = await findFolderByName(token, cleanTitle, vault.id);
  if (!projFolder) {
    projFolder = await createDriveFolder(token, cleanTitle, vault.id);
  }
  return {
    rootId: root.id,
    vaultId: vault.id,
    projectFolderId: projFolder.id,
  };
}

export async function uploadDriveFileWithProgress(
  token: string,
  file: Blob,
  parentId: string,
  originalFileName: string,
  mimeType?: string,
  opts?: {
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  },
): Promise<DriveFileItem> {
  const resolvedMime = mimeType || file.type || 'application/octet-stream';
  const metadata = {
    name: originalFileName,
    parents: parentId ? [parentId] : undefined,
    mimeType: resolvedMime,
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  // Preserve original filename and raw binary contents verbatim
  form.append('file', file, originalFileName);

  const params = new URLSearchParams({
    uploadType: 'multipart',
    fields: FILE_FIELDS,
  });

  if (typeof XMLHttpRequest === 'undefined') {
    opts?.onProgress?.(50);
    const result = await uploadDriveFile(token, file, parentId, originalFileName, resolvedMime);
    opts?.onProgress?.(100);
    return result;
  }

  return new Promise<DriveFileItem>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${DRIVE_UPLOAD_BASE}/files?${params.toString()}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    const abortHandler = () => {
      xhr.abort();
      reject(new DOMException('Upload cancelled by user.', 'AbortError'));
    };

    if (opts?.signal) {
      if (opts.signal.aborted) {
        abortHandler();
        return;
      }
      opts.signal.addEventListener('abort', abortHandler, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.min(99, Math.max(1, Math.round((ev.loaded / ev.total) * 100)));
        opts?.onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (opts?.signal) opts.signal.removeEventListener('abort', abortHandler);
      if (xhr.status >= 200 && xhr.status < 300) {
        opts?.onProgress?.(100);
        try {
          resolve(JSON.parse(xhr.responseText) as DriveFileItem);
        } catch {
          reject(new Error('Invalid JSON response from Google Drive upload.'));
        }
      } else {
        const info = mapDriveApiError(xhr.status, xhr.responseText || '');
        if (info.requiresReconnect) clearInMemoryDriveToken();
        reject(new DriveApiError(info));
      }
    };

    xhr.onerror = () => {
      if (opts?.signal) opts.signal.removeEventListener('abort', abortHandler);
      reject(new Error('Network error during Google Drive upload.'));
    };

    xhr.onabort = () => {
      if (opts?.signal) opts.signal.removeEventListener('abort', abortHandler);
      reject(new DOMException('Upload cancelled.', 'AbortError'));
    };

    xhr.send(form);
  });
}

export async function downloadDriveFileToBrowser(
  token: string,
  fileId: string,
  originalFileName: string,
): Promise<void> {
  const blob = await downloadDriveFileBlob(token, fileId);
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = originalFileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
    a.remove();
  }, 1500);
}

// ─── Storage Quota Breakdown (about.get) ─────────────────────────────────────

export interface DriveStorageQuotaRaw {
  limit?: string;
  usage?: string;
  usageInDrive?: string;
  usageInDriveTrash?: string;
}

export interface DriveAccountUser {
  displayName?: string;
  emailAddress?: string;
  photoLink?: string;
}

export interface DriveStorageQuotaBreakdown {
  limitBytes: number | null; // null = unlimited (e.g. Google Workspace Enterprise)
  usageBytes: number;
  usageInDriveBytes: number;
  usageInDriveTrashBytes: number;
  otherServicesBytes: number;
  availableBytes: number | null;
  percentUsed: number;
  drivePct: number;
  trashPct: number;
  otherPct: number;
  freePct: number;
  severity: 'normal' | 'warning' | 'critical';
  user?: DriveAccountUser;
}

function parseQuotaInt(value?: string): number {
  if (!value) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
}

export function computeStorageQuotaBreakdown(
  raw: DriveStorageQuotaRaw | null | undefined,
  user?: DriveAccountUser,
): DriveStorageQuotaBreakdown {
  const limitRaw = raw?.limit ? Number(raw.limit) : NaN;
  const limitBytes = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.floor(limitRaw) : null;
  const usageBytes = parseQuotaInt(raw?.usage);
  const usageInDriveBytes = parseQuotaInt(raw?.usageInDrive);
  const usageInDriveTrashBytes = parseQuotaInt(raw?.usageInDriveTrash);
  const otherServicesBytes = Math.max(0, usageBytes - usageInDriveBytes - usageInDriveTrashBytes);

  if (limitBytes === null) {
    return {
      limitBytes: null,
      usageBytes,
      usageInDriveBytes,
      usageInDriveTrashBytes,
      otherServicesBytes,
      availableBytes: null,
      percentUsed: 0,
      drivePct: usageBytes > 0 ? Math.round((usageInDriveBytes / usageBytes) * 1000) / 10 : 0,
      trashPct: usageBytes > 0 ? Math.round((usageInDriveTrashBytes / usageBytes) * 1000) / 10 : 0,
      otherPct: usageBytes > 0 ? Math.round((otherServicesBytes / usageBytes) * 1000) / 10 : 0,
      freePct: 0,
      severity: 'normal',
      user,
    };
  }

  const availableBytes = Math.max(0, limitBytes - usageBytes);
  const percentUsed = Math.min(100, Math.round((usageBytes / limitBytes) * 1000) / 10);
  const drivePct = Math.min(100, Math.round((usageInDriveBytes / limitBytes) * 1000) / 10);
  const trashPct = Math.min(100, Math.round((usageInDriveTrashBytes / limitBytes) * 1000) / 10);
  const otherPct = Math.min(
    Math.max(0, 100 - drivePct - trashPct),
    Math.round((otherServicesBytes / limitBytes) * 1000) / 10,
  );
  const freePct = Math.max(0, Math.round((100 - drivePct - trashPct - otherPct) * 10) / 10);
  const severity: DriveStorageQuotaBreakdown['severity'] =
    percentUsed >= 95 ? 'critical' : percentUsed >= 80 ? 'warning' : 'normal';

  return {
    limitBytes,
    usageBytes,
    usageInDriveBytes,
    usageInDriveTrashBytes,
    otherServicesBytes,
    availableBytes,
    percentUsed,
    drivePct,
    trashPct,
    otherPct,
    freePct,
    severity,
    user,
  };
}

export async function getDriveStorageQuota(token: string): Promise<DriveStorageQuotaBreakdown> {
  const params = new URLSearchParams({
    fields: 'storageQuota(limit,usage,usageInDrive,usageInDriveTrash),user(displayName,emailAddress,photoLink)',
  });
  const resp = await driveFetch(token, `${DRIVE_API_BASE}/about?${params.toString()}`);
  const data = (await resp.json()) as {
    storageQuota?: DriveStorageQuotaRaw;
    user?: DriveAccountUser;
  };
  return computeStorageQuotaBreakdown(data.storageQuota, data.user);
}

export function buildSyncFileName(prefix: string, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`;
  const cleanPrefix = prefix.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'sync';
  return `${cleanPrefix}-${stamp}.json`;
}

// ─── Free Google Drive Media & Document Hosting Helpers (15 GB free, zero Firebase billing) ───
const hubTreeCache = new Map<string, Promise<DriveHubFolderTree>>();
const albumFolderCache = new Map<string, Promise<string>>();

export function buildDrivePublicImageUrl(fileId: string, widthPx = 1600): string {
  const safeWidth = Math.max(200, Math.min(2400, Math.round(widthPx)));
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${safeWidth}`;
}

export function buildDrivePublicDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

export async function setDriveFileAnyoneRead(token: string, fileId: string): Promise<void> {
  await driveFetch(
    token,
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}/permissions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' }),
    },
  );
}

export function ensureHubRootFolders(token: string): Promise<DriveHubFolderTree> {
  const cacheKey = token.slice(-16);
  const existing = hubTreeCache.get(cacheKey);
  if (existing) return existing;

  const task = ensureHubFolderTree(token).catch((err) => {
    hubTreeCache.delete(cacheKey);
    throw err;
  });
  hubTreeCache.set(cacheKey, task);
  return task;
}

export async function ensureHubSubfolder(
  token: string,
  kind: 'mediaLibrary' | 'documents' | 'photoImports' | 'backups',
): Promise<string> {
  const tree = await ensureHubRootFolders(token);
  if (kind === 'mediaLibrary') return tree.mediaLibraryId;
  if (kind === 'documents') return tree.documentsId;
  if (kind === 'backups') return tree.backupsId;
  return tree.photoImportsId;
}

export function ensureAlbumPhotoFolder(
  token: string,
  albumId: string,
): Promise<string> {
  const safeKey = albumId.trim().replace(/[\\/]/g, '-').slice(0, 80) || 'album-media';
  const cacheKey = `${token.slice(-12)}:${safeKey}`;
  const existing = albumFolderCache.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    const tree = await ensureHubRootFolders(token);
    const folder = await findFolderByName(token, safeKey, tree.photoImportsId);
    if (folder) return folder.id;
    const created = await createDriveFolder(token, safeKey, tree.photoImportsId);
    return created.id;
  })().catch((err) => {
    albumFolderCache.delete(cacheKey);
    throw err;
  });

  albumFolderCache.set(cacheKey, task);
  return task;
}

