import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBackupFileName,
  buildDriveFolderQuery,
  buildDrivePublicDownloadUrl,
  buildDrivePublicImageUrl,
  classifyDriveFileKind,
  DRIVE_FOLDER_MIME,
  escapeDriveQuery,
  extractDriveFileId,
  formatDriveBytes,
  isGoogleDrivePath,
  mapDriveApiError,
  toGoogleDriveUri,
} from './googleDrive.ts';

test('escapeDriveQuery escapes backslashes and single quotes', () => {
  assert.equal(escapeDriveQuery("RAMTi's \\ ECU"), "RAMTi\\'s \\\\ ECU");
  assert.equal(escapeDriveQuery('plain-name.pdf'), 'plain-name.pdf');
});

test('classifyDriveFileKind classifies folders, images, documents, json, and other', () => {
  assert.equal(classifyDriveFileKind(DRIVE_FOLDER_MIME, 'Backups'), 'folder');
  assert.equal(classifyDriveFileKind('image/webp', 'dyno.webp'), 'image');
  assert.equal(classifyDriveFileKind('application/octet-stream', 'photo.JPG'), 'image');
  assert.equal(classifyDriveFileKind('application/pdf', 'manual.pdf'), 'document');
  assert.equal(classifyDriveFileKind('application/vnd.google-apps.document', 'Spec'), 'document');
  assert.equal(classifyDriveFileKind('application/json', 'backup.json'), 'json');
  assert.equal(classifyDriveFileKind('application/octet-stream', 'snapshot.JSON'), 'json');
  assert.equal(classifyDriveFileKind('application/zip', 'archive.zip'), 'other');
});

test('formatDriveBytes formats human readable sizes safely', () => {
  assert.equal(formatDriveBytes(undefined), '—');
  assert.equal(formatDriveBytes('0'), '—');
  assert.equal(formatDriveBytes(512), '512 B');
  assert.equal(formatDriveBytes('2048'), '2.0 KB');
  assert.equal(formatDriveBytes(5 * 1024 * 1024), '5.00 MB');
  assert.equal(formatDriveBytes(2 * 1024 * 1024 * 1024), '2.00 GB');
});

test('mapDriveApiError marks 401 as requiring reconnect and parses JSON error detail', () => {
  const expired = mapDriveApiError(401, '{"error":{"message":"Invalid Credentials"}}');
  assert.equal(expired.requiresReconnect, true);
  assert.match(expired.message, /expired/i);

  const forbidden = mapDriveApiError(403, '{"error":{"message":"Insufficient Permission"}}');
  assert.equal(forbidden.requiresReconnect, false);
  assert.equal(forbidden.message, 'Insufficient Permission');

  const notFound = mapDriveApiError(404);
  assert.equal(notFound.requiresReconnect, false);
  assert.match(notFound.message, /not found/i);

  const limited = mapDriveApiError(429);
  assert.equal(limited.requiresReconnect, false);
  assert.match(limited.message, /rate limit/i);
});

test('buildDriveFolderQuery escapes inputs and builds MIME filters', () => {
  const qImages = buildDriveFolderQuery({
    parentId: 'folder-123',
    query: "dyno 'v2'",
    kind: 'images',
  });
  assert.ok(qImages.includes('trashed = false'));
  assert.ok(qImages.includes("'folder-123' in parents"));
  assert.ok(qImages.includes("name contains 'dyno \\'v2\\''"));
  assert.ok(qImages.includes(`mimeType = '${DRIVE_FOLDER_MIME}'`));
  assert.ok(qImages.includes("mimeType contains 'image/'"));

  const qJsonNoFolders = buildDriveFolderQuery({
    parentId: 'backup-dir',
    kind: 'json',
    includeFoldersWhenFiltered: false,
  });
  assert.ok(!qJsonNoFolders.includes(DRIVE_FOLDER_MIME));
  assert.ok(qJsonNoFolders.includes("mimeType = 'application/json'"));
});

test('gdrive URI helpers round-trip cleanly', () => {
  const uri = toGoogleDriveUri('1AbCdEfGhIjKl');
  assert.equal(uri, 'gdrive://1AbCdEfGhIjKl');
  assert.equal(isGoogleDrivePath(uri), true);
  assert.equal(isGoogleDrivePath('projects/p1/documents/private/a.pdf'), false);
  assert.equal(extractDriveFileId(uri), '1AbCdEfGhIjKl');
  assert.equal(extractDriveFileId(''), null);
});

test('buildBackupFileName produces sortable UTC JSON filenames', () => {
  const name = buildBackupFileName(new Date('2026-12-28T06:05:00Z'));
  assert.equal(name, 'innovation-hub-backup-2026-12-28-0605.json');
});

test('buildDrivePublicImageUrl and buildDrivePublicDownloadUrl encode file IDs and clamp width', () => {
  assert.equal(
    buildDrivePublicImageUrl('abc123', 1600),
    'https://drive.google.com/thumbnail?id=abc123&sz=w1600',
  );
  assert.equal(
    buildDrivePublicImageUrl('abc/123', 9999),
    'https://drive.google.com/thumbnail?id=abc%2F123&sz=w2400',
  );
  assert.equal(
    buildDrivePublicDownloadUrl('doc-id_1'),
    'https://drive.google.com/uc?export=download&id=doc-id_1',
  );
});
