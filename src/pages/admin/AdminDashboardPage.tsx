import React, { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  checkIsInitialized,
  seedInitialDatabase,
  syncExecutiveEditionCollection,
  adminListProjects,
  adminListCategories,
  adminListAlbums,
  adminListPhotos,
  adminListUpdates,
  adminListAnnouncements,
  adminListDocuments,
  adminListInquiries,
  adminListUsers,
  adminListPermissions,
  adminListActivityLogs,
  adminListMediaAssets,
  adminListAiUpdateRecords,
  adminListSubscriptionPlans,
  adminListMemberSubscriptions,
  listChatChannels,
  getPublicSiteSettings,
  adminListProjectFiles,
  listProjectAlbumEntries,
  adminListProjectApprovalRequests,
} from '../../lib/repository';
import { INITIAL_SITE_SETTINGS } from '../../lib/seedData';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type {
  ProjectRecord,
  CategoryRecord,
  AlbumRecord,
  PhotoRecord,
  UpdateRecord,
  AnnouncementRecord,
  DocumentRecord,
  InquiryRecord,
  UserAccountRecord,
  PermissionRuleRecord,
  ActivityLogRecord,
  SiteSettingsRecord,
  MediaAssetRecord,
  AiUpdateRecord,
  SubscriptionPlanRecord,
  MemberSubscriptionRecord,
  ChatChannelRecord,
  ProjectFileRecord,
  ProjectAlbumEntryRecord,
  ProjectApprovalRequestRecord,
} from '../../lib/types';
import { DEFAULT_CHAT_CHANNELS, DEFAULT_SUBSCRIPTION_PLANS } from '../../lib/chatAndSubscriptions';
import { AdminLayout, type AdminSection } from '../../components/AdminLayout';
import { AdminOverview } from './AdminOverview';
import { AdminProjects } from './AdminProjects';
import { AdminCategories } from './AdminCategories';
import { AdminGalleryAlbums } from './AdminGalleryAlbums';
import { AdminUpdatesAnnouncements } from './AdminUpdatesAnnouncements';
import { AdminDocuments } from './AdminDocuments';
import { AdminMediaLibrary } from './AdminMediaLibrary';
import { AdminContentSettings } from './AdminContentSettings';
import { AdminUsersPermissions } from './AdminUsersPermissions';
import { AdminInquiries } from './AdminInquiries';
import { AdminActivityLogs } from './AdminActivityLogs';
import { AdminBackupRecovery } from './AdminBackupRecovery';
import { AdminAiUpdateCenter } from './AdminAiUpdateCenter';
import { AdminWorkspaceStudio } from './AdminWorkspaceStudio';
import { AdminChatSubscriptions } from './AdminChatSubscriptions';
import { AdminProjectApprovals } from './AdminProjectApprovals';
import { AdminAiRouterConsole } from './AdminAiRouterConsole';
import { AdminSoftwareUpdateCenter } from './AdminSoftwareUpdateCenter';

