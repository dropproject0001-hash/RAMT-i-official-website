import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  Lock,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  adminDeleteProjectFile,
  adminResolveProjectApproval,
} from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import {
  formatBytes,
  formatTimestamp,
  type ProjectAlbumEntryRecord,
  type ProjectApprovalRequestRecord,
  type ProjectFileRecord,
  type ProjectRecord,
} from '../../lib/types';

interface AdminProjectApprovalsProps {
  requests: ProjectApprovalRequestRecord[];
  projectFiles: ProjectFileRecord[];
  albumEntries: ProjectAlbumEntryRecord[];
  projects: ProjectRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminProjectApprovals: React.FC<AdminProjectApprovalsProps> = ({
  requests,
  projectFiles,
  albumEntries,
  projects,
  onRefresh,
}) => {
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [activeTab, setActiveTab] = useState<'approvals' | 'vault'>('approvals');
  const [projectOverrides, setProjectOverrides] = useState<Record<string, string>>({});
  const [visibilityOverrides, setVisibilityOverrides] = useState<
    Record<string, ProjectFileRecord['visibility']>
  >({});
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectFileRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileMap = useMemo(
    () => new Map(projectFiles.map((f) => [f.fileId, f])),
    [projectFiles],
  );
  const albumMap = useMemo(
    () => new Map(albumEntries.map((a) => [a.id, a])),
    [albumEntries],
  );
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const filteredRequests = useMemo(() => {
    return requests
      .filter((r) => statusFilter === 'all' || r.status === statusFilter)
      .sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1));
  }, [requests, statusFilter]);

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests],
  );

  const handleResolve = async (req: ProjectApprovalRequestRecord, decision: 'approved' | 'rejected') => {
    setBusyId(req.id);
    try {
      const targetProjectId = projectOverrides[req.id] || req.suggestedProjectId || req.projectId;
      const targetProjectTitle = targetProjectId ? projectMap.get(targetProjectId)?.title : undefined;
      const visibility = visibilityOverrides[req.id] || 'member';
      await adminResolveProjectApproval({
        request: req,
        decision,
        targetProjectId,
        targetProjectTitle,
        visibility,
        publishAlbumEntry: decision === 'approved' && visibility !== 'restricted' && visibility !== 'internal',
        reviewNotes: reviewNotesMap[req.id] || '',
      });
      toast.success(
        decision === 'approved'
          ? 'Approved artifact and updated repository & timeline.'
          : 'Rejected classification request.',
      );
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDeleteProjectFile(deleteTarget.fileId, deleteTarget.originalFilename);
      toast.success(`Removed "${deleteTarget.originalFilename}" metadata record.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F1F5FA] flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-[#52A0FF]" />
            Project Vault &amp; Approval Center
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Approve or reassign low-confidence AI classifications, duplicate SHA-256 submissions, protected ECU binaries, and restricted album updates.
          </p>
        </div>

        <div className="inline-flex rounded-md border border-[#252D3C] bg-[#11151D] p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            className={`rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'approvals' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
            }`}
          >
            Approvals ({pendingCount} Pending)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vault')}
            className={`rounded px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'vault' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
            }`}
          >
            All Repository Files ({projectFiles.length})
          </button>
        </div>
      </div>

      {activeTab === 'approvals' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  statusFilter === st
                    ? 'border-[#2E8BFF] bg-[#2E8BFF]/15 text-[#F1F5FA]'
                    : 'border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-10 text-center text-sm text-[#93A0B4]">
              No approval requests matching "{statusFilter}".
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map((req) => {
                const fileRec = req.targetFileId ? fileMap.get(req.targetFileId) : undefined;
                const albumRec = req.targetAlbumEntryId ? albumMap.get(req.targetAlbumEntryId) : undefined;
                const selectedProjId = projectOverrides[req.id] || req.suggestedProjectId || req.projectId || '';
                const selectedVis = visibilityOverrides[req.id] || fileRec?.visibility || 'member';

                return (
                  <div
                    key={req.id}
                    className="rounded-lg border border-[#252D3C] bg-[#11151D] p-5 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 font-mono-nums text-[11px]">
                          <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300 uppercase">
                            {req.requestType.replace(/_/g, ' ')}
                          </span>
                          {typeof req.confidenceScore === 'number' && (
                            <span className="text-[#93A0B4]">
                              Confidence: <strong className="text-[#F1F5FA]">{req.confidenceScore}%</strong>
                            </span>
                          )}
                          {fileRec?.isBinaryProtected && (
                            <span className="inline-flex items-center gap-1 rounded border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
                              <Lock className="h-3 w-3" /> Bit-Exact Binary
                            </span>
                          )}
                          <span className="text-[#6E7C91]">
                            Requested by {req.requestedByName} · {formatTimestamp(req.createdAt)}
                          </span>
                        </div>

                        <h3 className="font-mono-nums text-base font-bold text-[#F1F5FA]">
                          {fileRec?.originalFilename || req.suggestedFilename || req.id}
                        </h3>

                        {req.aiSummary && (
                          <p className="text-xs text-[#93A0B4] leading-relaxed">{req.aiSummary}</p>
                        )}
                        {req.rationale && (
                          <p className="text-[11px] text-[#6E7C91] italic">{req.rationale}</p>
                        )}
                        {fileRec && (
                          <div className="text-[11px] font-mono-nums text-[#93A0B4]">
                            SHA-256: {fileRec.checksumSha256} · {formatBytes(fileRec.fileSize)} · Storage: {fileRec.storageRef}
                          </div>
                        )}
                        {fileRec?.duplicateOfFileId && (
                          <div className="inline-flex items-center gap-1.5 text-xs text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Exact SHA-256 duplicate of existing file ID: {fileRec.duplicateOfFileId}
                          </div>
                        )}
                        {albumRec && (
                          <div className="text-[11px] text-cyan-300">
                            Linked Album Draft: "{albumRec.title}" ({albumRec.mediaType})
                          </div>
                        )}
                      </div>

                      <span
                        className={`font-mono-nums text-xs font-semibold uppercase shrink-0 ${
                          req.status === 'approved'
                            ? 'text-emerald-400'
                            : req.status === 'rejected'
                              ? 'text-red-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>

                    {req.status === 'pending' && (
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-[#252D3C]">
                        <div className="md:col-span-4">
                          <label className="block text-[11px] text-[#93A0B4] mb-1">
                            Assign / Reassign Project
                          </label>
                          <select
                            value={selectedProjId}
                            onChange={(e) =>
                              setProjectOverrides((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            className="w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
                          >
                            {projects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="md:col-span-3">
                          <label className="block text-[11px] text-[#93A0B4] mb-1">
                            Final Visibility
                          </label>
                          <select
                            value={selectedVis}
                            onChange={(e) =>
                              setVisibilityOverrides((prev) => ({
                                ...prev,
                                [req.id]: e.target.value as ProjectFileRecord['visibility'],
                              }))
                            }
                            className="w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
                          >
                            <option value="public">Public Hub</option>
                            <option value="member">Verified Members</option>
                            <option value="pro_member">Pro Members</option>
                            <option value="restricted">Restricted (Admin Verified)</option>
                          </select>
                        </div>

                        <div className="md:col-span-5">
                          <label className="block text-[11px] text-[#93A0B4] mb-1">
                            Reviewer Notes (Optional)
                          </label>
                          <input
                            value={reviewNotesMap[req.id] || ''}
                            onChange={(e) =>
                              setReviewNotesMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Approval note or rejection reason…"
                            className="w-full rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
                          />
                        </div>

                        <div className="md:col-span-12 flex items-center justify-end gap-2.5 pt-1">
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleResolve(req, 'rejected')}
                            className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-3.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => void handleResolve(req, 'approved')}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#2E8BFF] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve &amp; Attach
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] overflow-hidden">
          {projectFiles.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#93A0B4]">
              <FileCode2 className="h-7 w-7 mx-auto mb-2 opacity-60" />
              No project files archived yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#252D3C] bg-[#0B0E14] font-mono-nums text-[11px] text-[#93A0B4]">
                  <tr>
                    <th className="px-4 py-3">Original Filename</th>
                    <th className="px-4 py-3">Project</th>
                    <th className="px-4 py-3">Version &amp; Size</th>
                    <th className="px-4 py-3">Status &amp; Visibility</th>
                    <th className="px-4 py-3">Uploader</th>
                    <th className="px-4 py-3 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#252D3C]">
                  {projectFiles.map((f) => (
                    <tr key={f.fileId} className="hover:bg-[#171C26]/50">
                      <td className="px-4 py-3 font-mono-nums font-semibold text-[#F1F5FA]">
                        <div>{f.originalFilename}</div>
                        <div className="text-[10px] font-normal text-[#6E7C91]">
                          SHA-256 {f.checksumSha256.slice(0, 14)}…
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#E8ECF2]">{f.projectTitle || f.projectId}</td>
                      <td className="px-4 py-3 font-mono-nums tabular-nums text-[#93A0B4]">
                        v{f.versionNumber} · {formatBytes(f.fileSize)}
                      </td>
                      <td className="px-4 py-3 font-mono-nums text-[11px]">
                        <span className="text-[#52A0FF]">{f.classificationStatus}</span> · {f.visibility}
                      </td>
                      <td className="px-4 py-3 text-[#93A0B4]">{f.uploaderName}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(f)}
                          className="inline-flex items-center gap-1 rounded border border-red-500/35 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/15"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Permanently Delete File Record?"
        description={
          deleteTarget
            ? `This removes "${deleteTarget.originalFilename}" from Firestore project repository listings. Storage binaries remain preserved unless removed separately in Drive.`
            : ''
        }
        confirmLabel="Delete File Record"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
