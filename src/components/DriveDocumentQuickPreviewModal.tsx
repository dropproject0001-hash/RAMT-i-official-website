import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Lock,
  Shield,
  X,
} from 'lucide-react';
import { useGoogleDrive } from '../contexts/GoogleDriveContext';
import { useToast } from '../contexts/ToastContext';
import { adminSaveDocument } from '../lib/repository';
import { formatUserFacingError } from '../lib/firestoreErrors';
import { downloadDriveFileBlob, extractDriveFileId, isGoogleDrivePath } from '../lib/googleDrive';
import { fetchStorageBlob } from '../lib/mediaUtils';
import { getDocumentPreviewKind } from '../lib/hubUtils';
import {
  formatBytes,
  safeUrl,
  type DocumentRecord,
  type DocumentVisibility,
  type ProjectRecord,
  type PublicationStatus,
} from '../lib/types';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleDriveConnectCard } from './GoogleDriveConnectCard';

interface DriveDocumentQuickPreviewModalProps {
  document: DocumentRecord | null;
  projects: ProjectRecord[];
  onClose: () => void;
  onUpdated: (updated: DocumentRecord) => Promise<void> | void;
}

export const DriveDocumentQuickPreviewModal: React.FC<DriveDocumentQuickPreviewModalProps> = ({
  document: docItem,
  projects,
  onClose,
  onUpdated,
}) => {
  const toast = useToast();
  const { accessToken, connected, handleDriveError } = useGoogleDrive();

  const [blobUrl, setBlobUrl] = useState('');
  const [textContent, setTextContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [needsDriveConnect, setNeedsDriveConnect] = useState(false);

  const [remapOpen, setRemapOpen] = useState(false);
  const [remapTitle, setRemapTitle] = useState('');
  const [remapProjectId, setRemapProjectId] = useState('');
  const [remapDocType, setRemapDocType] = useState('');
  const [remapVisibility, setRemapVisibility] = useState<DocumentVisibility>('private');
  const [savingRemap, setSavingRemap] = useState(false);

  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const blobUrlRef = useRef('');

  const isDriveDoc = Boolean(docItem && isGoogleDrivePath(docItem.storagePath));
  const driveFileId = isDriveDoc ? extractDriveFileId(docItem?.storagePath) : null;
  const kind = docItem
    ? getDocumentPreviewKind(docItem.mimeType, docItem.fileName, docItem.fileUrl || docItem.storagePath)
    : 'external';

  // Sync remap fields when active document changes
  useEffect(() => {
    if (!docItem) return;
    setRemapTitle(docItem.title || '');
    setRemapProjectId(docItem.projectId || projects[0]?.id || '');
    setRemapDocType(docItem.docType || 'Technical Manual');
    setRemapVisibility(docItem.visibility || 'private');
    setRemapOpen(false);
  }, [docItem, projects]);

  // Escape key closes modal unless confirm dialog is open
  useEffect(() => {
    if (!docItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !publishConfirmOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [docItem, publishConfirmOpen, onClose]);

  // Fetch authenticated preview blob
  useEffect(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = '';
    }
    setBlobUrl('');
    setTextContent('');
    setLoadError(null);
    setNeedsDriveConnect(false);

    if (!docItem) return;

    if (isDriveDoc && driveFileId && !accessToken) {
      setNeedsDriveConnect(true);
      setLoading(false);
      return;
    }

    const isGoogleWorkspaceFile = Boolean(
      docItem.mimeType && docItem.mimeType.startsWith('application/vnd.google-apps.'),
    );
    if (isDriveDoc && isGoogleWorkspaceFile) {
      // Stream exported PDF for Google Docs/Slides so inline preview works
      let active = true;
      setLoading(true);
      downloadDriveFileBlob(accessToken!, driveFileId!, 'application/pdf')
        .then((blob) => {
          if (!active) return;
          const url = URL.createObjectURL(blob);
          blobUrlRef.current = url;
          setBlobUrl(url);
        })
        .catch((err) => {
          if (!active) return;
          setLoadError(handleDriveError(err));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
        if (blobUrlRef.current) {
          URL.revokeObjectURL(blobUrlRef.current);
          blobUrlRef.current = '';
        }
      };
    }

    let active = true;
    setLoading(true);

    const load = async () => {
      if (isDriveDoc && driveFileId && accessToken) {
        return await downloadDriveFileBlob(accessToken, driveFileId);
      }
      if (docItem.storagePath && !isDriveDoc) {
        return await fetchStorageBlob(docItem.storagePath);
      }
      return null;
    };

    load()
      .then(async (blob) => {
        if (!active || !blob) return;
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        setBlobUrl(url);
        if (kind === 'text') {
          const txt = await blob.text();
          if (active) setTextContent(txt.slice(0, 120000));
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(isDriveDoc ? handleDriveError(err) : formatUserFacingError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = '';
      }
    };
  }, [docItem, isDriveDoc, driveFileId, accessToken, kind, handleDriveError]);

  if (!docItem) return null;

  const isPublishedPublic =
    docItem.publicationStatus === 'published' && docItem.visibility === 'public';
  const externalDriveHref = safeUrl(docItem.fileUrl);
  const directPreviewUrl = !isDriveDoc && !docItem.storagePath ? externalDriveHref : undefined;
  const effectiveUrl = blobUrl || directPreviewUrl;
  const isPdfView =
    kind === 'pdf' || docItem.mimeType === 'application/vnd.google-apps.document';
  const downloadName =
    docItem.fileName || `${docItem.title.replace(/[^a-z0-9._-]+/gi, '_')}.pdf`;

  const handleSaveRemap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remapTitle.trim()) return;
    const proj = projects.find((p) => p.id === remapProjectId) || projects[0];
    setSavingRemap(true);
    try {
      const nextPub: PublicationStatus =
        remapVisibility === 'public' ? docItem.publicationStatus : 'private';
      const updatedPayload = {
        title: remapTitle.trim(),
        description: docItem.description || '',
        projectId: proj?.id || docItem.projectId || 'general',
        projectTitle: proj?.title || docItem.projectTitle || 'Innovation Hub',
        docType: remapDocType.trim() || 'Technical Manual',
        fileName: docItem.fileName || '',
        mimeType: docItem.mimeType || 'application/pdf',
        sizeBytes: docItem.sizeBytes,
        fileUrl: docItem.fileUrl || '',
        storagePath: docItem.storagePath || '',
        visibility: remapVisibility,
        publicationStatus: nextPub,
        allowedEmails: docItem.allowedEmails || [],
      };
      await adminSaveDocument(updatedPayload, docItem.id);
      const merged: DocumentRecord = { ...docItem, ...updatedPayload };
      await onUpdated(merged);
      setRemapOpen(false);
      toast.success(`Remapped "${merged.title}" to ${merged.projectTitle} (${merged.visibility}).`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSavingRemap(false);
    }
  };

  const handleConfirmPublish = async () => {
    setPublishing(true);
    try {
      const updatedPayload = {
        title: docItem.title,
        description: docItem.description || '',
        projectId: docItem.projectId || 'general',
        projectTitle: docItem.projectTitle || 'Innovation Hub',
        docType: docItem.docType || 'Technical Manual',
        fileName: docItem.fileName || '',
        mimeType: docItem.mimeType || 'application/pdf',
        sizeBytes: docItem.sizeBytes,
        fileUrl: docItem.fileUrl || '',
        storagePath: docItem.storagePath || '',
        visibility: 'public' as DocumentVisibility,
        publicationStatus: 'published' as PublicationStatus,
        allowedEmails: docItem.allowedEmails || [],
      };
      await adminSaveDocument(updatedPayload, docItem.id);
      const merged: DocumentRecord = { ...docItem, ...updatedPayload };
      await onUpdated(merged);
      setPublishConfirmOpen(false);
      toast.success(`Published "${merged.title}" to the Public Innovation Hub.`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick preview: ${docItem.title}`}
      data-testid="drive-doc-quick-preview-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[#252D3C] bg-[#0B0E14] text-[#E8ECF2] shadow-2xl">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252D3C] bg-[#11151D] px-5 py-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <FileText className="h-5 w-5 text-[#52A0FF] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#F1F5FA] truncate">
                {docItem.title}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#93A0B4]">
                <span className="truncate max-w-[200px]">{docItem.projectTitle || 'Innovation Hub'}</span>
                <span aria-hidden="true">·</span>
                <span>{docItem.docType || 'Technical Manual'}</span>
                {docItem.sizeBytes ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-nums">{formatBytes(docItem.sizeBytes)}</span>
                  </>
                ) : null}
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 capitalize text-[#E8ECF2]">
                  {docItem.visibility === 'public' ? (
                    <Globe className="h-3 w-3 text-emerald-400" />
                  ) : docItem.visibility === 'restricted' ? (
                    <Shield className="h-3 w-3 text-[#52A0FF]" />
                  ) : (
                    <Lock className="h-3 w-3 text-amber-400" />
                  )}
                  {docItem.visibility} / {docItem.publicationStatus}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRemapOpen((prev) => !prev)}
              data-testid="quick-preview-remap-btn"
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                remapOpen
                  ? 'border-[#2E8BFF] bg-[#2E8BFF]/15 text-[#7BC0FF]'
                  : 'border-[#252D3C] bg-[#171C26] text-[#E8ECF2] hover:border-[#2E8BFF]/60'
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Remap
            </button>

            {isPublishedPublic ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 whitespace-nowrap">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Published
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setPublishConfirmOpen(true)}
                data-testid="quick-preview-publish-btn"
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                <Globe className="h-3.5 w-3.5" />
                Publish
              </button>
            )}

            {effectiveUrl && (
              <a
                href={effectiveUrl}
                download={blobUrl ? downloadName : undefined}
                target={blobUrl ? undefined : '_blank'}
                rel={blobUrl ? undefined : 'noopener noreferrer'}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Download</span>
              </a>
            )}

            {externalDriveHref && (
              <a
                href={externalDriveHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-2.5 py-1.5 text-xs text-[#93A0B4] hover:text-white"
                title="Open original in Google Drive"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick preview"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#252D3C] bg-[#171C26] text-[#93A0B4] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body Split: Preview Viewport + Optional Remap Side Drawer */}
        <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
          <div className="flex-1 overflow-auto bg-[#07090D] p-4">
            {needsDriveConnect && !connected ? (
              <div className="flex h-full items-center justify-center p-4">
                <div className="w-full max-w-lg">
                  <GoogleDriveConnectCard
                    compact
                    title="Connect Google Drive to Inspect PDF"
                    description="Sign in with your authorized Super Admin Google account to stream this manual inline before remapping or publishing."
                  />
                </div>
              </div>
            ) : loading ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-[#93A0B4]">
                <Loader2 className="h-6 w-6 animate-spin text-[#52A0FF]" />
                <span>Streaming manual preview from Google Drive…</span>
              </div>
            ) : loadError ? (
              <div className="flex h-full flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
                <AlertTriangle className="h-8 w-8 text-amber-400" />
                <h3 className="font-display text-base font-semibold text-[#F1F5FA]">
                  Preview Unavailable
                </h3>
                <p className="text-sm text-[#93A0B4]">{loadError}</p>
                {externalDriveHref && (
                  <a
                    href={externalDriveHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open in Google Drive
                  </a>
                )}
              </div>
            ) : !effectiveUrl ? (
              <div className="flex h-full items-center justify-center text-sm text-[#93A0B4]">
                No previewable file stream is attached to this document entry.
              </div>
            ) : isPdfView ? (
              <iframe
                src={effectiveUrl}
                title={docItem.title}
                className="h-full w-full min-h-[420px] rounded-lg border border-[#252D3C] bg-white"
              />
            ) : kind === 'image' ? (
              <div className="flex min-h-full items-center justify-center">
                <img
                  src={effectiveUrl}
                  alt={docItem.title}
                  className="max-h-[76vh] w-auto rounded-lg border border-[#252D3C] object-contain"
                />
              </div>
            ) : kind === 'text' ? (
              <pre className="mx-auto max-w-4xl rounded-lg border border-[#252D3C] bg-[#11151D] p-5 font-mono-nums text-xs leading-relaxed text-[#E8ECF2] whitespace-pre-wrap break-words">
                {textContent || 'Document appears to be empty.'}
              </pre>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
                <FileText className="h-10 w-10 text-[#52A0FF]" />
                <p className="text-sm text-[#93A0B4]">
                  Inline preview isn&apos;t supported for this format ({docItem.mimeType || 'document'}).
                </p>
                <a
                  href={effectiveUrl}
                  download={blobUrl ? downloadName : undefined}
                  target={blobUrl ? undefined : '_blank'}
                  rel={blobUrl ? undefined : 'noopener noreferrer'}
                  className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]"
                >
                  <Download className="h-4 w-4" />
                  Download Manual
                </a>
              </div>
            )}
          </div>

          {remapOpen && (
            <form
              onSubmit={(e) => void handleSaveRemap(e)}
              data-testid="quick-preview-remap-panel"
              className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-[#252D3C] bg-[#11151D] p-5 space-y-4 overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#F1F5FA]">
                  Remap Manual Metadata
                </h3>
                <button
                  type="button"
                  onClick={() => setRemapOpen(false)}
                  className="text-[#93A0B4] hover:text-white"
                  aria-label="Close remap panel"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Title</label>
                  <input
                    required
                    value={remapTitle}
                    onChange={(e) => setRemapTitle(e.target.value)}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Assigned Project</label>
                  <select
                    value={remapProjectId}
                    onChange={(e) => setRemapProjectId(e.target.value)}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Document Type</label>
                  <input
                    value={remapDocType}
                    onChange={(e) => setRemapDocType(e.target.value)}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Access Classification</label>
                  <select
                    value={remapVisibility}
                    onChange={(e) => setRemapVisibility(e.target.value as DocumentVisibility)}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  >
                    <option value="private">Private (Super Admin only)</option>
                    <option value="restricted">Restricted (Authorized emails)</option>
                    <option value="public">Public (Visible when published)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingRemap || !remapTitle.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-50"
                >
                  {savingRemap && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {savingRemap ? 'Saving…' : 'Save Remap'}
                </button>
                <button
                  type="button"
                  onClick={() => setRemapOpen(false)}
                  className="rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-2 text-xs text-[#E8ECF2]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={publishConfirmOpen}
        title="Publish Manual to Public Hub"
        description={`Publish "${docItem.title}" with Public visibility so visitors can access it from the Public Innovation Hub?`}
        confirmLabel="Publish Now"
        busy={publishing}
        onConfirm={() => void handleConfirmPublish()}
        onCancel={() => setPublishConfirmOpen(false)}
      />
    </div>
  );
};
