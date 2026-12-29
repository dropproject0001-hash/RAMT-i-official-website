import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  Sparkles,
  Tags,
  Images,
  FolderOpen,
  Newspaper,
  FileLock2,
  Library,
  Globe,
  Users,
  Inbox,
  History,
  Settings,
  DatabaseBackup,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Paintbrush,
  RefreshCw,
  ShieldCheck,
  Presentation,
  MessageSquare,
  Cpu,
  FileArchive,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useOptionalGoogleDrive } from '../contexts/GoogleDriveContext';
import { useToast } from '../contexts/ToastContext';
import { formatBytes } from '../lib/types';

export type AdminSection =
  | 'overview'
  | 'project-approvals'
  | 'ai-router'
  | 'ai-updates'
  | 'software-updates'
  | 'workspace'
  | 'projects'
  | 'innovations'
  | 'categories'
  | 'gallery'
  | 'albums'
  | 'updates'
  | 'documents'
  | 'media'
  | 'content'
  | 'chat-hub'
  | 'users'
  | 'inquiries'
  | 'logs'
  | 'settings'
  | 'backup';

export const ADMIN_NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: React.FC<{ className?: string }>;
  group: string;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, group: 'Headquarters' },
  { id: 'project-approvals', label: 'Vault & Approvals', icon: FileArchive, group: 'Headquarters' },
  { id: 'ai-router', label: 'AI Router & Queue', icon: Cpu, group: 'Headquarters' },
  { id: 'ai-updates', label: 'AI Update Center', icon: ShieldCheck, group: 'Headquarters' },
  { id: 'software-updates', label: 'Software Updates', icon: RefreshCw, group: 'Headquarters' },
  { id: 'workspace', label: 'Workspace Studio', icon: Presentation, group: 'Headquarters' },
  { id: 'projects', label: 'Projects', icon: FolderKanban, group: 'Portfolio' },
  { id: 'innovations', label: 'Innovations', icon: Sparkles, group: 'Portfolio' },
  { id: 'categories', label: 'Categories', icon: Tags, group: 'Portfolio' },
  { id: 'gallery', label: 'Photo Gallery', icon: Images, group: 'Media' },
  { id: 'albums', label: 'Albums', icon: FolderOpen, group: 'Media' },
  { id: 'media', label: 'Media Library', icon: Library, group: 'Media' },
  { id: 'updates', label: 'Updates & Journal', icon: Newspaper, group: 'Publishing' },
  { id: 'documents', label: 'Documents Vault', icon: FileLock2, group: 'Publishing' },
  { id: 'content', label: 'Website Content', icon: Globe, group: 'Publishing' },
  { id: 'chat-hub', label: 'Chat & Tiers', icon: MessageSquare, group: 'Operations' },
  { id: 'inquiries', label: 'Inquiries Inbox', icon: Inbox, group: 'Operations' },
  { id: 'users', label: 'Users & Access', icon: Users, group: 'Operations' },
  { id: 'logs', label: 'Activity Logs', icon: History, group: 'Operations' },
  { id: 'settings', label: 'System Settings', icon: Settings, group: 'System' },
  { id: 'backup', label: 'Backup & Recovery', icon: DatabaseBackup, group: 'System' },
];

