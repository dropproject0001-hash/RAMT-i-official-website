import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyStorageError,
  createDriveNotConnectedError,
  detectStoragePathZone,
  getDocumentStorageZone,
  getPreferredStorageBackend,
  isDocumentStoragePath,
  isDocumentStoragePathAligned,
  isDriveNotConnectedError,
  isPublicStoragePath,
  requiresAuthenticatedStorageRead,
  validateUploadSpec,
} from './storageHelpers';

test('getDocumentStorageZone defaults safely to private', () => {
  assert.equal(getDocumentStorageZone('public'), 'public');
  assert.equal(getDocumentStorageZone('restricted'), 'restricted');
  assert.equal(getDocumentStorageZone('private'), 'private');
  assert.equal(getDocumentStorageZone(undefined), 'private');
});

test('isDocumentStoragePathAligned enforces isolated document folders', () => {
  assert.equal(
    isDocumentStoragePathAligned('projects/proj-1/documents/private/123-spec.pdf', 'private'),
    true,
  );
  assert.equal(
    isDocumentStoragePathAligned('projects/proj-1/documents/public/123-spec.pdf', 'private'),
    false,
  );
  assert.equal(
    isDocumentStoragePathAligned('projects/proj-1/documents/123-legacy.pdf', 'private'),
    false,
  );
  assert.equal(detectStoragePathZone('projects/proj-1/documents/123-legacy.pdf'), 'legacy');
  assert.equal(detectStoragePathZone('projects/proj-1/documents/restricted/abc.pdf'), 'restricted');
  assert.equal(detectStoragePathZone(''), 'none');
});

test('requiresAuthenticatedStorageRead protects non-public documents with storagePath', () => {
  assert.equal(
    requiresAuthenticatedStorageRead({
      visibility: 'private',
      storagePath: 'projects/p1/documents/private/manual.pdf',
      fileUrl: '',
    }),
    true,
  );
  assert.equal(
    requiresAuthenticatedStorageRead({
      visibility: 'restricted',
      storagePath: 'projects/p1/documents/restricted/manual.pdf',
      fileUrl: '',
    }),
    true,
  );
  assert.equal(
    requiresAuthenticatedStorageRead({
      visibility: 'public',
      storagePath: 'projects/p1/documents/public/manual.pdf',
      fileUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/y?alt=media',
    }),
    false,
  );
  assert.equal(
    requiresAuthenticatedStorageRead({
      visibility: 'private',
      storagePath: '',
      fileUrl: 'https://example.com/external.pdf',
    }),
    false,
  );
});

test('validateUploadSpec mirrors storage.rules MIME and size limits', () => {
  assert.equal(validateUploadSpec('image', 'image/webp', 1024).ok, true);
  assert.equal(validateUploadSpec('image', 'image/gif', 1024).ok, false);
  assert.equal(validateUploadSpec('image', 'image/png', 13 * 1024 * 1024).ok, false);

  assert.equal(validateUploadSpec('video', 'video/mp4', 10 * 1024 * 1024).ok, true);
  assert.equal(validateUploadSpec('video', 'video/mp4', 81 * 1024 * 1024).ok, false);

  assert.equal(validateUploadSpec('document', 'application/pdf', 2 * 1024 * 1024).ok, true);
  assert.equal(validateUploadSpec('document', 'application/x-msdownload', 1024, 'bad.exe').ok, false);
  assert.equal(validateUploadSpec('document', 'application/pdf', 26 * 1024 * 1024).ok, false);
  assert.equal(validateUploadSpec('document', 'application/pdf', 0).ok, false);
});

test('classifyStorageError identifies 404, 403, quota, and CORS/network issues', () => {
  assert.equal(classifyStorageError({ code: 'storage/bucket-not-found', message: 'Not Found' }).kind, 'not_activated');
  assert.equal(classifyStorageError(new Error('HTTP 404 Bucket Not Found')).kind, 'not_activated');
  assert.equal(classifyStorageError({ code: 'storage/unauthorized', message: 'Forbidden' }).kind, 'unauthorized');
  assert.equal(classifyStorageError({ code: 'storage/quota-exceeded', message: 'Quota' }).kind, 'quota');
  assert.equal(classifyStorageError(new Error('Failed to fetch due to CORS preflight')).kind, 'cors_or_network');
});

test('getPreferredStorageBackend defaults to free google_drive when no preference is stored', () => {
  assert.equal(getPreferredStorageBackend(), 'google_drive');
});

test('createDriveNotConnectedError and classifyStorageError identify drive/not-connected', () => {
  const err = createDriveNotConnectedError('upload photos');
  assert.equal(isDriveNotConnectedError(err), true);
  assert.equal(classifyStorageError(err).kind, 'drive_not_connected');
  assert.equal(isDriveNotConnectedError(new Error('unrelated failure')), false);
});

test('isPublicStoragePath and isDocumentStoragePath preserve visibility boundaries for Drive hosting', () => {
  assert.equal(isPublicStoragePath('site/branding/logo.webp'), true);
  assert.equal(isPublicStoragePath('projects/p1/logos/a.webp'), true);
  assert.equal(isPublicStoragePath('projects/p1/albums/alb1/public/photo.webp'), true);
  assert.equal(isPublicStoragePath('projects/p1/albums/alb1/private/photo.webp'), false);
  assert.equal(isPublicStoragePath('projects/p1/documents/public/spec.pdf'), true);
  assert.equal(isPublicStoragePath('projects/p1/documents/private/spec.pdf'), false);
  assert.equal(isPublicStoragePath('projects/p1/documents/restricted/spec.pdf'), false);

  assert.equal(isDocumentStoragePath('projects/p1/documents/private/spec.pdf'), true);
  assert.equal(isDocumentStoragePath('site/branding/logo.webp'), false);
});
