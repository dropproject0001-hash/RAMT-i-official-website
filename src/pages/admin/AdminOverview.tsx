import React from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import type {
  ProjectRecord,
  AlbumRecord,
  PhotoRecord,
  UpdateRecord,
  InquiryRecord,
  ActivityLogRecord,
} from '../../lib/types';
import { formatBytes, formatTimestamp } from '../../lib/types';
import { useOptionalGoogleDrive } from '../../contexts/GoogleDriveContext';
import { useToast } from '../../contexts/ToastContext';
import { SafeImage } from '../../components/SafeImage';
import type { AdminSection } from '../../components/AdminLayout';

interface AdminOverviewProps {
  projects: ProjectRecord[];
  albums: AlbumRecord[];
  photos: PhotoRecord[];
  updates: UpdateRecord[];
  inquiries: InquiryRecord[];
  logs: ActivityLogRecord[];
  onNavigate: (section: AdminSection) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  projects,
  albums,
  photos,
  updates,
  inquiries,
  logs,
  onNavigate,
}) => {
  const drive = useOptionalGoogleDrive();
  const toast = useToast();

  const handleOverviewSync = async () => {
    if (!drive || drive.syncing) return;
    const report = await drive.syncAllToDrive();
    if (!report) {
      if (drive.error) toast.error(drive.error);
      return;
    }
    if (report.failed.length === 0) {
      toast.success(
        `Synced ${report.bundles.length} bundles (${formatBytes(report.totalBytes)}) to RAMTi Innovation Hub Drive folder.`,
      );
    } else if (report.bundles.length > 0) {
      toast.error(
        `Synced ${report.bundles.length}/4 bundles; ${report.failed.length} failed.`,
      );
    } else {
      toast.error('Google Drive sync failed. Please retry.');
    }
  };

  const publishedProjects = projects.filter((p) => p.publicationStatus === 'published').length;
  const unpublishedProjects = projects.length - publishedProjects;
  const activeProjects = projects.filter((p) => p.developmentStatus === 'Active').length;
  const unreadInquiries = inquiries.filter((i) => i.status === 'new').length;

  const statusBreakdown = ['Concept', 'In Development', 'Active', 'Completed', 'Maintenance'].map(
    (status) => ({
      status,
      count: projects.filter((p) => p.developmentStatus === status).length,
    }),
  );

  const metrics = [
    { label: 'Total Projects', value: projects.length, target: 'projects' as AdminSection },
    { label: 'Active Projects', value: activeProjects, target: 'projects' as AdminSection },
    { label: 'Published', value: publishedProjects, target: 'projects' as AdminSection },
    { label: 'Unpublished', value: unpublishedProjects, target: 'projects' as AdminSection },
    { label: 'Total Albums', value: albums.length, target: 'albums' as AdminSection },
    { label: 'Photographs', value: photos.length, target: 'gallery' as AdminSection },
    { label: 'Updates', value: updates.length, target: 'updates' as AdminSection },
    { label: 'New Inquiries', value: unreadInquiries, target: 'inquiries' as AdminSection },
  ];

  const latestMedia = photos.slice(0, 6);
  const recentLogs = logs.slice(0, 8);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Dashboard Overview
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Live summary across projects, publishing states, media assets, and inquiries.
          </p>
          {drive?.syncing && (
            <p className="mt-1.5 text-xs text-[#52A0FF]">
              {drive.syncStep || 'Synchronizing 4 bundles to Google Drive…'}
            </p>
          )}
          {!drive?.syncing && drive?.lastSyncReport && (
            <p className="mt-1.5 text-xs text-[#6E7C91] font-mono-nums">
              Last Drive sync: {new Date(drive.lastSyncReport.syncedAt).toLocaleTimeString()} ·{' '}
              {drive.lastSyncReport.bundles.length}/4 bundles · {formatBytes(drive.lastSyncReport.totalBytes)}
              {drive.lastSyncReport.failed.length > 0 ? ` · ${drive.lastSyncReport.failed.length} failed` : ''}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {drive && (
            <button
              type="button"
              onClick={() => void handleOverviewSync()}
              disabled={drive.syncing}
              className="inline-flex items-center gap-2 rounded-md border border-[#252D3C] bg-[#11151D] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#52A0FF] ${drive.syncing ? 'animate-spin' : ''}`} />
              {drive.syncing ? 'Syncing Drive…' : 'Sync to Drive'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('ai-updates')}
            className="inline-flex items-center gap-2 rounded-md border border-[#252D3C] bg-[#11151D] px-4 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 transition-colors whitespace-nowrap shrink-0"
          >
            AI Update Center
          </button>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] transition-colors whitespace-nowrap shrink-0"
          >
            Manage Projects
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {metrics.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={() => onNavigate(m.target)}
            className="text-left rounded-lg border border-[#252D3C] bg-[#11151D] p-5 hover:border-[#2E8BFF]/50 transition-colors"
          >
            <div className="text-xs text-[#93A0B4]">{m.label}</div>
            <div className="mt-2 font-mono-nums text-2xl sm:text-3xl font-semibold text-[#F1F5FA]">
              {m.value}
            </div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Project Development Status */}
        <section className="lg:col-span-5 rounded-lg border border-[#252D3C] bg-[#11151D] p-6">
          <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
            Project Development Status
          </h2>
          <div className="mt-5 space-y-4">
            {statusBreakdown.map((item) => {
              const pct = projects.length > 0 ? Math.round((item.count / projects.length) * 100) : 0;
              return (
                <div key={item.status}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-[#C2CBD8]">{item.status}</span>
                    <span className="font-mono-nums text-[#93A0B4]">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#1C2330] overflow-hidden">
                    <div
                      className="h-full bg-[#2E8BFF] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Administrative Activity */}
        <section className="lg:col-span-7 rounded-lg border border-[#252D3C] bg-[#11151D] p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
              Recent Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('logs')}
              className="text-xs font-medium text-[#52A0FF] hover:text-white"
            >
              View All Logs
            </button>
          </div>
          {recentLogs.length === 0 ? (
            <p className="text-sm text-[#93A0B4] py-8 text-center">
              Administrative edits and publishing events will appear here.
            </p>
          ) : (
            <div className="divide-y divide-[#1F2736] text-sm">
              {recentLogs.map((log) => (
                <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                  <div className="text-[#E8ECF2] truncate pr-2">
                    <span className="text-xs text-[#52A0FF] mr-2 font-mono-nums">{log.action}</span>
                    {log.summary}
                  </div>
                  <span className="font-mono-nums text-xs text-[#6E7C91] shrink-0">
                    {formatTimestamp(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Latest Uploaded Media */}
      <section className="rounded-lg border border-[#252D3C] bg-[#11151D] p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
            Latest Uploaded Media
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('gallery')}
            className="text-xs font-medium text-[#52A0FF] hover:text-white"
          >
            Open Gallery Manager
          </button>
        </div>
        {latestMedia.length === 0 ? (
          <p className="text-sm text-[#93A0B4] py-6">No photographs uploaded yet.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {latestMedia.map((photo) => (
              <div
                key={photo.id}
                className="aspect-square overflow-hidden rounded-lg border border-[#252D3C] bg-[#07090D]"
              >
                <SafeImage
                  src={photo.thumbnailUrl || photo.url}
                  alt={photo.altText || photo.caption || 'Media item'}
                  className="h-full w-full object-cover"
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
