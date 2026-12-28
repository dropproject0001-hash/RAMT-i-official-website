import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSyncFileName, computeStorageQuotaBreakdown, DRIVE_FOLDER_MIME } from './googleDrive.ts';
import {
  buildDraftsAndUpdatesPayload,
  buildPdfManualIndexPayload,
  buildTelemetryBackupPayload,
} from './driveSync.ts';
import type { DocumentRecord } from './types.ts';

test('computeStorageQuotaBreakdown calculates segments and warning/critical severities accurately', () => {
  const normal = computeStorageQuotaBreakdown(
    {
      limit: '1000',
      usage: '500',
      usageInDrive: '300',
      usageInDriveTrash: '50',
    },
    { emailAddress: 'admin@example.com' },
  );
  assert.equal(normal.limitBytes, 1000);
  assert.equal(normal.usageBytes, 500);
  assert.equal(normal.usageInDriveBytes, 300);
  assert.equal(normal.usageInDriveTrashBytes, 50);
  assert.equal(normal.otherServicesBytes, 150);
  assert.equal(normal.availableBytes, 500);
  assert.equal(normal.percentUsed, 50);
  assert.equal(normal.severity, 'normal');

  const warn = computeStorageQuotaBreakdown({
    limit: '1000',
    usage: '850',
    usageInDrive: '800',
    usageInDriveTrash: '50',
  });
  assert.equal(warn.severity, 'warning');
  assert.equal(warn.percentUsed, 85);

  const critical = computeStorageQuotaBreakdown({
    limit: '1000',
    usage: '960',
    usageInDrive: '900',
    usageInDriveTrash: '60',
  });
  assert.equal(critical.severity, 'critical');
  assert.equal(critical.availableBytes, 40);
});

test('computeStorageQuotaBreakdown handles unlimited Workspace quotas safely', () => {
  const unlimited = computeStorageQuotaBreakdown({
    usage: '2000',
    usageInDrive: '1500',
    usageInDriveTrash: '500',
  });
  assert.equal(unlimited.limitBytes, null);
  assert.equal(unlimited.availableBytes, null);
  assert.equal(unlimited.otherServicesBytes, 0);
  assert.equal(unlimited.drivePct, 75);
  assert.equal(unlimited.trashPct, 25);
  assert.equal(unlimited.severity, 'normal');
});

test('buildSyncFileName creates clean UTC-stamped JSON filenames', () => {
  const name = buildSyncFileName('Drafts & Updates!', new Date('2026-12-28T06:07:08Z'));
  assert.equal(name, 'drafts-updates-2026-12-28-060708.json');
});

test('buildDraftsAndUpdatesPayload isolates unpublished records while retaining full updates list', () => {
  const archive = {
    collections: {
      projects: [
        { id: 'p1', publicationStatus: 'published' },
        { id: 'p2', publicationStatus: 'draft' },
      ],
      albums: [{ id: 'a1', publicationStatus: 'private' }],
      photos: [{ id: 'ph1', publicationStatus: 'published' }],
      updates: [
        { id: 'u1', publicationStatus: 'published' },
        { id: 'u2', publicationStatus: 'draft' },
      ],
      announcements: [{ id: 'an1', publicationStatus: 'archived' }],
      documents: [{ id: 'd1', publicationStatus: 'private' }],
    },
  };
  const payload = buildDraftsAndUpdatesPayload(archive, '2026-12-28T00:00:00Z');
  assert.equal(payload.counts.unpublishedProjects, 1);
  assert.equal(payload.counts.unpublishedAlbums, 1);
  assert.equal(payload.counts.unpublishedPhotos, 0);
  assert.equal(payload.counts.allUpdates, 2);
  assert.equal(payload.counts.unpublishedUpdates, 1);
  assert.equal(payload.counts.unpublishedAnnouncements, 1);
  assert.equal(payload.counts.draftDocuments, 1);
});

test('buildTelemetryBackupPayload exports all 7 presets, 4 sensor channels, thresholds, and sample buffers', () => {
  const payload = buildTelemetryBackupPayload(1700000000000, () => 0.5);
  assert.equal(payload.presets.length, 7);
  assert.equal(payload.sensorChannels.length, 4);
  assert.equal(payload.thresholds.rpmWarnThreshold, 7000);
  assert.equal(payload.thresholds.sensorWarnThreshold, 85);
  assert.equal(payload.sampleBuffers.endurance_race.throttle.length, 16);
});

test('buildPdfManualIndexPayload reconciles Firestore Drive docs with live Drive folder contents', () => {
  const docs: DocumentRecord[] = [
    {
      id: 'doc-1',
      title: 'ECU Pinout Manual',
      projectId: 'p1',
      projectTitle: 'RAMTi Open Remap',
      docType: 'Technical Manual',
      fileName: 'pinout.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 102400,
      storagePath: 'gdrive://drive-abc',
      visibility: 'private',
      publicationStatus: 'private',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
    {
      id: 'doc-2',
      title: 'Firebase Stored Guide',
      projectId: 'p2',
      docType: 'Guide',
      storagePath: 'projects/p2/documents/public/guide.pdf',
      visibility: 'public',
      publicationStatus: 'published',
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];

  const driveFiles = [
    {
      id: 'drive-abc',
      name: 'pinout.pdf',
      mimeType: 'application/pdf',
      size: '102400',
      webViewLink: 'https://drive.google.com/file/d/drive-abc/view',
    },
    {
      id: 'drive-new',
      name: 'unlinked-wiring.pdf',
      mimeType: 'application/pdf',
      size: '204800',
    },
    {
      id: 'folder-1',
      name: 'Archive',
      mimeType: DRIVE_FOLDER_MIME,
    },
  ];

  const manifest = buildPdfManualIndexPayload(docs, driveFiles, '2026-12-28T00:00:00Z');
  assert.equal(manifest.counts.totalVaultDocuments, 2);
  assert.equal(manifest.counts.driveLinkedDocuments, 1);
  assert.equal(manifest.counts.driveFolderFilesScanned, 2);
  assert.equal(manifest.counts.matchedInDrive, 1);
  assert.equal(manifest.counts.unlinkedDriveFiles, 1);
  assert.equal(manifest.unlinkedDriveFiles[0].id, 'drive-new');
  assert.equal(manifest.manuals[0].presentInDriveFolder, true);
  assert.equal(manifest.manuals[1].driveLinked, false);
});
