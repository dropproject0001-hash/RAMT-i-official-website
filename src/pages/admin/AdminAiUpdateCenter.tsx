import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  HardDrive,
  History,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useGoogleDrive } from '../../contexts/GoogleDriveContext';
import { useToast } from '../../contexts/ToastContext';
import {
  adminApplyEntityPatch,
  adminDeleteAiUpdateRecord,
  adminSaveAiUpdateRecord,
  adminSaveAnnouncement,
  adminSaveDocument,
  adminSaveUpdate,
  logActivity,
} from '../../lib/repository';
import {
  buildFieldDiff,
  buildLocalPortfolioAuditSignals,
  captureOriginalSnapshot,
  enforceProposalGuardrails,
  formatBoundedJson,
  RAMTI_CORE_PORTFOLIO,
  safeJsonParseObject,
  sanitizePatchForEntityType,
  type DetectedSignal,
} from '../../lib/aiUpdateGuardrails';
import { listDriveFiles } from '../../lib/googleDrive';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import {
  formatTimestamp,
  type AiUpdateClassification,
  type AiUpdateRecord,
  type AnnouncementRecord,
  type DocumentRecord,
  type ProjectRecord,
  type UpdateRecord,
} from '../../lib/types';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface AdminAiUpdateCenterProps {
  records: AiUpdateRecord[];
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  announcements: AnnouncementRecord[];
  documents: DocumentRecord[];
  onRefresh: () => Promise<void>;
}

const CLASSIFICATION_META: Record<
  AiUpdateClassification,
  { label: string; colorClass: string; icon: React.FC<{ className?: string }> }
> = {
  VERIFIED: { label: 'Verified', colorClass: 'text-emerald-400', icon: CheckCircle2 },
  PENDING_VALIDATION: { label: 'Pending Validation', colorClass: 'text-sky-400', icon: Clock },
  DUPLICATE: { label: 'Duplicate', colorClass: 'text-[#6E7C91]', icon: Copy },
  CONFLICTING: { label: 'Conflicting', colorClass: 'text-amber-400', icon: AlertTriangle },
  REQUIRES_APPROVAL: { label: 'Requires Approval', colorClass: 'text-amber-300', icon: ShieldAlert },
  SUCCESSFULLY_IMPLEMENTED: { label: 'Implemented', colorClass: 'text-emerald-300', icon: ShieldCheck },
  FAILED: { label: 'Failed', colorClass: 'text-red-400', icon: XCircle },
};

const TIER_LABELS: Record<AiUpdateRecord['responsibleTier'], string> = {
  tier_1_monitor: 'Tier 1 · Monitor',
  tier_2_organizer: 'Tier 2 · Organizer',
  tier_3_implementer: 'Tier 3 · Implementer',
};

const SOURCE_LABELS: Record<AiUpdateRecord['sourceType'], string> = {
  firestore_audit: 'Firestore Audit',
  google_drive: 'Google Drive',
  owner_notes: 'Owner Notes',
};

