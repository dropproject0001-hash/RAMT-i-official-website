/**
 * Pure deterministic guardrails, diffing, deduplication, and rollback helpers
 * for the RAMT-I Three-Tier AI Intelligent Update Management System.
 * Zero Firebase or DOM imports so all invariants are unit-tested via `node:test`.
 */
import type {
  AiUpdateClassification,
  AiUpdateScopeCheck,
  AiUpdateSourceType,
  AiUpdateTargetType,
  ProjectRecord,
  UpdateRecord,
  DocumentRecord,
} from './types';

export interface RamtiCoreProjectRef {
  key: string;
  displayName: string;
  stageLabel: string;
  slugHints: string[];
}

/**
 * The four independent core RAMT-I applications explicitly recognized by the
 * update-management system. Dynamic Firestore projects are also supported and
 * never merged with one another.
 */
export const RAMTI_CORE_PORTFOLIO: RamtiCoreProjectRef[] = [
  {
    key: 'auto-electric-lab-pro-remastered',
    displayName: 'Auto Electric Lab Pro Remastered',
    stageLabel: 'Live Production',
    slugHints: ['auto-electric-lab-remastered-executive-edition', 'auto-electric-lab'],
  },
  {
    key: 'ramti-open-remap',
    displayName: 'RAMTI Open Remap',
    stageLabel: '10 Early-Access Prototypes',
    slugHints: ['ra-mti-remap', 'open-remap'],
  },
  {
    key: 'ramti-autosync',
    displayName: 'RAMTI AutoSync',
    stageLabel: 'Development / Live Monitoring',
    slugHints: ['autosync', 'ramti-autosync'],
  },
  {
    key: 'auto-electric-lab-pro-v1',
    displayName: 'Auto Electric Lab Pro V1',
    stageLabel: 'Academic NC II / NC III',
    slugHints: ['auto-electric-lab-academic-version', 'auto-electric-lab-v1'],
  },
];

export interface DetectedSignal {
  signalId: string;
  sourceType: AiUpdateSourceType;
  sourceRef: string;
  targetProjectId: string;
  targetEntityType: AiUpdateTargetType;
  targetEntityId?: string;
  headline: string;
  evidenceSummary: string;
  verifiedFact: boolean;
  suggestedFields?: Record<string, unknown>;
}

export interface OrganizedProposal {
  signalId: string;
  title: string;
  targetProjectId: string;
  targetProjectTitle: string;
  targetEntityType: AiUpdateTargetType;
  targetEntityId?: string;
  sourceType: AiUpdateSourceType;
  sourceRef: string;
  classification: AiUpdateClassification;
  scopeCheck: AiUpdateScopeCheck;
  summary: string;
  rationale: string;
  proposedPatch: Record<string, unknown>;
  originalSnapshot: Record<string, unknown>;
  fingerprint: string;
  autoStageEligible: boolean;
}

export interface FieldDiffEntry {
  field: string;
  before: string;
  after: string;
  changed: boolean;
}

const PROTECTED_SCOPE_PATTERNS: Array<{ reason: string; regex: RegExp }> = [
  { reason: 'Database schema or rules change', regex: /\b(firestore\.rules|security rules|database schema|drop table|migrate database|collection redesign|schema migration)\b/i },
  { reason: 'Authentication or permissions change', regex: /\b(authentication|oauth client|rbac|super admin role|disable auth|bypass login|iam policy|api key|service account)\b/i },
  { reason: 'Deployment or infrastructure change', regex: /\b(deployment config|cloud run|hosting config|dockerfile|ci\/cd|vercel|dns record|ssl cert|server\.ts rewrite)\b/i },
  { reason: 'Architecture or destructive code change', regex: /\b(rebuild website|restructure app|delete all projects|remove feature|replace database|rewrite routing|merge databases)\b/i },
];

export const ALLOWED_PROJECT_PATCH_KEYS = [
  'tagline',
  'shortDescription',
  'fullDescription',
  'developmentStatus',
  'versionLabel',
  'features',
  'objectives',
  'milestones',
] as const;