export const AdminDashboardPage: React.FC = () => {
  const { user, authReady, isSuperAdmin } = useAuth();
  const toast = useToast();
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [updates, setUpdates] = useState<UpdateRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [users, setUsers] = useState<UserAccountRecord[]>([]);
  const [permissions, setPermissions] = useState<PermissionRuleRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetRecord[]>([]);
  const [aiUpdateRecords, setAiUpdateRecords] = useState<AiUpdateRecord[]>([]);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlanRecord[]>(DEFAULT_SUBSCRIPTION_PLANS);
  const [memberSubscriptions, setMemberSubscriptions] = useState<MemberSubscriptionRecord[]>([]);
  const [chatChannels, setChatChannels] = useState<ChatChannelRecord[]>(DEFAULT_CHAT_CHANNELS);
  const [projectFiles, setProjectFiles] = useState<ProjectFileRecord[]>([]);
  const [projectAlbums, setProjectAlbums] = useState<ProjectAlbumEntryRecord[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<ProjectApprovalRequestRecord[]>([]);
  const [settings, setSettings] = useState<SiteSettingsRecord>({
    id: 'public',
    ...INITIAL_SITE_SETTINGS,
    updatedBy: 'system',
  });

  const refreshAll = useCallback(async () => {
    const [pr, ca, al, ph, up, an, dc, inq, us, pe, lg, ma, aiUpd, pl, ms, ch, st, pf, pa, apr] = await Promise.all([
      adminListProjects(),
      adminListCategories(),
      adminListAlbums(),
      adminListPhotos(),
      adminListUpdates(),
      adminListAnnouncements(),
      adminListDocuments(),
      adminListInquiries(),
      adminListUsers(),
      adminListPermissions(),
      adminListActivityLogs(),
      adminListMediaAssets(),
      adminListAiUpdateRecords(),
      adminListSubscriptionPlans(),
      adminListMemberSubscriptions(),
      listChatChannels(),
      getPublicSiteSettings(),
      adminListProjectFiles(),
      listProjectAlbumEntries(),
      adminListProjectApprovalRequests(),
    ]);
    setProjects(pr);
    setCategories(ca);
    setAlbums(al);
    setPhotos(ph);
    setUpdates(up);
    setAnnouncements(an);
    setDocuments(dc);
    setInquiries(inq);
    setUsers(us);
    setPermissions(pe);
    setLogs(lg);
    setMediaAssets(ma);
    setAiUpdateRecords(aiUpd);
    setSubscriptionPlans(pl.length > 0 ? pl : DEFAULT_SUBSCRIPTION_PLANS);
    setMemberSubscriptions(ms);
    setChatChannels(ch);
    setSettings(st);
    setProjectFiles(pf);
    setProjectAlbums(pa);
    setApprovalRequests(apr);
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isSuperAdmin) return;
    let active = true;

    async function boot() {
      setLoading(true);
      try {
        const initialized = await checkIsInitialized();
        if (!initialized) {
          const result = await seedInitialDatabase();
          if (result.seeded && active) {
            toast.success('Initialized all 9 published projects, categories, albums, and site settings.');
          }
        } else {
          const syncRes = await syncExecutiveEditionCollection();
          if (syncRes.synced && active) {
            toast.success('Added the 17-item AutoMotiveElectric Lab Pro Remastered Executive Edition collection.');
          }
        }
        if (active) await refreshAll();
      } catch (err) {
        if (active) toast.error(formatUserFacingError(err));
      } finally {
        if (active) setLoading(false);
      }
    }

    void boot();
    return () => {
      active = false;
    };
  }, [authReady, user, isSuperAdmin, refreshAll, toast]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#07090D] flex items-center justify-center text-sm text-[#93A0B4]">
        Verifying administrator session…
      </div>
    );
  }

  if (!user || !isSuperAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  const unreadInquiries = inquiries.filter((i) => i.status === 'new').length;

  return (
    <AdminLayout
      activeSection={section}
      onSelectSection={setSection}
      unreadInquiries={unreadInquiries}
    >
      {loading ? (
        <div className="space-y-6">
          <div className="h-9 w-64 rounded bg-[#11151D] animate-pulse" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-24 rounded-lg border border-[#252D3C] bg-[#11151D] animate-pulse" />
            ))}
          </div>
        </div>
      ) : (
        <>
          {section === 'overview' && (
            <AdminOverview
              projects={projects}
              albums={albums}
              photos={photos}
              updates={updates}
              inquiries={inquiries}
              logs={logs}
              onNavigate={setSection}
            />
          )}
          {section === 'project-approvals' && (
            <AdminProjectApprovals
              requests={approvalRequests}
              projectFiles={projectFiles}
              albumEntries={projectAlbums}
              projects={projects}
              onRefresh={refreshAll}
            />
          )}
          {section === 'ai-router' && <AdminAiRouterConsole />}
          {section === 'ai-updates' && (
            <AdminAiUpdateCenter
              records={aiUpdateRecords}
              projects={projects}
              updates={updates}
              announcements={announcements}
              documents={documents}
              onRefresh={refreshAll}
            />
          )}
          {section === 'software-updates' && <AdminSoftwareUpdateCenter />}
          {section === 'workspace' && <AdminWorkspaceStudio projects={projects} />}
          {section === 'projects' && (
            <AdminProjects
              projects={projects}
              categories={categories}
              mediaAssets={mediaAssets}
              photos={photos}
              onRefresh={refreshAll}
            />
          )}
          {section === 'innovations' && (
            <AdminProjects
              projects={projects}
              categories={categories}
              mediaAssets={mediaAssets}
              photos={photos}
              onRefresh={refreshAll}
              filterInnovationsOnly
            />
          )}
          {section === 'categories' && (
            <AdminCategories
              categories={categories}
              mediaAssets={mediaAssets}
              photos={photos}
              projects={projects}
              onRefresh={refreshAll}
            />
          )}
          {section === 'gallery' && (
            <AdminGalleryAlbums
              mode="gallery"
              albums={albums}
              photos={photos}
              projects={projects}
              mediaAssets={mediaAssets}
              onRefresh={refreshAll}
            />
          )}
          {section === 'albums' && (
            <AdminGalleryAlbums
              mode="albums"
              albums={albums}
              photos={photos}
              projects={projects}
              mediaAssets={mediaAssets}
              onRefresh={refreshAll}
            />
          )}
          {section === 'media' && (
            <AdminMediaLibrary
              mediaAssets={mediaAssets}
              photos={photos}
              projects={projects}
              onRefresh={refreshAll}
            />
          )}
          {section === 'updates' && (
            <AdminUpdatesAnnouncements
              updates={updates}
              announcements={announcements}
              projects={projects}
              mediaAssets={mediaAssets}
              photos={photos}
              onRefresh={refreshAll}
            />
          )}
          {section === 'documents' && (
            <AdminDocuments documents={documents} projects={projects} onRefresh={refreshAll} />
          )}
          {section === 'content' && (
            <AdminContentSettings
              mode="content"
              settings={settings}
              mediaAssets={mediaAssets}
              photos={photos}
              projects={projects}
              onRefresh={refreshAll}
            />
          )}
          {section === 'chat-hub' && (
            <AdminChatSubscriptions
              plans={subscriptionPlans}
              members={memberSubscriptions}
              channels={chatChannels}
              onRefresh={refreshAll}
            />
          )}
          {section === 'inquiries' && (
            <AdminInquiries inquiries={inquiries} onRefresh={refreshAll} />
          )}
          {section === 'users' && (
            <AdminUsersPermissions users={users} permissions={permissions} onRefresh={refreshAll} />
          )}
          {section === 'logs' && <AdminActivityLogs logs={logs} />}
          {section === 'settings' && (
            <AdminContentSettings
              mode="settings"
              settings={settings}
              mediaAssets={mediaAssets}
              photos={photos}
              projects={projects}
              onRefresh={refreshAll}
            />
          )}
          {section === 'backup' && <AdminBackupRecovery onRefresh={refreshAll} />}
        </>
      )}
    </AdminLayout>
  );
};
