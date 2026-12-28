import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, HardDrive, RefreshCw } from 'lucide-react';
import { useGoogleDrive } from '../contexts/GoogleDriveContext';
import {
  formatDriveBytes,
  getDriveStorageQuota,
  type DriveStorageQuotaBreakdown,
} from '../lib/googleDrive';

export const DriveStorageQuotaWidget: React.FC = () => {
  const { accessToken, connected, handleDriveError } = useGoogleDrive();
  const [quota, setQuota] = useState<DriveStorageQuotaBreakdown | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuota = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getDriveStorageQuota(accessToken);
      setQuota(data);
    } catch (err) {
      setError(handleDriveError(err));
    } finally {
      setLoading(false);
    }
  }, [accessToken, handleDriveError]);

  useEffect(() => {
    if (connected && accessToken) {
      void loadQuota();
    } else {
      setQuota(null);
      setError(null);
    }
  }, [connected, accessToken, loadQuota]);

  if (!connected) return null;

  return (
    <section
      aria-label="Google Drive storage utilization"
      data-testid="drive-storage-quota-widget"
      className="rounded-lg border border-[#252D3C] bg-[#11151D] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <HardDrive className="h-4 w-4 text-[#52A0FF] shrink-0" />
          <h2 className="font-display text-sm font-semibold text-[#F1F5FA]">
            Google Drive Storage Utilization
          </h2>
          {quota?.user?.emailAddress && (
            <span className="hidden sm:inline text-xs text-[#7F90A8] truncate">
              · {quota.user.emailAddress}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {quota && (
            <span className="font-mono-nums text-xs text-[#C2CBD8]">
              {quota.limitBytes !== null ? (
                <>
                  <span className="font-semibold text-[#F1F5FA]">
                    {formatDriveBytes(quota.usageBytes)}
                  </span>{' '}
                  of {formatDriveBytes(quota.limitBytes)} used ({quota.percentUsed}%)
                </>
              ) : (
                <>
                  <span className="font-semibold text-[#F1F5FA]">
                    {formatDriveBytes(quota.usageBytes)}
                  </span>{' '}
                  used · Unlimited plan
                </>
              )}
            </span>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadQuota()}
            aria-label="Refresh Google Drive storage quota"
            className="inline-flex items-center gap-1 rounded border border-[#252D3C] bg-[#171C26] px-2 py-1 text-[11px] font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {loading && !quota ? (
        <div className="space-y-2.5">
          <div className="h-2.5 w-full rounded bg-[#1C2330] animate-pulse" />
          <div className="h-3 w-72 rounded bg-[#1C2330] animate-pulse" />
        </div>
      ) : error ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <span className="inline-flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{error}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadQuota()}
            className="shrink-0 font-medium underline hover:text-white"
          >
            Retry
          </button>
        </div>
      ) : quota ? (
        <>
          {/* Segmented Utilization Bar */}
          <div
            className="h-2.5 w-full rounded-sm bg-[#1C2330] overflow-hidden flex"
            role="img"
            aria-label={
              quota.limitBytes !== null
                ? `Drive files ${quota.drivePct}%, Trash ${quota.trashPct}%, Other services ${quota.otherPct}%, Available ${quota.freePct}%`
                : `Drive files ${quota.drivePct}%, Trash ${quota.trashPct}%, Other services ${quota.otherPct}%`
            }
          >
            {quota.drivePct > 0 && (
              <div
                className="h-full bg-[#2E8BFF] transition-all duration-200"
                style={{ width: `${Math.max(0.5, quota.drivePct)}%` }}
                title={`Drive files: ${formatDriveBytes(quota.usageInDriveBytes)}`}
              />
            )}
            {quota.trashPct > 0 && (
              <div
                className="h-full bg-amber-400 transition-all duration-200"
                style={{ width: `${Math.max(0.5, quota.trashPct)}%` }}
                title={`Drive Trash: ${formatDriveBytes(quota.usageInDriveTrashBytes)}`}
              />
            )}
            {quota.otherPct > 0 && (
              <div
                className="h-full bg-[#22D3EE] transition-all duration-200"
                style={{ width: `${Math.max(0.5, quota.otherPct)}%` }}
                title={`Other Google services: ${formatDriveBytes(quota.otherServicesBytes)}`}
              />
            )}
          </div>

          {/* Unboxed Legend with Explicit Byte Figures */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#93A0B4]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-[#2E8BFF]" aria-hidden="true" />
              Drive Files
              <span className="font-mono-nums text-[#E8ECF2]">
                {formatDriveBytes(quota.usageInDriveBytes)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-amber-400" aria-hidden="true" />
              Trash
              <span className="font-mono-nums text-[#E8ECF2]">
                {formatDriveBytes(quota.usageInDriveTrashBytes)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-[#22D3EE]" aria-hidden="true" />
              Other Services
              <span className="font-mono-nums text-[#E8ECF2]">
                {formatDriveBytes(quota.otherServicesBytes)}
              </span>
            </span>
            {quota.availableBytes !== null && (
              <span className="inline-flex items-center gap-1.5 sm:ml-auto">
                <span className="h-2 w-2 rounded-xs bg-[#3A475C]" aria-hidden="true" />
                Available
                <span className="font-mono-nums font-medium text-[#F1F5FA]">
                  {formatDriveBytes(quota.availableBytes)}
                </span>
              </span>
            )}
          </div>

          {quota.severity !== 'normal' && (
            <div
              role="alert"
              className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                quota.severity === 'critical'
                  ? 'border-red-500/45 bg-red-500/12 text-red-200'
                  : 'border-amber-500/45 bg-amber-500/12 text-amber-200'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {quota.severity === 'critical'
                  ? 'Google Drive storage is nearly full (95%+ used). Empty Trash or archive large backups before uploading new media.'
                  : 'Google Drive storage has exceeded 80% capacity. Consider reviewing Trash or older backup snapshots.'}
              </span>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
};
