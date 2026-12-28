import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronRight,
  Download,
  Edit3,
  ExternalLink,
  FileJson,
  FileText,
  Folder,
  FolderPlus,
  Grid,
  Image as ImageIcon,
  List,
  Loader2,
  RefreshCw,
  Search,
  Square,
  Trash2,
  UploadCloud,
  X,
  File as FileIcon,
  Eye,
  LogOut,
} from 'lucide-react';
import { useGoogleDrive } from '../contexts/GoogleDriveContext';
import { useToast } from '../contexts/ToastContext';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleDriveConnectCard } from './GoogleDriveConnectCard';
import {
  classifyDriveFileKind,
  createDriveFolder,
  downloadDriveFileBlob,
  DRIVE_FOLDER_MIME,
  DRIVE_HUB_ROOT_NAME,
  DRIVE_SUBFOLDER_NAMES,
  formatDriveBytes,
  listDriveFiles,
  renameDriveFile,
  trashDriveFile,
  uploadDriveFile,
  type DriveFileItem,
  type DriveFilterKind,
} from '../lib/googleDrive';

export type DriveHubFolderKey = 'root' | 'mediaLibrary' | 'photoImports' | 'documents' | 'backups';

interface BreadcrumbEntry {
  id: string;
  name: string;
}

interface GoogleDriveBrowserProps {
  defaultFolder?: DriveHubFolderKey;
  defaultFilter?: DriveFilterKind;
  lockFilter?: boolean;
  selectionMode?: 'none' | 'single' | 'multiple';
  onSelectionChange?: (files: DriveFileItem[]) => void;
  onAttachFile?: (file: DriveFileItem) => void;
  attachLabel?: string;
  showDisconnect?: boolean;
  compact?: boolean;
}

function formatModifiedDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const GoogleDriveBrowser: React.FC<GoogleDriveBrowserProps> = ({
  defaultFolder = 'root',
  defaultFilter = 'all',
  lockFilter = false,
  selectionMode = 'none',
  onSelectionChange,
  onAttachFile,
  attachLabel = 'Use File',
  showDisconnect = true,
  compact = false,
}) => {
  const toast = useToast();
  const {
    accessToken,
    connected,
    initializingFolders,
    folders,
    handleDriveError,
    disconnectDrive,
  } = useGoogleDrive();

  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbEntry[]>([]);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<DriveFilterKind>(defaultFilter);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(compact ? 'list' : 'grid');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Action modals
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState<DriveFileItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameConfirmOpen, setRenameConfirmOpen] = useState(false);
  const [trashTarget, setTrashTarget] = useState<DriveFileItem | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Authenticated file preview modal
  const [previewItem, setPreviewItem] = useState<DriveFileItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewText, setPreviewText] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const previewUrlRef = useRef('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Resolve initial breadcrumb once folder tree is ready
  const resolveFolderId = useCallback(
    (key: DriveHubFolderKey): { id: string; name: string } | null => {
      if (!folders) return null;
      switch (key) {
        case 'mediaLibrary':
          return { id: folders.mediaLibraryId, name: DRIVE_SUBFOLDER_NAMES.mediaLibrary };
        case 'photoImports':
          return { id: folders.photoImportsId, name: DRIVE_SUBFOLDER_NAMES.photoImports };
        case 'documents':
          return { id: folders.documentsId, name: DRIVE_SUBFOLDER_NAMES.documents };
        case 'backups':
          return { id: folders.backupsId, name: DRIVE_SUBFOLDER_NAMES.backups };
        default:
          return { id: folders.rootId, name: DRIVE_HUB_ROOT_NAME };
      }
    },
    [folders],
  );

  useEffect(() => {
    if (!folders) return;
    if (breadcrumbs.length > 0) return;
    const rootEntry = { id: folders.rootId, name: DRIVE_HUB_ROOT_NAME };
    if (defaultFolder === 'root') {
      setBreadcrumbs([rootEntry]);
    } else {
      const target = resolveFolderId(defaultFolder);
      setBreadcrumbs(target ? [rootEntry, target] : [rootEntry]);
    }
  }, [folders, breadcrumbs.length, defaultFolder, resolveFolderId]);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1] || null;

  const fetchFiles = useCallback(
    async (pageToken?: string) => {
      if (!accessToken || !currentFolder) return;
      if (pageToken) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await listDriveFiles(accessToken, {
          parentId: currentFolder.id,
          query: debouncedSearch || undefined,
          kind: kindFilter,
          includeFoldersWhenFiltered: true,
          pageToken,
          pageSize: 50,
        });
        setFiles((prev) => (pageToken ? [...prev, ...res.files] : res.files));
        setNextPageToken(res.nextPageToken);
      } catch (err) {
        toast.error(handleDriveError(err));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [accessToken, currentFolder, debouncedSearch, kindFilter, handleDriveError, toast],
  );

  useEffect(() => {
    if (!accessToken || !currentFolder) return;
    setSelectedIds([]);
    void fetchFiles();
  }, [accessToken, currentFolder, debouncedSearch, kindFilter, fetchFiles]);

  const selectedFiles = useMemo(
    () => files.filter((f) => selectedIds.includes(f.id)),
    [files, selectedIds],
  );

  useEffect(() => {
    onSelectionChange?.(selectedFiles);
  }, [selectedFiles, onSelectionChange]);

  // Revoke any object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const closePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
    setPreviewItem(null);
    setPreviewUrl('');
    setPreviewText('');
    setPreviewLoading(false);
  };

  const openPreview = async (item: DriveFileItem) => {
    if (!accessToken) return;
    const kind = classifyDriveFileKind(item.mimeType, item.name);
    if (kind === 'folder') {
      setBreadcrumbs((prev) => [...prev, { id: item.id, name: item.name }]);
      return;
    }

    setPreviewItem(item);
    setPreviewUrl('');
    setPreviewText('');

    const isGoogleWorkspaceDoc = item.mimeType.startsWith('application/vnd.google-apps.');
    if (isGoogleWorkspaceDoc) {
      return;
    }

    setPreviewLoading(true);
    try {
      const blob = await downloadDriveFileBlob(accessToken, item.id);
      if (kind === 'json' || item.mimeType.startsWith('text/')) {
        const txt = await blob.text();
        setPreviewText(txt.slice(0, 120000));
      } else {
        const objUrl = URL.createObjectURL(blob);
        previewUrlRef.current = objUrl;
        setPreviewUrl(objUrl);
      }
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownload = async (item: DriveFileItem) => {
    if (!accessToken) return;
    try {
      const isGoogleDoc = item.mimeType === 'application/vnd.google-apps.document';
      const isGoogleSheet = item.mimeType === 'application/vnd.google-apps.spreadsheet';
      const exportMime = isGoogleDoc
        ? 'application/pdf'
        : isGoogleSheet
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : undefined;
      const blob = await downloadDriveFileBlob(accessToken, item.id, exportMime);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = isGoogleDoc ? `${item.name}.pdf` : isGoogleSheet ? `${item.name}.xlsx` : item.name;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded "${item.name}".`);
    } catch (err) {
      toast.error(handleDriveError(err));
    }
  };

  const handleJumpFolder = (key: DriveHubFolderKey) => {
    if (!folders) return;
    const rootEntry = { id: folders.rootId, name: DRIVE_HUB_ROOT_NAME };
    if (key === 'root') {
      setBreadcrumbs([rootEntry]);
    } else {
      const target = resolveFolderId(key);
      if (target) setBreadcrumbs([rootEntry, target]);
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !accessToken || !currentFolder) return;
    setUploading(true);
    let uploaded = 0;
    try {
      for (const file of Array.from(fileList)) {
        await uploadDriveFile(accessToken, file, currentFolder.id, file.name, file.type);
        uploaded += 1;
      }
      toast.success(`Uploaded ${uploaded} file${uploaded === 1 ? '' : 's'} to "${currentFolder.name}".`);
      await fetchFiles();
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setUploading(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim() || !accessToken || !currentFolder) return;
    setActionBusy(true);
    try {
      await createDriveFolder(accessToken, newFolderName.trim(), currentFolder.id);
      toast.success(`Created folder "${newFolderName.trim()}".`);
      setNewFolderName('');
      setNewFolderOpen(false);
      await fetchFiles();
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmRename = async () => {
    if (!renameTarget || !renameValue.trim() || !accessToken) return;
    setActionBusy(true);
    try {
      await renameDriveFile(accessToken, renameTarget.id, renameValue.trim());
      toast.success(`Renamed to "${renameValue.trim()}".`);
      setRenameConfirmOpen(false);
      setRenameTarget(null);
      setRenameValue('');
      await fetchFiles();
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmTrash = async () => {
    if (!trashTarget || !accessToken) return;
    setActionBusy(true);
    try {
      await trashDriveFile(accessToken, trashTarget.id);
      toast.success(`Moved "${trashTarget.name}" to Google Drive Trash.`);
      setSelectedIds((prev) => prev.filter((id) => id !== trashTarget.id));
      setTrashTarget(null);
      await fetchFiles();
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const toggleSelect = (item: DriveFileItem) => {
    if (item.mimeType === DRIVE_FOLDER_MIME) {
      setBreadcrumbs((prev) => [...prev, { id: item.id, name: item.name }]);
      return;
    }
    if (selectionMode === 'single') {
      setSelectedIds((prev) => (prev[0] === item.id ? [] : [item.id]));
    } else if (selectionMode === 'multiple') {
      setSelectedIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id],
      );
    }
  };

  const renderIcon = (item: DriveFileItem) => {
    const kind = classifyDriveFileKind(item.mimeType, item.name);
    if (kind === 'folder') return <Folder className="h-5 w-5 text-[#52A0FF] shrink-0" />;
    if (kind === 'image') return <ImageIcon className="h-5 w-5 text-emerald-400 shrink-0" />;
    if (kind === 'json') return <FileJson className="h-5 w-5 text-amber-400 shrink-0" />;
    if (kind === 'document') return <FileText className="h-5 w-5 text-[#22D3EE] shrink-0" />;
    return <FileIcon className="h-5 w-5 text-[#93A0B4] shrink-0" />;
  };

  if (!connected) {
    return <GoogleDriveConnectCard compact={compact} />;
  }

  return (
    <div className="space-y-4" data-testid="google-drive-browser">
      {/* Quick-jump Hub Subfolders */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'root', label: DRIVE_HUB_ROOT_NAME },
              { key: 'mediaLibrary', label: DRIVE_SUBFOLDER_NAMES.mediaLibrary },
              { key: 'photoImports', label: DRIVE_SUBFOLDER_NAMES.photoImports },
              { key: 'documents', label: DRIVE_SUBFOLDER_NAMES.documents },
              { key: 'backups', label: DRIVE_SUBFOLDER_NAMES.backups },
            ] as const
          ).map((entry) => {
            const target = resolveFolderId(entry.key);
            const active = target && currentFolder?.id === target.id;
            return (
              <button
                key={entry.key}
                type="button"
                disabled={!folders || initializingFolders}
                onClick={() => handleJumpFolder(entry.key)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2E8BFF] text-white'
                    : 'border border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-white'
                }`}
              >
                {entry.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || initializingFolders}
            onClick={() => void fetchFiles()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-2.5 py-1.5 text-xs text-[#E8ECF2] hover:border-[#2E8BFF]/60"
            title="Refresh folder"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {showDisconnect && (
            <button
              type="button"
              onClick={disconnectDrive}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-2.5 py-1.5 text-xs text-[#93A0B4] hover:text-amber-300"
              title="Disconnect Drive token from memory"
            >
              <LogOut className="h-3.5 w-3.5" />
              Disconnect
            </button>
          )}
        </div>
      </div>

      {/* Breadcrumbs & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#252D3C] bg-[#11151D] px-4 py-3">
        <nav aria-label="Google Drive breadcrumb" className="flex flex-wrap items-center gap-1 text-xs min-w-0">
          {initializingFolders ? (
            <span className="inline-flex items-center gap-2 text-[#93A0B4]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#52A0FF]" />
              Initializing {DRIVE_HUB_ROOT_NAME} folders…
            </span>
          ) : (
            breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb.id}>
                {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#5E6D82] shrink-0" />}
                <button
                  type="button"
                  onClick={() => setBreadcrumbs((prev) => prev.slice(0, idx + 1))}
                  className={`truncate max-w-[180px] hover:underline ${
                    idx === breadcrumbs.length - 1
                      ? 'font-semibold text-[#F1F5FA]'
                      : 'text-[#93A0B4] hover:text-white'
                  }`}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))
          )}
        </nav>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!currentFolder || initializingFolders}
            onClick={() => setNewFolderOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 disabled:opacity-50"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[#52A0FF]" />
            New Folder
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#2E8BFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap">
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UploadCloud className="h-3.5 w-3.5" />
            )}
            {uploading ? 'Uploading…' : 'Upload to Drive'}
            <input
              type="file"
              multiple
              className="hidden"
              disabled={uploading || !currentFolder}
              onChange={(e) => {
                void handleUploadFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {/* Search, Filter & View Toggle */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E7C91]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files in this folder…"
            className="w-full rounded-md border border-[#252D3C] bg-[#11151D] pl-9 pr-3 py-2 text-xs text-[#E8ECF2] placeholder:text-[#6E7C91] focus:border-[#2E8BFF] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {!lockFilter && (
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'images', label: 'Images' },
                  { id: 'documents', label: 'Documents' },
                  { id: 'json', label: 'JSON' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setKindFilter(f.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                    kindFilter === f.id
                      ? 'bg-[#2E8BFF] text-white'
                      : 'border border-[#252D3C] bg-[#11151D] text-[#93A0B4] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
          <div className="inline-flex rounded-md border border-[#252D3C] bg-[#11151D] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'}`}
            >
              <Grid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-[#2E8BFF] text-white' : 'text-[#93A0B4] hover:text-white'}`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* File List / Grid */}
      {loading || initializingFolders ? (
        <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-12 flex flex-col items-center justify-center gap-2 text-sm text-[#93A0B4]">
          <Loader2 className="h-6 w-6 animate-spin text-[#52A0FF]" />
          <span>Loading Google Drive folder…</span>
        </div>
      ) : files.length === 0 ? (
        <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-10 text-center text-sm text-[#93A0B4]">
          No files found in <span className="font-semibold text-[#F1F5FA]">{currentFolder?.name || 'this folder'}</span>. Upload files or create a subfolder above.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {files.map((item) => {
            const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
            const isSelected = selectedIds.includes(item.id);
            const selectable = selectionMode !== 'none' && !isFolder;
            return (
              <div
                key={item.id}
                className={`rounded-lg border overflow-hidden bg-[#11151D] flex flex-col transition-colors ${
                  isSelected ? 'border-[#2E8BFF] ring-1 ring-[#2E8BFF]/40' : 'border-[#252D3C] hover:border-[#3E4C63]'
                }`}
              >
                <div
                  onClick={() => (selectable ? toggleSelect(item) : void openPreview(item))}
                  className="h-28 bg-[#0B0E14] border-b border-[#252D3C] flex items-center justify-center cursor-pointer relative overflow-hidden"
                >
                  {selectable && (
                    <span className="absolute top-2 left-2 rounded bg-[#07090D]/80 p-1 border border-[#252D3C]">
                      {isSelected ? (
                        <CheckSquare className="h-3.5 w-3.5 text-[#52A0FF]" />
                      ) : (
                        <Square className="h-3.5 w-3.5 text-[#93A0B4]" />
                      )}
                    </span>
                  )}
                  {item.thumbnailLink && !isFolder ? (
                    <img
                      src={item.thumbnailLink}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    renderIcon(item)
                  )}
                </div>
                <div className="p-3 space-y-2 flex-1 flex flex-col">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => (isFolder ? setBreadcrumbs((p) => [...p, { id: item.id, name: item.name }]) : void openPreview(item))}
                      className="text-left text-xs font-medium text-[#F1F5FA] hover:text-[#52A0FF] truncate block w-full"
                      title={item.name}
                    >
                      {item.name}
                    </button>
                    <div className="mt-0.5 text-[11px] text-[#7F90A8] font-mono-nums">
                      {isFolder ? 'Folder' : formatDriveBytes(item.size)} · {formatModifiedDate(item.modifiedTime)}
                    </div>
                  </div>
                  <div className="mt-auto pt-1 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1">
                      {!isFolder && onAttachFile && (
                        <button
                          type="button"
                          onClick={() => onAttachFile(item)}
                          className="rounded bg-[#2E8BFF]/15 border border-[#2E8BFF]/40 px-2 py-1 text-[11px] font-medium text-[#7BC0FF] hover:bg-[#2E8BFF]/25"
                        >
                          {attachLabel}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5">
                      {!isFolder && (
                        <>
                          <button
                            type="button"
                            onClick={() => void openPreview(item)}
                            className="p-1 text-[#93A0B4] hover:text-white"
                            title="Preview"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownload(item)}
                            className="p-1 text-[#93A0B4] hover:text-white"
                            title="Download"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRenameTarget(item);
                          setRenameValue(item.name);
                        }}
                        className="p-1 text-[#93A0B4] hover:text-white"
                        title="Rename"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setTrashTarget(item)}
                        className="p-1 text-[#93A0B4] hover:text-red-400"
                        title="Move to Trash"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#11151D]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#252D3C] bg-[#0B0E14] text-[#93A0B4]">
              <tr>
                {selectionMode !== 'none' && <th className="w-10 px-3 py-2.5" />}
                <th className="px-4 py-2.5">Name</th>
                <th className="px-3 py-2.5 hidden sm:table-cell">Size</th>
                <th className="px-3 py-2.5 hidden md:table-cell">Modified</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2738]">
              {files.map((item) => {
                const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
                const isSelected = selectedIds.includes(item.id);
                const selectable = selectionMode !== 'none' && !isFolder;
                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-[#171C26]/70 ${isSelected ? 'bg-[#2E8BFF]/10' : ''}`}
                  >
                    {selectionMode !== 'none' && (
                      <td className="px-3 py-2.5">
                        {selectable && (
                          <button
                            type="button"
                            onClick={() => toggleSelect(item)}
                            aria-label={`Select ${item.name}`}
                            className="p-0.5"
                          >
                            {isSelected ? (
                              <CheckSquare className="h-4 w-4 text-[#52A0FF]" />
                            ) : (
                              <Square className="h-4 w-4 text-[#7F90A8]" />
                            )}
                          </button>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => (selectable ? toggleSelect(item) : void openPreview(item))}
                        className="flex items-center gap-2.5 min-w-0 text-left hover:text-[#52A0FF]"
                      >
                        {renderIcon(item)}
                        <span className="truncate font-medium text-[#F1F5FA] max-w-[280px]">
                          {item.name}
                        </span>
                      </button>
                    </td>
                    <td className="px-3 py-2.5 font-mono-nums text-[#93A0B4] hidden sm:table-cell">
                      {isFolder ? '—' : formatDriveBytes(item.size)}
                    </td>
                    <td className="px-3 py-2.5 font-mono-nums text-[#93A0B4] hidden md:table-cell">
                      {formatModifiedDate(item.modifiedTime)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {!isFolder && onAttachFile && (
                          <button
                            type="button"
                            onClick={() => onAttachFile(item)}
                            className="rounded bg-[#2E8BFF]/15 border border-[#2E8BFF]/40 px-2 py-1 text-[11px] font-medium text-[#7BC0FF] hover:bg-[#2E8BFF]/25 mr-1"
                          >
                            {attachLabel}
                          </button>
                        )}
                        {!isFolder && (
                          <>
                            <button
                              type="button"
                              onClick={() => void openPreview(item)}
                              className="p-1 text-[#93A0B4] hover:text-white"
                              title="Preview"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownload(item)}
                              className="p-1 text-[#93A0B4] hover:text-white"
                              title="Download"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {item.webViewLink && (
                          <a
                            href={item.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 text-[#93A0B4] hover:text-white"
                            title="Open in Google Drive"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(item);
                            setRenameValue(item.name);
                          }}
                          className="p-1 text-[#93A0B4] hover:text-white"
                          title="Rename"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTrashTarget(item)}
                          className="p-1 text-[#93A0B4] hover:text-red-400"
                          title="Move to Trash"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {nextPageToken && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void fetchFiles(nextPageToken)}
            className="inline-flex items-center gap-2 rounded-md border border-[#252D3C] bg-[#11151D] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60"
          >
            {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Load More Files
          </button>
        </div>
      )}

      {/* New Folder Modal */}
      {newFolderOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleCreateFolder(e)}
            className="w-full max-w-md rounded-xl border border-[#252D3C] bg-[#11151D] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#F1F5FA]">New Drive Folder</h3>
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="text-[#93A0B4] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#93A0B4]">
              Create a subfolder inside <span className="text-[#F1F5FA] font-medium">{currentFolder?.name}</span>.
            </p>
            <input
              required
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name…"
              className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs text-[#E8ECF2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy || !newFolderName.trim()}
                className="rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {actionBusy ? 'Creating…' : 'Create Folder'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Modal (hands off to ConfirmDialog before PATCH mutation) */}
      {renameTarget && !renameConfirmOpen && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!renameValue.trim() || renameValue.trim() === renameTarget.name) return;
              setRenameConfirmOpen(true);
            }}
            className="w-full max-w-md rounded-xl border border-[#252D3C] bg-[#11151D] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#F1F5FA]">Rename Item</h3>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="text-[#93A0B4] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs text-[#E8ECF2]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!renameValue.trim() || renameValue.trim() === renameTarget.name}
                className="rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Continue
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Authenticated Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewItem.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closePreview();
          }}
        >
          <div className="flex h-[84vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#252D3C] bg-[#0B0E14]">
            <div className="flex items-center justify-between gap-3 border-b border-[#252D3C] bg-[#11151D] px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold text-[#F1F5FA] truncate">
                  {previewItem.name}
                </h3>
                <p className="text-[11px] text-[#93A0B4] font-mono-nums">
                  {formatDriveBytes(previewItem.size)} · {previewItem.mimeType}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownload(previewItem)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-xs text-[#E8ECF2] hover:border-[#2E8BFF]/60"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
                {previewItem.webViewLink && (
                  <a
                    href={previewItem.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-1.5 text-xs text-[#E8ECF2] hover:border-[#2E8BFF]/60"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open in Drive
                  </a>
                )}
                <button
                  type="button"
                  onClick={closePreview}
                  aria-label="Close preview"
                  className="rounded-md border border-[#252D3C] bg-[#171C26] p-1.5 text-[#93A0B4] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center">
              {previewLoading ? (
                <div className="flex flex-col items-center gap-2 text-sm text-[#93A0B4]">
                  <Loader2 className="h-6 w-6 animate-spin text-[#52A0FF]" />
                  <span>Streaming file from Google Drive…</span>
                </div>
              ) : previewText ? (
                <pre className="w-full h-full overflow-auto rounded-lg border border-[#252D3C] bg-[#11151D] p-4 text-xs text-[#E8ECF2] font-mono-nums whitespace-pre-wrap break-words">
                  {previewText}
                </pre>
              ) : previewUrl && classifyDriveFileKind(previewItem.mimeType, previewItem.name) === 'image' ? (
                <img
                  src={previewUrl}
                  alt={previewItem.name}
                  className="max-h-[70vh] w-auto rounded-lg border border-[#252D3C] object-contain"
                />
              ) : previewUrl && previewItem.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewUrl}
                  title={previewItem.name}
                  className="w-full h-full rounded-lg border border-[#252D3C] bg-white"
                />
              ) : (
                <div className="text-center space-y-3 text-sm text-[#93A0B4]">
                  <p>Inline preview isn&apos;t available for this Drive file format.</p>
                  {previewItem.webViewLink && (
                    <a
                      href={previewItem.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open in Google Drive
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={renameConfirmOpen}
        title="Confirm Rename"
        description={`Rename "${renameTarget?.name || ''}" to "${renameValue.trim()}" inside Google Drive?`}
        confirmLabel="Rename"
        busy={actionBusy}
        onConfirm={() => void handleConfirmRename()}
        onCancel={() => {
          setRenameConfirmOpen(false);
          setRenameTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(trashTarget)}
        title="Move to Google Drive Trash"
        description={`Move "${trashTarget?.name || ''}" to Google Drive Trash? You can restore it later from Drive Trash if needed.`}
        confirmLabel="Move to Trash"
        destructive
        busy={actionBusy}
        onConfirm={() => void handleConfirmTrash()}
        onCancel={() => setTrashTarget(null)}
      />
    </div>
  );
};
