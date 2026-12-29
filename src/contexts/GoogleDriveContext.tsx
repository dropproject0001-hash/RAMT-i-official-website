import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import {
  buildSyncFileName,
  clearInMemoryDriveToken,
  DriveApiError,
  ensureHubFolderTree,
  getInMemoryDriveToken,
  listDriveFiles,
  setInMemoryDriveToken,
  subscribeDriveToken,
  uploadDriveFile,
  type DriveHubFolderTree,
} from '../lib/googleDrive';
import {
  buildDraftsAndUpdatesPayload,
  buildPdfManualIndexPayload,
  buildTelemetryBackupPayload,
  type FullDriveSyncReport,
  type SyncBundleResult,
} from '../lib/driveSync';
import { adminExportBackupSnapshot, adminListDocuments, logActivity } from '../lib/repository';
import { formatBytes, SUPER_ADMIN_EMAIL } from '../lib/types';

export interface GoogleDriveContextValue {
  accessToken: string | null;
  connected: boolean;
  connecting: boolean;
  initializingFolders: boolean;
  needsReconnect: boolean;
  error: string | null;
  folders: DriveHubFolderTree | null;
  syncing: boolean;
  syncStep: string;
  lastSyncReport: FullDriveSyncReport | null;
  connectDrive: () => Promise<string | null>;
  connectWorkspaceDrive: () => Promise<string | null>;
  disconnectDrive: () => void;
  ensureFolders: (tokenOverride?: string) => Promise<DriveHubFolderTree | null>;
  syncAllToDrive: () => Promise<FullDriveSyncReport | null>;
  handleDriveError: (err: unknown) => string;
  clearError: () => void;
}

const GoogleDriveContext = createContext<GoogleDriveContextValue | null>(null);

