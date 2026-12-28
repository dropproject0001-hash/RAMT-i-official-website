import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, Loader2, Lock, Shield, X, AlertTriangle } from 'lucide-react';
import { getDocumentPreviewKind } from '../lib/hubUtils';
import { fetchStorageBlob } from '../lib/mediaUtils';
import { classifyStorageError, requiresAuthenticatedStorageRead } from '../lib/storageHelpers';
import { formatBytes, safeUrl, type DocumentRecord } from '../lib/types';
import { useOptionalGoogleDrive } from '../contexts/GoogleDriveContext';
import { downloadDriveFileBlob, extractDriveFileId, isGoogleDrivePath } from '../lib/googleDrive';

interface DocumentViewerModalProps {
  document: DocumentRecord | null;
  onClose: () => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  document: docItem,
  onClose,
}) => {
  const [blobUrl, setBlobUrl] = useState<string>('');
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [blobError, setBlobError] = useState<{ title: string; message: string; nextStep: string } | null>(null);
  const [textContent, setTextContent] = useState<string>('');
  const [textError, setTextError] = useState<string>('');
  const [loadingText, setLoadingText] = useState(false);

  const driveCtx = useOptionalGoogleDrive();
  const isDriveDoc = Boolean(docItem && isGoogleDrivePath(docItem.storagePath));
  const driveFileId = isDriveDoc ? extractDriveFileId(docItem?.storagePath) : null;
  const needsAuthRead = docItem ? (isDriveDoc || requiresAuthenticatedStorageRead(docItem)) : false;
  const directUrl = docItem && !needsAuthRead ? safeUrl(docItem.fileUrl) : undefined;
  const effectiveUrl = needsAuthRead ? blobUrl : directUrl;
  const kind = docItem
    ? getDocumentPreviewKind(docItem.mimeType, docItem.fileName, docItem.fileUrl || docItem.storagePath)
    : 'external';

  useEffect(() => {
    if (!docItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [docItem, onClose]);

  // Authenticated Storage read for private/restricted or tokenless vault documents
  useEffect(() => {
    if (!docItem || !needsAuthRead || !docItem.storagePath) {
      setBlobUrl('');
      setBlobError(null);
      setLoadingBlob(false);
      return;
    }
    let active = true;
    let createdUrl = '';
    setLoadingBlob(true);
    setBlobError(null);
    setTextError('');
    setTextContent('');

    const loadBlob = async () => {
      if (isDriveDoc && driveFileId) {
        if (!driveCtx?.accessToken) {
          throw new Error('Connect Google Drive in Admin HQ to preview this Drive-hosted document.');
        }
        return await downloadDriveFileBlob(driveCtx.accessToken, driveFileId);
      }
      return await fetchStorageBlob(docItem.storagePath!);
    };

    loadBlob()
      .then(async (blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
        if (kind === 'text') {
          try {
            const txt = await blob.text();
            if (active) setTextContent(txt.slice(0, 120000));
          } catch {
            if (active) setTextError('Could not decode text content from file.');
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        if (isDriveDoc) {
          setBlobError({
            title: 'Google Drive Preview Unavailable',
            message: err instanceof Error ? err.message : 'Unable to stream document from Google Drive.',
            nextStep: 'Open the Drive Documents tab or reconnect Google Drive, or use the external Drive link.',
          });
          return;
        }
        const classified = classifyStorageError(err);
        setBlobError({
          title: classified.title,
          message: classified.message,
          nextStep: classified.nextStep,
        });
      })
      .finally(() => {
        if (active) setLoadingBlob(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [docItem, needsAuthRead, isDriveDoc, driveFileId, driveCtx?.accessToken, kind]);

  // Direct public text fetch (only when not loaded from authenticated blob)
  useEffect(() => {
    if (!docItem || needsAuthRead || !directUrl || kind !== 'text') {
      if (!needsAuthRead) {
        setTextContent('');
        setTextError('');
        setLoadingText(false);
      }
      return;
    }
    let active = true;
    setLoadingText(true);
    setTextError('');
    fetch(directUrl)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((txt) => {
        if (active) setTextContent(txt.slice(0, 120000));
      })
      .catch(() => {
        if (active) {
          setTextError('Inline text preview could not load from remote storage. Use Open Original to view or download.');
        }
      })
      .finally(() => {
        if (active) setLoadingText(false);
      });
    return () => {
      active = false;
    };
  }, [docItem, needsAuthRead, directUrl, kind]);

  if (!docItem) return null;

  const downloadName = docItem.fileName || `${docItem.title.replace(/[^a-z0-9._-]+/gi, '_')}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Document preview: ${docItem.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#252D3C] bg-[#0B0E14] shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-[#252D3C] bg-[#11151D] px-5 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <FileText className="h-5 w-5 text-[#52A0FF] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-semibold text-[#F1F5FA] truncate">
                  {docItem.title}
                </h2>
                {needsAuthRead && (
                  <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300 shrink-0">
                    {docItem.visibility === 'restricted' ? (
                      <Shield className="h-3 w-3" />
                    ) : (
                      <Lock className="h-3 w-3" />
                    )}
                    {docItem.visibility === 'restricted' ? 'Restricted Vault' : 'Private Vault'}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#93A0B4] truncate">
                {docItem.projectTitle || 'Innovation Hub'} · {docItem.docType}
                {docItem.fileName ? ` · ${docItem.fileName}` : ''}
                {docItem.sizeBytes ? ` · ${formatBytes(docItem.sizeBytes)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {effectiveUrl && (
              <a
                href={effectiveUrl}
                download={needsAuthRead ? downloadName : undefined}
                target={needsAuthRead ? undefined : '_blank'}
                rel={needsAuthRead ? undefined : 'noopener noreferrer'}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{needsAuthRead ? 'Download' : 'Download / Open'}</span>
                <ExternalLink className="h-3 w-3 sm:hidden" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#252D3C] bg-[#171C26] text-[#93A0B4] hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto bg-[#07090D] p-4 sm:p-6">
          {loadingBlob ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-[#93A0B4]">
              <Loader2 className="h-6 w-6 animate-spin text-[#52A0FF]" />
              <span>Decrypting authenticated stream from Firebase Storage…</span>
            </div>
          ) : blobError ? (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
              <AlertTriangle className="h-8 w-8 text-amber-400" />
              <h3 className="font-display text-base font-semibold text-[#F1F5FA]">{blobError.title}</h3>
              <p className="text-sm text-[#93A0B4]">{blobError.message}</p>
              <p className="text-xs text-[#6E7C91]">{blobError.nextStep}</p>
            </div>
          ) : !effectiveUrl ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-sm text-[#93A0B4]">
              This document entry has no attached file URL or vault storage path yet.
            </div>
          ) : kind === 'pdf' ? (
            <iframe
              src={effectiveUrl}
              title={docItem.title}
              className="h-full w-full rounded-lg border border-[#252D3C] bg-[#11151D]"
            />
          ) : kind === 'image' ? (
            <div className="flex min-h-full items-center justify-center">
              <img
                src={effectiveUrl}
                alt={docItem.title}
                className="max-h-[72vh] w-auto rounded-lg border border-[#252D3C] object-contain"
              />
            </div>
          ) : kind === 'text' ? (
            <div className="mx-auto max-w-4xl rounded-lg border border-[#252D3C] bg-[#11151D] p-5">
              {loadingText ? (
                <div className="py-12 text-center text-sm text-[#93A0B4]">Loading document text…</div>
              ) : textError ? (
                <div className="py-10 text-center space-y-4">
                  <p className="text-sm text-[#93A0B4]">{textError}</p>
                  <a
                    href={effectiveUrl}
                    download={needsAuthRead ? downloadName : undefined}
                    target={needsAuthRead ? undefined : '_blank'}
                    rel={needsAuthRead ? undefined : 'noopener noreferrer'}
                    className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {needsAuthRead ? 'Download File' : 'Open Original File'}
                  </a>
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-words font-mono-nums text-xs sm:text-sm leading-relaxed text-[#E8ECF2]">
                  {textContent || 'Document appears to be empty.'}
                </pre>
              )}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-md mx-auto space-y-4">
              <FileText className="h-10 w-10 text-[#52A0FF]" />
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F1F5FA]">{docItem.title}</h3>
                {docItem.description && (
                  <p className="mt-2 text-sm text-[#93A0B4]">{docItem.description}</p>
                )}
                <p className="mt-3 text-xs text-[#6E7C91]">
                  Inline browser preview is unavailable for this file format ({docItem.mimeType || 'document'}).
                </p>
              </div>
              <a
                href={effectiveUrl}
                download={needsAuthRead ? downloadName : undefined}
                target={needsAuthRead ? undefined : '_blank'}
                rel={needsAuthRead ? undefined : 'noopener noreferrer'}
                className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#52A0FF] transition-colors"
              >
                <Download className="h-4 w-4" />
                {needsAuthRead ? 'Download Document' : 'Open / Download Document'}
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
