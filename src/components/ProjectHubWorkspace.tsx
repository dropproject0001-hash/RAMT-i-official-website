import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileArchive,
  FileCode2,
  FileText,
  FolderGit2,
  GitBranch,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { useToast } from '../contexts/ToastContext';
import { useOptionalGoogleDrive } from '../contexts/GoogleDriveContext';
import { downloadDriveFileToBrowser } from '../lib/googleDrive';
import { formatUserFacingError } from '../lib/firestoreErrors';
import {
  canUserViewVisibility,
  computeFileSha256,
  extractSafeFilePreview,
  findDuplicateBySha256,
  GoogleDriveStorageAdapter,
  MetadataRefStorageAdapter,
  searchProjectWorkspace,
  validateProjectUploadFile,
  type FileClassificationResult,
  type ProjectUpdateSummaryResult,
  type WorkspaceAccessContext,
} from '../lib/projectFiles';
import {
  adminListProjects,
  createProjectFileWithVersionAndTimeline,
  listProjectAlbumEntries,
  listProjectFiles,
  listProjectFileVersions,
  listProjectTimelineEvents,
  listPublicProjects,
} from '../lib/repository';
import {
  formatBytes,
  formatTimestamp,
  safeId,
  type MemberSubscriptionRecord,
  type ProjectAlbumEntryRecord,
  type ProjectFileCategory,
  type ProjectFileRecord,
  type ProjectFileVersionRecord,
  type ProjectRecord,
  type ProjectTimelineEventRecord,
  type ProjectVisibilityTier,
} from '../lib/types';

interface ProjectHubWorkspaceProps {
  user: User;
  isSuperAdmin: boolean;
  membership: MemberSubscriptionRecord | null;
  hasChatAccess: boolean;
}

interface QueuedUploadItem {
  localId: string;
  file: File;
  extension: string;
  isBinaryProtected: boolean;
  valid: boolean;
  validationError?: string;
  localPreviewUrl?: string;
  sha256?: string;
  duplicateOf?: { fileId: string; projectId: string; originalFilename: string } | null;
  sameNameVersionBump?: number;
  status: 'ready' | 'hashing' | 'classifying' | 'uploading' | 'saving' | 'done' | 'error' | 'cancelled';
  progress: number;
  errorMessage?: string;
  routedModelId?: string;
  aiQueued?: boolean;
  assignedProjectId?: string;
  classificationStatus?: ProjectFileRecord['classificationStatus'];
  abortController?: AbortController;
}

const CATEGORY_LABELS: Record<ProjectFileCategory, string> = {
  firmware: 'Firmware',
  binary_ecu: 'ECU / Binary',
  diagnostics: 'Diagnostics',
  documentation: 'Documentation',
  media_screenshot: 'Screenshot / Image',
  media_video: 'Video Demo',
  software_build: 'Software Build',
  archive: 'Compressed Archive',
  general: 'General Artifact',
};

function statusBadgeStyle(status: ProjectFileRecord['classificationStatus']): string {
  switch (status) {
    case 'auto_attached':
      return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
    case 'approved':
      return 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10';
    case 'queued_ai':
      return 'text-amber-300 border-amber-500/30 bg-amber-500/10';
    case 'rejected':
      return 'text-red-400 border-red-500/30 bg-red-500/10';
    default:
      return 'text-amber-300 border-amber-500/30 bg-amber-500/10';
  }
}