export const ALLOWED_UPDATE_PATCH_KEYS = [
  'title',
  'updateCategory',
  'summary',
  'content',
  'displayDate',
  'milestones',
  'publicationStatus',
] as const;

export const ALLOWED_ANNOUNCEMENT_PATCH_KEYS = [
  'title',
  'body',
  'displayDate',
  'linkUrl',
  'publicationStatus',
] as const;

export const ALLOWED_DOCUMENT_PATCH_KEYS = [
  'title',
  'description',
  'docType',
  'visibility',
  'publicationStatus',
] as const;

export function detectProtectedScope(text: string): {
  scopeCheck: AiUpdateScopeCheck;
  reasons: string[];
} {
  const reasons: string[] = [];
  for (const rule of PROTECTED_SCOPE_PATTERNS) {
    if (rule.regex.test(text)) {
      reasons.push(rule.reason);
    }
  }
  return {
    scopeCheck: reasons.length > 0 ? 'protected_scope_blocked' : 'routine_content',
    reasons,
  };
}

export function normalizeTextForHash(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Deterministic lightweight fingerprint (no Node crypto dependency so it runs
 * identically in browsers, Express, and `node:test`).
 */
export function buildUpdateFingerprint(parts: {
  targetProjectId: string;
  targetEntityType: AiUpdateTargetType;
  targetEntityId?: string;
  title: string;
  sourceRef?: string;
}): string {
  const raw = [
    parts.targetProjectId.toLowerCase().trim(),
    parts.targetEntityType,
    (parts.targetEntityId || 'new').toLowerCase().trim(),
    normalizeTextForHash(parts.title),
    normalizeTextForHash(parts.sourceRef || ''),
  ].join('|');

  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hashHex = (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  return `fp-${parts.targetEntityType}-${hashHex}`.slice(0, 120);
}

export function resolveCorePortfolioLabel(project: Pick<ProjectRecord, 'id' | 'slug' | 'title'>): RamtiCoreProjectRef | null {
  const slugLower = (project.slug || '').toLowerCase();
  const idLower = (project.id || '').toLowerCase();
  for (const ref of RAMTI_CORE_PORTFOLIO) {
    if (ref.slugHints.some((hint) => slugLower === hint || idLower === hint)) {
      return ref;
    }
  }
  return null;
}

export function sanitizePatchForEntityType(
  entityType: AiUpdateTargetType,
  rawPatch: Record<string, unknown>,
): Record<string, unknown> {
  const allowedList: readonly string[] =
    entityType === 'project'
      ? ALLOWED_PROJECT_PATCH_KEYS
      : entityType === 'update'
        ? ALLOWED_UPDATE_PATCH_KEYS
        : entityType === 'announcement'
          ? ALLOWED_ANNOUNCEMENT_PATCH_KEYS
          : ALLOWED_DOCUMENT_PATCH_KEYS;

  const allowed = new Set(allowedList);
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawPatch)) {
    if (!allowed.has(key)) continue;
    if (value === undefined || value === null) continue;
    safe[key] = value;
  }
  return safe;
}

export function captureOriginalSnapshot(
  entityType: AiUpdateTargetType,
  proposedPatch: Record<string, unknown>,
  existingRecord: Record<string, unknown> | null,
): Record<string, unknown> {
  if (!existingRecord) return {};
  const snapshot: Record<string, unknown> = {};
  for (const key of Object.keys(proposedPatch)) {
    if (key in existingRecord) {
      snapshot[key] = existingRecord[key];
    } else if (entityType === 'project' || entityType === 'update' || entityType === 'announcement' || entityType === 'document') {
      snapshot[key] = null;
    }
  }
  return snapshot;
}

export function buildFieldDiff(
  originalSnapshot: Record<string, unknown>,
  proposedPatch: Record<string, unknown>,
): FieldDiffEntry[] {
  const formatVal = (v: unknown): string => {
    if (v === undefined || v === null || v === '') return '—';
    if (typeof v === 'string') return v;
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  };

  return Object.keys(proposedPatch).map((field) => {
    const before = formatVal(originalSnapshot[field]);
    const after = formatVal(proposedPatch[field]);
    return {
      field,
      before,
      after,
      changed: before !== after,
    };
  });
}

