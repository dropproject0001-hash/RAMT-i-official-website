/**
 * Pure payload builders for the one-click Admin HQ Google Drive sync.
 * No Firebase or browser APIs are imported here so all builders can be
 * unit-tested directly with `node:test`.
 */
import {
  DRIVE_PRESET_LIST,
  RPM_MAX,
  RPM_WARN_THRESHOLD,
  SENSOR_CHANNEL_LIST,
  SENSOR_MAX,
  SENSOR_WARN_THRESHOLD,
  seedInitialTelemetryBuffer,
  type DrivePresetConfig,
  type SensorChannelConfig,
  type TelemetryPoint,
} from './telemetrySim';
import type { DocumentRecord } from './types';
import { extractDriveFileId, isGoogleDrivePath, type DriveFileItem } from './googleDrive';

export interface SyncBundleResult {
  key: 'drafts' | 'telemetry' | 'archive' | 'manuals';
  label: string;
  fileName: string;
  folderName: 'Backups' | 'Documents';
  driveFileId: string;
  sizeBytes: number;
  itemCount: number;
}

export interface FullDriveSyncReport {
  syncedAt: string;
  totalBytes: number;
  bundles: SyncBundleResult[];
  failed: Array<{ key: string; label: string; error: string }>;
}

export interface DraftsAndUpdatesPayload {
  schemaVersion: 1;
  bundleType: 'drafts_and_updates';
  exportedAt: string;
  counts: {
    unpublishedProjects: number;
    unpublishedAlbums: number;
    unpublishedPhotos: number;
    allUpdates: number;
    unpublishedUpdates: number;
    unpublishedAnnouncements: number;
    draftDocuments: number;
  };
  collections: {
    unpublishedProjects: Array<Record<string, unknown>>;
    unpublishedAlbums: Array<Record<string, unknown>>;
    unpublishedPhotos: Array<Record<string, unknown>>;
    allUpdates: Array<Record<string, unknown>>;
    unpublishedAnnouncements: Array<Record<string, unknown>>;
    draftDocuments: Array<Record<string, unknown>>;
  };
}

export interface TelemetryBackupPayload {
  schemaVersion: 1;
  bundleType: 'telemetry_presets_and_samples';
  exportedAt: string;
  thresholds: {
    rpmMax: number;
    rpmWarnThreshold: number;
    sensorMax: number;
    sensorWarnThreshold: number;
  };
  presets: DrivePresetConfig[];
  sensorChannels: SensorChannelConfig[];
  sampleBuffers: Record<string, Record<string, TelemetryPoint[]>>;
}

export interface PdfManualIndexEntry {
  documentId: string;
  title: string;
  docType: string;
  projectId: string;
  projectTitle: string;
  visibility: DocumentRecord['visibility'];
  publicationStatus: DocumentRecord['publicationStatus'];
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  driveFileId: string | null;
  driveLinked: boolean;
  presentInDriveFolder: boolean;
  webViewLink: string;
  driveModifiedTime: string;
}

export interface PdfManualIndexPayload {
  schemaVersion: 1;
  bundleType: 'pdf_manual_index_manifest';
  exportedAt: string;
  counts: {
    totalVaultDocuments: number;
    driveLinkedDocuments: number;
    driveFolderFilesScanned: number;
    matchedInDrive: number;
    unlinkedDriveFiles: number;
  };
  manuals: PdfManualIndexEntry[];
  unlinkedDriveFiles: Array<{
    id: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    modifiedTime: string;
    webViewLink: string;
  }>;
}

function asArrayOfRecords(val: unknown): Array<Record<string, unknown>> {
  return Array.isArray(val)
    ? val.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
    : [];
}

function isUnpublished(rec: Record<string, unknown>): boolean {
  const status = String(rec.publicationStatus || '').toLowerCase();
  return status !== 'published';
}

