import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFieldDiff,
  buildLocalPortfolioAuditSignals,
  buildUpdateFingerprint,
  captureOriginalSnapshot,
  detectProtectedScope,
  enforceProposalGuardrails,
  resolveCorePortfolioLabel,
  sanitizePatchForEntityType,
} from './aiUpdateGuardrails';
import type { ProjectRecord } from './types';

const SAMPLE_PROJECTS: ProjectRecord[] = [
  {
    id: 'auto-electric-lab-remastered-executive-edition',
    title: 'Auto Electric Lab Remastered Executive Edition',
    slug: 'auto-electric-lab-remastered-executive-edition',
    shortDescription: 'Executive diagnostic and electrical circuit simulator platform.',
    categoryId: 'cat-exec',
    categoryName: 'Auto Electric Lab',
    developmentStatus: 'Active',
    publicationStatus: 'published',
    featured: true,
    innovationHighlight: true,
    versionLabel: '',
    order: 1,
    createdBy: 'admin',
    updatedBy: 'admin',
  },
  {
    id: 'ra-mti-remap',
    title: 'RA MTI Remap',
    slug: 'ra-mti-remap',
    shortDescription: 'Open calibration prototypes.',
    categoryId: 'cat-remap',
    categoryName: 'RA MTI Remap',
    developmentStatus: 'In Development',
    publicationStatus: 'published',
    featured: true,
    innovationHighlight: true,
    versionLabel: 'Prototype',
    order: 2,
    createdBy: 'admin',
    updatedBy: 'admin',
  },
  {
    id: 'autosync',
    title: 'AutoSync',
    slug: 'autosync',
    shortDescription: 'Live OBD-II and CAN telemetry monitoring suite.',
    categoryId: 'cat-autosync',
    categoryName: 'AutoSync',
    developmentStatus: 'In Development',
    publicationStatus: 'published',
    featured: true,
    innovationHighlight: true,
    versionLabel: 'v0.9',
    order: 3,
    createdBy: 'admin',
    updatedBy: 'admin',
  },
];

test('recognizes core RAMT-I independent applications without merging', () => {
  const exec = resolveCorePortfolioLabel(SAMPLE_PROJECTS[0]);
  const remap = resolveCorePortfolioLabel(SAMPLE_PROJECTS[1]);
  const autosync = resolveCorePortfolioLabel(SAMPLE_PROJECTS[2]);
  assert.equal(exec?.stageLabel, 'Live Production');
  assert.equal(remap?.stageLabel, '10 Early-Access Prototypes');
  assert.equal(autosync?.stageLabel, 'Development / Live Monitoring');
});

test('blocks protected scope changes (auth, schema, deployment, architecture)', () => {
  const authAttempt = detectProtectedScope('Update authentication OAuth client and disable login');
  assert.equal(authAttempt.scopeCheck, 'protected_scope_blocked');
  assert.ok(authAttempt.reasons.length >= 1);

  const schemaAttempt = detectProtectedScope('Run database schema migration and modify firestore.rules');
  assert.equal(schemaAttempt.scopeCheck, 'protected_scope_blocked');

  const routine = detectProtectedScope('Update AutoSync v1.1 release notes and telemetry summary');
  assert.equal(routine.scopeCheck, 'routine_content');
  assert.equal(routine.reasons.length, 0);
});

test('strips unauthorized keys during patch sanitization', () => {
  const safe = sanitizePatchForEntityType('project', {
    versionLabel: 'v2.4',
    createdBy: 'attacker',
    publicationStatus: 'published',
    role: 'super_admin',
    shortDescription: 'Clean updated summary.',
  });
  assert.deepEqual(safe, {
    versionLabel: 'v2.4',
    shortDescription: 'Clean updated summary.',
  });
});