/**
 * Deterministic Tier 1 local audit signals over real Firestore portfolio data
 * (never fabricates external commits or unverified features).
 */
export function buildLocalPortfolioAuditSignals(params: {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  documents: DocumentRecord[];
}): DetectedSignal[] {
  const signals: DetectedSignal[] = [];
  const updatesByProject = new Map<string, number>();
  for (const u of params.updates) {
    updatesByProject.set(u.projectId, (updatesByProject.get(u.projectId) || 0) + 1);
  }
  const docsByProject = new Map<string, number>();
  for (const d of params.documents) {
    docsByProject.set(d.projectId, (docsByProject.get(d.projectId) || 0) + 1);
  }

  for (const project of params.projects) {
    const core = resolveCorePortfolioLabel(project);
    const label = core ? `${project.title} (${core.stageLabel})` : project.title;

    if (!project.versionLabel || !project.versionLabel.trim()) {
      signals.push({
        signalId: `audit-version-${project.id}`,
        sourceType: 'firestore_audit',
        sourceRef: `projects/${project.id}`,
        targetProjectId: project.id,
        targetEntityType: 'project',
        targetEntityId: project.id,
        headline: `Missing version label on ${project.title}`,
        evidenceSummary: `Project record "${label}" has no versionLabel set in Firestore.`,
        verifiedFact: true,
        suggestedFields: {
          versionLabel: project.developmentStatus === 'Active' ? 'v1.0' : 'Prototype',
        },
      });
    }

    if (!project.shortDescription || project.shortDescription.trim().length < 25) {
      signals.push({
        signalId: `audit-desc-${project.id}`,
        sourceType: 'firestore_audit',
        sourceRef: `projects/${project.id}`,
        targetProjectId: project.id,
        targetEntityType: 'project',
        targetEntityId: project.id,
        headline: `Incomplete short description for ${project.title}`,
        evidenceSummary: `Existing shortDescription is empty or shorter than 25 characters on "${label}".`,
        verifiedFact: true,
      });
    }

    const updateCount = updatesByProject.get(project.id) || 0;
    if (project.publicationStatus === 'published' && updateCount === 0) {
      signals.push({
        signalId: `audit-journal-${project.id}`,
        sourceType: 'firestore_audit',
        sourceRef: `projects/${project.id}`,
        targetProjectId: project.id,
        targetEntityType: 'update',
        headline: `Initial release journal draft for ${project.title}`,
        evidenceSummary: `Published project "${label}" currently has 0 journal entries in Firestore.`,
        verifiedFact: true,
        suggestedFields: {
          title: `${project.title} — Current Status Summary`,
          updateCategory: 'Release',
          summary: (project.shortDescription || `${project.title} is currently ${project.developmentStatus}.`).slice(0, 380),
          content: project.fullDescription || project.shortDescription || `${project.title} (${project.developmentStatus}).`,
          publicationStatus: 'draft',
        },
      });
    }

    const docCount = docsByProject.get(project.id) || 0;
    if (core && docCount === 0) {
      signals.push({
        signalId: `audit-docs-${project.id}`,
        sourceType: 'firestore_audit',
        sourceRef: `documents?projectId=${project.id}`,
        targetProjectId: project.id,
        targetEntityType: 'document',
        headline: `No technical documentation linked for ${core.displayName}`,
        evidenceSummary: `Core RAMT-I application "${label}" currently has 0 entries in the Document Vault.`,
        verifiedFact: true,
      });
    }
  }

  return signals;
}

/**
 * Validate and enforce deterministic Tier 2 classification rules over candidate
 * proposals returned by AI or local audits.
 */