export const AdminAiUpdateCenter: React.FC<AdminAiUpdateCenterProps> = ({
  records,
  projects,
  updates,
  announcements,
  documents,
  onRefresh,
}) => {
  const { user, isSuperAdmin } = useAuth();
  const drive = useGoogleDrive();
  const toast = useToast();

  // Scan configuration
  const [scanFirestore, setScanFirestore] = useState(true);
  const [scanDrive, setScanDrive] = useState(true);
  const [scanNotes, setScanNotes] = useState(true);
  const [ownerNotes, setOwnerNotes] = useState('');
  const [preferredProjectId, setPreferredProjectId] = useState('');
  const [updatePromptInstruction, setUpdatePromptInstruction] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanStage, setScanStage] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastScanSummary, setLastScanSummary] = useState<string | null>(null);

  // Queue filters
  const [classFilter, setClassFilter] = useState<'ALL' | AiUpdateClassification>('ALL');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  if (!isSuperAdmin) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-[#11151D] p-8 text-center space-y-4">
        <ShieldAlert className="mx-auto h-12 w-12 text-red-400" />
        <h2 className="font-display text-xl font-bold text-[#F1F5FA]">Super Admin Access Required</h2>
        <p className="text-sm text-[#93A0B4] max-w-md mx-auto">
          System and software updates can only be accessed and published by verified Super Admins. Free-tier, Pro, and Workshop Patron members can submit inquiries and attach zip archives or screenshots inside the Chat Hub.
        </p>
      </div>
    );
  }

  // Modal & confirmation states
  const [selectedRecord, setSelectedRecord] = useState<AiUpdateRecord | null>(null);
  const [confirmAction, setConfirmAction] = useState<'publish' | 'rollback' | 'delete' | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const countsByClass = useMemo(() => {
    const counts: Record<string, number> = {
      ALL: records.length,
      REQUIRES_APPROVAL: 0,
      PENDING_VALIDATION: 0,
      VERIFIED: 0,
      DUPLICATE: 0,
      CONFLICTING: 0,
      SUCCESSFULLY_IMPLEMENTED: 0,
      FAILED: 0,
    };
    for (const r of records) {
      counts[r.classification] = (counts[r.classification] || 0) + 1;
    }
    return counts;
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((r) => {
      if (classFilter !== 'ALL' && r.classification !== classFilter) return false;
      if (projectFilter !== 'ALL' && r.targetProjectId !== projectFilter) return false;
      if (q) {
        const hay = `${r.title} ${r.targetProjectTitle} ${r.summary} ${r.sourceRef || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, classFilter, projectFilter, searchTerm]);

  const lookupExistingEntity = (
    entityType: AiUpdateRecord['targetEntityType'],
    entityId?: string,
  ): Record<string, unknown> | null => {
    if (!entityId) return null;
    if (entityType === 'project') {
      const found = projects.find((p) => p.id === entityId);
      return found ? (found as unknown as Record<string, unknown>) : null;
    }
    if (entityType === 'update') {
      const found = updates.find((u) => u.id === entityId);
      return found ? (found as unknown as Record<string, unknown>) : null;
    }
    if (entityType === 'announcement') {
      const found = announcements.find((a) => a.id === entityId);
      return found ? (found as unknown as Record<string, unknown>) : null;
    }
    const found = documents.find((d) => d.id === entityId);
    return found ? (found as unknown as Record<string, unknown>) : null;
  };

  const handleRunScan = async () => {
    if (scanning) return;
    if (projects.length === 0) {
      setScanError('No projects exist in Firestore yet. Initialize or add a project before running a scan.');
      return;
    }
    if (!scanFirestore && !scanDrive && !scanNotes) {
      setScanError('Select at least one authorized source before starting a scan.');
      return;
    }
    if (scanNotes && !scanFirestore && !scanDrive && ownerNotes.trim().length < 5) {
      setScanError('Paste at least a short release note or changelog entry when scanning Owner Notes only.');
      return;
    }

    setScanning(true);
    setScanError(null);
    setLastScanSummary(null);

    try {
      const idToken = await user?.getIdToken();
      if (!idToken) {
        throw new Error('Verified Super Admin session token is unavailable. Please sign in again.');
      }

      const projectSummaries = projects.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        developmentStatus: p.developmentStatus,
        publicationStatus: p.publicationStatus,
        versionLabel: p.versionLabel || '',
        shortDescription: (p.shortDescription || '').slice(0, 400),
      }));

      // Step 1 — Tier 1 Monitor: collect authorized signals
      const collectedSignals: DetectedSignal[] = [];

      if (scanFirestore) {
        setScanStage('Tier 1 · Auditing existing Firestore portfolio records…');
        collectedSignals.push(
          ...buildLocalPortfolioAuditSignals({ projects, updates, documents }),
        );
      }

      const driveFilesPayload: Array<{
        id: string;
        name: string;
        folder: string;
        mimeType: string;
        modifiedTime: string;
      }> = [];

      if (scanDrive && drive.accessToken) {
        setScanStage('Tier 1 · Reading connected RAMTi Innovation Hub Drive folder…');
        const tree = await drive.ensureFolders(drive.accessToken);
        if (tree) {
          const [docsRes, mediaRes, backupsRes] = await Promise.all([
            listDriveFiles(drive.accessToken, { parentId: tree.documentsId, pageSize: 25 }),
            listDriveFiles(drive.accessToken, { parentId: tree.mediaLibraryId, pageSize: 15 }),
            listDriveFiles(drive.accessToken, { parentId: tree.backupsId, pageSize: 15 }),
          ]);
          for (const f of docsRes.files) {
            if (f.mimeType !== 'application/vnd.google-apps.folder') {
              driveFilesPayload.push({
                id: f.id,
                name: f.name,
                folder: 'Documents',
                mimeType: f.mimeType,
                modifiedTime: f.modifiedTime || '',
              });
            }
          }
          for (const f of mediaRes.files) {
            if (f.mimeType !== 'application/vnd.google-apps.folder') {
              driveFilesPayload.push({
                id: f.id,
                name: f.name,
                folder: 'Media Library',
                mimeType: f.mimeType,
                modifiedTime: f.modifiedTime || '',
              });
            }
          }
          for (const f of backupsRes.files) {
            if (f.mimeType !== 'application/vnd.google-apps.folder') {
              driveFilesPayload.push({
                id: f.id,
                name: f.name,
                folder: 'Backups',
                mimeType: f.mimeType,
                modifiedTime: f.modifiedTime || '',
              });
            }
          }
        }
      }

      const notesText = scanNotes ? ownerNotes.trim() : '';
      if (driveFilesPayload.length > 0 || notesText.length >= 5) {
        setScanStage('Tier 1 · Detecting candidate updates from Drive & owner notes…');
        const t1Resp = await fetch('/api/ai/update-monitor', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            projects: projectSummaries,
            driveFiles: driveFilesPayload,
            ownerNotes: notesText,
            promptInstruction: updatePromptInstruction.trim(),
            preferredProjectId,
            existingTitles: [
              ...updates.map((u) => u.title),
              ...documents.map((d) => d.title),
              ...records.map((r) => r.title),
            ].slice(0, 100),
          }),
        });
        const t1Data = (await t1Resp.json()) as { signals?: DetectedSignal[]; error?: string };
        if (!t1Resp.ok) {
          throw new Error(t1Data.error || 'Tier 1 Monitor scan failed.');
        }
        if (Array.isArray(t1Data.signals)) {
          collectedSignals.push(...t1Data.signals);
        }
      }

      if (collectedSignals.length === 0) {
        setLastScanSummary('Scan completed. No new candidate updates were detected from the selected sources.');
        toast.success('Tier 1 Monitor completed with 0 new signals.');
        return;
      }

      // Step 2 — Tier 2 Organizer: structure and classify (deterministic + AI when notes/Drive signals exist)
      const cappedSignals = collectedSignals.slice(0, 16);
      const aiEligibleSignals = cappedSignals.filter((s) => s.sourceType !== 'firestore_audit');
      const rawProposals: Array<{
        signalId: string;
        title: string;
        targetProjectId: string;
        targetProjectTitle: string;
        targetEntityType: AiUpdateRecord['targetEntityType'];
        targetEntityId?: string;
        sourceType: AiUpdateRecord['sourceType'];
        sourceRef: string;
        summary: string;
        rationale: string;
        suggestedClassification?: AiUpdateClassification;
        verifiedFact?: boolean;
        proposedPatch: Record<string, unknown>;
      }> = [];

      // Local audit signals stay deterministic (zero unnecessary AI hallucination or latency)
      for (const sig of cappedSignals.filter((s) => s.sourceType === 'firestore_audit')) {
        const proj = projects.find((p) => p.id === sig.targetProjectId);
        rawProposals.push({
          signalId: sig.signalId,
          title: sig.headline,
          targetProjectId: sig.targetProjectId,
          targetProjectTitle: proj?.title || sig.targetProjectId,
          targetEntityType: sig.targetEntityType,
          targetEntityId: sig.targetEntityId,
          sourceType: sig.sourceType,
          sourceRef: sig.sourceRef,
          summary: sig.evidenceSummary,
          rationale: 'Detected directly from existing Firestore portfolio metadata audit.',
          suggestedClassification: sig.targetEntityType === 'update' ? 'VERIFIED' : 'REQUIRES_APPROVAL',
          verifiedFact: sig.verifiedFact,
          proposedPatch: sig.suggestedFields || {},
        });
      }

      if (aiEligibleSignals.length > 0) {
        setScanStage('Tier 2 · Organizing, checking meaning, and validating project boundaries…');
        const t2Resp = await fetch('/api/ai/update-organize', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            projects: projectSummaries,
            signals: aiEligibleSignals,
          }),
        });
        const t2Data = (await t2Resp.json()) as {
          proposals?: typeof rawProposals;
          error?: string;
        };
        if (!t2Resp.ok) {
          throw new Error(t2Data.error || 'Tier 2 Organizer validation failed.');
        }
        if (Array.isArray(t2Data.proposals)) {
          rawProposals.push(...t2Data.proposals);
        }
      }

      // Step 3 — Deterministic Guardrails + Tier 3 Safe Draft Auto-Staging
      setScanStage('Tier 3 · Enforcing scope guardrails and staging verified unpublished drafts…');
      const existingFingerprints = new Set(records.map((r) => r.fingerprint));
      const activePendingProjectFields = new Map<string, Set<string>>();
      for (const r of records) {
        if (
          r.targetEntityType === 'project' &&
          r.targetEntityId &&
          (r.approvalStatus === 'pending' || r.classification === 'REQUIRES_APPROVAL' || r.classification === 'PENDING_VALIDATION')
        ) {
          const patch = safeJsonParseObject(r.proposedPatchJson);
          if (!activePendingProjectFields.has(r.targetEntityId)) {
            activePendingProjectFields.set(r.targetEntityId, new Set());
          }
          const set = activePendingProjectFields.get(r.targetEntityId)!;
          Object.keys(patch).forEach((k) => set.add(k));
        }
      }

      let savedCount = 0;
      let autoStagedCount = 0;
      let skippedDuplicates = 0;

      for (const prop of rawProposals) {
        const existingEntity = lookupExistingEntity(prop.targetEntityType, prop.targetEntityId);
        const origSnap = captureOriginalSnapshot(
          prop.targetEntityType,
          prop.proposedPatch,
          existingEntity,
        );

        const validated = enforceProposalGuardrails({
          proposal: {
            ...prop,
            originalSnapshot: origSnap,
          },
          projects,
          existingFingerprints,
          activePendingProjectFields,
        });

        // Suppress exact duplicates already stored so repeated scans stay clean
        if (validated.classification === 'DUPLICATE') {
          skippedDuplicates += 1;
          continue;
        }

        existingFingerprints.add(validated.fingerprint);

        let stagedDraftId: string | undefined;
        let finalTier: AiUpdateRecord['responsibleTier'] = 'tier_2_organizer';

        if (validated.autoStageEligible) {
          try {
            if (validated.targetEntityType === 'update') {
              stagedDraftId = await adminSaveUpdate({
                title: String(validated.proposedPatch.title || validated.title).slice(0, 180),
                projectId: validated.targetProjectId,
                projectTitle: validated.targetProjectTitle,
                updateCategory: String(validated.proposedPatch.updateCategory || 'Release'),
                summary: String(validated.proposedPatch.summary || validated.summary).slice(0, 400),
                content: String(validated.proposedPatch.content || validated.summary).slice(0, 8000),
                publicationStatus: 'draft',
              });
            } else if (validated.targetEntityType === 'announcement') {
              stagedDraftId = await adminSaveAnnouncement({
                title: String(validated.proposedPatch.title || validated.title).slice(0, 160),
                body: String(validated.proposedPatch.body || validated.summary).slice(0, 1200),
                publicationStatus: 'draft',
              });
            }
            if (stagedDraftId) {
              autoStagedCount += 1;
              finalTier = 'tier_3_implementer';
            }
          } catch {
            // Keep proposal queued for manual review if draft staging fails
          }
        }

        if (validated.targetEntityType === 'project' && validated.targetEntityId) {
          if (!activePendingProjectFields.has(validated.targetEntityId)) {
            activePendingProjectFields.set(validated.targetEntityId, new Set());
          }
          const set = activePendingProjectFields.get(validated.targetEntityId)!;
          Object.keys(validated.proposedPatch).forEach((k) => set.add(k));
        }

        await adminSaveAiUpdateRecord({
          fingerprint: validated.fingerprint,
          title: validated.title,
          targetProjectId: validated.targetProjectId,
          targetProjectTitle: validated.targetProjectTitle,
          targetEntityType: validated.targetEntityType,
          targetEntityId: validated.targetEntityId,
          sourceType: validated.sourceType,
          sourceRef: validated.sourceRef,
          responsibleTier: finalTier,
          classification: validated.classification,
          approvalStatus: 'pending',
          scopeCheck: validated.scopeCheck,
          summary: validated.summary,
          rationale: validated.rationale,
          originalSnapshotJson: formatBoundedJson(validated.originalSnapshot),
          proposedPatchJson: formatBoundedJson(validated.proposedPatch),
          stagedDraftId,
        });
        savedCount += 1;
      }

      await logActivity(
        'ai_scan',
        'ai_update_center',
        `Completed 3-tier scan: ${savedCount} queued, ${autoStagedCount} drafts staged, ${skippedDuplicates} duplicates skipped`,
      );

      if (scanNotes && notesText.length > 0) {
        setOwnerNotes('');
      }
      setLastScanSummary(
        `Scan finished: ${savedCount} proposal(s) queued · ${autoStagedCount} routine draft(s) auto-staged · ${skippedDuplicates} duplicate(s) skipped.`,
      );
      toast.success(`AI Update scan finished (${savedCount} queued, ${autoStagedCount} drafts staged).`);
      await onRefresh();
    } catch (err) {
      const msg = formatUserFacingError(err);
      setScanError(msg);
      toast.error(msg);
    } finally {
      setScanning(false);
      setScanStage('');
    }
  };

  const handleManualStageDraft = async (record: AiUpdateRecord) => {
    if (actionBusy || record.scopeCheck === 'protected_scope_blocked') return;
    setActionBusy(true);
    try {
      const patch = sanitizePatchForEntityType(
        record.targetEntityType,
        safeJsonParseObject(record.proposedPatchJson),
      );
      let stagedId: string;
      if (record.targetEntityType === 'update') {
        stagedId = await adminSaveUpdate({
          title: String(patch.title || record.title).slice(0, 180),
          projectId: record.targetProjectId,
          projectTitle: record.targetProjectTitle,
          updateCategory: String(patch.updateCategory || 'Engineering'),
          summary: String(patch.summary || record.summary).slice(0, 400),
          content: String(patch.content || record.summary).slice(0, 8000),
          publicationStatus: 'draft',
        });
      } else if (record.targetEntityType === 'announcement') {
        stagedId = await adminSaveAnnouncement({
          title: String(patch.title || record.title).slice(0, 160),
          body: String(patch.body || record.summary).slice(0, 1200),
          publicationStatus: 'draft',
        });
      } else if (record.targetEntityType === 'document') {
        stagedId = await adminSaveDocument({
          title: String(patch.title || record.title).slice(0, 180),
          projectId: record.targetProjectId,
          projectTitle: record.targetProjectTitle,
          docType: String(patch.docType || 'Specification'),
          description: String(patch.description || record.summary).slice(0, 1000),
          visibility: 'private',
          publicationStatus: 'draft',
        });
      } else {
        throw new Error('Project field edits cannot be staged separately — use Approve & Publish to apply.');
      }

      await adminSaveAiUpdateRecord(
        {
          ...record,
          responsibleTier: 'tier_3_implementer',
          stagedDraftId: stagedId,
        },
        record.id,
      );
      toast.success(`Staged unpublished draft (${stagedId}).`);
      await onRefresh();
      setSelectedRecord((prev) =>
        prev && prev.id === record.id
          ? { ...prev, responsibleTier: 'tier_3_implementer', stagedDraftId: stagedId }
          : prev,
      );
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleApproveAndPublish = async () => {
    if (!selectedRecord || actionBusy) return;
    setActionBusy(true);
    try {
      const record = selectedRecord;
      if (record.scopeCheck === 'protected_scope_blocked') {
        throw new Error('This record touches a protected scope (auth, schema, security, or deployment) and cannot be applied automatically.');
      }
      const rawPatch = safeJsonParseObject(record.proposedPatchJson);
      const patch = sanitizePatchForEntityType(record.targetEntityType, rawPatch);
      let resolvedEntityId = record.targetEntityId || record.stagedDraftId;
      let originalSnapshot = safeJsonParseObject(record.originalSnapshotJson);

      if (record.targetEntityType === 'project') {
        if (!record.targetEntityId) {
          throw new Error('Missing target project ID for project update.');
        }
        if (Object.keys(patch).length === 0) {
          throw new Error('No editable routine fields exist in this proposal. Edit the project directly in Projects.');
        }
        const existing = lookupExistingEntity('project', record.targetEntityId);
        if (!existing) {
          throw new Error('Target project no longer exists in Firestore.');
        }
        originalSnapshot = captureOriginalSnapshot('project', patch, existing);
        await adminApplyEntityPatch({
          entityType: 'project',
          entityId: record.targetEntityId,
          patch,
          reason: `Tier 3 approved update on "${record.targetProjectTitle}": ${record.title}`,
        });
        resolvedEntityId = record.targetEntityId;
      } else if (record.targetEntityType === 'update') {
        if (resolvedEntityId) {
          const existing = lookupExistingEntity('update', resolvedEntityId);
          originalSnapshot = existing
            ? captureOriginalSnapshot('update', { publicationStatus: 'published' }, existing)
            : { publicationStatus: 'draft' };
          await adminApplyEntityPatch({
            entityType: 'update',
            entityId: resolvedEntityId,
            patch: { ...patch, publicationStatus: 'published' },
            reason: `Tier 3 published journal update: ${record.title}`,
          });
        } else {
          resolvedEntityId = await adminSaveUpdate({
            title: String(patch.title || record.title).slice(0, 180),
            projectId: record.targetProjectId,
            projectTitle: record.targetProjectTitle,
            updateCategory: String(patch.updateCategory || 'Release'),
            summary: String(patch.summary || record.summary).slice(0, 400),
            content: String(patch.content || record.summary).slice(0, 8000),
            publicationStatus: 'published',
          });
          originalSnapshot = { createdNew: true, publicationStatus: 'draft' };
        }
      } else if (record.targetEntityType === 'announcement') {
        if (resolvedEntityId) {
          const existing = lookupExistingEntity('announcement', resolvedEntityId);
          originalSnapshot = existing
            ? captureOriginalSnapshot('announcement', { publicationStatus: 'published' }, existing)
            : { publicationStatus: 'draft' };
          await adminApplyEntityPatch({
            entityType: 'announcement',
            entityId: resolvedEntityId,
            patch: { ...patch, publicationStatus: 'published' },
            reason: `Tier 3 published announcement: ${record.title}`,
          });
        } else {
          resolvedEntityId = await adminSaveAnnouncement({
            title: String(patch.title || record.title).slice(0, 160),
            body: String(patch.body || record.summary).slice(0, 1200),
            publicationStatus: 'published',
          });
          originalSnapshot = { createdNew: true, publicationStatus: 'draft' };
        }
      } else if (record.targetEntityType === 'document') {
        if (resolvedEntityId) {
          const existing = lookupExistingEntity('document', resolvedEntityId);
          originalSnapshot = existing
            ? captureOriginalSnapshot('document', { ...patch, publicationStatus: 'published' }, existing)
            : { publicationStatus: 'draft' };
          await adminApplyEntityPatch({
            entityType: 'document',
            entityId: resolvedEntityId,
            patch: { ...patch, publicationStatus: 'published', visibility: 'public' },
            reason: `Tier 3 published document metadata: ${record.title}`,
          });
        } else {
          resolvedEntityId = await adminSaveDocument({
            title: String(patch.title || record.title).slice(0, 180),
            projectId: record.targetProjectId,
            projectTitle: record.targetProjectTitle,
            docType: String(patch.docType || 'Specification'),
            description: String(patch.description || record.summary).slice(0, 1000),
            visibility: 'private',
            publicationStatus: 'draft',
          });
          originalSnapshot = { createdNew: true, publicationStatus: 'draft' };
        }
      }

      await adminSaveAiUpdateRecord(
        {
          ...record,
          targetEntityId: resolvedEntityId,
          responsibleTier: 'tier_3_implementer',
          classification: 'SUCCESSFULLY_IMPLEMENTED',
          approvalStatus: 'approved',
          originalSnapshotJson: formatBoundedJson(originalSnapshot),
          errorDetails: undefined,
        },
        record.id,
      );

      toast.success(`Approved and implemented "${record.title}".`);
      setConfirmAction(null);
      setSelectedRecord(null);
      await onRefresh();
    } catch (err) {
      const msg = formatUserFacingError(err);
      await adminSaveAiUpdateRecord(
        {
          ...selectedRecord,
          responsibleTier: 'tier_3_implementer',
          classification: 'FAILED',
          errorDetails: msg,
        },
        selectedRecord.id,
      );
      toast.error(msg);
      setConfirmAction(null);
      await onRefresh();
    } finally {
      setActionBusy(false);
    }
  };

  const handleReject = async (record: AiUpdateRecord) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await adminSaveAiUpdateRecord(
        {
          ...record,
          approvalStatus: 'rejected',
        },
        record.id,
      );
      await logActivity('ai_reject', 'ai_update_record', `Rejected AI update proposal "${record.title}"`, record.id);
      toast.success('Proposal marked as rejected.');
      setSelectedRecord(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRollback = async () => {
    if (!selectedRecord || actionBusy) return;
    setActionBusy(true);
    try {
      const record = selectedRecord;
      const targetId = record.targetEntityId || record.stagedDraftId;
      if (!targetId) {
        throw new Error('No target record ID available for rollback.');
      }
      const orig = safeJsonParseObject(record.originalSnapshotJson);
      if (Object.keys(orig).length === 0) {
        throw new Error('No original snapshot was captured for this record.');
      }

      if (orig.createdNew) {
        await adminApplyEntityPatch({
          entityType: record.targetEntityType,
          entityId: targetId,
          patch: { publicationStatus: 'draft' },
          reason: `Rollback AI update "${record.title}" back to draft`,
        });
      } else {
        await adminApplyEntityPatch({
          entityType: record.targetEntityType,
          entityId: targetId,
          patch: orig,
          reason: `Rollback AI update "${record.title}" to pre-change snapshot`,
        });
      }

      await adminSaveAiUpdateRecord(
        {
          ...record,
          approvalStatus: 'rolled_back',
          classification: 'PENDING_VALIDATION',
          responsibleTier: 'tier_3_implementer',
        },
        record.id,
      );
      toast.success(`Rolled back "${record.title}" to its previous state.`);
      setConfirmAction(null);
      setSelectedRecord(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!selectedRecord || actionBusy) return;
    setActionBusy(true);
    try {
      await adminDeleteAiUpdateRecord(selectedRecord.id, selectedRecord.title);
      toast.success('Removed update record from queue.');
      setConfirmAction(null);
      setSelectedRecord(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  const selectedDiff = useMemo(() => {
    if (!selectedRecord) return [];
    const before = safeJsonParseObject(selectedRecord.originalSnapshotJson);
    const after = safeJsonParseObject(selectedRecord.proposedPatchJson);
    return buildFieldDiff(before, after);
  }, [selectedRecord]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            AI Update Center
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Three-Tier AI Intelligent Update Management System for the existing RAMT-I portfolio.
          </p>
        </div>
        <div className="text-xs text-[#6E7C91] font-mono-nums shrink-0">
          {projects.length} independent projects · {records.length} queued records
        </div>
      </div>

      {/* Three-Tier Architecture Summary Strip (Flat hairline dividers, no nested cards) */}
      <div className="grid grid-cols-1 md:grid-cols-3 border border-[#252D3C] rounded-lg bg-[#0B0E14] divide-y md:divide-y-0 md:divide-x divide-[#252D3C]">
        <div className="p-5">
          <div className="text-xs font-medium text-[#52A0FF]">01. Tier 1 — Monitor</div>
          <div className="mt-1 font-display text-base font-semibold text-[#F1F5FA]">Detect what changed</div>
          <p className="mt-1.5 text-xs text-[#93A0B4] leading-relaxed">
            Scans authorized Firestore records, connected RAMTi Google Drive files, and owner notes without inventing features.
          </p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#52A0FF]">02. Tier 2 — Organizer</div>
          <div className="mt-1 font-display text-base font-semibold text-[#F1F5FA]">Organize and validate</div>
          <p className="mt-1.5 text-xs text-[#93A0B4] leading-relaxed">
            Maps updates to independent projects, detects duplicates and conflicts, blocks protected scopes, and builds diffs.
          </p>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#52A0B4]">03. Tier 3 — Implementer</div>
          <div className="mt-1 font-display text-base font-semibold text-[#F1F5FA]">Stage safely, approve to publish</div>
          <p className="mt-1.5 text-xs text-[#93A0B4] leading-relaxed">
            Auto-stages routine unpublished drafts only. Live publishing and project edits always require Super Admin approval.
          </p>
        </div>
      </div>

      {/* Core Portfolio Independence Bar */}
      <div className="border-y border-[#252D3C] py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#93A0B4]">
        <span className="font-medium text-[#E8ECF2]">Independent Portfolio:</span>
        {RAMTI_CORE_PORTFOLIO.map((item, idx) => (
          <React.Fragment key={item.key}>
            {idx > 0 && <span aria-hidden="true" className="text-[#3F4D63]">·</span>}
            <span>
              <span className="text-[#C2CBD8]">{item.displayName}</span>
              <span className="text-[#6E7C91]"> ({item.stageLabel})</span>
            </span>
          </React.Fragment>
        ))}
      </div>

      {/* On-Demand Authorized Source Scan Panel */}
      <section className="rounded-lg border border-[#252D3C] bg-[#11151D] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
              Run On-Demand Update Scan
            </h2>
            <p className="mt-0.5 text-xs text-[#93A0B4]">
              Choose authorized sources for Tier 1 detection. Verified routine drafts are auto-staged unpublished.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleRunScan()}
            disabled={scanning}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className={`h-3.5 w-3.5 ${scanning ? 'animate-pulse' : ''}`} />
            {scanning ? 'Running Pipeline…' : 'Run Scan'}
          </button>
        </div>

        {/* Source Checkboxes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          <label className="flex items-start gap-2.5 text-xs text-[#C2CBD8] cursor-pointer">
            <input
              type="checkbox"
              checked={scanFirestore}
              onChange={(e) => setScanFirestore(e.target.checked)}
              className="mt-0.5 accent-[#2E8BFF]"
            />
            <span>
              <span className="block font-medium text-[#E8ECF2]">Firestore Portfolio Audit</span>
              <span className="text-[#6E7C91]">Checks version labels, descriptions, journals, and core docs.</span>
            </span>
          </label>

          <div className="flex items-start gap-2.5 text-xs text-[#C2CBD8]">
            <input
              type="checkbox"
              checked={scanDrive}
              onChange={(e) => setScanDrive(e.target.checked)}
              className="mt-0.5 accent-[#2E8BFF]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#E8ECF2]">Google Drive Folder</span>
                <HardDrive className="h-3.5 w-3.5 text-[#6E7C91]" />
              </div>
              {drive.connected ? (
                <span className="text-emerald-400">Connected to RAMTi Innovation Hub</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void drive.connectDrive()}
                  className="text-[#52A0FF] hover:text-white underline underline-offset-2"
                >
                  Connect Google Drive to scan files
                </button>
              )}
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#C2CBD8] cursor-pointer">
            <input
              type="checkbox"
              checked={scanNotes}
              onChange={(e) => setScanNotes(e.target.checked)}
              className="mt-0.5 accent-[#2E8BFF]"
            />
            <span>
              <span className="block font-medium text-[#E8ECF2]">Owner Release Notes</span>
              <span className="text-[#6E7C91]">Parse pasted engineering notes or changelog entries.</span>
            </span>
          </label>
        </div>

        {/* Dedicated Prompt Instruction Container for One-Button Update Upload */}
        <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-4 space-y-2">
          <label htmlFor="update-prompt-instruction" className="block text-xs font-semibold text-[#52A0FF] uppercase tracking-wider">
            One-Button Update Prompt Instructions &amp; Changelog Policy
          </label>
          <p className="text-xs text-[#93A0B4]">
            Provide specific generation instructions, changelog directives, or version tagging rules for the One-Button update analyzer.
          </p>
          <textarea
            id="update-prompt-instruction"
            rows={2}
            value={updatePromptInstruction}
            onChange={(e) => setUpdatePromptInstruction(e.target.value)}
            placeholder="e.g. Prioritize ECU remapping telemetry v1.2 updates, classify technical patches under Tier 2 Organizer, and enforce strict release validation."
            className="w-full rounded-md border border-[#252D3C] bg-[#07090D] px-3 py-2 text-xs text-[#E8ECF2] placeholder:text-[#4E5C72] focus:border-[#2E8BFF] focus:outline-none"
          />
        </div>

        {/* Owner Notes Input */}
        {scanNotes && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-[#1F2736]">
            <div className="lg:col-span-8">
              <label htmlFor="ai-owner-notes" className="block text-xs font-medium text-[#C2CBD8] mb-1.5">
                Pasted Release Notes or Project Updates
              </label>
              <textarea
                id="ai-owner-notes"
                rows={3}
                value={ownerNotes}
                onChange={(e) => setOwnerNotes(e.target.value)}
                placeholder="Example: RAMTI AutoSync v1.1 adds freeze-frame CSV export. Keep under Development / Live Monitoring."
                className="w-full rounded-md border border-[#252D3C] bg-[#07090D] px-3 py-2 text-sm text-[#E8ECF2] placeholder:text-[#4E5C72] focus:border-[#2E8BFF] focus:outline-none"
              />
            </div>
            <div className="lg:col-span-4">
              <label htmlFor="ai-project-hint" className="block text-xs font-medium text-[#C2CBD8] mb-1.5">
                Target Project Hint (optional)
              </label>
              <select
                id="ai-project-hint"
                value={preferredProjectId}
                onChange={(e) => setPreferredProjectId(e.target.value)}
                className="w-full rounded-md border border-[#252D3C] bg-[#07090D] px-3 py-2 text-sm text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
              >
                <option value="">Auto-detect per independent project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Live status / Feedback */}
        {scanning && scanStage && (
          <div className="text-xs text-[#52A0FF] font-mono-nums">{scanStage}</div>
        )}
        {scanError && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300 flex items-start gap-2">
            <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{scanError}</span>
          </div>
        )}
        {lastScanSummary && (
          <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300 flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{lastScanSummary}</span>
          </div>
        )}
      </section>

      {/* Queue Filters & Table */}
      <section className="rounded-lg border border-[#252D3C] bg-[#11151D]">
        <div className="p-5 border-b border-[#252D3C] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-[#F1F5FA] flex items-center gap-2">
              <History className="h-4 w-4 text-[#52A0FF]" />
              Update Queue & Audit History
            </h2>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#6E7C91] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search updates…"
                  className="w-full sm:w-52 rounded-md border border-[#252D3C] bg-[#07090D] pl-8 pr-3 py-1.5 text-xs text-[#E8ECF2] placeholder:text-[#4E5C72] focus:border-[#2E8BFF] focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter by project"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="rounded-md border border-[#252D3C] bg-[#07090D] px-3 py-1.5 text-xs text-[#E8ECF2] focus:border-[#2E8BFF] focus:outline-none"
              >
                <option value="ALL">All Projects ({projects.length})</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Segmented Classification Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                'ALL',
                'REQUIRES_APPROVAL',
                'PENDING_VALIDATION',
                'VERIFIED',
                'CONFLICTING',
                'DUPLICATE',
                'SUCCESSFULLY_IMPLEMENTED',
                'FAILED',
              ] as const
            ).map((key) => {
              const active = classFilter === key;
              const label = key === 'ALL' ? 'All' : CLASSIFICATION_META[key].label;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setClassFilter(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#2E8BFF] text-white'
                      : 'bg-[#171C26] text-[#93A0B4] hover:text-[#E8ECF2]'
                  }`}
                >
                  {label}{' '}
                  <span className="font-mono-nums opacity-80">{countsByClass[key] || 0}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Data Table */}
        {filteredRecords.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <FileText className="h-7 w-7 text-[#3F4D63] mx-auto" />
            <p className="text-sm text-[#C2CBD8]">No AI update records match the current filter.</p>
            <p className="text-xs text-[#6E7C91]">
              Run an on-demand scan above to audit your Firestore portfolio, Drive folder, or pasted release notes.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#252D3C] text-[#6E7C91]">
                  <th className="py-3 px-4 font-medium">Update Proposal</th>
                  <th className="py-3 px-4 font-medium">Project</th>
                  <th className="py-3 px-4 font-medium">Source & Tier</th>
                  <th className="py-3 px-4 font-medium">Classification</th>
                  <th className="py-3 px-4 font-medium text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2736]">
                {filteredRecords.map((record) => {
                  const meta = CLASSIFICATION_META[record.classification];
                  const Icon = meta.icon;
                  return (
                    <tr
                      key={record.id}
                      onClick={() => setSelectedRecord(record)}
                      className="cursor-pointer hover:bg-[#171C26] transition-colors"
                    >
                      <td className="py-3 px-4 max-w-[340px]">
                        <div className="font-medium text-[#E8ECF2] truncate">{record.title}</div>
                        <div className="text-[#6E7C91] truncate mt-0.5">
                          {record.targetEntityType}
                          {record.stagedDraftId ? ' · draft staged' : ''}
                          {record.scopeCheck === 'protected_scope_blocked' ? ' · protected scope' : ''}
                          {record.approvalStatus === 'rejected' ? ' · rejected' : ''}
                          {record.approvalStatus === 'rolled_back' ? ' · rolled back' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#C2CBD8] whitespace-nowrap">
                        {record.targetProjectTitle}
                      </td>
                      <td className="py-3 px-4 text-[#93A0B4] whitespace-nowrap">
                        <span>{SOURCE_LABELS[record.sourceType]}</span>
                        <span className="mx-1.5 text-[#3F4D63]">·</span>
                        <span>{TIER_LABELS[record.responsibleTier]}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 font-medium ${meta.colorClass}`}>
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-[#6E7C91] whitespace-nowrap">
                        {formatTimestamp(record.updatedAt || record.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Inspection & Diff Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-update-modal-title"
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-lg border border-[#252D3C] bg-[#11151D] text-[#E8ECF2]"
          >
            <div className="px-6 py-4 border-b border-[#252D3C] flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs text-[#93A0B4] flex flex-wrap items-center gap-1.5">
                  <span>{SOURCE_LABELS[selectedRecord.sourceType]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{TIER_LABELS[selectedRecord.responsibleTier]}</span>
                  <span aria-hidden="true">·</span>
                  <span className={CLASSIFICATION_META[selectedRecord.classification].colorClass}>
                    {CLASSIFICATION_META[selectedRecord.classification].label}
                  </span>
                </div>
                <h3 id="ai-update-modal-title" className="mt-1 font-display text-lg font-semibold text-[#F1F5FA]">
                  {selectedRecord.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="text-[#93A0B4] hover:text-white shrink-0"
                aria-label="Close inspection dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-[#6E7C91] block">Target Project</span>
                  <span className="text-[#E8ECF2] font-medium">{selectedRecord.targetProjectTitle}</span>
                </div>
                <div>
                  <span className="text-[#6E7C91] block">Target Entity</span>
                  <span className="text-[#E8ECF2] font-mono-nums">
                    {selectedRecord.targetEntityType}
                    {selectedRecord.targetEntityId ? ` / ${selectedRecord.targetEntityId}` : ' (new entry)'}
                  </span>
                </div>
                <div>
                  <span className="text-[#6E7C91] block">Source Reference</span>
                  <span className="text-[#C2CBD8] font-mono-nums break-all">
                    {selectedRecord.sourceRef || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#6E7C91] block">Scope Guardrail</span>
                  <span
                    className={
                      selectedRecord.scopeCheck === 'protected_scope_blocked'
                        ? 'text-red-400 font-medium'
                        : 'text-emerald-400 font-medium'
                    }
                  >
                    {selectedRecord.scopeCheck === 'protected_scope_blocked'
                      ? 'Blocked — Protected scope'
                      : 'Routine content within scope'}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-medium text-[#93A0B4] mb-1">Summary</h4>
                <p className="text-sm text-[#E8ECF2] leading-relaxed">{selectedRecord.summary}</p>
              </div>

              {selectedRecord.rationale && (
                <div>
                  <h4 className="text-xs font-medium text-[#93A0B4] mb-1">Validation Rationale</h4>
                  <p className="text-xs text-[#C2CBD8] leading-relaxed">{selectedRecord.rationale}</p>
                </div>
              )}

              {selectedRecord.stagedDraftId && (
                <div className="text-xs text-emerald-300 font-mono-nums">
                  Unpublished draft staged: {selectedRecord.stagedDraftId}
                </div>
              )}

              {selectedRecord.errorDetails && (
                <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  Error: {selectedRecord.errorDetails}
                </div>
              )}

              {/* Original vs Proposed Diff Table */}
              <div>
                <h4 className="text-xs font-medium text-[#93A0B4] mb-2">Original vs. Proposed Changes</h4>
                {selectedDiff.length === 0 ? (
                  <p className="text-xs text-[#6E7C91]">
                    Informational audit item (no automated field patch proposed). Handle directly in the target section if needed.
                  </p>
                ) : (
                  <div className="border border-[#252D3C] rounded-md overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#0B0E14] text-[#6E7C91] border-b border-[#252D3C]">
                        <tr>
                          <th className="py-2 px-3 font-medium">Field</th>
                          <th className="py-2 px-3 font-medium">Original</th>
                          <th className="py-2 px-3 font-medium">Proposed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1F2736]">
                        {selectedDiff.map((row) => (
                          <tr key={row.field} className={row.changed ? 'bg-[#171C26]/50' : ''}>
                            <td className="py-2 px-3 font-mono-nums text-[#C2CBD8] align-top">{row.field}</td>
                            <td className="py-2 px-3 text-[#6E7C91] break-words max-w-[180px] align-top">{row.before}</td>
                            <td className="py-2 px-3 text-[#E8ECF2] break-words max-w-[220px] align-top">{row.after}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Action Bar */}
            <div className="px-6 py-4 border-t border-[#252D3C] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setConfirmAction('delete')}
                disabled={actionBusy}
                className="inline-flex items-center gap-1.5 text-xs text-[#6E7C91] hover:text-red-400 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Record
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {selectedRecord.classification === 'SUCCESSFULLY_IMPLEMENTED' &&
                  selectedRecord.approvalStatus === 'approved' &&
                  selectedRecord.originalSnapshotJson &&
                  selectedRecord.originalSnapshotJson !== '{}' && (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('rollback')}
                      disabled={actionBusy}
                      className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Rollback
                    </button>
                  )}

                {selectedRecord.classification !== 'SUCCESSFULLY_IMPLEMENTED' &&
                  selectedRecord.approvalStatus !== 'rejected' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleReject(selectedRecord)}
                        disabled={actionBusy}
                        className="rounded-md border border-[#252D3C] bg-[#171C26] px-3.5 py-2 text-xs font-medium text-[#C2CBD8] hover:text-white transition-colors whitespace-nowrap"
                      >
                        Reject
                      </button>

                      {!selectedRecord.stagedDraftId &&
                        selectedRecord.scopeCheck === 'routine_content' &&
                        selectedRecord.targetEntityType !== 'project' && (
                          <button
                            type="button"
                            onClick={() => void handleManualStageDraft(selectedRecord)}
                            disabled={actionBusy}
                            className="rounded-md border border-[#2E8BFF]/40 bg-[#2E8BFF]/15 px-3.5 py-2 text-xs font-medium text-[#E8ECF2] hover:bg-[#2E8BFF]/25 transition-colors whitespace-nowrap"
                          >
                            Stage as Draft
                          </button>
                        )}

                      {selectedRecord.scopeCheck === 'routine_content' && (
                        <button
                          type="button"
                          onClick={() => setConfirmAction('publish')}
                          disabled={actionBusy}
                          className="rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] transition-colors whitespace-nowrap"
                        >
                          Approve & Publish
                        </button>
                      )}
                    </>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Dialogs */}
      <ConfirmDialog
        open={confirmAction === 'publish' && Boolean(selectedRecord)}
        title="Approve and Publish Update"
        description={
          selectedRecord
            ? `Apply "${selectedRecord.title}" to ${selectedRecord.targetProjectTitle} (${selectedRecord.targetEntityType})? Previous field values are captured so you can roll back safely.`
            : ''
        }
        confirmLabel="Approve & Publish"
        busy={actionBusy}
        onConfirm={() => void handleApproveAndPublish()}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'rollback' && Boolean(selectedRecord)}
        title="Rollback Implemented Update"
        description={
          selectedRecord
            ? `Restore "${selectedRecord.targetProjectTitle}" to the exact snapshot recorded before "${selectedRecord.title}" was applied?`
            : ''
        }
        confirmLabel="Rollback Changes"
        destructive
        busy={actionBusy}
        onConfirm={() => void handleRollback()}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'delete' && Boolean(selectedRecord)}
        title="Remove Update Record"
        description="Delete this tracking record from the AI Update Center queue? This does not delete published projects or journal entries."
        confirmLabel="Delete Record"
        destructive
        busy={actionBusy}
        onConfirm={() => void handleDeleteRecord()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};
