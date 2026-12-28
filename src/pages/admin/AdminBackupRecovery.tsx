import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Upload,
  ShieldCheck,
  FolderSync,
  Loader2,
  RefreshCw,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, auth } from '../../lib/firebase';
import { adminExportBackupSnapshot, logActivity } from '../../lib/repository';
import { chunkArray } from '../../lib/hubUtils';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import {
  buildBackupFileName,
  downloadDriveFileBlob,
  downloadDriveFileText,
  formatDriveBytes,
  listDriveFiles,
  trashDriveFile,
  uploadDriveFile,
  type DriveFileItem,
} from '../../lib/googleDrive';
import { useGoogleDrive } from '../../contexts/GoogleDriveContext';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GoogleDriveConnectCard } from '../../components/GoogleDriveConnectCard';

export const AdminBackupRecovery: React.FC<{ onRefresh: () => Promise<void> }> = ({ onRefresh }) => {
  const toast = useToast();
  const { accessToken, connected, folders, initializingFolders, handleDriveError } = useGoogleDrive();
  const [exporting, setExporting] = useState(false);
  const [validating, setValidating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [savingToDrive, setSavingToDrive] = useState(false);
  const [loadingDriveBackups, setLoadingDriveBackups] = useState(false);
  const [driveBackups, setDriveBackups] = useState<DriveFileItem[]>([]);
  const [trashTarget, setTrashTarget] = useState<DriveFileItem | null>(null);
  const [trashBusy, setTrashBusy] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<{
    sourceLabel?: string;
    data: Record<string, unknown>;
    summary: Record<string, number>;
  } | null>(null);

  const loadDriveBackups = useCallback(async () => {
    if (!accessToken || !folders?.backupsId) return;
    setLoadingDriveBackups(true);
    try {
      const res = await listDriveFiles(accessToken, {
        parentId: folders.backupsId,
        kind: 'json',
        includeFoldersWhenFiltered: false,
        pageSize: 50,
      });
      setDriveBackups(res.files);
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setLoadingDriveBackups(false);
    }
  }, [accessToken, folders?.backupsId, handleDriveError, toast]);

  useEffect(() => {
    if (connected && folders?.backupsId) {
      void loadDriveBackups();
    } else {
      setDriveBackups([]);
    }
  }, [connected, folders?.backupsId, loadDriveBackups]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const snapshot = await adminExportBackupSnapshot();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `innovation-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Backup snapshot downloaded.');
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setExporting(false);
    }
  };

  const validateAndStageJson = async (text: string, sourceLabel: string) => {
    setValidating(true);
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const res = await fetch('/api/backup/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const result = (await res.json()) as { valid?: boolean; summary?: Record<string, number>; error?: string };
      if (!res.ok || !result.valid || !result.summary) {
        throw new Error(result.error || 'Backup file failed validation.');
      }
      setPendingBackup({ sourceLabel, data: parsed, summary: result.summary });
      toast.info('Backup file validated and ready to restore.');
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setValidating(false);
    }
  };

  const handleSelectFile = async (file: File) => {
    const text = await file.text();
    await validateAndStageJson(text, file.name);
  };

  const handleSaveBackupToDrive = async () => {
    if (!accessToken || !folders?.backupsId) return;
    setSavingToDrive(true);
    try {
      const snapshot = await adminExportBackupSnapshot();
      const fileName = buildBackupFileName();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      await uploadDriveFile(accessToken, blob, folders.backupsId, fileName, 'application/json');
      await logActivity('backup', 'google_drive', `Saved cloud backup snapshot "${fileName}" to Google Drive.`);
      toast.success(`Saved "${fileName}" to RAMTi Innovation Hub/Backups/.`);
      await loadDriveBackups();
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setSavingToDrive(false);
    }
  };

  const handleRestoreFromDrive = async (item: DriveFileItem) => {
    if (!accessToken) return;
    setValidating(true);
    try {
      const text = await downloadDriveFileText(accessToken, item.id);
      await validateAndStageJson(text, `Google Drive: ${item.name}`);
    } catch (err) {
      toast.error(handleDriveError(err));
      setValidating(false);
    }
  };

  const handleDownloadFromDrive = async (item: DriveFileItem) => {
    if (!accessToken) return;
    try {
      const blob = await downloadDriveFileBlob(accessToken, item.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.name;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded "${item.name}".`);
    } catch (err) {
      toast.error(handleDriveError(err));
    }
  };

  const handleConfirmTrashBackup = async () => {
    if (!trashTarget || !accessToken) return;
    setTrashBusy(true);
    try {
      await trashDriveFile(accessToken, trashTarget.id);
      toast.success(`Moved "${trashTarget.name}" to Google Drive Trash.`);
      setTrashTarget(null);
      await loadDriveBackups();
    } catch (err) {
      toast.error(handleDriveError(err));
    } finally {
      setTrashBusy(false);
    }
  };

  const confirmRestore = async () => {
    if (!pendingBackup || !auth.currentUser) return;
    setRestoring(true);
    try {
      const uid = auth.currentUser.uid;
      const cols = (pendingBackup.data.collections || {}) as Record<string, unknown>;
      const arrayCols = [
        'categories',
        'projects',
        'albums',
        'photos',
        'updates',
        'announcements',
        'documents',
        'media_assets',
      ];

      interface PendingWrite {
        colName: string;
        id: string;
        clean: Record<string, unknown>;
      }

      const writes: PendingWrite[] = [];
      for (const colName of arrayCols) {
        const items = Array.isArray(cols[colName]) ? (cols[colName] as Array<Record<string, unknown>>) : [];
        for (const item of items) {
          const id = typeof item.id === 'string' && /^[a-zA-Z0-9_\-]+$/.test(item.id) ? item.id : '';
          if (!id) continue;
          const clean: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(item)) {
            if (k !== 'id' && k !== 'createdAt' && k !== 'updatedAt' && k !== 'createdBy' && k !== 'updatedBy' && v !== undefined) {
              clean[k] = v;
            }
          }
          writes.push({ colName, id, clean });
        }
      }

      const siteSettingsObj = cols.site_settings as Record<string, unknown> | undefined;
      const publicSettings =
        siteSettingsObj && typeof siteSettingsObj.public === 'object' && siteSettingsObj.public !== null
          ? (siteSettingsObj.public as Record<string, unknown>)
          : null;
      if (publicSettings) {
        const cleanSettings: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(publicSettings)) {
          if (k !== 'id' && k !== 'updatedAt' && k !== 'updatedBy' && v !== undefined) {
            cleanSettings[k] = v;
          }
        }
        writes.push({ colName: 'site_settings', id: 'public', clean: cleanSettings });
      }

      let total = 0;
      const chunks = chunkArray(writes, 350);
      for (const chunk of chunks) {
        const batch = writeBatch(db);
        for (const entry of chunk) {
          const targetRef = doc(db, entry.colName, entry.id);
          if (entry.colName === 'site_settings') {
            batch.set(
              targetRef,
              {
                ...entry.clean,
                updatedBy: uid,
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
          } else {
            const existingSnap = await getDoc(targetRef);
            if (existingSnap.exists()) {
              const existingData = existingSnap.data();
              batch.set(
                targetRef,
                {
                  ...entry.clean,
                  createdBy: existingData.createdBy,
                  createdAt: existingData.createdAt,
                  updatedBy: uid,
                  updatedAt: serverTimestamp(),
                },
                { merge: false },
              );
            } else {
              batch.set(
                targetRef,
                {
                  ...entry.clean,
                  createdBy: uid,
                  updatedBy: uid,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                },
                { merge: false },
              );
            }
          }
          total += 1;
        }
        await batch.commit();
      }

      await logActivity('restore', 'backup', `Restored ${total} records across ${chunks.length} batch(es) from validated JSON backup snapshot.`);
      toast.success(`Restored ${total} records successfully.`);
      setPendingBackup(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
          Backup & Recovery
        </h1>
        <p className="mt-1 text-sm text-[#93A0B4]">
          Export complete JSON snapshots of your Innovation Hub data or restore from a validated backup file.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-6 space-y-4">
          <Download className="h-6 w-6 text-[#52A0FF]" />
          <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Export Snapshot</h2>
          <p className="text-sm text-[#93A0B4] leading-relaxed">
            Downloads categories, projects, albums, photos, updates, announcements, documents metadata, and public site settings as JSON.
          </p>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#52A0FF]"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'Preparing Snapshot…' : 'Download Backup JSON'}
          </button>
        </div>

        <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-6 space-y-4">
          <Upload className="h-6 w-6 text-[#52A0FF]" />
          <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Restore Snapshot</h2>
          <p className="text-sm text-[#93A0B4] leading-relaxed">
            Validates the uploaded JSON schema via the backend before applying a confirmed batch restore to Firestore.
          </p>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#252D3C] bg-[#171C26] px-5 py-2.5 text-xs font-semibold text-[#E8ECF2] hover:border-[#2E8BFF]/60">
            <Upload className="h-4 w-4" />
            {validating ? 'Validating…' : 'Select Backup JSON'}
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleSelectFile(file);
              }}
            />
          </label>
        </div>
      </div>

      {/* Google Drive Cloud Backups */}
      <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-6 space-y-5" data-testid="drive-cloud-backups-panel">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FolderSync className="h-5 w-5 text-[#52A0FF]" />
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
                Google Drive Cloud Backups
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#93A0B4]">
              Store and restore validated JSON snapshots directly inside <span className="text-[#E8ECF2] font-medium">RAMTi Innovation Hub/Backups/</span>.
            </p>
          </div>
          {connected && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={loadingDriveBackups || initializingFolders}
                onClick={() => void loadDriveBackups()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#171C26] px-3 py-2 text-xs text-[#E8ECF2] hover:border-[#2E8BFF]/60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingDriveBackups ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                disabled={savingToDrive || initializingFolders || !folders?.backupsId}
                onClick={() => void handleSaveBackupToDrive()}
                data-testid="save-backup-to-drive-btn"
                className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-50"
              >
                {savingToDrive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {savingToDrive ? 'Saving Snapshot…' : 'Save Backup to Drive'}
              </button>
            </div>
          )}
        </div>

        {!connected ? (
          <GoogleDriveConnectCard
            compact
            title="Connect Google Drive for Cloud Backups"
            description="Sign in with the authorized Super Admin Google account to archive and restore Innovation Hub snapshots inside RAMTi Innovation Hub/Backups/."
          />
        ) : initializingFolders || loadingDriveBackups ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#93A0B4]">
            <Loader2 className="h-4 w-4 animate-spin text-[#52A0FF]" />
            <span>Loading cloud backups from Google Drive…</span>
          </div>
        ) : driveBackups.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#252D3C] bg-[#0B0E14] p-8 text-center text-xs text-[#93A0B4]">
            No cloud backup snapshots found in <span className="text-[#E8ECF2]">Backups/</span> yet. Click <span className="text-[#7BC0FF]">Save Backup to Drive</span> to create your first snapshot.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#0B0E14]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#252D3C] bg-[#11151D] text-[#93A0B4]">
                <tr>
                  <th className="px-4 py-2.5">Snapshot</th>
                  <th className="px-3 py-2.5 hidden sm:table-cell">Size</th>
                  <th className="px-3 py-2.5 hidden md:table-cell">Saved</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2738]">
                {driveBackups.map((item) => (
                  <tr key={item.id} className="hover:bg-[#171C26]/70">
                    <td className="px-4 py-2.5 font-medium text-[#F1F5FA] truncate max-w-xs">
                      {item.name}
                    </td>
                    <td className="px-3 py-2.5 font-mono-nums text-[#93A0B4] hidden sm:table-cell">
                      {formatDriveBytes(item.size)}
                    </td>
                    <td className="px-3 py-2.5 font-mono-nums text-[#93A0B4] hidden md:table-cell">
                      {item.modifiedTime
                        ? new Date(item.modifiedTime).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDownloadFromDrive(item)}
                          className="p-1.5 text-[#93A0B4] hover:text-white"
                          title="Download JSON"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={validating}
                          onClick={() => void handleRestoreFromDrive(item)}
                          className="inline-flex items-center gap-1 rounded border border-[#2E8BFF]/40 bg-[#2E8BFF]/12 px-2.5 py-1 text-[11px] font-medium text-[#7BC0FF] hover:bg-[#2E8BFF]/20 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => setTrashTarget(item)}
                          className="p-1.5 text-[#93A0B4] hover:text-red-400"
                          title="Move backup to Trash"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-[#252D3C] bg-[#0B0E14] p-4 flex items-start gap-3 text-xs text-[#93A0B4]">
        <ShieldCheck className="h-4 w-4 text-[#52A0FF] shrink-0 mt-0.5" />
        <span>
          Uploaded and Google Drive backup files are validated structurally before writing, and restore actions are permanently logged inside Activity Logs.
        </span>
      </div>

      <ConfirmDialog
        open={Boolean(pendingBackup)}
        title="Confirm Snapshot Restore"
        description={
          pendingBackup
            ? `Source: ${pendingBackup.sourceLabel || 'Uploaded JSON'}. Validated snapshot contains ${pendingBackup.summary.projects || 0} projects, ${pendingBackup.summary.categories || 0} categories, ${pendingBackup.summary.albums || 0} albums, and ${pendingBackup.summary.photos || 0} photos. Restore matching records now?`
            : ''
        }
        confirmLabel="Restore Snapshot"
        busy={restoring}
        onConfirm={() => void confirmRestore()}
        onCancel={() => setPendingBackup(null)}
      />

      <ConfirmDialog
        open={Boolean(trashTarget)}
        title="Move Backup to Google Drive Trash"
        description={`Move backup snapshot "${trashTarget?.name || ''}" to Google Drive Trash?`}
        confirmLabel="Move to Trash"
        destructive
        busy={trashBusy}
        onConfirm={() => void handleConfirmTrashBackup()}
        onCancel={() => setTrashTarget(null)}
      />
    </div>
  );
};
