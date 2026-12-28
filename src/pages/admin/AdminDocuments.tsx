import React, { useState } from 'react';
import {
  Plus,
  FileText,
  Lock,
  Globe,
  Shield,
  Trash2,
  Edit3,
  Upload,
  X,
  ExternalLink,
  Eye,
  AlertTriangle,
  ArrowRightLeft,
  FolderSync,
} from 'lucide-react';
import { adminSaveDocument, adminDeleteDocument } from '../../lib/repository';
import {
  buildStoragePaths,
  uploadDocumentToStorage,
  relocateStorageDocument,
  removeFromStorage,
} from '../../lib/mediaUtils';
import {
  detectStoragePathZone,
  getDocumentStorageZone,
  isDocumentStoragePathAligned,
  validateUploadSpec,
} from '../../lib/storageHelpers';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import {
  formatBytes,
  safeUrl,
  type DocumentRecord,
  type DocumentVisibility,
  type ProjectRecord,
  type PublicationStatus,
} from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { useGoogleDrive } from '../../contexts/GoogleDriveContext';
import {
  isGoogleDrivePath,
  toGoogleDriveUri,
  uploadDriveFile,
} from '../../lib/googleDrive';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DocumentViewerModal } from '../../components/DocumentViewerModal';
import { DriveDocumentQuickPreviewModal } from '../../components/DriveDocumentQuickPreviewModal';
import { GoogleDrivePickerModal } from '../../components/GoogleDrivePickerModal';
import { GoogleDriveBrowser } from '../../components/GoogleDriveBrowser';

interface AdminDocumentsProps {
  documents: DocumentRecord[];
  projects: ProjectRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminDocuments: React.FC<AdminDocumentsProps> = ({ documents, projects, onRefresh }) => {
  const toast = useToast();
  const { accessToken, connected, ensureFolders, handleDriveError, connectDrive } = useGoogleDrive();
  const [activeTab, setActiveTab] = useState<'vault' | 'drive'>('vault');
  const [editing, setEditing] = useState<(Partial<DocumentRecord> & { allowedEmailsText?: string }) | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [quickPreviewDriveDoc, setQuickPreviewDriveDoc] = useState<DocumentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const [uploadingDrive, setUploadingDrive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState<number>(0);
  const [relocating, setRelocating] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleUploadFile = async (file: File) => {
    if (!editing) return;
    const validation = validateUploadSpec('document', file.type, file.size, file.name);
    if (!validation.ok) {
      toast.error(validation.error);
      return;
    }
    setUploading(true);
    setUploadPct(0);
    try {
      const targetProj = editing.projectId || projects[0]?.id || 'general';
      const visibility: DocumentVisibility = editing.visibility || 'private';
      const storagePath = buildStoragePaths().projectDocument(targetProj, file.name, visibility);
      const result = await uploadDocumentToStorage(
        storagePath,
        file,
        file.type || 'application/octet-stream',
        visibility,
        (pct) => setUploadPct(pct),
      );
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              fileUrl: result.fileUrl,
              storagePath: result.storagePath,
              fileName: file.name,
              mimeType: file.type || 'application/pdf',
              sizeBytes: file.size,
              title: prev.title || file.name.replace(/\.[^.]+$/, ''),
            }
          : prev,
      );
      toast.success(
        visibility === 'public'
          ? 'Public document uploaded to Storage.'
          : `Document encrypted into ${visibility} vault zone (no public token URL created).`,
      );
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const handleUploadToDrive = async (file: File) => {
    if (!editing) return;
    setUploadingDrive(true);
    try {
      let token = accessToken;
      if (!token) {
        token = await connectDrive();
      }
      if (!token) return;
      const tree = await ensureFolders(token);
      if (!tree) return;
      const uploaded = await uploadDriveFile(
        token,
        file,
        tree.documentsId,
        file.name,
        file.type || 'application/octet-stream',
      );
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              fileUrl: uploaded.webViewLink || '',
              storagePath: toGoogleDriveUri(uploaded.id),
              fileName: uploaded.name,
              mimeType: uploaded.mimeType || file.type || 'application/pdf',
              sizeBytes: Number(uploaded.size) || file.size,
              title: prev.title || uploaded.name.replace(/\.[^.]+$/, ''),
            }
          : prev,
      );
      toast.success(`Uploaded "${uploaded.name}" to RAMTi Innovation Hub/Documents/.`);
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setUploadingDrive(false);
    }
  };