export const GoogleDriveProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [accessToken, setAccessToken] = useState<string | null>(() => getInMemoryDriveToken());
  const [connecting, setConnecting] = useState(false);
  const [initializingFolders, setInitializingFolders] = useState(false);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [folders, setFolders] = useState<DriveHubFolderTree | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncStep, setSyncStep] = useState('');
  const [lastSyncReport, setLastSyncReport] = useState<FullDriveSyncReport | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeDriveToken((nextToken) => {
      setAccessToken(nextToken);
      if (!nextToken) {
        setFolders(null);
      }
    });
    return unsubscribe;
  }, []);

  const handleDriveError = useCallback((err: unknown): string => {
    if (err instanceof DriveApiError) {
      if (err.requiresReconnect) {
        setNeedsReconnect(true);
        setFolders(null);
        clearInMemoryDriveToken();
      }
      setError(err.message);
      return err.message;
    }
    const msg = err instanceof Error ? err.message : 'Google Drive request failed.';
    setError(msg);
    return msg;
  }, []);

  const ensureFolders = useCallback(
    async (tokenOverride?: string): Promise<DriveHubFolderTree | null> => {
      const token = tokenOverride || getInMemoryDriveToken();
      if (!token) return null;
      if (folders && !tokenOverride) return folders;
      setInitializingFolders(true);
      setError(null);
      try {
        const tree = await ensureHubFolderTree(token);
        setFolders(tree);
        setNeedsReconnect(false);
        return tree;
      } catch (err) {
        handleDriveError(err);
        return null;
      } finally {
        setInitializingFolders(false);
      }
    },
    [folders, handleDriveError],
  );

  // Auto-initialize RAMTi Innovation Hub folder tree whenever a token becomes available
  useEffect(() => {
    if (!accessToken || folders || initializingFolders) return;
    let active = true;
    setInitializingFolders(true);
    ensureHubFolderTree(accessToken)
      .then((tree) => {
        if (!active) return;
        setFolders(tree);
        setNeedsReconnect(false);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        handleDriveError(err);
      })
      .finally(() => {
        if (active) setInitializingFolders(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, folders, initializingFolders, handleDriveError]);

  const connectDrive = useCallback(async (): Promise<string | null> => {
    if (connecting) return null;
    setConnecting(true);
    setError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = cred.user.email?.toLowerCase() || '';
      let isAllowed = cred.user.emailVerified && email === SUPER_ADMIN_EMAIL.toLowerCase();
      if (!isAllowed && cred.user.emailVerified) {
        try {
          const snap = await getDoc(doc(db, 'admins', cred.user.uid));
          isAllowed = snap.exists();
        } catch {
          isAllowed = false;
        }
      }
      if (!isAllowed) {
        clearInMemoryDriveToken();
        setFolders(null);
        setError(
          `Google Drive access denied for ${cred.user.email || 'this account'}. Connect with the authorized Super Admin Google account.`,
        );
        return null;
      }
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const token = oauthCred?.accessToken || null;
      if (!token) {
        setError('Google did not return a Drive access token. Please allow Drive permissions and retry.');
        return null;
      }
      setInMemoryDriveToken(token);
      setNeedsReconnect(false);
      setFolders(null);
      return token;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect Google Drive.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Google Drive sign-in popup was closed before finishing.');
      } else if (msg.includes('popup-blocked')) {
        setError('Browser blocked the sign-in popup. Allow popups for this site and try again.');
      } else {
        setError(msg);
      }
      return null;
    } finally {
      setConnecting(false);
    }
  }, [connecting]);

  const connectWorkspaceDrive = useCallback(async (): Promise<string | null> => {
    if (connecting) return null;
    setConnecting(true);
    setError(null);
    try {
      const workspaceDriveProvider = new GoogleAuthProvider();
      workspaceDriveProvider.setCustomParameters({ prompt: 'consent' });
      workspaceDriveProvider.addScope('https://www.googleapis.com/auth/drive.file');
      const cred = await signInWithPopup(auth, workspaceDriveProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const token = oauthCred?.accessToken || null;
      if (!token) {
        setError('Google did not return a Drive upload token. Please allow Drive file permission and retry.');
        return null;
      }
      setInMemoryDriveToken(token);
      setNeedsReconnect(false);
      return token;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect Google Drive.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Google Drive sign-in popup was closed before finishing.');
      } else if (msg.includes('popup-blocked')) {
        setError('Browser blocked the sign-in popup. Allow popups for this site and try again.');
      } else {
        setError(msg);
      }
      return null;
    } finally {
      setConnecting(false);
    }
  }, [connecting]);

  const disconnectDrive = useCallback(() => {
    clearInMemoryDriveToken();
    setFolders(null);
    setNeedsReconnect(false);
    setError(null);
  }, []);

  const syncAllToDrive = useCallback(async (): Promise<FullDriveSyncReport | null> => {
    if (syncing) return null;
    setSyncing(true);
    setError(null);
    setSyncStep('Checking Google Drive connection…');

    try {
      let token = getInMemoryDriveToken();
      if (!token) {
        token = await connectDrive();
      }
      if (!token) {
        setSyncStep('');
        return null;
      }

      setSyncStep('Ensuring RAMTi Innovation Hub folders…');
      const tree = await ensureHubFolderTree(token);
      setFolders(tree);
      setNeedsReconnect(false);

      setSyncStep('Collecting Firestore snapshot and manuals…');
      const [archiveSnapshot, vaultDocuments, driveDocsResp] = await Promise.all([
        adminExportBackupSnapshot(),
        adminListDocuments(),
        listDriveFiles(token, { parentId: tree.documentsId, pageSize: 100 }),
      ]);

      const now = new Date();
      const draftsPayload = buildDraftsAndUpdatesPayload(archiveSnapshot, now.toISOString());
      const telemetryPayload = buildTelemetryBackupPayload(now.getTime());
      const manualsPayload = buildPdfManualIndexPayload(vaultDocuments, driveDocsResp.files, now.toISOString());

      const jobs: Array<{
        key: SyncBundleResult['key'];
        label: string;
        fileName: string;
        folderId: string;
        folderName: SyncBundleResult['folderName'];
        data: unknown;
        itemCount: number;
      }> = [
        {
          key: 'drafts',
          label: 'Drafts & updates snapshot',
          fileName: buildSyncFileName('drafts-and-updates', now),
          folderId: tree.backupsId,
          folderName: 'Backups',
          data: draftsPayload,
          itemCount:
            draftsPayload.counts.unpublishedProjects +
            draftsPayload.counts.unpublishedAlbums +
            draftsPayload.counts.unpublishedPhotos +
            draftsPayload.counts.allUpdates +
            draftsPayload.counts.unpublishedAnnouncements +
            draftsPayload.counts.draftDocuments,
        },
        {
          key: 'telemetry',
          label: 'Telemetry presets & samples',
          fileName: buildSyncFileName('telemetry-presets-and-samples', now),
          folderId: tree.backupsId,
          folderName: 'Backups',
          data: telemetryPayload,
          itemCount: telemetryPayload.presets.length * telemetryPayload.sensorChannels.length,
        },
        {
          key: 'archive',
          label: 'Full Firestore backup archive',
          fileName: buildSyncFileName('innovation-hub-backup', now),
          folderId: tree.backupsId,
          folderName: 'Backups',
          data: archiveSnapshot,
          itemCount: Object.keys((archiveSnapshot.collections as Record<string, unknown>) || {}).length,
        },
        {
          key: 'manuals',
          label: 'PDF manual index manifest',
          fileName: buildSyncFileName('pdf-manual-index', now),
          folderId: tree.documentsId,
          folderName: 'Documents',
          data: manualsPayload,
          itemCount: manualsPayload.counts.totalVaultDocuments + manualsPayload.counts.unlinkedDriveFiles,
        },
      ];

      const bundles: SyncBundleResult[] = [];
      const failed: FullDriveSyncReport['failed'] = [];

      for (const job of jobs) {
        setSyncStep(`Uploading ${job.label}…`);
        try {
          const jsonStr = JSON.stringify(job.data, null, 2);
          const blob = new Blob([jsonStr], { type: 'application/json' });
          const uploaded = await uploadDriveFile(
            token,
            blob,
            job.folderId,
            job.fileName,
            'application/json',
          );
          bundles.push({
            key: job.key,
            label: job.label,
            fileName: job.fileName,
            folderName: job.folderName,
            driveFileId: uploaded.id,
            sizeBytes: blob.size,
            itemCount: job.itemCount,
          });
        } catch (err) {
          const msg = handleDriveError(err);
          failed.push({ key: job.key, label: job.label, error: msg });
        }
      }

      const totalBytes = bundles.reduce((sum, b) => sum + b.sizeBytes, 0);
      const report: FullDriveSyncReport = {
        syncedAt: now.toISOString(),
        totalBytes,
        bundles,
        failed,
      };
      setLastSyncReport(report);

      if (bundles.length > 0) {
        await logActivity(
          'sync',
          'google_drive',
          `Synced ${bundles.length}/4 bundles (${formatBytes(totalBytes)}) to RAMTi Innovation Hub Drive folder`,
        );
      }

      return report;
    } catch (err) {
      handleDriveError(err);
      return null;
    } finally {
      setSyncing(false);
      setSyncStep('');
    }
  }, [syncing, connectDrive, handleDriveError]);

  return (
    <GoogleDriveContext.Provider
      value={{
        accessToken,
        connected: Boolean(accessToken),
        connecting,
        initializingFolders,
        needsReconnect,
        error,
        folders,
        syncing,
        syncStep,
        lastSyncReport,
        connectDrive,
        connectWorkspaceDrive,
        disconnectDrive,
        ensureFolders,
        syncAllToDrive,
        handleDriveError,
        clearError: () => setError(null),
      }}
    >
      {children}
    </GoogleDriveContext.Provider>
  );
};

export function useGoogleDrive(): GoogleDriveContextValue {
  const ctx = useContext(GoogleDriveContext);
  if (!ctx) {
    throw new Error('useGoogleDrive must be used inside GoogleDriveProvider');
  }
  return ctx;
}

export function useOptionalGoogleDrive(): GoogleDriveContextValue | null {
  return useContext(GoogleDriveContext);
}
