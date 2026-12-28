import React, { useState } from 'react';
import { FolderSync, Loader2, X } from 'lucide-react';
import { useGoogleDrive } from '../contexts/GoogleDriveContext';
import { useToast } from '../contexts/ToastContext';
import {
  driveFileToFileObject,
  type DriveFileItem,
  type DriveFilterKind,
} from '../lib/googleDrive';
import { GoogleDriveBrowser, type DriveHubFolderKey } from './GoogleDriveBrowser';

interface GoogleDrivePickerModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  defaultFolder?: DriveHubFolderKey;
  kindFilter?: DriveFilterKind;
  lockFilter?: boolean;
  selectionMode?: 'single' | 'multiple';
  confirmLabel?: string;
  onImportFiles?: (files: File[], items: DriveFileItem[]) => Promise<void> | void;
  onSelectDriveItems?: (items: DriveFileItem[]) => void;
}

export const GoogleDrivePickerModal: React.FC<GoogleDrivePickerModalProps> = ({
  open,
  onClose,
  title,
  description,
  defaultFolder = 'photoImports',
  kindFilter = 'images',
  lockFilter = false,
  selectionMode = 'multiple',
  confirmLabel,
  onImportFiles,
  onSelectDriveItems,
}) => {
  const toast = useToast();
  const { accessToken, connected, handleDriveError } = useGoogleDrive();
  const [selected, setSelected] = useState<DriveFileItem[]>([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState('');

  if (!open) return null;

  const handleConfirm = async () => {
    if (selected.length === 0) return;

    if (onSelectDriveItems && !onImportFiles) {
      onSelectDriveItems(selected);
      setSelected([]);
      onClose();
      return;
    }

    if (!accessToken || !onImportFiles) return;
    setImporting(true);
    try {
      const downloaded: File[] = [];
      for (let i = 0; i < selected.length; i += 1) {
        const item = selected[i];
        setProgress(`Downloading ${i + 1} of ${selected.length}: ${item.name}…`);
        const fileObj = await driveFileToFileObject(accessToken, item);
        downloaded.push(fileObj);
      }
      await onImportFiles(downloaded, selected);
      setSelected([]);
      onClose();
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setImporting(false);
      setProgress('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/82 p-3 sm:p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="google-drive-picker-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#252D3C] bg-[#0F141D] text-[#E8ECF2] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#252D3C] bg-[#0B0F17] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FolderSync className="h-4 w-4 text-[#52A0FF] shrink-0" />
              <h2 className="font-display text-lg font-bold text-[#F1F5FA] truncate">
                {title}
              </h2>
            </div>
            {description && (
              <p className="mt-0.5 text-xs text-[#93A0B4]">{description}</p>
            )}
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="Close Google Drive picker"
            className="rounded-md p-1.5 text-[#93A0B4] hover:bg-[#1E2532] hover:text-white disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <GoogleDriveBrowser
            defaultFolder={defaultFolder}
            defaultFilter={kindFilter}
            lockFilter={lockFilter}
            selectionMode={selectionMode}
            onSelectionChange={setSelected}
            showDisconnect={false}
            compact
            onAttachFile={
              selectionMode === 'single' && onSelectDriveItems
                ? (item) => {
                    onSelectDriveItems([item]);
                    onClose();
                  }
                : undefined
            }
            attachLabel="Select"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#252D3C] bg-[#0B0F17] px-5 py-3.5">
          <div className="text-xs text-[#93A0B4]">
            {importing
              ? progress || 'Importing selected files…'
              : connected
                ? `${selected.length} file${selected.length === 1 ? '' : 's'} selected`
                : 'Connect Google Drive to select files.'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#3E4C63] disabled:opacity-40"
            >
              Cancel
            </button>
            {connected && (
              <button
                type="button"
                disabled={importing || selected.length === 0}
                onClick={() => void handleConfirm()}
                className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-50"
              >
                {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {importing
                  ? 'Importing…'
                  : confirmLabel || `Import Selected (${selected.length})`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