  const handleRelocateZone = async () => {
    if (!editing?.storagePath) return;
    const targetVisibility: DocumentVisibility = editing.visibility || 'private';
    const proj = projects.find((p) => p.id === editing.projectId) || projects[0];
    const targetProj = proj?.id || editing.projectId || 'general';
    setRelocating(true);
    try {
      const moved = await relocateStorageDocument(
        editing.storagePath,
        targetProj,
        editing.fileName || 'document',
        editing.mimeType || 'application/octet-stream',
        targetVisibility,
      );
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              storagePath: moved.storagePath,
              fileUrl: moved.fileUrl,
            }
          : prev,
      );
      // Persist immediately for existing documents so Firestore never points at the deleted path.
      if (editing.id && editing.title?.trim()) {
        const pubStatus: PublicationStatus =
          targetVisibility === 'public' ? editing.publicationStatus || 'published' : 'private';
        await adminSaveDocument(
          {
            title: editing.title.trim(),
            description: editing.description || '',
            projectId: targetProj,
            projectTitle: proj?.title || editing.projectTitle || 'Innovation Hub',
            docType: editing.docType || 'Technical Manual',
            fileName: editing.fileName || '',
            mimeType: editing.mimeType || 'application/pdf',
            sizeBytes: editing.sizeBytes,
            fileUrl: targetVisibility === 'public' ? moved.fileUrl : '',
            storagePath: moved.storagePath,
            visibility: targetVisibility,
            publicationStatus: pubStatus,
            allowedEmails: (editing.allowedEmailsText || '')
              .split(/[\n,]/)
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean),
          },
          editing.id,
        );
        await onRefresh();
      }
      toast.success(`Moved file into documents/${targetVisibility}/ zone.`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setRelocating(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim()) return;
    const proj = projects.find((p) => p.id === editing.projectId) || projects[0];
    setBusy(true);
    try {
      const vis: DocumentVisibility = editing.visibility || 'private';
      const pubStatus: PublicationStatus =
        vis === 'public' ? editing.publicationStatus || 'published' : 'private';
      const sanitizedFileUrl =
        editing.storagePath && !isGoogleDrivePath(editing.storagePath) && vis !== 'public'
          ? ''
          : editing.fileUrl || '';
      await adminSaveDocument(
        {
          title: editing.title.trim(),
          description: editing.description || '',
          projectId: proj?.id || 'general',
          projectTitle: proj?.title || 'Innovation Hub',
          docType: editing.docType || 'Technical Manual',
          fileName: editing.fileName || '',
          mimeType: editing.mimeType || 'application/pdf',
          sizeBytes: editing.sizeBytes,
          fileUrl: sanitizedFileUrl,
          storagePath: editing.storagePath || '',
          visibility: vis,
          publicationStatus: pubStatus,
          allowedEmails: (editing.allowedEmailsText || '')
            .split(/[\n,]/)
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean),
        },
        editing.id,
      );
      toast.success(editing.id ? 'Document updated.' : 'Document saved to vault.');
      setEditing(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await adminDeleteDocument(deleteTarget.id, deleteTarget.title);
      await removeFromStorage(deleteTarget.storagePath);
      toast.success('Document removed.');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const editingVisibility: DocumentVisibility = editing?.visibility || 'private';
  const editingZone = getDocumentStorageZone(editingVisibility);
  const currentStorageZone = detectStoragePathZone(editing?.storagePath);
  const pathAligned = editing?.storagePath
    ? isDocumentStoragePathAligned(editing.storagePath, editingVisibility)
    : true;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Document Vault
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            {activeTab === 'vault'
              ? 'Manage engineering PDFs, manuals, diagrams, and specs isolated into Private, Restricted, and Public Storage zones or linked to Google Drive.'
              : 'Browse, upload, preview, rename, and organize technical manuals inside RAMTi Innovation Hub/Documents/ on Google Drive.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="inline-flex rounded-md border border-[#252D3C] bg-[#0B0E14] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('vault')}
              className={`rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'vault' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
              }`}
            >
              Document Vault
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('drive')}
              data-testid="documents-tab-drive"
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'drive' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'
              }`}
            >
              <FolderSync className="h-3.5 w-3.5" />
              Drive Documents
            </button>
          </div>
          {activeTab === 'vault' && (
            <button
              type="button"
              onClick={() =>
                setEditing({
                  title: '',
                  docType: 'Technical Manual',
                  projectId: projects[0]?.id || '',
                  visibility: 'private',
                  publicationStatus: 'private',
                  allowedEmailsText: '',
                })
              }
              className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add Document
            </button>
          )}
        </div>
      </div>

      {activeTab === 'drive' ? (
        <GoogleDriveBrowser
          defaultFolder="documents"
          defaultFilter="documents"
          attachLabel="Attach to Vault"
          onAttachFile={(file) => {
            setActiveTab('vault');
            setEditing({
              title: file.name.replace(/\.[^.]+$/, ''),
              docType: 'Technical Manual',
              projectId: projects[0]?.id || '',
              fileName: file.name,
              mimeType: file.mimeType,
              sizeBytes: file.size ? Number(file.size) : undefined,
              fileUrl: file.webViewLink || '',
              storagePath: toGoogleDriveUri(file.id),
              visibility: 'private',
              publicationStatus: 'private',
              allowedEmailsText: '',
            });
          }}
        />
      ) : (

      <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#11151D]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#252D3C] bg-[#0B0E14] text-xs font-medium text-[#93A0B4]">
            <tr>
              <th className="px-4 py-3">Document</th>
              <th className="px-4 py-3 hidden md:table-cell">Project</th>
              <th className="px-4 py-3">Classification</th>
              <th className="px-4 py-3 hidden sm:table-cell">Size</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2736]">
            {documents.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#93A0B4]">
                  No documents stored yet. Add manuals, PDFs, schematics, or private engineering notes.
                </td>
              </tr>
            ) : (
              documents.map((docItem) => {
                const publicHref = docItem.visibility === 'public' ? safeUrl(docItem.fileUrl) : undefined;
                const canPreview = Boolean(docItem.storagePath || safeUrl(docItem.fileUrl));
                const rowAligned = isDocumentStoragePathAligned(docItem.storagePath, docItem.visibility);
                return (
                  <tr key={docItem.id} className="hover:bg-[#171C26]/70">
                    <td className="px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <FileText className="h-4 w-4 text-[#52A0FF] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-medium text-[#F1F5FA] truncate max-w-xs">{docItem.title}</div>
                          <div className="text-[11px] text-[#6E7C91] flex flex-wrap items-center gap-2">
                            <span>{docItem.docType}</span>
                            {isGoogleDrivePath(docItem.storagePath) && (
                              <span className="inline-flex items-center gap-1 text-[#7BC0FF]">
                                <FolderSync className="h-3 w-3" />
                                Google Drive
                              </span>
                            )}
                            {docItem.storagePath && !rowAligned && (
                              <span className="inline-flex items-center gap-1 text-amber-400">
                                <AlertTriangle className="h-3 w-3" />
                                Zone mismatch
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#93A0B4] hidden md:table-cell">
                      {docItem.projectTitle || 'Innovation Hub'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        {docItem.visibility === 'private' && <Lock className="h-3.5 w-3.5 text-amber-400" />}
                        {docItem.visibility === 'public' && <Globe className="h-3.5 w-3.5 text-emerald-400" />}
                        {docItem.visibility === 'restricted' && <Shield className="h-3.5 w-3.5 text-[#52A0FF]" />}
                        <span className="capitalize text-[#E8ECF2]">{docItem.visibility}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-nums text-xs text-[#93A0B4] hidden sm:table-cell">
                      {formatBytes(docItem.sizeBytes)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {canPreview && (
                        <button
                          type="button"
                          onClick={() =>
                            isGoogleDrivePath(docItem.storagePath)
                              ? setQuickPreviewDriveDoc(docItem)
                              : setPreviewDoc(docItem)
                          }
                          className="inline-flex p-1.5 rounded text-[#93A0B4] hover:text-[#52A0FF]"
                          title={
                            isGoogleDrivePath(docItem.storagePath)
                              ? 'Quick-preview PDF, remap, or publish'
                              : 'Preview document'
                          }
                          aria-label={`Preview ${docItem.title}`}
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      )}
                      {publicHref && (
                        <a
                          href={publicHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex p-1.5 rounded text-[#93A0B4] hover:text-white"
                          title="Open public URL"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...docItem,
                            allowedEmailsText: (docItem.allowedEmails || []).join(', '),
                          })
                        }
                        className="p-1.5 rounded text-[#93A0B4] hover:text-white"
                        aria-label={`Edit ${docItem.title}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(docItem)}
                        className="p-1.5 rounded text-[#93A0B4] hover:text-red-400"
                        aria-label={`Delete ${docItem.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
                {editing.id ? 'Edit Document' : 'Add Document'}
              </h2>
              <button type="button" onClick={() => setEditing(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Title *</label>
                <input
                  required
                  value={editing.title || ''}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Project</label>
                  <select
                    value={editing.projectId || ''}
                    onChange={(e) => setEditing({ ...editing, projectId: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">Document Type</label>
                  <input
                    value={editing.docType || ''}
                    onChange={(e) => setEditing({ ...editing, docType: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Access Classification</label>
                <select
                  value={editingVisibility}
                  onChange={(e) =>
                    setEditing({ ...editing, visibility: e.target.value as DocumentVisibility })
                  }
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                >
                  <option value="private">Private — Super Admin only (isolated vault)</option>
                  <option value="restricted">Restricted — Verified signed-in accounts</option>
                  <option value="public">Public — Visible on Public Hub</option>
                </select>
              </div>

              {editing.storagePath && !pathAligned && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Storage Zone Mismatch</div>
                      <p className="mt-0.5 opacity-90">
                        Current file sits in{' '}
                        <span className="font-mono-nums">
                          {currentStorageZone === 'legacy' ? 'legacy documents/' : `documents/${currentStorageZone}/`}
                        </span>
                        , while classification is <span className="font-semibold capitalize">{editingZone}</span>.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={relocating}
                    onClick={() => void handleRelocateZone()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/20 border border-amber-400/50 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-60"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    {relocating ? 'Moving File…' : `Move File to ${editingZone} Zone`}
                  </button>
                </div>
              )}

              {editing.storagePath && pathAligned && (
                <div className="rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-[11px] text-[#93A0B4] flex items-center justify-between gap-2">
                  <span className="truncate font-mono-nums">{editing.storagePath}</span>
                  <span className="shrink-0 text-emerald-400 capitalize">{editingZone} zone</span>
                </div>
              )}

              {editingVisibility === 'restricted' && (
                <div>
                  <label className="block text-xs font-medium text-[#93A0B4] mb-1">
                    Allowed Verified Emails (comma-separated)
                  </label>
                  <input
                    value={editing.allowedEmailsText || ''}
                    onChange={(e) => setEditing({ ...editing, allowedEmailsText: e.target.value })}
                    placeholder="partner@example.com, engineer@example.com"
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#93A0B4]">
                  {editingVisibility === 'public'
                    ? 'Public File URL or Upload'
                    : 'Upload to Isolated Storage Vault (No Public Token URL)'}
                </label>
                {editingVisibility === 'public' || !editing.storagePath ? (
                  <input
                    value={editing.fileUrl || ''}
                    onChange={(e) => setEditing({ ...editing, fileUrl: e.target.value })}
                    placeholder={
                      editingVisibility === 'public'
                        ? 'https://... or upload below'
                        : 'Upload below to store privately in Firebase Storage'
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                ) : (
                  <div className="rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#93A0B4] flex items-center gap-2">
                    <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span>Protected in Firebase Storage. Opened only via authenticated stream.</span>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-xs text-[#E8ECF2] hover:border-[#2E8BFF]/60">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? `Uploading ${uploadPct}%…` : `Upload to ${editingZone} Zone`}
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadFile(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#2E8BFF]/40 bg-[#2E8BFF]/10 px-3 py-1.5 text-xs text-[#7BC0FF] hover:bg-[#2E8BFF]/20">
                    <FolderSync className="h-3.5 w-3.5" />
                    {uploadingDrive ? 'Uploading to Drive…' : 'Upload to Drive'}
                    <input
                      type="file"
                      className="hidden"
                      disabled={uploadingDrive}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleUploadToDrive(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setDrivePickerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-xs text-[#7BC0FF] hover:border-[#2E8BFF]/60"
                  >
                    <FolderSync className="h-3.5 w-3.5" />
                    Browse Drive Docs
                  </button>
                  {editing.fileName && (
                    <span className="text-[11px] text-[#6E7C91] truncate max-w-[240px]">
                      {editing.fileName}
                    </span>
                  )}
                </div>
                {connected && isGoogleDrivePath(editing.storagePath) && (
                  <p className="text-[11px] text-[#7BC0FF]">
                    Linked to Google Drive (`{editing.storagePath}`). Deleting this vault entry will not trash the original Drive file.
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={busy || uploading || relocating} className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white disabled:opacity-60">
                  {busy ? 'Saving…' : 'Save Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <DocumentViewerModal document={previewDoc} onClose={() => setPreviewDoc(null)} />

      <DriveDocumentQuickPreviewModal
        document={quickPreviewDriveDoc}
        projects={projects}
        onClose={() => setQuickPreviewDriveDoc(null)}
        onUpdated={async (updated) => {
          setQuickPreviewDriveDoc(updated);
          await onRefresh();
        }}
      />

      <GoogleDrivePickerModal
        open={drivePickerOpen}
        onClose={() => setDrivePickerOpen(false)}
        title="Select Document from Google Drive"
        description="Choose a PDF, technical manual, spreadsheet, or diagram from RAMTi Innovation Hub/Documents/."
        defaultFolder="documents"
        kindFilter="documents"
        selectionMode="single"
        confirmLabel="Attach Document"
        onSelectDriveItems={(items) => {
          const file = items[0];
          if (!file) return;
          setEditing((prev) =>
            prev
              ? {
                  ...prev,
                  title: prev.title || file.name.replace(/\.[^.]+$/, ''),
                  fileName: file.name,
                  mimeType: file.mimeType,
                  sizeBytes: file.size ? Number(file.size) : undefined,
                  fileUrl: file.webViewLink || '',
                  storagePath: toGoogleDriveUri(file.id),
                }
              : prev,
          );
          toast.success(`Attached "${file.name}" from Google Drive.`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Document"
        description={`Permanently delete "${deleteTarget?.title || ''}"?`}
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