export function buildDraftsAndUpdatesPayload(
  archiveSnapshot: Record<string, unknown>,
  exportedAt = new Date().toISOString(),
): DraftsAndUpdatesPayload {
  const cols =
    archiveSnapshot.collections && typeof archiveSnapshot.collections === 'object'
      ? (archiveSnapshot.collections as Record<string, unknown>)
      : {};

  const unpublishedProjects = asArrayOfRecords(cols.projects).filter(isUnpublished);
  const unpublishedAlbums = asArrayOfRecords(cols.albums).filter(isUnpublished);
  const unpublishedPhotos = asArrayOfRecords(cols.photos).filter(isUnpublished);
  const allUpdates = asArrayOfRecords(cols.updates);
  const unpublishedUpdates = allUpdates.filter(isUnpublished);
  const unpublishedAnnouncements = asArrayOfRecords(cols.announcements).filter(isUnpublished);
  const draftDocuments = asArrayOfRecords(cols.documents).filter(isUnpublished);

  return {
    schemaVersion: 1,
    bundleType: 'drafts_and_updates',
    exportedAt,
    counts: {
      unpublishedProjects: unpublishedProjects.length,
      unpublishedAlbums: unpublishedAlbums.length,
      unpublishedPhotos: unpublishedPhotos.length,
      allUpdates: allUpdates.length,
      unpublishedUpdates: unpublishedUpdates.length,
      unpublishedAnnouncements: unpublishedAnnouncements.length,
      draftDocuments: draftDocuments.length,
    },
    collections: {
      unpublishedProjects,
      unpublishedAlbums,
      unpublishedPhotos,
      allUpdates,
      unpublishedAnnouncements,
      draftDocuments,
    },
  };
}

export function buildTelemetryBackupPayload(
  nowMs = Date.now(),
  randomFn: () => number = Math.random,
): TelemetryBackupPayload {
  const sampleBuffers: Record<string, Record<string, TelemetryPoint[]>> = {};
  for (const preset of DRIVE_PRESET_LIST) {
    sampleBuffers[preset.id] = {};
    for (const channel of SENSOR_CHANNEL_LIST) {
      sampleBuffers[preset.id][channel.id] = seedInitialTelemetryBuffer(
        nowMs,
        preset.id,
        channel.id,
        16,
        250,
        randomFn,
      );
    }
  }

  return {
    schemaVersion: 1,
    bundleType: 'telemetry_presets_and_samples',
    exportedAt: new Date(nowMs).toISOString(),
    thresholds: {
      rpmMax: RPM_MAX,
      rpmWarnThreshold: RPM_WARN_THRESHOLD,
      sensorMax: SENSOR_MAX,
      sensorWarnThreshold: SENSOR_WARN_THRESHOLD,
    },
    presets: DRIVE_PRESET_LIST,
    sensorChannels: SENSOR_CHANNEL_LIST,
    sampleBuffers,
  };
}

export function buildPdfManualIndexPayload(
  documents: DocumentRecord[],
  driveFiles: DriveFileItem[],
  exportedAt = new Date().toISOString(),
): PdfManualIndexPayload {
  const driveById = new Map<string, DriveFileItem>();
  for (const f of driveFiles) {
    if (f.mimeType !== 'application/vnd.google-apps.folder') {
      driveById.set(f.id, f);
    }
  }

  const linkedIds = new Set<string>();
  const manuals: PdfManualIndexEntry[] = documents.map((doc) => {
    const driveLinked = isGoogleDrivePath(doc.storagePath);
    const driveFileId = driveLinked ? extractDriveFileId(doc.storagePath) : null;
    if (driveFileId) linkedIds.add(driveFileId);
    const matchedDrive = driveFileId ? driveById.get(driveFileId) : undefined;
    return {
      documentId: doc.id,
      title: doc.title,
      docType: doc.docType || 'Technical Manual',
      projectId: doc.projectId || '',
      projectTitle: doc.projectTitle || '',
      visibility: doc.visibility,
      publicationStatus: doc.publicationStatus,
      fileName: doc.fileName || matchedDrive?.name || '',
      mimeType: doc.mimeType || matchedDrive?.mimeType || '',
      sizeBytes: doc.sizeBytes || (matchedDrive?.size ? Number(matchedDrive.size) : 0),
      storagePath: doc.storagePath || '',
      driveFileId,
      driveLinked,
      presentInDriveFolder: Boolean(matchedDrive),
      webViewLink: doc.fileUrl || matchedDrive?.webViewLink || '',
      driveModifiedTime: matchedDrive?.modifiedTime || '',
    };
  });

  const unlinkedDriveFiles = Array.from(driveById.values())
    .filter((f) => !linkedIds.has(f.id))
    .map((f) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      sizeBytes: f.size ? Number(f.size) : 0,
      modifiedTime: f.modifiedTime || '',
      webViewLink: f.webViewLink || '',
    }));

  const matchedInDrive = manuals.filter((m) => m.presentInDriveFolder).length;

  return {
    schemaVersion: 1,
    bundleType: 'pdf_manual_index_manifest',
    exportedAt,
    counts: {
      totalVaultDocuments: documents.length,
      driveLinkedDocuments: manuals.filter((m) => m.driveLinked).length,
      driveFolderFilesScanned: driveById.size,
      matchedInDrive,
      unlinkedDriveFiles: unlinkedDriveFiles.length,
    },
    manuals,
    unlinkedDriveFiles,
  };
}
