import React from 'react';
import { AlertCircle, FolderSync, Loader2, ShieldCheck } from 'lucide-react';
import { useGoogleDrive } from '../contexts/GoogleDriveContext';
import { DRIVE_HUB_ROOT_NAME } from '../lib/googleDrive';

interface GoogleDriveConnectCardProps {
  title?: string;
  description?: string;
  compact?: boolean;
}

const GoogleGLogo: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const GoogleDriveConnectCard: React.FC<GoogleDriveConnectCardProps> = ({
  title,
  description,
  compact = false,
}) => {
  const { connecting, needsReconnect, error, connectDrive } = useGoogleDrive();

  const resolvedTitle =
    title ||
    (needsReconnect ? 'Reconnect Google Drive Session' : 'Connect Google Drive');
  const resolvedDescription =
    description ||
    (needsReconnect
      ? 'Your Google Drive access token expired. Re-authorize your Super Admin Google account to resume browsing and managing your RAMTi Innovation Hub folder.'
      : `Sign in with the authorized Super Admin Google account to browse, import photos, store technical manuals, and save cloud backups inside "${DRIVE_HUB_ROOT_NAME}/".`);

  return (
    <div
      data-testid="google-drive-connect-card"
      className={`rounded-xl border ${
        needsReconnect
          ? 'border-amber-500/45 bg-amber-500/5'
          : 'border-[#252D3C] bg-[#11151D]'
      } ${compact ? 'p-5' : 'p-8 sm:p-10'} flex flex-col items-center text-center`}
    >
      <div
        className={`flex items-center justify-center rounded-xl border ${
          needsReconnect
            ? 'border-amber-500/40 bg-amber-500/12 text-amber-300'
            : 'border-[#2E8BFF]/35 bg-[#2E8BFF]/10 text-[#52A0FF]'
        } ${compact ? 'h-11 w-11 mb-3' : 'h-14 w-14 mb-4'}`}
      >
        <FolderSync className={compact ? 'h-5 w-5' : 'h-7 w-7'} />
      </div>

      <h3 className="font-display text-lg font-semibold text-[#F1F5FA]">
        {resolvedTitle}
      </h3>
      <p className="mt-2 max-w-lg text-sm text-[#93A0B4] leading-relaxed">
        {resolvedDescription}
      </p>

      {error && (
        <div
          role="alert"
          className="mt-4 max-w-lg w-full flex items-start gap-2 rounded-lg border border-red-500/45 bg-red-500/10 px-3.5 py-2.5 text-left text-xs text-red-200"
        >
          <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        disabled={connecting}
        onClick={() => void connectDrive()}
        data-testid="google-drive-connect-btn"
        className="mt-5 inline-flex items-center justify-center gap-2.5 rounded-md border border-[#DADCE0] bg-white px-5 py-2.5 text-sm font-medium text-[#1F1F1F] shadow-sm transition-colors hover:bg-[#F7F9FC] disabled:opacity-60"
      >
        {connecting ? (
          <Loader2 className="h-4 w-4 animate-spin text-[#4285F4]" />
        ) : (
          <GoogleGLogo className="h-4 w-4 shrink-0" />
        )}
        <span>{connecting ? 'Connecting Google Drive…' : needsReconnect ? 'Reconnect with Google' : 'Sign in with Google'}</span>
      </button>

      <div className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-[#7F90A8]">
        <ShieldCheck className="h-3.5 w-3.5 text-[#52A0FF]" />
        <span>Super Admin HQ only · Access token stays in memory and clears on sign-out</span>
      </div>
    </div>
  );
};