export function enforceProposalGuardrails(params: {
  proposal: Omit<OrganizedProposal, 'fingerprint' | 'scopeCheck' | 'classification' | 'autoStageEligible'> & {
    suggestedClassification?: AiUpdateClassification;
    verifiedFact?: boolean;
  };
  projects: ProjectRecord[];
  existingFingerprints: Set<string>;
  activePendingProjectFields: Map<string, Set<string>>;
}): OrganizedProposal {
  const { proposal, projects, existingFingerprints, activePendingProjectFields } = params;
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const targetProject = projectMap.get(proposal.targetProjectId);

  const safeProjectId = targetProject ? targetProject.id : projects[0]?.id || 'unknown-project';
  const safeProjectTitle = targetProject ? targetProject.title : proposal.targetProjectTitle || 'Unassigned Project';

  const sanitizedPatch = sanitizePatchForEntityType(proposal.targetEntityType, proposal.proposedPatch);
  const fullText = [
    proposal.title,
    proposal.summary,
    proposal.rationale,
    JSON.stringify(sanitizedPatch),
  ].join(' ');

  const scope = detectProtectedScope(fullText);
  const fingerprint = buildUpdateFingerprint({
    targetProjectId: safeProjectId,
    targetEntityType: proposal.targetEntityType,
    targetEntityId: proposal.targetEntityId,
    title: proposal.title,
    sourceRef: proposal.sourceRef,
  });

  let classification: AiUpdateClassification = proposal.suggestedClassification || 'PENDING_VALIDATION';
  let rationale = proposal.rationale || '';

  if (scope.scopeCheck === 'protected_scope_blocked') {
    classification = 'REQUIRES_APPROVAL';
    rationale = `Blocked from automation — protected scope detected (${scope.reasons.join('; ')}). ${rationale}`.trim();
  } else if (!targetProject) {
    classification = 'CONFLICTING';
    rationale = `Target project "${proposal.targetProjectId}" was not found in the active Firestore portfolio. ${rationale}`.trim();
  } else if (existingFingerprints.has(fingerprint)) {
    classification = 'DUPLICATE';
    rationale = `Matching update fingerprint already exists in the queue. ${rationale}`.trim();
  } else if (proposal.targetEntityType === 'project' && proposal.targetEntityId) {
    const busyFields = activePendingProjectFields.get(proposal.targetEntityId);
    const overlapping = Object.keys(sanitizedPatch).filter((k) => busyFields?.has(k));
    if (overlapping.length > 0) {
      classification = 'CONFLICTING';
      rationale = `Overlaps with another pending update affecting field(s): ${overlapping.join(', ')}. ${rationale}`.trim();
    } else if (proposal.verifiedFact) {
      classification = 'REQUIRES_APPROVAL';
    }
  } else if (proposal.targetEntityType === 'update' || proposal.targetEntityType === 'announcement') {
    if (proposal.verifiedFact && Object.keys(sanitizedPatch).length > 0) {
      classification = 'VERIFIED';
    } else {
      classification = 'PENDING_VALIDATION';
    }
  } else if (proposal.targetEntityType === 'document') {
    classification = proposal.verifiedFact ? 'REQUIRES_APPROVAL' : 'PENDING_VALIDATION';
  }

  // Only safe, non-duplicate, routine new unpublished journal/announcement drafts auto-stage.
  const autoStageEligible =
    scope.scopeCheck === 'routine_content' &&
    classification === 'VERIFIED' &&
    (proposal.targetEntityType === 'update' || proposal.targetEntityType === 'announcement') &&
    !proposal.targetEntityId &&
    Object.keys(sanitizedPatch).length > 0;

  return {
    signalId: proposal.signalId,
    title: proposal.title.trim().slice(0, 180) || 'Untitled Update Proposal',
    targetProjectId: safeProjectId,
    targetProjectTitle: safeProjectTitle.slice(0, 140),
    targetEntityType: proposal.targetEntityType,
    targetEntityId: proposal.targetEntityId,
    sourceType: proposal.sourceType,
    sourceRef: proposal.sourceRef.slice(0, 240),
    classification,
    scopeCheck: scope.scopeCheck,
    summary: proposal.summary.trim().slice(0, 500),
    rationale: rationale.slice(0, 1000),
    proposedPatch: sanitizedPatch,
    originalSnapshot: proposal.originalSnapshot,
    fingerprint,
    autoStageEligible,
  };
}

export function safeJsonParseObject(raw?: string | null): Record<string, unknown> {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function formatBoundedJson(obj: Record<string, unknown>, maxLen = 19500): string {
  const str = JSON.stringify(obj);
  if (str.length <= maxLen) return str;
  return '{}';
}
