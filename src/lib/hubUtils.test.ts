import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseVideoEmbedUrl,
  isScheduledReleaseLive,
  getDocumentPreviewKind,
  searchPublicCatalog,
  chunkArray,
  classifyMediaOrientation,
  classifyMediaCategory,
  reorderItemsByIndex,
  buildProjectShareUrl,
  buildAlbumShareUrl,
  buildProjectInquiryPath,
} from './hubUtils';
import type { ProjectRecord, UpdateRecord, AlbumRecord, DocumentRecord } from './types';

test('parseVideoEmbedUrl parses YouTube watch, short, and embed links cleanly', () => {
  const yt1 = parseVideoEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(yt1.kind, 'youtube');
  assert.equal(yt1.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');

  const yt2 = parseVideoEmbedUrl('https://youtu.be/abc123XYZ99');
  assert.equal(yt2.kind, 'youtube');
  assert.equal(yt2.embedUrl, 'https://www.youtube-nocookie.com/embed/abc123XYZ99?rel=0');

  const vimeo = parseVideoEmbedUrl('https://vimeo.com/76979871');
  assert.equal(vimeo.kind, 'vimeo');
  assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/76979871');

  const mp4 = parseVideoEmbedUrl('https://cdn.example.com/demo/bench-test.mp4');
  assert.equal(mp4.kind, 'direct');

  const bad = parseVideoEmbedUrl('javascript:alert(1)');
  assert.equal(bad.kind, 'invalid');
});

test('isScheduledReleaseLive respects publicationStatus and future scheduledDate', () => {
  assert.equal(isScheduledReleaseLive('draft', '2026-01-01', '2026-12-21'), false);
  assert.equal(isScheduledReleaseLive('published', '', '2026-12-21'), true);
  assert.equal(isScheduledReleaseLive('published', '2026-12-20', '2026-12-21'), true);
  assert.equal(isScheduledReleaseLive('published', '2026-12-21', '2026-12-21'), true);
  assert.equal(isScheduledReleaseLive('published', '2026-12-25', '2026-12-21'), false);
});

test('getDocumentPreviewKind classifies PDF, text/markdown, image, and external documents', () => {
  assert.equal(getDocumentPreviewKind('application/pdf', 'spec.pdf'), 'pdf');
  assert.equal(getDocumentPreviewKind('text/markdown', 'notes.md'), 'text');
  assert.equal(getDocumentPreviewKind('image/webp', 'diagram.webp'), 'image');
  assert.equal(
    getDocumentPreviewKind('application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'manual.docx'),
    'external',
  );
});

test('searchPublicCatalog ranks exact project matches ahead of secondary mentions', () => {
  const projects: ProjectRecord[] = [
    {
      id: 'p1',
      title: 'RA MTI Remap',
      slug: 'ra-mti-remap',
      shortDescription: 'ECU calibration suite',
      categoryId: 'c1',
      categoryName: 'RA MTI Remap',
      developmentStatus: 'Active',
      publicationStatus: 'published',
      featured: true,
      innovationHighlight: true,
      order: 1,
      createdBy: 'u1',
      updatedBy: 'u1',
    },
    {
      id: 'p2',
      title: 'AutoSync',
      slug: 'autosync',
      shortDescription: 'Live OBD-II telemetry synchronized with ECU logs',
      categoryId: 'c2',
      categoryName: 'AutoSync',
      developmentStatus: 'Active',
      publicationStatus: 'published',
      featured: false,
      innovationHighlight: false,
      order: 2,
      createdBy: 'u1',
      updatedBy: 'u1',
    },
  ];
  const updates: UpdateRecord[] = [];
  const albums: AlbumRecord[] = [];
  const documents: DocumentRecord[] = [];

  const hits = searchPublicCatalog('AutoSync', { projects, updates, albums, documents });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].id, 'p2');

  const ecuHits = searchPublicCatalog('ECU', { projects, updates, albums, documents });
  assert.equal(ecuHits.length, 2);
  assert.equal(ecuHits[0].id, 'p1');
});

test('chunkArray splits arrays into bounded batches without dropping items', () => {
  const items = Array.from({ length: 105 }, (_, i) => i + 1);
  const chunks = chunkArray(items, 40);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 40);
  assert.equal(chunks[1].length, 40);
  assert.equal(chunks[2].length, 25);
});

test('classifyMediaOrientation and classifyMediaCategory identify portrait, landscape, hardware, and video', () => {
  assert.equal(classifyMediaOrientation({ width: 1080, height: 2412 }), 'portrait');
  assert.equal(classifyMediaOrientation({ width: 1710, height: 961 }), 'landscape');
  assert.equal(classifyMediaOrientation({ width: 1024, height: 1024 }), 'square');
  assert.equal(
    classifyMediaOrientation({ url: '/assets/aistudio/Screenshot_20261211_125215_test.jpg' }),
    'portrait',
  );

  assert.equal(
    classifyMediaCategory({ url: '/assets/demo.mp4', mimeType: 'video/mp4' }),
    'video',
  );
  assert.equal(
    classifyMediaCategory({
      width: 1672,
      height: 941,
      caption: 'RAMTi OpenDIAG ESP32-S3 OBD2 interface',
    }),
    'hardware',
  );
  assert.equal(
    classifyMediaCategory({
      width: 1080,
      height: 2412,
      caption: 'Mobile Knowledge Center interface',
    }),
    'mobile',
  );
  assert.equal(
    classifyMediaCategory({
      width: 1710,
      height: 961,
      caption: 'OBD-II Diagnostics desktop workstation console',
    }),
    'desktop',
  );
});

test('reorderItemsByIndex moves items immutably and handles bounds safely', () => {
  const base = ['a', 'b', 'c', 'd'];
  assert.deepEqual(reorderItemsByIndex(base, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(reorderItemsByIndex(base, 3, 1), ['a', 'd', 'b', 'c']);
  assert.deepEqual(reorderItemsByIndex(base, 1, 1), base);
  assert.deepEqual(reorderItemsByIndex(base, -1, 2), base);
  assert.deepEqual(base, ['a', 'b', 'c', 'd']);
});

test('shareable URL and prefilled inquiry builders generate valid canonical links', () => {
  assert.equal(
    buildProjectShareUrl('ra-mti-remap', 'https://hub.example.com/'),
    'https://hub.example.com/projects/ra-mti-remap',
  );
  assert.equal(
    buildAlbumShareUrl('album-exec-collection-2026', 'mobile', 'https://hub.example.com'),
    'https://hub.example.com/gallery?album=album-exec-collection-2026&media=mobile',
  );
  assert.equal(
    buildProjectInquiryPath('autosync', { topic: 'demo' }),
    '/contact?project=autosync&topic=demo',
  );
  assert.equal(
    buildProjectInquiryPath('ramp'),
    '/contact?project=ramp',
  );
});