test('flags duplicate fingerprints and conflicting pending project fields', () => {
  const fp = buildUpdateFingerprint({
    targetProjectId: 'autosync',
    targetEntityType: 'update',
    title: 'AutoSync v1.0 Notes',
    sourceRef: 'notes:1',
  });

  const duplicateRes = enforceProposalGuardrails({
    proposal: {
      signalId: 'sig-1',
      title: 'AutoSync v1.0 Notes',
      targetProjectId: 'autosync',
      targetProjectTitle: 'AutoSync',
      targetEntityType: 'update',
      sourceType: 'owner_notes',
      sourceRef: 'notes:1',
      summary: 'Duplicate check',
      rationale: 'Test',
      proposedPatch: { title: 'AutoSync v1.0 Notes', content: 'Body text' },
      originalSnapshot: {},
      verifiedFact: true,
    },
    projects: SAMPLE_PROJECTS,
    existingFingerprints: new Set([fp]),
    activePendingProjectFields: new Map(),
  });
  assert.equal(duplicateRes.classification, 'DUPLICATE');
  assert.equal(duplicateRes.autoStageEligible, false);

  const conflictRes = enforceProposalGuardrails({
    proposal: {
      signalId: 'sig-2',
      title: 'Change AutoSync version',
      targetProjectId: 'autosync',
      targetProjectTitle: 'AutoSync',
      targetEntityType: 'project',
      targetEntityId: 'autosync',
      sourceType: 'owner_notes',
      sourceRef: 'notes:2',
      summary: 'Bump version to v1.0',
      rationale: 'Release',
      proposedPatch: { versionLabel: 'v1.0' },
      originalSnapshot: { versionLabel: 'v0.9' },
      verifiedFact: true,
    },
    projects: SAMPLE_PROJECTS,
    existingFingerprints: new Set(),
    activePendingProjectFields: new Map([['autosync', new Set(['versionLabel'])]]),
  });
  assert.equal(conflictRes.classification, 'CONFLICTING');
  assert.equal(conflictRes.autoStageEligible, false);
});

test('auto-stages verified routine unpublished journal drafts only', () => {
  const draftRes = enforceProposalGuardrails({
    proposal: {
      signalId: 'sig-3',
      title: 'AutoSync CAN Bus Logging Release Note',
      targetProjectId: 'autosync',
      targetProjectTitle: 'AutoSync',
      targetEntityType: 'update',
      sourceType: 'owner_notes',
      sourceRef: 'owner_notes',
      summary: 'Verified release note for AutoSync CAN logger.',
      rationale: 'Owner supplied verified notes',
      proposedPatch: {
        title: 'AutoSync CAN Bus Logging Release Note',
        summary: 'Verified summary.',
        content: 'Detailed release note.',
        publicationStatus: 'draft',
      },
      originalSnapshot: {},
      verifiedFact: true,
    },
    projects: SAMPLE_PROJECTS,
    existingFingerprints: new Set(),
    activePendingProjectFields: new Map(),
  });
  assert.equal(draftRes.classification, 'VERIFIED');
  assert.equal(draftRes.autoStageEligible, true);

  const blockedRes = enforceProposalGuardrails({
    proposal: {
      signalId: 'sig-4',
      title: 'Modify firestore.rules for AutoSync',
      targetProjectId: 'autosync',
      targetProjectTitle: 'AutoSync',
      targetEntityType: 'update',
      sourceType: 'owner_notes',
      sourceRef: 'owner_notes',
      summary: 'Change database schema and authentication rules.',
      rationale: 'Requested change',
      proposedPatch: { title: 'Modify firestore.rules for AutoSync', content: 'Body' },
      originalSnapshot: {},
      verifiedFact: true,
    },
    projects: SAMPLE_PROJECTS,
    existingFingerprints: new Set(),
    activePendingProjectFields: new Map(),
  });
  assert.equal(blockedRes.scopeCheck, 'protected_scope_blocked');
  assert.equal(blockedRes.classification, 'REQUIRES_APPROVAL');
  assert.equal(blockedRes.autoStageEligible, false);
});

test('builds deterministic rollback snapshots and field diffs', () => {
  const before = captureOriginalSnapshot(
    'project',
    { versionLabel: 'v2.0', shortDescription: 'New summary' },
    { versionLabel: 'v1.9', shortDescription: 'Old summary', unrelated: 'ignored' },
  );
  assert.deepEqual(before, { versionLabel: 'v1.9', shortDescription: 'Old summary' });

  const diff = buildFieldDiff(before, { versionLabel: 'v2.0', shortDescription: 'Old summary' });
  assert.equal(diff.length, 2);
  assert.equal(diff[0].changed, true);
  assert.equal(diff[0].before, 'v1.9');
  assert.equal(diff[0].after, 'v2.0');
  assert.equal(diff[1].changed, false);
});

test('local portfolio audit flags missing version labels, short descriptions, and missing core docs', () => {
  const signals = buildLocalPortfolioAuditSignals({
    projects: SAMPLE_PROJECTS,
    updates: [],
    documents: [],
  });
  assert.ok(signals.some((s) => s.signalId === 'audit-version-auto-electric-lab-remastered-executive-edition'));
  assert.ok(signals.some((s) => s.signalId === 'audit-docs-ra-mti-remap'));
  assert.ok(signals.some((s) => s.signalId === 'audit-journal-autosync'));
});