interface AdminLayoutProps {
  activeSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  unreadInquiries?: number;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  activeSection,
  onSelectSection,
  unreadInquiries = 0,
  children,
}) => {
  const { user, logout } = useAuth();
  const drive = useOptionalGoogleDrive();
  const toast = useToast();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleHeaderSync = async () => {
    if (!drive || drive.syncing) return;
    const report = await drive.syncAllToDrive();
    if (!report) {
      if (drive.error) toast.error(drive.error);
      return;
    }
    if (report.failed.length === 0) {
      toast.success(
        `Synced all ${report.bundles.length} bundles (${formatBytes(report.totalBytes)}) to Google Drive.`,
      );
    } else if (report.bundles.length > 0) {
      toast.error(
        `Synced ${report.bundles.length}/4 bundles; ${report.failed.length} failed (${report.failed.map((f) => f.label).join(', ')}).`,
      );
    } else {
      toast.error('Google Drive sync failed. Please check your connection and retry.');
    }
  };

  const activeItem = ADMIN_NAV_ITEMS.find((i) => i.id === activeSection) || ADMIN_NAV_ITEMS[0];
  const groups = ['Headquarters', 'Portfolio', 'Media', 'Publishing', 'Operations', 'System'];

  const renderNav = (onPicked?: () => void) => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 border-b border-[#252D3C] flex items-center justify-between shrink-0">
        <div className="min-w-0">
          <div className="font-display italic text-sm font-bold tracking-tight text-[#F1F5FA] truncate">
            RAMTi HQ
          </div>
          <div className="text-[11px] text-[#6E7C91] truncate">Private Admin</div>
        </div>
        {onPicked && (
          <button type="button" onClick={onPicked} className="text-[#93A0B4] hover:text-white lg:hidden">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => {
          const items = ADMIN_NAV_ITEMS.filter((i) => i.group === group);
          return (
            <div key={group}>
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#6E7C91]">
                {group}
              </div>
              <div className="space-y-0.5">
                {group === 'Headquarters' && (
                  <Link
                    to="/admin/visual-editor"
                    onClick={onPicked}
                    className="w-full flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap text-[#22D3EE] border border-[#22D3EE]/30 bg-[#22D3EE]/10 hover:bg-[#22D3EE]/20 mb-1"
                  >
                    <span className="flex items-center gap-2.5 min-w-0 truncate">
                      <Paintbrush className="h-4 w-4 shrink-0" />
                      <span className="truncate">Visual Editor</span>
                    </span>
                  </Link>
                )}
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(item.id);
                        onPicked?.();
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#2E8BFF]/15 text-[#F1F5FA] border border-[#2E8BFF]/35'
                          : 'text-[#93A0B4] border border-transparent hover:bg-[#171C26] hover:text-[#E8ECF2]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 truncate">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#52A0FF]' : 'text-[#6E7C91]'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'inquiries' && unreadInquiries > 0 && (
                        <span className="font-mono-nums text-[11px] text-[#52A0FF] shrink-0">
                          {unreadInquiries}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[#252D3C] space-y-2 shrink-0">
        <div className="px-2.5 py-1.5">
          <div className="text-xs font-medium text-[#E8ECF2] truncate">
            {user?.displayName || 'Super Admin'}
          </div>
          <div className="text-[11px] text-[#6E7C91] truncate">{user?.email}</div>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-[#93A0B4] hover:bg-[#171C26] hover:text-red-300 transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#07090D] text-[#E8ECF2]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#252D3C] bg-[#0B0E14] sticky top-0 h-screen">
        {renderNav()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 w-64 max-w-[85vw] bg-[#0B0E14] border-r border-[#252D3C] h-full">
            {renderNav(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-[#252D3C] bg-[#07090D]/95 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#252D3C] bg-[#11151D] text-[#E8ECF2] shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-sm font-medium text-[#93A0B4] truncate">
              <span>Admin HQ</span>
              <span className="mx-2 text-[#3F4D63]">/</span>
              <span className="text-[#F1F5FA]">{activeItem.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {drive && (
              <button
                type="button"
                onClick={() => void handleHeaderSync()}
                disabled={drive.syncing}
                title={
                  drive.syncing
                    ? drive.syncStep || 'Syncing to Google Drive…'
                    : drive.lastSyncReport
                      ? `Last synced ${new Date(drive.lastSyncReport.syncedAt).toLocaleTimeString()} · ${formatBytes(drive.lastSyncReport.totalBytes)}`
                      : 'Sync drafts, telemetry presets, full backup, and manual index to Google Drive'
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2E8BFF]/40 bg-[#2E8BFF]/15 px-3 py-2 text-xs font-medium text-[#E8ECF2] hover:bg-[#2E8BFF]/25 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#52A0FF] ${drive.syncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {drive.syncing ? 'Syncing…' : 'Sync to Drive'}
                </span>
                <span className="sm:hidden">{drive.syncing ? 'Sync…' : 'Sync'}</span>
              </button>
            )}
            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-3.5 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Public Hub</span>
              <span className="sm:hidden">Hub</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