export const ProjectHubWorkspace: React.FC<ProjectHubWorkspaceProps> = ({
  user,
  isSuperAdmin,
  membership,
  hasChatAccess,
}) => {
  const toast = useToast();
  const drive = useOptionalGoogleDrive();

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [files, setFiles] = useState<ProjectFileRecord[]>([]);
  const [versions, setVersions] = useState<ProjectFileVersionRecord[]>([]);
  const [albumEntries, setAlbumEntries] = useState<ProjectAlbumEntryRecord[]>([]);
  const [timelineEvents, setTimelineEvents] = useState<ProjectTimelineEventRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Navigation & Active Project Workspace state
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectTab, setProjectTab] = useState<'repository' | 'album' | 'timeline' | 'versions'>('repository');

  // Intelligent Search Filters (Module 10)
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProjectId, setFilterProjectId] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<ProjectFileCategory | 'all'>('all');
  const [filterExtension, setFilterExtension] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');

  // Upload Center Modal State (Module 2)
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [lockedProjectId, setLockedProjectId] = useState<string>('');
  const [selectedDestProjectId, setSelectedDestProjectId] = useState<string>('auto');
  const [uploadVisibility, setUploadVisibility] = useState<ProjectVisibilityTier>('member');
  const [uploadNotes, setUploadNotes] = useState('');
  const [useDriveUpload, setUseDriveUpload] = useState(true);
  const [uploadItems, setUploadItems] = useState<QueuedUploadItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingBatch, setUploadingBatch] = useState(false);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const accessContext: WorkspaceAccessContext = useMemo(
    () => ({
      uid: user.uid,
      isSuperAdmin,
      hasActiveChatOrProSub: hasChatAccess || isSuperAdmin,
      isProMember:
        isSuperAdmin ||
        membership?.planKey === 'pro_software' ||
        membership?.planKey === 'workshop_sponsor' ||
        membership?.memberRole === 'pro_member' ||
        membership?.memberRole === 'pioneer_technician' ||
        membership?.memberRole === 'team_panel' ||
        membership?.memberRole === 'owner',
    }),
    [user.uid, isSuperAdmin, hasChatAccess, membership],
  );

  const canUploadArtifacts = isSuperAdmin || hasChatAccess;

  const refreshWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [projList, fileList, versionList, albumList, timelineList] = await Promise.all([
        isSuperAdmin ? adminListProjects() : listPublicProjects(),
        listProjectFiles(),
        listProjectFileVersions(),
        listProjectAlbumEntries(),
        listProjectTimelineEvents(),
      ]);
      setProjects(projList);
      setFiles(fileList);
      setVersions(versionList);
      setAlbumEntries(albumList);
      setTimelineEvents(timelineList);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, toast]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  // Keep locked vs auto project selection clean
  const openUploadCenter = (lockToProjectId?: string) => {
    if (!canUploadArtifacts) {
      toast.error('Active verified membership or Super Admin access is required to upload project artifacts.');
      return;
    }
    const cleanLock = lockToProjectId || '';
    setLockedProjectId(cleanLock);
    setSelectedDestProjectId(cleanLock || 'auto');
    setUploadVisibility(isSuperAdmin ? 'member' : 'member');
    setUploadNotes('');
    setUploadItems([]);
    setUploadModalOpen(true);
  };

  const addFilesToQueue = async (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (list.length === 0) return;

    const prepared: QueuedUploadItem[] = [];
    for (const file of list.slice(0, 12)) {
      const check = validateProjectUploadFile(file);
      let localPreviewUrl: string | undefined;
      if (
        check.ok &&
        (file.type.startsWith('image/') || file.type.startsWith('video/') || file.type === 'application/pdf')
      ) {
        localPreviewUrl = URL.createObjectURL(file);
      }
      prepared.push({
        localId: safeId('qfile'),
        file,
        extension: check.extension,
        isBinaryProtected: check.isBinaryProtected,
        valid: check.ok,
        validationError: check.error,
        localPreviewUrl,
        status: check.ok ? 'hashing' : 'error',
        progress: 0,
        errorMessage: check.error,
      });
    }

    setUploadItems((prev) => [...prev, ...prepared]);

    // Pre-compute SHA-256 and detect client-side duplicates immediately
    for (const item of prepared) {
      if (!item.valid) continue;
      try {
        const sha = await computeFileSha256(item.file);
        const dup = findDuplicateBySha256(sha, files);
        const targetProj = lockedProjectId || (selectedDestProjectId !== 'auto' ? selectedDestProjectId : '');
        const matchingSameName = files.filter(
          (f) =>
            f.originalFilename.toLowerCase() === item.file.name.toLowerCase() &&
            (!targetProj || f.projectId === targetProj),
        );
        const maxVer = matchingSameName.reduce((m, f) => Math.max(m, f.versionNumber || 1), 0);

        setUploadItems((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? {
                  ...q,
                  sha256: sha,
                  duplicateOf: dup,
                  sameNameVersionBump: maxVer > 0 ? maxVer + 1 : 1,
                  status: 'ready',
                }
              : q,
          ),
        );
      } catch (err) {
        setUploadItems((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? {
                  ...q,
                  status: 'error',
                  errorMessage: err instanceof Error ? err.message : 'Unable to hash file.',
                }
              : q,
          ),
        );
      }
    }
  };

  const removeQueueItem = (localId: string) => {
    setUploadItems((prev) => {
      const target = prev.find((i) => i.localId === localId);
      if (target?.abortController) target.abortController.abort();
      if (target?.localPreviewUrl) URL.revokeObjectURL(target.localPreviewUrl);
      return prev.filter((i) => i.localId !== localId);
    });
  };

  const cancelQueueItem = (localId: string) => {
    setUploadItems((prev) =>
      prev.map((i) => {
        if (i.localId !== localId) return i;
        if (i.abortController) i.abortController.abort();
        return { ...i, status: 'cancelled', errorMessage: 'Cancelled by user' };
      }),
    );
  };

  const updateItemState = (localId: string, patch: Partial<QueuedUploadItem>) => {
    setUploadItems((prev) => prev.map((q) => (q.localId === localId ? { ...q, ...patch } : q)));
  };

  const processSingleUpload = async (item: QueuedUploadItem) => {
    if (!item.valid || projects.length === 0) return;

    const controller = new AbortController();
    updateItemState(item.localId, {
      status: 'classifying',
      progress: 8,
      errorMessage: undefined,
      abortController: controller,
    });

    try {
      const sha256 = item.sha256 || (await computeFileSha256(item.file));
      const preview = await extractSafeFilePreview(item.file);
      const idToken = await user.getIdToken();
      const preferredId = lockedProjectId || (selectedDestProjectId !== 'auto' ? selectedDestProjectId : '');

      const classifyResp = await fetch('/api/files/classify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          originalFilename: item.file.name,
          fileExtension: item.extension,
          mimeType: item.file.type || 'application/octet-stream',
          fileSize: item.file.size,
          sha256,
          previewTextSnippet: preview.previewTextSnippet,
          imageBase64: preview.imageBase64,
          imageMimeType: preview.imageMimeType,
          preferredProjectId: preferredId,
          projects: projects.map((p) => ({
            id: p.id,
            title: p.title,
            categoryName: p.categoryName,
            versionLabel: p.versionLabel,
            shortDescription: p.shortDescription,
          })),
          existingSha256List: files.slice(0, 250).map((f) => ({
            fileId: f.fileId,
            projectId: f.projectId,
            sha256: f.checksumSha256,
            originalFilename: f.originalFilename,
          })),
        }),
      });

      if (!classifyResp.ok) {
        const errBody = (await classifyResp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Classification request failed.');
      }

      const cls = (await classifyResp.json()) as FileClassificationResult;
      if (controller.signal.aborted) return;

      const resolvedProjectId =
        lockedProjectId ||
        (selectedDestProjectId !== 'auto' ? selectedDestProjectId : cls.probableProjectId) ||
        projects[0].id;
      const targetProject = projects.find((p) => p.id === resolvedProjectId) || projects[0];

      // Determine non-destructive immutable version number
      const existingSameName = files.filter(
        (f) =>
          f.projectId === targetProject.id &&
          f.originalFilename.toLowerCase() === item.file.name.toLowerCase(),
      );
      const nextVersion = existingSameName.reduce((m, f) => Math.max(m, f.versionNumber || 1), 0) + 1;

      updateItemState(item.localId, {
        status: 'uploading',
        progress: 22,
        routedModelId: cls.aiRoutedModelId,
        aiQueued: cls.aiQueued,
        assignedProjectId: targetProject.id,
      });

      let driveToken = drive?.accessToken || null;
      if (useDriveUpload && !driveToken && drive) {
        driveToken = await drive.connectWorkspaceDrive();
      }

      const storageAdapter =
        useDriveUpload && driveToken
          ? new GoogleDriveStorageAdapter(driveToken)
          : new MetadataRefStorageAdapter(user.uid);

      const stored = await storageAdapter.uploadArtifact({
        file: item.file,
        projectTitle: targetProject.title,
        signal: controller.signal,
        onProgress: (pct) => {
          const scaled = Math.min(86, 22 + Math.round(pct * 0.64));
          updateItemState(item.localId, { progress: scaled });
        },
      });

      if (controller.signal.aborted) return;
      updateItemState(item.localId, { status: 'saving', progress: 90 });

      const uploaderName = (
        membership?.registeredDisplayName ||
        user.displayName ||
        (isSuperAdmin ? 'Ruben Llego' : 'RAMTi Member')
      ).slice(0, 120);

      // Enforced security invariant: Non-admin binary uploads and confidential assets CANNOT auto-attach
      const effectiveVisibility: ProjectVisibilityTier = isSuperAdmin
        ? cls.isBinaryProtected || uploadVisibility === 'internal'
          ? 'restricted'
          : uploadVisibility
        : cls.isBinaryProtected
          ? 'restricted'
          : uploadVisibility === 'public' || uploadVisibility === 'internal'
            ? 'member'
            : uploadVisibility;

      const classificationStatus: ProjectFileRecord['classificationStatus'] = cls.aiQueued
        ? 'queued_ai'
        : cls.isBinaryProtected && !isSuperAdmin
          ? 'pending_admin'
          : cls.shouldAutoAttach && (isSuperAdmin || !cls.requiresAdminApproval)
            ? 'auto_attached'
            : 'pending_admin';

      // Summarize visual / documentation updates for Project Updates Album (Module 5 & 7)
      let albumPayload: Parameters<typeof createProjectFileWithVersionAndTimeline>[0]['albumEntry'] = null;
      if (cls.visualAlbumEligible && !cls.isBinaryProtected) {
        let updateSummary: ProjectUpdateSummaryResult = {
          proposedTitle: `${targetProject.title} · ${item.file.name}`,
          technicalSummary: uploadNotes || cls.conciseDescription,
          suggestedStage: 'In Development',
          queued: false,
          modelId: cls.aiRoutedModelId,
        };
        try {
          const sumResp = await fetch('/api/files/summarize-update', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              projectTitle: targetProject.title,
              originalFilename: item.file.name,
              category: cls.category,
              extractedVersion: cls.extractedVersion || `v${nextVersion}`,
              notes: uploadNotes || cls.conciseDescription,
            }),
          });
          if (sumResp.ok) {
            updateSummary = (await sumResp.json()) as ProjectUpdateSummaryResult;
          }
        } catch {
          // Keep deterministic fallback title/summary
        }

        const ext = item.extension;
        const mediaType =
          ext === 'mp4' || ext === 'webm' || ext === 'mov' || item.file.type.startsWith('video/')
            ? 'video'
            : ext === 'pdf'
              ? 'pdf'
              : 'screenshot';

        const albumVisibility: ProjectVisibilityTier = isSuperAdmin
          ? effectiveVisibility
          : effectiveVisibility === 'public'
            ? 'member'
            : effectiveVisibility;

        albumPayload = {
          projectId: targetProject.id,
          projectTitle: targetProject.title,
          title: updateSummary.proposedTitle,
          description: updateSummary.technicalSummary,
          mediaType,
          storageRef: stored.storageRef,
          relatedFileIds: [],
          projectVersion: cls.extractedVersion || targetProject.versionLabel || `v${nextVersion}`,
          developmentStage: updateSummary.suggestedStage,
          visibility: albumVisibility,
          publicationStatus:
            isSuperAdmin && albumVisibility === 'public' && !cls.requiresAdminApproval ? 'published' : 'draft',
        };
      }

      const needsApprovalRecord =
        classificationStatus === 'pending_admin' ||
        classificationStatus === 'queued_ai' ||
        Boolean(cls.duplicateOfFileId) ||
        Boolean(albumPayload && albumPayload.publicationStatus === 'draft');

      const approvalType = cls.duplicateOfFileId
        ? 'duplicate_file'
        : cls.isBinaryProtected
          ? 'binary_verification'
          : cls.projectMatchConfidence < 70
            ? 'low_confidence_file'
            : albumPayload && albumPayload.publicationStatus === 'draft'
              ? 'album_publication'
              : 'ambiguous_project';

      await createProjectFileWithVersionAndTimeline({
        file: {
          fileId: safeId('pfile'),
          originalFilename: item.file.name,
          suggestedTitle: cls.suggestedFilename || item.file.name,
          fileExtension: item.extension,
          fileType: item.file.type || 'application/octet-stream',
          fileSize: item.file.size,
          uploaderId: user.uid,
          uploaderName,
          projectId: targetProject.id,
          projectTitle: targetProject.title,
          category: cls.category,
          storageProvider: stored.storageProvider,
          storageRef: stored.storageRef,
          driveFileId: stored.driveFileId,
          driveFolderId: stored.driveFolderId,
          checksumSha256: sha256,
          versionNumber: nextVersion,
          versionId: safeId('pver'),
          classificationStatus,
          confidenceScore: cls.projectMatchConfidence,
          aiDescription: cls.conciseDescription,
          aiRationale: `${cls.rationale} [Routed: ${cls.aiRoutedModelId}]`.slice(0, 780),
          aiExtractedVersion: cls.extractedVersion || undefined,
          duplicateOfFileId: cls.duplicateOfFileId || undefined,
          visibility: effectiveVisibility,
          isBinaryProtected: cls.isBinaryProtected,
        },
        changeSummary:
          uploadNotes.trim() ||
          (nextVersion > 1
            ? `Version ${nextVersion} archived alongside v${nextVersion - 1} (original files preserved)`
            : cls.conciseDescription),
        albumEntry: albumPayload,
        approvalRequest: needsApprovalRecord
          ? {
              requestType: approvalType,
              status: 'pending',
              projectId: targetProject.id,
              suggestedProjectId: cls.probableProjectId || targetProject.id,
              suggestedCategory: cls.category,
              suggestedFilename: cls.suggestedFilename || item.file.name,
              confidenceScore: cls.projectMatchConfidence,
              aiSummary: cls.conciseDescription,
              rationale: cls.rationale,
            }
          : null,
        timelineEvent: {
          projectId: targetProject.id,
          eventType: nextVersion > 1 ? 'version' : 'upload',
          title:
            nextVersion > 1
              ? `Archived ${item.file.name} (v${nextVersion})`
              : `Uploaded ${item.file.name}`,
          description: `${CATEGORY_LABELS[cls.category]} · SHA-256 ${sha256.slice(0, 12)} · ${cls.conciseDescription}`.slice(0, 780),
          visibility: effectiveVisibility,
        },
      });

      updateItemState(item.localId, {
        status: 'done',
        progress: 100,
        classificationStatus,
        routedModelId: cls.aiRoutedModelId,
        aiQueued: cls.aiQueued,
        assignedProjectId: targetProject.id,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        updateItemState(item.localId, { status: 'cancelled', errorMessage: 'Cancelled by user' });
        return;
      }
      updateItemState(item.localId, {
        status: 'error',
        errorMessage: formatUserFacingError(err),
      });
    }
  };

  const handleStartBatchUpload = async () => {
    const candidates = uploadItems.filter((i) => i.status === 'ready' || i.status === 'error');
    if (candidates.length === 0 || uploadingBatch) return;
    setUploadingBatch(true);
    try {
      for (const item of candidates) {
        if (!item.valid) continue;
        await processSingleUpload(item);
      }
      await refreshWorkspace();
      toast.success('Project file upload queue finished processing.');
    } finally {
      setUploadingBatch(false);
    }
  };

  const handleDownloadArtifact = async (file: ProjectFileRecord) => {
    if (file.storageProvider !== 'google_drive' || !file.driveFileId) {
      toast.success(`Storage reference: ${file.storageRef}`);
      return;
    }
    if (!drive) return;
    setDownloadingFileId(file.fileId);
    try {
      let token = drive.accessToken;
      if (!token) {
        token = await drive.connectWorkspaceDrive();
      }
      if (!token) return;
      await downloadDriveFileToBrowser(token, file.driveFileId, file.originalFilename);
      toast.success(`Downloaded ${file.originalFilename} verbatim.`);
    } catch (err) {
      toast.error(drive.handleDriveError(err));
    } finally {
      setDownloadingFileId(null);
    }
  };

  // Search & RBAC-filtered views
  const searchHits = useMemo(
    () =>
      searchProjectWorkspace(
        { projects, files, albumEntries, timelineEvents, versions },
        {
          query: searchQuery,
          projectId: selectedProjectId || filterProjectId,
          category: filterCategory,
          fileExtension: filterExtension,
          dateFrom: filterDateFrom,
        },
        accessContext,
      ),
    [
      projects,
      files,
      albumEntries,
      timelineEvents,
      versions,
      searchQuery,
      selectedProjectId,
      filterProjectId,
      filterCategory,
      filterExtension,
      filterDateFrom,
      accessContext,
    ],
  );

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId],
  );

  const hasActiveSearch =
    Boolean(searchQuery.trim()) ||
    filterProjectId !== 'all' ||
    filterCategory !== 'all' ||
    Boolean(filterExtension.trim()) ||
    Boolean(filterDateFrom);

  const projectMetricsMap = useMemo(() => {
    const map = new Map<string, { fileCount: number; versionCount: number; albumCount: number }>();
    for (const p of projects) {
      map.set(p.id, { fileCount: 0, versionCount: 0, albumCount: 0 });
    }
    for (const f of files) {
      if (!canUserViewVisibility(f.visibility, f.uploaderId, accessContext)) continue;
      const entry = map.get(f.projectId);
      if (entry) entry.fileCount += 1;
    }
    for (const v of versions) {
      const entry = map.get(v.projectId);
      if (entry) entry.versionCount += 1;
    }
    for (const a of albumEntries) {
      if (!canUserViewVisibility(a.visibility, a.uploadedBy, accessContext)) continue;
      if (!isSuperAdmin && a.publicationStatus !== 'published' && a.uploadedBy !== user.uid) continue;
      const entry = map.get(a.projectId);
      if (entry) entry.albumCount += 1;
    }
    return map;
  }, [projects, files, versions, albumEntries, accessContext, isSuperAdmin, user.uid]);

  return (
    <div className="space-y-6">
      {/* Top Action Bar: Global UPLOAD FILES + Drive Storage Link */}
      <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono-nums text-[11px] font-semibold tracking-wider text-[var(--ramti-secondary)]">
            RAMT PROJECT FILE MANAGEMENT &amp; UPDATE AUTOMATION
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--ramti-text)]">
            Project Library &amp; File Repositories
          </h2>
          <p className="text-xs text-[var(--ramti-muted)] max-w-2xl">
            Independent project vaults with SHA-256 verification, immutable version tracking, visual Update Albums, and Gemini Free-Tier auto-routing. Original filenames and ECU binaries are always preserved intact.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {drive && (
            <button
              type="button"
              disabled={drive.connecting}
              onClick={() => void (isSuperAdmin ? drive.connectDrive() : drive.connectWorkspaceDrive())}
              className={`inline-flex items-center gap-2 rounded-md border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                drive.connected
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : 'border-[var(--ramti-border)] bg-[var(--ramti-bg)] text-[var(--ramti-text)] hover:border-[var(--ramti-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {drive.connected
                ? 'Google Drive Connected'
                : drive.connecting
                  ? 'Connecting Drive…'
                  : 'Connect Google Drive'}
            </button>
          )}
          <button
            type="button"
            onClick={() => openUploadCenter(selectedProjectId || undefined)}
            disabled={!canUploadArtifacts}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--ramti-primary)] px-4 py-2.5 text-xs font-bold tracking-wide text-white hover:opacity-90 disabled:opacity-45 transition-opacity"
          >
            <Upload className="h-4 w-4" />
            UPLOAD FILES
          </button>
        </div>
      </div>

      {/* Live AI Processing Status Strip */}
      {uploadItems.length > 0 && (
        <div className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 font-mono-nums">
            <Sparkles className="h-4 w-4 text-[var(--ramti-secondary)] shrink-0" />
            <span className="font-semibold text-[var(--ramti-text)]">AI Upload Status:</span>
            <span className="text-[var(--ramti-muted)] tabular-nums">
              {uploadItems.filter((i) => i.status === 'done').length}/{uploadItems.length} processed
              {uploadItems.some((i) => i.aiQueued) ? ' · Free-Tier queue active' : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="font-mono-nums text-[11px] font-semibold text-[var(--ramti-secondary)] hover:underline"
          >
            Open Upload Queue
          </button>
        </div>
      )}

      {/* Global Intelligent Search & Metadata Filters (Module 10) */}
      <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 relative">
            <Search className="h-4 w-4 text-[var(--ramti-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search filename, SHA-256 digest, version, keyword, or album…"
              className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] pl-9 pr-3 py-2 text-xs text-[var(--ramti-text)] focus:outline-none focus:border-[var(--ramti-primary)]"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={selectedProjectId || filterProjectId}
              onChange={(e) => {
                if (selectedProjectId) setSelectedProjectId(e.target.value === 'all' ? null : e.target.value);
                else setFilterProjectId(e.target.value);
              }}
              className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-xs text-[var(--ramti-text)]"
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as ProjectFileCategory | 'all')}
              className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-xs text-[var(--ramti-text)]"
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 flex gap-2">
            <input
              value={filterExtension}
              onChange={(e) => setFilterExtension(e.target.value)}
              placeholder="Ext (.bin)"
              maxLength={12}
              className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-2.5 py-2 text-xs font-mono-nums text-[var(--ramti-text)]"
            />
            {hasActiveSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilterProjectId('all');
                  setFilterCategory('all');
                  setFilterExtension('');
                  setFilterDateFrom('');
                }}
                className="rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-2.5 text-xs text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]"
                title="Clear search filters"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content: Isolated Project Workspace OR Project Library Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] animate-pulse" />
          ))}
        </div>
      ) : selectedProject ? (
        /* ─── ISOLATED PROJECT WORKSPACE ─────────────────────────────────── */
        <div className="space-y-5">
          <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(null);
                    setProjectTab('repository');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ramti-secondary)] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Project Library
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-2xl font-bold text-[var(--ramti-text)]">
                    {selectedProject.title}
                  </h3>
                  <span className="font-mono-nums text-[11px] rounded border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-2 py-0.5 text-[var(--ramti-muted)]">
                    ID: {selectedProject.id}
                  </span>
                  <span className="font-mono-nums text-[11px] rounded border border-[var(--ramti-primary)]/40 bg-[var(--ramti-primary)]/10 px-2 py-0.5 text-[var(--ramti-primary)]">
                    {selectedProject.developmentStatus}
                  </span>
                </div>
                <p className="text-xs text-[var(--ramti-muted)]">
                  Owner: <strong className="text-[var(--ramti-text)]">{selectedProject.ownerName || 'Ruben Llego'}</strong> · Category: {selectedProject.categoryName} · Latest Tag: {selectedProject.versionLabel || 'v1.0'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openUploadCenter(selectedProject.id)}
                disabled={!canUploadArtifacts}
                className="inline-flex items-center gap-2 rounded-md bg-[var(--ramti-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45 shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload to {selectedProject.title.slice(0, 22)}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 border-t border-[var(--ramti-border)] pt-3">
              {[
                { id: 'repository', label: `File Repository (${searchHits.files.length})`, icon: FileCode2 },
                { id: 'album', label: `Updates Album (${searchHits.albumEntries.length})`, icon: ImageIcon },
                { id: 'timeline', label: `Activity Timeline (${searchHits.timelineEvents.length})`, icon: Calendar },
                { id: 'versions', label: `Version History (${searchHits.versions.length})`, icon: GitBranch },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = projectTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setProjectTab(tab.id as typeof projectTab)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--ramti-primary)] text-white'
                        : 'text-[var(--ramti-muted)] hover:text-[var(--ramti-text)] bg-[var(--ramti-bg)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {projectTab === 'repository' && (
            <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] overflow-hidden">
              {searchHits.files.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <FolderGit2 className="h-8 w-8 mx-auto text-[var(--ramti-muted)] opacity-60" />
                  <div className="text-sm font-semibold text-[var(--ramti-text)]">
                    No repository files recorded for this project yet
                  </div>
                  <p className="text-xs text-[var(--ramti-muted)]">
                    Use the project upload button above to archive firmware, schematics, logs, or builds without leaving this repository.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--ramti-border)] bg-[var(--ramti-bg)]/60 font-mono-nums text-[11px] text-[var(--ramti-muted)]">
                      <tr>
                        <th className="px-4 py-3">Original File &amp; AI Label</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Version</th>
                        <th className="px-4 py-3">SHA-256 Digest</th>
                        <th className="px-4 py-3">Classification</th>
                        <th className="px-4 py-3 text-right">Artifact</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ramti-border)]">
                      {searchHits.files.map((f) => (
                        <tr key={f.fileId} className="hover:bg-[var(--ramti-bg)]/40">
                          <td className="px-4 py-3 space-y-0.5 max-w-xs">
                            <div className="font-mono-nums font-semibold text-[var(--ramti-text)] flex items-center gap-1.5 flex-wrap">
                              <span>{f.originalFilename}</span>
                              {f.isBinaryProtected && (
                                <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                                  <Lock className="h-2.5 w-2.5" /> Binary Intact
                                </span>
                              )}
                            </div>
                            {f.suggestedTitle && f.suggestedTitle !== f.originalFilename && (
                              <div className="text-[11px] text-[var(--ramti-secondary)]">
                                AI Label: {f.suggestedTitle}
                              </div>
                            )}
                            {f.aiDescription && (
                              <p className="text-[11px] text-[var(--ramti-muted)] line-clamp-2">{f.aiDescription}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono-nums text-[var(--ramti-text)] whitespace-nowrap">
                            {CATEGORY_LABELS[f.category] || f.category}
                          </td>
                          <td className="px-4 py-3 font-mono-nums tabular-nums whitespace-nowrap text-[var(--ramti-text)]">
                            v{f.versionNumber} · {formatBytes(f.fileSize)}
                          </td>
                          <td className="px-4 py-3 font-mono-nums text-[11px] text-[var(--ramti-muted)] whitespace-nowrap">
                            {f.checksumSha256.slice(0, 12)}…
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`inline-block rounded border px-2 py-0.5 font-mono-nums text-[10px] font-semibold ${statusBadgeStyle(f.classificationStatus)}`}>
                              {f.classificationStatus} ({f.confidenceScore}%)
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={downloadingFileId === f.fileId}
                              onClick={() => void handleDownloadArtifact(f)}
                              className="inline-flex items-center gap-1 rounded border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ramti-text)] hover:border-[var(--ramti-primary)]"
                            >
                              <Download className="h-3 w-3" />
                              {downloadingFileId === f.fileId ? 'Fetching…' : 'Fetch'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {projectTab === 'album' && (
            <div className="space-y-4">
              {searchHits.albumEntries.length === 0 ? (
                <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-10 text-center space-y-2">
                  <ImageIcon className="h-8 w-8 mx-auto text-[var(--ramti-muted)] opacity-60" />
                  <div className="text-sm font-semibold text-[var(--ramti-text)]">
                    No visual Project Update Album entries yet
                  </div>
                  <p className="text-xs text-[var(--ramti-muted)]">
                    Screenshots, demonstrations, and technical PDFs uploaded to this project automatically generate entries here (confidential or binary artifacts are excluded).
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {searchHits.albumEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 font-mono-nums text-[10px]">
                          <span className="text-[var(--ramti-secondary)] font-semibold uppercase">
                            {entry.mediaType} · {entry.developmentStage}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 ${
                              entry.publicationStatus === 'published'
                                ? 'border-emerald-500/30 text-emerald-400'
                                : 'border-amber-500/30 text-amber-300'
                            }`}
                          >
                            {entry.publicationStatus === 'published' ? 'Published' : 'Pending Approval'}
                          </span>
                        </div>
                        <h4 className="font-display text-sm font-bold text-[var(--ramti-text)]">
                          {entry.title}
                        </h4>
                        {entry.description && (
                          <p className="text-xs text-[var(--ramti-muted)] leading-relaxed">
                            {entry.description}
                          </p>
                        )}
                      </div>
                      <div className="pt-2 border-t border-[var(--ramti-border)] flex items-center justify-between text-[11px] font-mono-nums text-[var(--ramti-muted)]">
                        <span>By {entry.uploadedByName}</span>
                        <span>{entry.projectVersion || formatTimestamp(entry.createdAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {projectTab === 'timeline' && (
            <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-5">
              {searchHits.timelineEvents.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--ramti-muted)]">
                  No timeline events recorded for this project yet.
                </div>
              ) : (
                <ul className="space-y-3">
                  {searchHits.timelineEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/50 px-4 py-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-[var(--ramti-text)]">{ev.title}</div>
                        {ev.description && (
                          <p className="text-[11px] text-[var(--ramti-muted)]">{ev.description}</p>
                        )}
                      </div>
                      <div className="font-mono-nums text-[11px] text-[var(--ramti-muted)] shrink-0">
                        {ev.actorName} · {formatTimestamp(ev.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {projectTab === 'versions' && (
            <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] overflow-hidden">
              {searchHits.versions.length === 0 ? (
                <div className="p-10 text-center text-xs text-[var(--ramti-muted)]">
                  No immutable version snapshots stored for this project yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[var(--ramti-border)] bg-[var(--ramti-bg)]/60 font-mono-nums text-[11px] text-[var(--ramti-muted)]">
                      <tr>
                        <th className="px-4 py-3">Version</th>
                        <th className="px-4 py-3">Original File</th>
                        <th className="px-4 py-3">Size</th>
                        <th className="px-4 py-3">SHA-256</th>
                        <th className="px-4 py-3">Summary</th>
                        <th className="px-4 py-3">Uploaded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ramti-border)]">
                      {searchHits.versions.map((v) => (
                        <tr key={v.id}>
                          <td className="px-4 py-3 font-mono-nums font-semibold text-[var(--ramti-secondary)]">
                            v{v.versionNumber}
                          </td>
                          <td className="px-4 py-3 font-mono-nums text-[var(--ramti-text)]">{v.originalFilename}</td>
                          <td className="px-4 py-3 font-mono-nums tabular-nums text-[var(--ramti-muted)]">
                            {formatBytes(v.fileSize)}
                          </td>
                          <td className="px-4 py-3 font-mono-nums text-[11px] text-[var(--ramti-muted)]">
                            {v.checksumSha256.slice(0, 12)}…
                          </td>
                          <td className="px-4 py-3 text-[var(--ramti-muted)] max-w-xs truncate">
                            {v.changeSummary || 'Immutable archive snapshot'}
                          </td>
                          <td className="px-4 py-3 font-mono-nums text-[11px] text-[var(--ramti-muted)] whitespace-nowrap">
                            {v.uploaderName} · {formatTimestamp(v.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ─── PROJECT LIBRARY & GLOBAL SEARCH RESULTS ────────────────────── */
        <div className="space-y-6">
          {hasActiveSearch && (
            <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[var(--ramti-text)]">
                  Matching Artifacts Across Repositories ({searchHits.files.length})
                </h3>
                <span className="font-mono-nums text-[11px] text-[var(--ramti-muted)]">
                  Permission-filtered results
                </span>
              </div>
              {searchHits.files.length === 0 ? (
                <p className="text-xs text-[var(--ramti-muted)]">No authorized files match your active filters.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {searchHits.files.slice(0, 12).map((f) => (
                    <div
                      key={f.fileId}
                      className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/50 p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono-nums font-semibold text-[var(--ramti-text)] truncate">
                          {f.originalFilename}
                        </div>
                        <div className="text-[11px] text-[var(--ramti-muted)] truncate">
                          {f.projectTitle || f.projectId} · {CATEGORY_LABELS[f.category]} · v{f.versionNumber}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedProjectId(f.projectId)}
                        className="rounded border border-[var(--ramti-border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ramti-secondary)] hover:border-[var(--ramti-primary)] shrink-0"
                      >
                        Open Repo
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {searchHits.projects.map((project) => {
              const metrics = projectMetricsMap.get(project.id) || {
                fileCount: 0,
                versionCount: 0,
                albumCount: 0,
              };
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    setSelectedProjectId(project.id);
                    setProjectTab('repository');
                  }}
                  className="text-left rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-5 hover:border-[var(--ramti-primary)] transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 font-mono-nums text-[10px]">
                      <span className="text-[var(--ramti-secondary)] font-semibold truncate">
                        {project.categoryName}
                      </span>
                      <span className="text-[var(--ramti-muted)] shrink-0">
                        {project.versionLabel || 'v1.0'}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-[var(--ramti-text)] leading-snug">
                      {project.title}
                    </h3>
                    <p className="text-xs text-[var(--ramti-muted)] line-clamp-2 leading-relaxed">
                      {project.shortDescription || project.tagline}
                    </p>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-[var(--ramti-border)] w-full">
                    <div className="flex items-center justify-between text-[11px] font-mono-nums text-[var(--ramti-muted)]">
                      <span>Owner: {project.ownerName || 'Ruben Llego'}</span>
                      <span className="text-[var(--ramti-text)]">{project.developmentStatus}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono-nums tabular-nums text-[var(--ramti-secondary)]">
                      <span>{metrics.fileCount} Files</span>
                      <span>{metrics.versionCount} Versions</span>
                      <span>{metrics.albumCount} Album Updates</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── CENTRALIZED / PROJECT-SPECIFIC UPLOAD CENTER MODAL ────────────── */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--ramti-border)] flex items-center justify-between gap-4">
              <div>
                <div className="font-mono-nums text-[11px] font-semibold text-[var(--ramti-secondary)]">
                  {lockedProjectId ? 'PROJECT-LOCKED UPLOAD REPOSITORY' : 'CENTRALIZED UPLOAD CENTER'}
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--ramti-text)]">
                  {lockedProjectId
                    ? `Upload into ${projects.find((p) => p.id === lockedProjectId)?.title || lockedProjectId}`
                    : 'Upload & Auto-Classify Project Files'}
                </h3>
              </div>
              <button
                type="button"
                disabled={uploadingBatch}
                onClick={() => setUploadModalOpen(false)}
                className="text-[var(--ramti-muted)] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Destination & Integrity Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--ramti-muted)] mb-1">
                    Destination Project
                  </label>
                  <select
                    disabled={Boolean(lockedProjectId) || uploadingBatch}
                    value={lockedProjectId || selectedDestProjectId}
                    onChange={(e) => setSelectedDestProjectId(e.target.value)}
                    className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-xs text-[var(--ramti-text)] disabled:opacity-70"
                  >
                    {!lockedProjectId && <option value="auto">Auto-detect via Gemini Free-Tier AI</option>}
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--ramti-muted)] mb-1">
                    Visibility &amp; Access Level
                  </label>
                  <select
                    disabled={uploadingBatch}
                    value={uploadVisibility}
                    onChange={(e) => setUploadVisibility(e.target.value as ProjectVisibilityTier)}
                    className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-xs text-[var(--ramti-text)]"
                  >
                    <option value="member">Verified Members</option>
                    <option value="pro_member">Pro Software &amp; Patrons Only</option>
                    <option value="restricted">Restricted (Admin Verification)</option>
                    {isSuperAdmin && <option value="public">Public Hub Showcase</option>}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ramti-muted)] mb-1">
                  Release / Upload Notes (Optional — used by AI Update Automation)
                </label>
                <input
                  disabled={uploadingBatch}
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  maxLength={500}
                  placeholder="e.g., Bench validation screenshot for BMW N55 harness pinout"
                  className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-xs text-[var(--ramti-text)]"
                />
              </div>

              {/* Storage Backend Switch */}
              <div className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-[var(--ramti-text)]">
                  <input
                    type="checkbox"
                    checked={useDriveUpload}
                    onChange={(e) => setUseDriveUpload(e.target.checked)}
                    disabled={uploadingBatch}
                  />
                  <span>Store raw binaries &amp; media directly in Google Drive vault (preserves original filename)</span>
                </label>
                {drive && useDriveUpload && !drive.connected && (
                  <button
                    type="button"
                    onClick={() => void (isSuperAdmin ? drive.connectDrive() : drive.connectWorkspaceDrive())}
                    className="font-mono-nums text-[11px] font-semibold text-[var(--ramti-secondary)] hover:underline shrink-0"
                  >
                    Connect Drive Now
                  </button>
                )}
              </div>

              {/* Drag-and-Drop Multi-File Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void addFilesToQueue(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[var(--ramti-primary)] bg-[var(--ramti-primary)]/10'
                    : 'border-[var(--ramti-border)] bg-[var(--ramti-bg)]/40 hover:border-[var(--ramti-primary)]/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) void addFilesToQueue(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Upload className="h-7 w-7 mx-auto text-[var(--ramti-secondary)] mb-2" />
                <div className="text-sm font-semibold text-[var(--ramti-text)]">
                  Drag and drop multiple files here, or click to browse
                </div>
                <p className="mt-1 text-xs text-[var(--ramti-muted)]">
                  Supports images, videos, PDFs, logs, software builds, and bit-exact ECU binaries (.bin, .dat, .hex, .zip up to 50 MB).
                </p>
              </div>

              {/* Queue Items List */}
              {uploadItems.length > 0 && (
                <div className="space-y-2.5">
                  {uploadItems.map((item) => (
                    <div
                      key={item.localId}
                      className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/60 p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {item.localPreviewUrl && item.file.type.startsWith('image/') ? (
                            <img
                              src={item.localPreviewUrl}
                              alt={item.file.name}
                              className="h-11 w-11 rounded object-cover border border-[var(--ramti-border)] shrink-0"
                            />
                          ) : item.file.type.startsWith('video/') ? (
                            <Video className="h-9 w-9 p-2 rounded border border-[var(--ramti-border)] text-[var(--ramti-secondary)] shrink-0" />
                          ) : item.isBinaryProtected ? (
                            <FileArchive className="h-9 w-9 p-2 rounded border border-amber-500/30 text-amber-300 shrink-0" />
                          ) : (
                            <FileText className="h-9 w-9 p-2 rounded border border-[var(--ramti-border)] text-[var(--ramti-muted)] shrink-0" />
                          )}

                          <div className="min-w-0 space-y-0.5">
                            <div className="font-mono-nums font-semibold text-[var(--ramti-text)] truncate">
                              {item.file.name}
                            </div>
                            <div className="text-[11px] font-mono-nums text-[var(--ramti-muted)]">
                              {formatBytes(item.file.size)}
                              {item.sha256 ? ` · SHA-256 ${item.sha256.slice(0, 10)}` : ''}
                              {item.routedModelId ? ` · Model: ${item.routedModelId}` : ''}
                            </div>
                            {item.duplicateOf && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-amber-300">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                Duplicate SHA-256 of {item.duplicateOf.originalFilename} (held for Admin review)
                              </div>
                            )}
                            {!item.duplicateOf && item.sameNameVersionBump && item.sameNameVersionBump > 1 && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-cyan-300">
                                <History className="h-3 w-3 shrink-0" />
                                Will archive cleanly as v{item.sameNameVersionBump} without overwriting v{item.sameNameVersionBump - 1}
                              </div>
                            )}
                            {item.isBinaryProtected && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-amber-300">
                                <ShieldAlert className="h-3 w-3 shrink-0" />
                                Binary/ECU format protected bit-exact; held from auto-publishing
                              </div>
                            )}
                            {item.errorMessage && (
                              <div className="text-[11px] text-red-400">{item.errorMessage}</div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.status === 'done' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-mono-nums text-[11px] font-semibold">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {item.aiQueued ? 'Queued AI' : item.classificationStatus || 'Archived'}
                            </span>
                          ) : item.status === 'error' && item.valid ? (
                            <button
                              type="button"
                              onClick={() => void processSingleUpload(item)}
                              className="inline-flex items-center gap-1 rounded border border-[var(--ramti-border)] px-2 py-1 text-[11px] text-[var(--ramti-secondary)]"
                            >
                              <RefreshCw className="h-3 w-3" /> Retry
                            </button>
                          ) : item.status === 'uploading' || item.status === 'classifying' ? (
                            <button
                              type="button"
                              onClick={() => cancelQueueItem(item.localId)}
                              className="rounded border border-red-500/40 px-2 py-1 text-[11px] text-red-300"
                            >
                              Cancel
                            </button>
                          ) : item.status === 'hashing' ? (
                            <Clock className="h-4 w-4 text-[var(--ramti-muted)] animate-pulse" />
                          ) : null}

                          {item.status !== 'uploading' && item.status !== 'classifying' && (
                            <button
                              type="button"
                              onClick={() => removeQueueItem(item.localId)}
                              className="text-[var(--ramti-muted)] hover:text-white"
                              aria-label="Remove item"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {(item.status === 'classifying' || item.status === 'uploading' || item.status === 'saving' || item.status === 'done') && (
                        <div className="w-full h-1.5 rounded-full bg-[var(--ramti-border)] overflow-hidden">
                          <div
                            className={`h-full transition-all ${item.status === 'done' ? 'bg-emerald-400' : 'bg-[var(--ramti-primary)]'}`}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[var(--ramti-border)] bg-[var(--ramti-bg)]/40 flex items-center justify-between gap-3">
              <div className="text-[11px] text-[var(--ramti-muted)]">
                Gemini Free-Tier models prioritized · Paid fallback OFF unless admin enabled
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={uploadingBatch}
                  onClick={() => setUploadModalOpen(false)}
                  className="rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-4 py-2 text-xs text-[var(--ramti-text)]"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={uploadingBatch || !uploadItems.some((i) => i.valid && (i.status === 'ready' || i.status === 'error'))}
                  onClick={() => void handleStartBatchUpload()}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--ramti-primary)] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingBatch ? 'Processing Queue…' : 'Start AI Upload & Archive'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
