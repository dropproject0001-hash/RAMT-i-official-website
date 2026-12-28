import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProjectBriefingRequests, extractSlideText } from './googleWorkspace.ts';
import type { ProjectRecord } from './types.ts';

test('buildProjectBriefingRequests formats slide requests strictly from project fields', () => {
  const proj: ProjectRecord = {
    id: 'ramti-open-remap',
    title: 'RAMTi Open Remap',
    slug: 'ra-mti-remap',
    shortDescription: 'Active 10-user early access ECU calibration suite.',
    categoryId: 'cat-remap',
    categoryName: 'ECU Calibration',
    developmentStatus: 'In Development',
    publicationStatus: 'published',
    featured: true,
    innovationHighlight: true,
    versionLabel: 'v0.9 Prototype',
    features: ['Baseline bin backup', 'Safe map diff preview'],
    specs: [{ label: 'Users', value: '10 Prototype Testers' }],
    order: 2,
    createdBy: 'u1',
    updatedBy: 'u1',
  };

  const built = buildProjectBriefingRequests(proj);
  assert.match(built.title, /RAMTi Open Remap/);
  assert.equal(built.requests.length, 3);
  const bodyInsert = built.requests[2] as { insertText?: { text?: string } };
  assert.match(bodyInsert.insertText?.text || '', /v0\.9 Prototype/);
  assert.match(bodyInsert.insertText?.text || '', /Baseline bin backup/);
});

test('extractSlideText extracts slide headline and body cleanly', () => {
  const summary = extractSlideText(
    {
      objectId: 's1',
      pageElements: [
        { shape: { text: { textElements: [{ textRun: { content: 'AutoSync Live\n' } }] } } },
        { shape: { text: { textElements: [{ textRun: { content: 'CAN-Bus telemetry pipeline' } }] } } },
      ],
    },
    0,
  );
  assert.equal(summary.objectId, 's1');
  assert.equal(summary.titleText, 'AutoSync Live');
  assert.equal(summary.bodyText, 'CAN-Bus telemetry pipeline');
});
