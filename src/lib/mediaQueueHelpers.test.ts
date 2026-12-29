import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findDuplicateMediaBySha256,
  normalizeAiConfidence,
  runConcurrentQueue,
} from './mediaQueueHelpers';
import {
  detectAlbumStoragePathZone,
  getAlbumStorageZone,
  isAlbumStoragePathAligned,
} from './storageHelpers';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

test('normalizeAiConfidence handles 0..100 integers, 0..1 floats, labels, and clamping', () => {
  assert.deepEqual(normalizeAiConfidence(92, 'high'), { level: 'high', score: 92 });
  assert.deepEqual(normalizeAiConfidence(0.84), { level: 'high', score: 84 });
  assert.deepEqual(normalizeAiConfidence(64), { level: 'medium', score: 64 });
  assert.deepEqual(normalizeAiConfidence(31), { level: 'low', score: 31 });
  assert.deepEqual(normalizeAiConfidence(150), { level: 'high', score: 100 });
  assert.deepEqual(normalizeAiConfidence(-10), { level: 'low', score: 0 });
  assert.deepEqual(normalizeAiConfidence(undefined, 'high'), { level: 'high', score: 90 });
  assert.deepEqual(normalizeAiConfidence(undefined, 'medium'), { level: 'medium', score: 65 });
  assert.deepEqual(normalizeAiConfidence(undefined, 'low'), { level: 'low', score: 35 });
  assert.deepEqual(normalizeAiConfidence(undefined, undefined), { level: 'medium', score: 60 });
});

test('findDuplicateMediaBySha256 matches case-insensitively and ignores invalid hashes', () => {
  const candidates = [
    { sha256: HASH_A, label: 'ECU Board', source: 'gallery' as const },
    { sha256: HASH_B, label: 'Logo.png', source: 'library' as const },
  ];
  assert.deepEqual(findDuplicateMediaBySha256(HASH_A.toUpperCase(), candidates), {
    label: 'ECU Board',
    source: 'gallery',
  });
  assert.deepEqual(findDuplicateMediaBySha256(HASH_B, candidates), {
    label: 'Logo.png',
    source: 'library',
  });
  assert.equal(findDuplicateMediaBySha256('c'.repeat(64), candidates), null);
  assert.equal(findDuplicateMediaBySha256('not-a-sha256', candidates), null);
  assert.equal(findDuplicateMediaBySha256(undefined, candidates), null);
});

test('runConcurrentQueue enforces concurrency cap and tracks completed/failed items', async () => {
  const items = [1, 2, 3, 4, 5, 6, 7];
  let active = 0;
  let peak = 0;

  const result = await runConcurrentQueue(items, {
    concurrency: 3,
    worker: async (item) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 15));
      active -= 1;
      if (item === 2 || item === 5) {
        throw new Error(`Simulated failure for ${item}`);
      }
    },
  });

  assert.equal(result.total, 7);
  assert.equal(result.completed, 5);
  assert.equal(result.failed, 2);
  assert.equal(result.canceled, 0);
  assert.ok(peak <= 3, `Expected peak concurrency <= 3, got ${peak}`);
  assert.ok(peak >= 2, `Expected parallel execution, got peak ${peak}`);
});

test('runConcurrentQueue supports pause/resume and cancel mid-flight', async () => {
  const items = [1, 2, 3, 4, 5, 6];
  let paused = true;
  let canceled = false;
  const processed: number[] = [];

  const queuePromise = runConcurrentQueue(items, {
    concurrency: 2,
    pausePollMs: 25,
    isPaused: () => paused,
    isCanceled: () => canceled,
    worker: async (item) => {
      processed.push(item);
      await new Promise((resolve) => setTimeout(resolve, 10));
      if (processed.length >= 2) {
        canceled = true;
      }
    },
  });

  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(processed.length, 0, 'Workers must wait while paused');

  paused = false;
  const result = await queuePromise;
  assert.equal(result.total, 6);
  assert.ok(result.completed >= 2 && result.completed < 6);
  assert.equal(result.canceled, result.total - result.completed - result.failed);
});

test('runConcurrentQueue handles empty input immediately', async () => {
  const result = await runConcurrentQueue([], {
    concurrency: 3,
    worker: async () => undefined,
  });
  assert.deepEqual(result, { total: 0, completed: 0, failed: 0, canceled: 0 });
});

test('album storage zone helpers classify zoned, legacy, gdrive, and empty paths accurately', () => {
  assert.equal(getAlbumStorageZone('public'), 'public');
  assert.equal(getAlbumStorageZone('restricted'), 'restricted');
  assert.equal(getAlbumStorageZone('private'), 'private');
  assert.equal(getAlbumStorageZone(undefined), 'private');

  assert.equal(
    detectAlbumStoragePathZone('projects/p1/albums/a1/public/123-photo.webp'),
    'public',
  );
  assert.equal(
    detectAlbumStoragePathZone('projects/p1/albums/a1/private/thumbs/123-photo.webp'),
    'private',
  );
  assert.equal(
    detectAlbumStoragePathZone('projects/p1/albums/a1/restricted/123-photo.webp'),
    'restricted',
  );
  assert.equal(
    detectAlbumStoragePathZone('projects/p1/albums/a1/123-legacy.webp'),
    'legacy',
  );
  assert.equal(
    detectAlbumStoragePathZone('projects/p1/albums/a1/thumbs/123-legacy.webp'),
    'legacy',
  );
  assert.equal(detectAlbumStoragePathZone('gdrive://abc123'), 'none');
  assert.equal(detectAlbumStoragePathZone(''), 'none');

  assert.equal(
    isAlbumStoragePathAligned('projects/p1/albums/a1/public/123-photo.webp', 'public'),
    true,
  );
  assert.equal(
    isAlbumStoragePathAligned('projects/p1/albums/a1/public/thumbs/123-photo.webp', 'public'),
    true,
  );
  assert.equal(
    isAlbumStoragePathAligned('projects/p1/albums/a1/public/123-photo.webp', 'private'),
    false,
  );
  assert.equal(isAlbumStoragePathAligned('gdrive://abc123', 'private'), true);
});
