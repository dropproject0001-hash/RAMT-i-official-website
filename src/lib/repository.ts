import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  runTransaction,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import {
  safeId,
  slugify,
  type CategoryRecord,
  type ProjectRecord,
  type PublicationStatus,
  type AlbumRecord,
  type PhotoRecord,
  type UpdateRecord,
  type AnnouncementRecord,
  type DocumentRecord,
  type InquiryRecord,
  type SiteSettingsRecord,
  type UserAccountRecord,
  type PermissionRuleRecord,
  type ActivityLogRecord,
  type MediaAssetRecord,
  type AiUpdateRecord,
  type AiUpdateTargetType,
  type SubscriptionPlanRecord,
  type MemberSubscriptionRecord,
  type ChatChannelRecord,
  type ChatMessageRecord,
  type ProjectFileRecord,
  type ProjectFileVersionRecord,
  type ProjectAlbumEntryRecord,
  type ProjectTimelineEventRecord,
  type ProjectApprovalRequestRecord,
  type AiRoutingSettingsRecord,
  type SoftwareProductRecord,
  type SoftwareSourceRecord,
  type SoftwareReleaseRecord,
  type SoftwareUpdateJobRecord,
  type SoftwareNotificationRecord,
  type SoftwareSubscriptionRecord,
  type SoftwareReleaseChannel,
} from './types';
import { DEFAULT_CHAT_CHANNELS, DEFAULT_SUBSCRIPTION_PLANS } from './chatAndSubscriptions';
import {
  DEFAULT_VISUAL_CONFIG,
  parseVisualConfigJson,
  serializeVisualConfig,
  type VisualConfigDocRecord,
  type VisualRevisionRecord,
  type VisualSiteConfig,
} from './visualConfig';
import { chunkArray, isScheduledReleaseLive } from './hubUtils';
import {
  INITIAL_CATEGORIES,
  INITIAL_PROJECTS,
  INITIAL_ALBUMS,
  INITIAL_PHOTOS,
  INITIAL_UPDATES,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_SITE_SETTINGS,
  INITIAL_PERMISSIONS,
  EXECUTIVE_COLLECTION_PROJECT_ID,
  EXECUTIVE_COLLECTION_CATEGORY_ID,
  EXECUTIVE_COLLECTION_ALBUM,
  EXECUTIVE_COLLECTION_PHOTOS,
  EXECUTIVE_COLLECTION_VIDEOS,
  EXECUTIVE_COLLECTION_MEDIA_ASSETS,
  EXECUTIVE_COLLECTION_MEDIA,
} from './seedData';

function actor() {
  const user = auth.currentUser;
  return {
    uid: user?.uid || 'anonymous',
    email: user?.email || 'unknown',
  };
}

// Strip undefined keys because Firestore rejects undefined values
function cleanPayload<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function logActivity(
  action: string,
  entityType: string,
  summary: string,
  entityId?: string,
): Promise<void> {
  const current = actor();
  if (!current.uid || current.uid === 'anonymous') return;
  const id = safeId('log');
  try {
    await setDoc(doc(db, 'activity_logs', id), cleanPayload({
      action: action.slice(0, 80),
      entityType: entityType.slice(0, 60),
      entityId: entityId?.slice(0, 128),
      summary: summary.slice(0, 400),
      actorUid: current.uid,
      actorEmail: current.email.slice(0, 160),
      createdAt: serverTimestamp(),
    }));
  } catch (err) {
    console.warn('Activity log skipped:', err);
  }
}

// ─── One-Time Guarded Seed Initialization ───────────────────────────
export async function checkIsInitialized(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'system_meta', 'initialized'));
    return snap.exists() && snap.data()?.initialized === true;
  } catch (err) {
    console.warn('Init check warning:', err);
    return false;
  }
}

export async function seedInitialDatabase(): Promise<{ seeded: boolean; count: number }> {
  const current = actor();
  if (current.uid === 'anonymous') throw new Error('Authentication required to seed database.');

  const already = await checkIsInitialized();
  if (already) return { seeded: false, count: 0 };

  let count = 0;
  const batch = writeBatch(db);

  // Public site settings
  batch.set(
    doc(db, 'site_settings', 'public'),
    cleanPayload({
      ...INITIAL_SITE_SETTINGS,
      updatedBy: current.uid,
      updatedAt: serverTimestamp(),
    }),
  );
  count += 1;

  // Permissions matrix
  for (const perm of INITIAL_PERMISSIONS) {
    const { id, ...rest } = perm;
    batch.set(
      doc(db, 'permissions', id),
      cleanPayload({
        ...rest,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    count += 1;
  }

  // Categories (9)
  for (const cat of INITIAL_CATEGORIES) {
    const { id, ...rest } = cat;
    batch.set(
      doc(db, 'categories', id),
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    count += 1;
  }

  // Projects (9 Published)
  for (const proj of INITIAL_PROJECTS) {
    const { id, ...rest } = proj;
    batch.set(
      doc(db, 'projects', id),
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    count += 1;
  }

  // Albums
  for (const album of INITIAL_ALBUMS) {
    const { id, ...rest } = album;
    batch.set(
      doc(db, 'albums', id),
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    count += 1;
  }

  // Photos
  for (const photo of INITIAL_PHOTOS) {
    const { id, ...rest } = photo;
    batch.set(
      doc(db, 'photos', id),
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    count += 1;
  }

  // Updates
  for (const upd of INITIAL_UPDATES) {
    const { id, ...rest } = upd;
    batch.set(
      doc(db, 'updates', id),
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    count += 1;
  }

  // Announcements
  for (const ann of INITIAL_ANNOUNCEMENTS) {
    const { id, ...rest } = ann;
    batch.set(
      doc(db, 'announcements', id),
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    count += 1;
  }

  // Media Assets (Executive Collection showcase + demo video)
  for (const asset of EXECUTIVE_COLLECTION_MEDIA_ASSETS) {
    const { id, ...rest } = asset;
    batch.set(
      doc(db, 'media_assets', id),
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    count += 1;
  }

  // Mark sentinels
  batch.set(doc(db, 'system_meta', 'initialized'), {
    initialized: true,
    version: '1.0.0',
    initializedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'system_meta', 'exec_collection_v1'), {
    initialized: true,
    version: '1.0.0',
    initializedBy: current.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_meta/initialized');
  }

  await logActivity('seed', 'system', `Initialized hub with ${count} starter records across categories, projects, albums, photos, media assets, and updates.`, 'initialized');
  return { seeded: true, count };
}

/**
 * Idempotently attaches the 17-item AutoMotiveElectric Lab Pro Remastered Executive Edition
 * collection (16 images + 1 MP4 demo video) to an already-initialized Firestore database.
 */
export async function syncExecutiveEditionCollection(): Promise<{ synced: boolean; added: number }> {
  const current = actor();
  if (current.uid === 'anonymous') return { synced: false, added: 0 };

  const sentinelRef = doc(db, 'system_meta', 'exec_collection_v1');
  try {
    const sentinelSnap = await getDoc(sentinelRef);
    if (sentinelSnap.exists() && sentinelSnap.data()?.initialized === true) {
      return { synced: false, added: 0 };
    }
  } catch (err) {
    console.warn('Executive collection sentinel check warning:', err);
  }

  let added = 0;
  const batch = writeBatch(db);

  // Update category cover & description if category exists
  const catRef = doc(db, 'categories', EXECUTIVE_COLLECTION_CATEGORY_ID);
  const catSnap = await getDoc(catRef);
  if (catSnap.exists()) {
    batch.update(catRef, {
      coverUrl: EXECUTIVE_COLLECTION_MEDIA.bannerFlagship,
      description: 'Flagship executive edition of AutoMotiveElectric Lab Pro (RAMTi Electrical Lab Pro) with upgraded instrumentation, PCB Vision, 3D Digital Twin, OpenDIAG ESP32-S3, and workshop workflows.',
      updatedBy: current.uid,
      updatedAt: serverTimestamp(),
    });
    added += 1;
  } else {
    const fallbackCat = INITIAL_CATEGORIES.find((c) => c.id === EXECUTIVE_COLLECTION_CATEGORY_ID);
    if (fallbackCat) {
      const { id, ...rest } = fallbackCat;
      batch.set(
        catRef,
        cleanPayload({
          ...rest,
          createdBy: current.uid,
          updatedBy: current.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      added += 1;
    }
  }

  // Update project banner/thumbnail & append video demo without overwriting existing videos
  const projRef = doc(db, 'projects', EXECUTIVE_COLLECTION_PROJECT_ID);
  const projSnap = await getDoc(projRef);
  if (projSnap.exists()) {
    const existingData = projSnap.data() as ProjectRecord;
    const existingVideos = Array.isArray(existingData.videos) ? existingData.videos : [];
    const mergedVideos = [...existingVideos];
    for (const v of EXECUTIVE_COLLECTION_VIDEOS) {
      if (!mergedVideos.some((ev) => ev.url === v.url)) {
        mergedVideos.push(v);
      }
    }
    batch.update(projRef, {
      bannerUrl: EXECUTIVE_COLLECTION_MEDIA.bannerFlagship,
      thumbnailUrl: EXECUTIVE_COLLECTION_MEDIA.bannerFlagship,
      videos: mergedVideos.slice(0, 8),
      updatedBy: current.uid,
      updatedAt: serverTimestamp(),
    });
    added += 1;
  } else {
    const fallbackProj = INITIAL_PROJECTS.find((p) => p.id === EXECUTIVE_COLLECTION_PROJECT_ID);
    if (fallbackProj) {
      const { id, ...rest } = fallbackProj;
      batch.set(
        projRef,
        cleanPayload({
          ...rest,
          createdBy: current.uid,
          updatedBy: current.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      added += 1;
    }
  }

  // Create dedicated album if missing
  const albumRef = doc(db, 'albums', EXECUTIVE_COLLECTION_ALBUM.id);
  const albumSnap = await getDoc(albumRef);
  if (!albumSnap.exists()) {
    const { id, ...rest } = EXECUTIVE_COLLECTION_ALBUM;
    batch.set(
      albumRef,
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    added += 1;
  }

  // Create missing photos (16 images)
  for (const photo of EXECUTIVE_COLLECTION_PHOTOS) {
    const { id, ...rest } = photo;
    const photoRef = doc(db, 'photos', id);
    const snap = await getDoc(photoRef);
    if (!snap.exists()) {
      batch.set(
        photoRef,
        cleanPayload({
          ...rest,
          createdBy: current.uid,
          updatedBy: current.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      added += 1;
    }
  }

  // Create missing media library assets (16 images + 1 video)
  for (const asset of EXECUTIVE_COLLECTION_MEDIA_ASSETS) {
    const { id, ...rest } = asset;
    const assetRef = doc(db, 'media_assets', id);
    const snap = await getDoc(assetRef);
    if (!snap.exists()) {
      batch.set(
        assetRef,
        cleanPayload({
          ...rest,
          createdBy: current.uid,
          updatedBy: current.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
      added += 1;
    }
  }

  batch.set(sentinelRef, {
    initialized: true,
    version: '1.0.0',
    initializedBy: current.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_meta/exec_collection_v1');
  }

  await logActivity(
    'sync',
    'album',
    `Synced AutoMotiveElectric Lab Pro Remastered Executive Edition collection (16 images + 1 demo video, ${added} updates).`,
    EXECUTIVE_COLLECTION_ALBUM.id,
  );
  return { synced: true, added };
}

// ─── Public Read-Only Queries (Strictly Published / Public) ──────────
export async function getPublicSiteSettings(): Promise<SiteSettingsRecord> {
  try {
    const snap = await getDoc(doc(db, 'site_settings', 'public'));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as SiteSettingsRecord) };
    }
  } catch (err) {
    console.warn('Public settings fallback used:', err);
  }
  return {
    id: 'public',
    ...INITIAL_SITE_SETTINGS,
    updatedBy: 'default',
  };
}

export async function listPublicCategories(): Promise<CategoryRecord[]> {
  try {
    const q = query(collection(db, 'categories'), orderBy('order', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryRecord, 'id'>) }));
  } catch (err) {
    console.warn('Public categories query error:', err);
    return [];
  }
}

export async function listPublicProjects(): Promise<ProjectRecord[]> {
  try {
    const q = query(
      collection(db, 'projects'),
      where('publicationStatus', '==', 'published'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectRecord, 'id'>) }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (err) {
    console.warn('Public projects query error:', err);
    return [];
  }
}

export async function getPublicProjectBySlug(slug: string): Promise<ProjectRecord | null> {
  try {
    const q = query(
      collection(db, 'projects'),
      where('publicationStatus', '==', 'published'),
      where('slug', '==', slug),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<ProjectRecord, 'id'>) };
  } catch (err) {
    console.warn('Public project slug query error:', err);
    return null;
  }
}

export async function listPublicAlbums(projectId?: string): Promise<AlbumRecord[]> {
  try {
    const constraints = [
      where('publicationStatus', '==', 'published'),
      where('visibility', '==', 'public'),
    ];
    if (projectId) constraints.push(where('projectId', '==', projectId));
    const q = query(collection(db, 'albums'), ...constraints, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlbumRecord, 'id'>) }));
  } catch (err) {
    console.warn('Public albums query error:', err);
    return [];
  }
}

export async function listPublicPhotos(albumId?: string): Promise<PhotoRecord[]> {
  try {
    const constraints = [
      where('publicationStatus', '==', 'published'),
      where('visibility', '==', 'public'),
    ];
    if (albumId) constraints.push(where('albumId', '==', albumId));
    const q = query(collection(db, 'photos'), ...constraints, limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoRecord, 'id'>) }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (err) {
    console.warn('Public photos query error:', err);
    return [];
  }
}

export async function listPublicUpdates(projectId?: string): Promise<UpdateRecord[]> {
  try {
    const constraints = [where('publicationStatus', '==', 'published')];
    if (projectId) constraints.push(where('projectId', '==', projectId));
    const q = query(collection(db, 'updates'), ...constraints, limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<UpdateRecord, 'id'>) }))
      .filter((u) => isScheduledReleaseLive(u.publicationStatus, u.scheduledDate));
  } catch (err) {
    console.warn('Public updates query error:', err);
    return [];
  }
}

export async function getPublicCatalogForSearch(): Promise<{
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  albums: AlbumRecord[];
  documents: DocumentRecord[];
}> {
  const [projects, updates, albums, documents] = await Promise.all([
    listPublicProjects(),
    listPublicUpdates(),
    listPublicAlbums(),
    listPublicDocuments(),
  ]);
  return { projects, updates, albums, documents };
}

export async function listPublicAnnouncements(): Promise<AnnouncementRecord[]> {
  try {
    const q = query(
      collection(db, 'announcements'),
      where('publicationStatus', '==', 'published'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) }));
  } catch (err) {
    console.warn('Public announcements query error:', err);
    return [];
  }
}

export async function listPublicDocuments(projectId?: string): Promise<DocumentRecord[]> {
  try {
    const constraints = [
      where('publicationStatus', '==', 'published'),
      where('visibility', '==', 'public'),
    ];
    if (projectId) constraints.push(where('projectId', '==', projectId));
    const q = query(collection(db, 'documents'), ...constraints, limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentRecord, 'id'>) }));
  } catch (err) {
    console.warn('Public documents query error:', err);
    return [];
  }
}

export async function submitPublicInquiry(data: {
  name: string;
  email: string;
  subject: string;
  projectRef?: string;
  message: string;
}): Promise<string> {
  const id = safeId('inq');
  try {
    await setDoc(
      doc(db, 'inquiries', id),
      cleanPayload({
        name: data.name.trim().slice(0, 120),
        email: data.email.trim().slice(0, 160),
        subject: data.subject.trim().slice(0, 180),
        projectRef: data.projectRef?.trim().slice(0, 140) || '',
        message: data.message.trim().slice(0, 3000),
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `inquiries/${id}`);
  }
}

// ─── Admin Full CRUD Queries (Super Admin Only) ─────────────────────
export async function adminListProjects(): Promise<ProjectRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'projects'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectRecord, 'id'>) }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'projects');
  }
}

export async function adminSaveProject(
  input: Partial<ProjectRecord> & { title: string; categoryId: string; categoryName: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const slug = slugify(input.slug || input.title);
  const id = existingId || slug || safeId('proj');
  const docRef = doc(db, 'projects', id);
  const basePayload = cleanPayload({
    title: input.title.trim().slice(0, 140),
    slug,
    tagline: (input.tagline || '').slice(0, 200),
    shortDescription: (input.shortDescription || '').slice(0, 400),
    fullDescription: (input.fullDescription || '').slice(0, 8000),
    categoryId: input.categoryId,
    categoryName: input.categoryName.slice(0, 120),
    developmentStatus: input.developmentStatus || 'In Development',
    publicationStatus: input.publicationStatus || 'draft',
    featured: Boolean(input.featured),
    innovationHighlight: Boolean(input.innovationHighlight),
    versionLabel: (input.versionLabel || '').slice(0, 60),
    year: (input.year || '2026').slice(0, 20),
    logoUrl: (input.logoUrl || '').slice(0, 1000),
    bannerUrl: (input.bannerUrl || '').slice(0, 1000),
    thumbnailUrl: (input.thumbnailUrl || input.bannerUrl || '').slice(0, 1000),
    objectives: (input.objectives || []).slice(0, 20),
    features: (input.features || []).slice(0, 30),
    specs: (input.specs || []).slice(0, 30),
    milestones: (input.milestones || []).slice(0, 30),
    videos: (input.videos || []).slice(0, 8),
    internalNotes: (input.internalNotes || '').slice(0, 3000),
    order: typeof input.order === 'number' ? input.order : 10,
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    if (existingId) {
      await updateDoc(docRef, basePayload);
      await logActivity('update', 'project', `Updated project "${input.title}" (${input.publicationStatus || 'draft'})`, id);
    } else {
      await setDoc(docRef, {
        ...basePayload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'project', `Created project "${input.title}"`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `projects/${id}`);
  }
}

export async function adminDeleteProject(id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', id));
    await logActivity('delete', 'project', `Deleted project "${title}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `projects/${id}`);
  }
}

export async function adminBulkUpdateProjectStatus(
  ids: string[],
  publicationStatus: PublicationStatus,
): Promise<number> {
  const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return 0;
  const current = actor();
  const chunks = chunkArray(uniqueIds, 400);
  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'projects', id), {
          publicationStatus,
          updatedBy: current.uid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await logActivity(
      'bulk_update',
      'project',
      `Set ${uniqueIds.length} project${uniqueIds.length === 1 ? '' : 's'} to "${publicationStatus}"`,
    );
    return uniqueIds.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'projects');
  }
}

export async function adminReorderProjects(
  items: Array<{ id: string; order: number }>,
): Promise<void> {
  const validItems = items.filter((item) => item.id.trim().length > 0);
  if (validItems.length === 0) return;
  const current = actor();
  const chunks = chunkArray(validItems, 400);
  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        const safeOrder = Math.min(10000, Math.max(0, Math.round(item.order)));
        batch.update(doc(db, 'projects', item.id), {
          order: safeOrder,
          updatedBy: current.uid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await logActivity(
      'reorder',
      'project',
      `Reordered ${validItems.length} project${validItems.length === 1 ? '' : 's'}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'projects');
  }
}

export async function adminListCategories(): Promise<CategoryRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'categories'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryRecord, 'id'>) }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }
}

export async function adminSaveCategory(
  input: Partial<CategoryRecord> & { name: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const slug = slugify(input.slug || input.name);
  const id = existingId || `cat-${slug}`.slice(0, 120);
  const payload = cleanPayload({
    name: input.name.trim().slice(0, 120),
    slug,
    description: (input.description || '').slice(0, 600),
    coverUrl: (input.coverUrl || '').slice(0, 1000),
    logoUrl: (input.logoUrl || '').slice(0, 1000),
    order: typeof input.order === 'number' ? input.order : 10,
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'categories', id), payload);
      await logActivity('update', 'category', `Updated category "${input.name}"`, id);
    } else {
      await setDoc(doc(db, 'categories', id), {
        ...payload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'category', `Created category "${input.name}"`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `categories/${id}`);
  }
}

export async function adminDeleteCategory(id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', id));
    await logActivity('delete', 'category', `Removed category "${name}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
  }
}

export async function adminListAlbums(): Promise<AlbumRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'albums'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlbumRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'albums');
  }
}

export async function adminSaveAlbum(
  input: Partial<AlbumRecord> & { title: string; projectId: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || safeId('album');
  const payload = cleanPayload({
    title: input.title.trim().slice(0, 140),
    description: (input.description || '').slice(0, 1000),
    projectId: input.projectId,
    projectTitle: (input.projectTitle || '').slice(0, 140),
    coverUrl: (input.coverUrl || '').slice(0, 1000),
    visibility: input.visibility || 'public',
    publicationStatus: input.publicationStatus || 'draft',
    featured: Boolean(input.featured),
    photoCount: typeof input.photoCount === 'number' ? input.photoCount : 0,
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'albums', id), payload);
      await logActivity('update', 'album', `Updated album "${input.title}"`, id);
    } else {
      await setDoc(doc(db, 'albums', id), {
        ...payload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'album', `Created album "${input.title}"`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `albums/${id}`);
  }
}

export async function adminDeleteAlbum(id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'albums', id));
    await logActivity('delete', 'album', `Deleted album "${title}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `albums/${id}`);
  }
}

export async function adminListPhotos(albumId?: string): Promise<PhotoRecord[]> {
  try {
    const q = albumId
      ? query(collection(db, 'photos'), where('albumId', '==', albumId), limit(250))
      : query(collection(db, 'photos'), limit(300));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoRecord, 'id'>) }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'photos');
  }
}

export async function adminSavePhoto(
  input: Partial<PhotoRecord> & { albumId: string; projectId: string; url: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || safeId('photo');
  const cleanSha =
    input.sha256 && /^[a-f0-9]{64}$/i.test(input.sha256.trim())
      ? input.sha256.trim().toLowerCase()
      : undefined;
  const payload = cleanPayload({
    albumId: input.albumId,
    projectId: input.projectId,
    url: input.url.slice(0, 1000),
    thumbnailUrl: (input.thumbnailUrl || input.url).slice(0, 1000),
    storagePath: (input.storagePath || '').slice(0, 500),
    thumbnailStoragePath: input.thumbnailStoragePath ? input.thumbnailStoragePath.slice(0, 500) : undefined,
    sha256: cleanSha,
    caption: (input.caption || '').slice(0, 400),
    altText: (input.altText || input.caption || 'Project photograph').slice(0, 240),
    mimeType: (input.mimeType || 'image/webp').slice(0, 80),
    sizeBytes: input.sizeBytes,
    width: input.width,
    height: input.height,
    order: typeof input.order === 'number' ? input.order : 0,
    visibility: input.visibility || 'public',
    publicationStatus: input.publicationStatus || 'published',
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'photos', id), payload);
    } else {
      await setDoc(doc(db, 'photos', id), {
        ...payload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
      await logActivity('upload', 'photo', `Added photograph to album ${input.albumId}`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `photos/${id}`);
  }
}

export async function adminSavePhotoWithAlbumCount(
  input: Partial<PhotoRecord> & { albumId: string; projectId: string; url: string },
): Promise<{ id: string; nextPhotoCount: number; coverUpdated: boolean }> {
  const current = actor();
  const id = safeId('photo');
  const photoRef = doc(db, 'photos', id);
  const albumRef = doc(db, 'albums', input.albumId);
  const cleanSha =
    input.sha256 && /^[a-f0-9]{64}$/i.test(input.sha256.trim())
      ? input.sha256.trim().toLowerCase()
      : undefined;

  try {
    const result = await runTransaction(db, async (tx) => {
      const albumSnap = await tx.get(albumRef);
      const albumData = albumSnap.exists() ? (albumSnap.data() as Partial<AlbumRecord>) : null;
      const currentCount =
        typeof albumData?.photoCount === 'number' && Number.isFinite(albumData.photoCount)
          ? Math.max(0, Math.round(albumData.photoCount))
          : 0;
      const nextCount = Math.min(10000, currentCount + 1);
      const orderVal =
        typeof input.order === 'number' && Number.isFinite(input.order) && input.order >= 0
          ? Math.min(10000, Math.round(input.order))
          : nextCount;

      const photoPayload = cleanPayload({
        albumId: input.albumId,
        projectId: input.projectId,
        url: input.url.slice(0, 1000),
        thumbnailUrl: (input.thumbnailUrl || input.url).slice(0, 1000),
        storagePath: (input.storagePath || '').slice(0, 500),
        thumbnailStoragePath: input.thumbnailStoragePath ? input.thumbnailStoragePath.slice(0, 500) : undefined,
        sha256: cleanSha,
        caption: (input.caption || '').slice(0, 400),
        altText: (input.altText || input.caption || 'Project photograph').slice(0, 240),
        mimeType: (input.mimeType || 'image/webp').slice(0, 80),
        sizeBytes: input.sizeBytes,
        width: input.width,
        height: input.height,
        order: orderVal,
        visibility: input.visibility || albumData?.visibility || 'private',
        publicationStatus: input.publicationStatus || albumData?.publicationStatus || 'draft',
        createdBy: current.uid,
        updatedBy: current.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(photoRef, photoPayload);

      let coverUpdated = false;
      if (albumSnap.exists() && albumData) {
        const nextCover =
          albumData.coverUrl && albumData.coverUrl.trim()
            ? albumData.coverUrl
            : input.url.slice(0, 1000);
        coverUpdated = nextCover !== (albumData.coverUrl || '');
        tx.update(albumRef, {
          photoCount: nextCount,
          coverUrl: nextCover,
          updatedBy: current.uid,
          updatedAt: serverTimestamp(),
        });
      }

      return { id, nextPhotoCount: nextCount, coverUpdated };
    });

    await logActivity('upload', 'photo', `Added photograph to album ${input.albumId}`, result.id);
    return result;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `photos/${id}`);
  }
}

export async function adminDeletePhoto(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'photos', id));
    await logActivity('delete', 'photo', `Deleted photograph ${id}`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `photos/${id}`);
  }
}

export async function adminDeletePhotoWithAlbumCount(
  id: string,
): Promise<{ storagePath?: string; thumbnailStoragePath?: string; albumId?: string }> {
  const current = actor();
  const photoRef = doc(db, 'photos', id);
  try {
    const info = await runTransaction(db, async (tx) => {
      const photoSnap = await tx.get(photoRef);
      if (!photoSnap.exists()) return {};
      const data = photoSnap.data() as Partial<PhotoRecord>;
      const albumId = data.albumId;
      let albumSnap = null;
      if (albumId) {
        albumSnap = await tx.get(doc(db, 'albums', albumId));
      }
      tx.delete(photoRef);
      if (albumId && albumSnap && albumSnap.exists()) {
        const albumData = albumSnap.data() as Partial<AlbumRecord>;
        const prevCount =
          typeof albumData.photoCount === 'number' && Number.isFinite(albumData.photoCount)
            ? Math.max(0, Math.round(albumData.photoCount))
            : 1;
        tx.update(doc(db, 'albums', albumId), {
          photoCount: Math.max(0, prevCount - 1),
          updatedBy: current.uid,
          updatedAt: serverTimestamp(),
        });
      }
      return {
        storagePath: data.storagePath,
        thumbnailStoragePath: data.thumbnailStoragePath,
        albumId,
      };
    });
    await logActivity('delete', 'photo', `Deleted photograph ${id}`, id);
    return info;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `photos/${id}`);
  }
}

export async function adminReorderPhotos(
  items: Array<{ id: string; order: number }>,
): Promise<void> {
  const validItems = items.filter((item) => item.id.trim().length > 0);
  if (validItems.length === 0) return;
  const current = actor();
  const chunks = chunkArray(validItems, 400);
  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const item of chunk) {
        const safeOrder = Math.min(10000, Math.max(0, Math.round(item.order)));
        batch.update(doc(db, 'photos', item.id), {
          order: safeOrder,
          updatedBy: current.uid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await logActivity(
      'reorder',
      'photo',
      `Reordered ${validItems.length} photograph${validItems.length === 1 ? '' : 's'}`,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'photos');
  }
}

export async function adminListUpdates(): Promise<UpdateRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'updates'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UpdateRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'updates');
  }
}

export async function adminSaveUpdate(
  input: Partial<UpdateRecord> & { title: string; projectId: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || safeId('upd');
  const payload = cleanPayload({
    title: input.title.trim().slice(0, 180),
    projectId: input.projectId,
    projectTitle: (input.projectTitle || '').slice(0, 140),
    updateCategory: (input.updateCategory || 'Engineering').slice(0, 80),
    summary: (input.summary || '').slice(0, 400),
    content: (input.content || '').slice(0, 8000),
    displayDate: (input.displayDate || new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })).slice(0, 40),
    scheduledDate: (input.scheduledDate || '').slice(0, 40),
    attachments: (input.attachments || []).slice(0, 12),
    milestones: (input.milestones || []).slice(0, 15),
    publicationStatus: input.publicationStatus || 'draft',
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'updates', id), payload);
      await logActivity('update', 'update', `Updated journal entry "${input.title}"`, id);
    } else {
      await setDoc(doc(db, 'updates', id), {
        ...payload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'update', `Created journal entry "${input.title}"`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `updates/${id}`);
  }
}

export async function adminDeleteUpdate(id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'updates', id));
    await logActivity('delete', 'update', `Deleted journal entry "${title}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `updates/${id}`);
  }
}

export async function adminListAnnouncements(): Promise<AnnouncementRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'announcements'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AnnouncementRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'announcements');
  }
}

export async function adminSaveAnnouncement(
  input: Partial<AnnouncementRecord> & { title: string; body: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || safeId('ann');
  const payload = cleanPayload({
    title: input.title.trim().slice(0, 160),
    body: input.body.trim().slice(0, 1200),
    displayDate: (input.displayDate || new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })).slice(0, 40),
    linkUrl: (input.linkUrl || '').slice(0, 500),
    publicationStatus: input.publicationStatus || 'draft',
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'announcements', id), payload);
      await logActivity('update', 'announcement', `Updated announcement "${input.title}"`, id);
    } else {
      await setDoc(doc(db, 'announcements', id), {
        ...payload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'announcement', `Created announcement "${input.title}"`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `announcements/${id}`);
  }
}

export async function adminDeleteAnnouncement(id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
    await logActivity('delete', 'announcement', `Deleted announcement "${title}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
}

export async function adminListDocuments(): Promise<DocumentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'documents'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'documents');
  }
}

export async function adminSaveDocument(
  input: Partial<DocumentRecord> & { title: string; projectId: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || safeId('doc');
  const payload = cleanPayload({
    title: input.title.trim().slice(0, 180),
    description: (input.description || '').slice(0, 1000),
    projectId: input.projectId,
    projectTitle: (input.projectTitle || '').slice(0, 140),
    docType: (input.docType || 'Specification').slice(0, 80),
    fileName: (input.fileName || '').slice(0, 240),
    mimeType: (input.mimeType || 'application/pdf').slice(0, 120),
    sizeBytes: input.sizeBytes,
    fileUrl: (input.fileUrl || '').slice(0, 1000),
    storagePath: (input.storagePath || '').slice(0, 500),
    visibility: input.visibility || 'private',
    publicationStatus: input.publicationStatus || 'private',
    allowedEmails: (input.allowedEmails || []).slice(0, 30),
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'documents', id), payload);
      await logActivity('update', 'document', `Updated document "${input.title}" (${input.visibility || 'private'})`, id);
    } else {
      await setDoc(doc(db, 'documents', id), {
        ...payload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'document', `Added document "${input.title}" (${input.visibility || 'private'})`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `documents/${id}`);
  }
}

export async function adminDeleteDocument(id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'documents', id));
    await logActivity('delete', 'document', `Deleted document "${title}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `documents/${id}`);
  }
}

export async function adminListInquiries(): Promise<InquiryRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'inquiries'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InquiryRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'inquiries');
  }
}

export async function adminUpdateInquiryStatus(id: string, status: InquiryRecord['status']): Promise<void> {
  try {
    await updateDoc(doc(db, 'inquiries', id), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logActivity('update', 'inquiry', `Marked inquiry ${id} as ${status}`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `inquiries/${id}`);
  }
}

export async function adminDeleteInquiry(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'inquiries', id));
    await logActivity('delete', 'inquiry', `Deleted inquiry ${id}`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `inquiries/${id}`);
  }
}

export async function adminSaveSiteSettings(settings: SiteSettingsRecord, settingId = 'public'): Promise<void> {
  const current = actor();
  const payload = cleanPayload({
    brandName: settings.brandName.trim().slice(0, 100),
    heroTitle: (settings.heroTitle || '').slice(0, 180),
    heroSubtitle: (settings.heroSubtitle || '').slice(0, 500),
    heroBannerUrl: (settings.heroBannerUrl || '').slice(0, 1000),
    hubIntroTitle: (settings.hubIntroTitle || '').slice(0, 180),
    hubIntroBody: (settings.hubIntroBody || '').slice(0, 2000),
    aboutTitle: (settings.aboutTitle || '').slice(0, 180),
    aboutBody: (settings.aboutBody || '').slice(0, 4000),
    techPillars: (settings.techPillars || []).slice(0, 8),
    contactEmail: (settings.contactEmail || '').slice(0, 160),
    contactPhone: (settings.contactPhone || '').slice(0, 80),
    location: (settings.location || '').slice(0, 160),
    socialLinks: (settings.socialLinks || []).slice(0, 10),
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'site_settings', settingId), payload);
    await logActivity('update', 'site_settings', `Updated website configuration (${settingId})`, settingId);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `site_settings/${settingId}`);
  }
}

export async function adminListUsers(): Promise<UserAccountRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserAccountRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function adminSaveUser(
  input: Partial<UserAccountRecord> & { email: string; displayName: string },
  existingId?: string,
): Promise<string> {
  const id = existingId || input.uid || safeId('usr');
  const payload = cleanPayload({
    uid: id,
    email: input.email.trim().slice(0, 160),
    displayName: input.displayName.trim().slice(0, 120),
    photoUrl: (input.photoUrl || '').slice(0, 600),
    role: input.role || 'viewer',
    status: input.status || 'active',
    notes: (input.notes || '').slice(0, 500),
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', id), payload);
      await logActivity('update', 'user', `Updated user access for ${input.email} (${input.role})`, id);
    } else {
      await setDoc(doc(db, 'users', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'user', `Added user access record for ${input.email}`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `users/${id}`);
  }
}

export async function adminDeleteUser(id: string, email: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', id));
    await logActivity('delete', 'user', `Removed user record ${email}`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${id}`);
  }
}

export async function adminListPermissions(): Promise<PermissionRuleRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'permissions'), limit(20)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PermissionRuleRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'permissions');
  }
}

export async function adminListActivityLogs(): Promise<ActivityLogRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogRecord, 'id'>) }));
  } catch (err) {
    // Fallback without orderBy if index isn't built yet
    try {
      const snap = await getDocs(query(collection(db, 'activity_logs'), limit(100)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogRecord, 'id'>) }));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, 'activity_logs');
    }
  }
}

// ─── Media Assets Repository ──────────────────────────────────────────
export async function adminListMediaAssets(): Promise<MediaAssetRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'media_assets'), limit(250)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MediaAssetRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'media_assets');
  }
}

export async function adminSaveMediaAsset(
  input: Partial<MediaAssetRecord> & { label: string; kind: MediaAssetRecord['kind']; url: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || safeId('asset');
  const cleanSha =
    input.sha256 && /^[a-f0-9]{64}$/i.test(input.sha256.trim())
      ? input.sha256.trim().toLowerCase()
      : undefined;
  const payload = cleanPayload({
    label: input.label.trim().slice(0, 140),
    kind: input.kind,
    url: input.url.slice(0, 1000),
    thumbnailUrl: (input.thumbnailUrl || input.url).slice(0, 1000),
    storagePath: (input.storagePath || '').slice(0, 500),
    thumbnailStoragePath: input.thumbnailStoragePath ? input.thumbnailStoragePath.slice(0, 500) : undefined,
    sha256: cleanSha,
    mimeType: (input.mimeType || 'image/webp').slice(0, 100),
    sizeBytes: input.sizeBytes,
    projectId: (input.projectId || '').slice(0, 120),
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'media_assets', id), payload);
      await logActivity('update', 'media_asset', `Updated media asset "${input.label}"`, id);
    } else {
      await setDoc(doc(db, 'media_assets', id), {
        ...payload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
      await logActivity('upload', 'media_asset', `Added media asset "${input.label}" (${input.kind})`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `media_assets/${id}`);
  }
}

export async function adminDeleteMediaAsset(id: string, label: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'media_assets', id));
    await logActivity('delete', 'media_asset', `Deleted media asset "${label}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `media_assets/${id}`);
  }
}

// ─── Backup Export / Restore Snapshot ────────────────────────────────
export async function adminExportBackupSnapshot(): Promise<Record<string, unknown>> {
  const [categories, projects, albums, photos, updates, announcements, documents, mediaAssets, siteSettings] = await Promise.all([
    adminListCategories(),
    adminListProjects(),
    adminListAlbums(),
    adminListPhotos(),
    adminListUpdates(),
    adminListAnnouncements(),
    adminListDocuments(),
    adminListMediaAssets(),
    getPublicSiteSettings(),
  ]);
  await logActivity('export', 'backup', `Exported JSON backup snapshot (${projects.length} projects, ${albums.length} albums, ${photos.length} photos).`);
  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: '1.1.0',
    collections: {
      categories,
      projects,
      albums,
      photos,
      updates,
      announcements,
      documents,
      media_assets: mediaAssets,
      site_settings: { public: siteSettings },
    },
  };
}

// ─── Super Admin Visual Customization (Draft / Published / Revisions) ─
export async function getPublishedVisualConfig(): Promise<{
  config: VisualSiteConfig;
  revisionNumber: number;
  label: string;
  hasRemote: boolean;
}> {
  try {
    const snap = await getDoc(doc(db, 'visual_configs', 'published'));
    if (snap.exists()) {
      const data = snap.data() as Omit<VisualConfigDocRecord, 'id'>;
      return {
        config: parseVisualConfigJson(data.configJson),
        revisionNumber: typeof data.revisionNumber === 'number' ? data.revisionNumber : 1,
        label: data.label || 'Published Theme',
        hasRemote: true,
      };
    }
  } catch (err) {
    console.warn('Published visual config fallback used:', err);
  }
  return {
    config: DEFAULT_VISUAL_CONFIG,
    revisionNumber: 0,
    label: DEFAULT_VISUAL_CONFIG.presetName,
    hasRemote: false,
  };
}

export async function adminGetVisualEditorState(): Promise<{
  draft: VisualSiteConfig;
  published: VisualSiteConfig;
  draftRevisionNumber: number;
  publishedRevisionNumber: number;
  hasDraftDoc: boolean;
  revisions: VisualRevisionRecord[];
}> {
  try {
    const [draftSnap, pubSnap, revSnap] = await Promise.all([
      getDoc(doc(db, 'visual_configs', 'draft')),
      getDoc(doc(db, 'visual_configs', 'published')),
      getDocs(query(collection(db, 'visual_revisions'), orderBy('revisionNumber', 'desc'), limit(25))),
    ]);

    const publishedData = pubSnap.exists()
      ? (pubSnap.data() as Omit<VisualConfigDocRecord, 'id'>)
      : null;
    const published = publishedData
      ? parseVisualConfigJson(publishedData.configJson)
      : DEFAULT_VISUAL_CONFIG;
    const publishedRevisionNumber = publishedData?.revisionNumber ?? 0;

    const draftData = draftSnap.exists()
      ? (draftSnap.data() as Omit<VisualConfigDocRecord, 'id'>)
      : null;
    const draft = draftData
      ? parseVisualConfigJson(draftData.configJson)
      : published;
    const draftRevisionNumber = draftData?.revisionNumber ?? publishedRevisionNumber;

    const revisions = revSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<VisualRevisionRecord, 'id'>),
    }));

    return {
      draft,
      published,
      draftRevisionNumber,
      publishedRevisionNumber,
      hasDraftDoc: draftSnap.exists(),
      revisions,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'visual_configs');
  }
}

export async function adminSaveDraftVisualConfig(
  config: VisualSiteConfig,
  label: string,
  revisionNumber: number,
): Promise<void> {
  const current = actor();
  if (current.uid === 'anonymous') {
    throw new Error('Authentication required to save visual draft.');
  }
  const configJson = serializeVisualConfig(config);
  try {
    await setDoc(doc(db, 'visual_configs', 'draft'), {
      schemaVersion: 1,
      status: 'draft',
      label: (label.trim() || config.presetName || 'Draft Theme').slice(0, 120),
      revisionNumber: Math.max(0, Math.round(revisionNumber)),
      configJson,
      updatedBy: current.uid,
      updatedAt: serverTimestamp(),
    });
    await logActivity('save_draft', 'visual_config', `Saved visual editor draft "${label || config.presetName}"`, 'draft');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'visual_configs/draft');
  }
}

export async function adminPublishVisualConfig(
  config: VisualSiteConfig,
  nextRevisionNumber: number,
  label: string,
  summary: string,
): Promise<string> {
  const current = actor();
  if (current.uid === 'anonymous' || !current.email || current.email === 'unknown') {
    throw new Error('Verified Super Admin authentication required to publish visual changes.');
  }
  const configJson = serializeVisualConfig(config);
  const safeRev = Math.max(1, Math.round(nextRevisionNumber));
  const safeLabel = (label.trim() || config.presetName || `Revision ${safeRev}`).slice(0, 120);
  const safeSummary = (summary.trim() || `Published visual layout revision ${safeRev}`).slice(0, 300);
  const revId = safeId(`rev-${safeRev}`);

  try {
    const batch = writeBatch(db);
    // Keep draft and published synchronized on publish
    batch.set(doc(db, 'visual_configs', 'draft'), {
      schemaVersion: 1,
      status: 'draft',
      label: safeLabel,
      revisionNumber: safeRev,
      configJson,
      updatedBy: current.uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'visual_configs', 'published'), {
      schemaVersion: 1,
      status: 'published',
      label: safeLabel,
      revisionNumber: safeRev,
      configJson,
      updatedBy: current.uid,
      updatedAt: serverTimestamp(),
      publishedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'visual_revisions', revId), {
      revisionNumber: safeRev,
      label: safeLabel,
      summary: safeSummary,
      configJson,
      publishedBy: current.uid,
      publishedByEmail: current.email.slice(0, 160),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    await logActivity('publish', 'visual_config', `Published visual revision v${safeRev}: ${safeSummary}`, revId);
    return revId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'visual_configs/published');
  }
}

/* ─── Three-Tier AI Intelligent Update Management ───────────────────── */

export async function adminListAiUpdateRecords(): Promise<AiUpdateRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'ai_update_records'), orderBy('createdAt', 'desc'), limit(200)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiUpdateRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'ai_update_records');
  }
}

export async function adminSaveAiUpdateRecord(
  input: Omit<AiUpdateRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'> & { id?: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || input.id || safeId('aiupd');
  const payload = cleanPayload({
    fingerprint: input.fingerprint.slice(0, 160),
    title: input.title.trim().slice(0, 180),
    targetProjectId: input.targetProjectId.slice(0, 128),
    targetProjectTitle: (input.targetProjectTitle || 'Unassigned').slice(0, 140),
    targetEntityType: input.targetEntityType,
    targetEntityId: input.targetEntityId ? input.targetEntityId.slice(0, 128) : undefined,
    sourceType: input.sourceType,
    sourceRef: (input.sourceRef || '').slice(0, 240),
    responsibleTier: input.responsibleTier,
    classification: input.classification,
    approvalStatus: input.approvalStatus,
    scopeCheck: input.scopeCheck,
    summary: (input.summary || '').slice(0, 500),
    rationale: (input.rationale || '').slice(0, 1000),
    originalSnapshotJson: input.originalSnapshotJson ? input.originalSnapshotJson.slice(0, 20000) : undefined,
    proposedPatchJson: (input.proposedPatchJson || '{}').slice(0, 20000),
    errorDetails: input.errorDetails ? input.errorDetails.slice(0, 1000) : undefined,
    stagedDraftId: input.stagedDraftId ? input.stagedDraftId.slice(0, 128) : undefined,
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    if (existingId) {
      await updateDoc(doc(db, 'ai_update_records', id), payload);
    } else {
      await setDoc(doc(db, 'ai_update_records', id), {
        ...payload,
        createdBy: current.uid,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      `ai_update_records/${id}`,
    );
  }
}

export async function adminDeleteAiUpdateRecord(id: string, title: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ai_update_records', id));
    await logActivity('delete', 'ai_update_record', `Removed AI update record "${title}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `ai_update_records/${id}`);
  }
}

export async function adminApplyEntityPatch(params: {
  entityType: AiUpdateTargetType;
  entityId: string;
  patch: Record<string, unknown>;
  reason: string;
}): Promise<void> {
  const current = actor();
  const collectionName =
    params.entityType === 'project'
      ? 'projects'
      : params.entityType === 'update'
        ? 'updates'
        : params.entityType === 'announcement'
          ? 'announcements'
          : 'documents';

  const safePatch = cleanPayload({
    ...params.patch,
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await updateDoc(doc(db, collectionName, params.entityId), safePatch);
    await logActivity('ai_apply', params.entityType, params.reason.slice(0, 380), params.entityId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${collectionName}/${params.entityId}`);
  }
}

/* ─── Subscriptions & Live RAMTi Chat Hub ───────────────────────────── */

export async function listPublicSubscriptionPlans(): Promise<SubscriptionPlanRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'subscription_plans'), orderBy('order', 'asc'), limit(20)),
    );
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPlanRecord, 'id'>) }))
      .filter((p) => p.active);
    return items.length > 0 ? items : DEFAULT_SUBSCRIPTION_PLANS;
  } catch {
    return DEFAULT_SUBSCRIPTION_PLANS;
  }
}

export async function adminListSubscriptionPlans(): Promise<SubscriptionPlanRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'subscription_plans'), orderBy('order', 'asc'), limit(20)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPlanRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'subscription_plans');
  }
}

export async function adminSaveSubscriptionPlan(
  input: Omit<SubscriptionPlanRecord, 'id' | 'updatedBy' | 'updatedAt'> & { id?: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || input.id || safeId('plan');
  const payload = cleanPayload({
    name: input.name.trim().slice(0, 100),
    slug: slugify(input.slug || input.name),
    tierKey: input.tierKey,
    amountCents: Math.max(0, Math.round(input.amountCents)),
    currency: input.currency || 'USD',
    billingInterval: input.billingInterval,
    pricingStatus: input.pricingStatus || 'pending_approval',
    tagline: (input.tagline || '').slice(0, 240),
    perks: (input.perks || []).slice(0, 12).map((p) => String(p).slice(0, 140)),
    unlocksChatHub: Boolean(input.unlocksChatHub),
    unlocksPrototypes: Boolean(input.unlocksPrototypes),
    unlocksPioneerGuidance: Boolean(input.unlocksPioneerGuidance),
    badgeLabel: (input.badgeLabel || '').slice(0, 60),
    order: Math.max(0, Math.round(input.order)),
    active: Boolean(input.active),
    updatedBy: current.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'subscription_plans', id), payload, { merge: Boolean(existingId) });
    await logActivity(existingId ? 'update' : 'create', 'subscription_plan', `Saved plan "${input.name}"`, id);
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      `subscription_plans/${id}`,
    );
  }
}

export async function adminDeleteSubscriptionPlan(id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'subscription_plans', id));
    await logActivity('delete', 'subscription_plan', `Deleted plan "${name}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `subscription_plans/${id}`);
  }
}

export async function getMyMemberSubscription(uid: string): Promise<MemberSubscriptionRecord | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'member_subscriptions', uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<MemberSubscriptionRecord, 'id'>) };
  } catch {
    return null;
  }
}

export async function saveSelfMemberSubscription(
  uid: string,
  email: string,
  input: Omit<MemberSubscriptionRecord, 'id' | 'uid' | 'email' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean,
): Promise<void> {
  const payload = cleanPayload({
    uid,
    email: email.trim().toLowerCase().slice(0, 160),
    registeredDisplayName: input.registeredDisplayName.trim().slice(0, 80),
    softwareProduct: (input.softwareProduct || '').slice(0, 120),
    softwareLicenseRef: (input.softwareLicenseRef || '').slice(0, 80),
    specialty: (input.specialty || '').slice(0, 140),
    planKey: input.planKey,
    memberRole: input.memberRole,
    status: input.status,
    amountPaidCents: Math.max(0, Math.round(input.amountPaidCents)),
    currency: input.currency || 'USD',
    chatEnabled: Boolean(input.chatEnabled),
    prototypeAccess: Boolean(input.prototypeAccess),
    freeTierUpdatesOptIn: Boolean(input.freeTierUpdatesOptIn),
    receiptRef: input.receiptRef ? input.receiptRef.slice(0, 128) : undefined,
    updatedAt: serverTimestamp(),
  });

  try {
    if (isExisting) {
      await updateDoc(doc(db, 'member_subscriptions', uid), payload);
    } else {
      await setDoc(doc(db, 'member_subscriptions', uid), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `member_subscriptions/${uid}`,
    );
  }
}

export async function adminListMemberSubscriptions(): Promise<MemberSubscriptionRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'member_subscriptions'), orderBy('updatedAt', 'desc'), limit(200)),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MemberSubscriptionRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'member_subscriptions');
  }
}

export async function adminSaveMemberSubscription(
  input: Omit<MemberSubscriptionRecord, 'id' | 'createdAt' | 'updatedAt'>,
  isExisting: boolean,
): Promise<void> {
  const uid = input.uid.trim();
  const payload = cleanPayload({
    uid,
    email: input.email.trim().toLowerCase().slice(0, 160),
    registeredDisplayName: input.registeredDisplayName.trim().slice(0, 80),
    softwareProduct: (input.softwareProduct || '').slice(0, 120),
    softwareLicenseRef: (input.softwareLicenseRef || '').slice(0, 80),
    specialty: (input.specialty || '').slice(0, 140),
    planKey: input.planKey,
    memberRole: input.memberRole,
    status: input.status,
    amountPaidCents: Math.max(0, Math.round(input.amountPaidCents)),
    currency: input.currency || 'USD',
    chatEnabled: Boolean(input.chatEnabled),
    prototypeAccess: Boolean(input.prototypeAccess),
    freeTierUpdatesOptIn: Boolean(input.freeTierUpdatesOptIn),
    receiptRef: input.receiptRef ? input.receiptRef.slice(0, 128) : undefined,
    updatedAt: serverTimestamp(),
  });

  try {
    if (isExisting) {
      await updateDoc(doc(db, 'member_subscriptions', uid), payload);
    } else {
      await setDoc(doc(db, 'member_subscriptions', uid), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await logActivity(
      isExisting ? 'update' : 'create',
      'member_subscription',
      `Updated member "${input.registeredDisplayName}" (${input.memberRole})`,
      uid,
    );
  } catch (err) {
    handleFirestoreError(
      err,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      `member_subscriptions/${uid}`,
    );
  }
}

export async function adminDeleteMemberSubscription(uid: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'member_subscriptions', uid));
    await logActivity('delete', 'member_subscription', `Removed member subscription "${name}"`, uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `member_subscriptions/${uid}`);
  }
}

export async function listChatChannels(): Promise<ChatChannelRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'chat_channels'), orderBy('order', 'asc'), limit(30)),
    );
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatChannelRecord, 'id'>) }));
    return items.length > 0 ? items : DEFAULT_CHAT_CHANNELS;
  } catch {
    return DEFAULT_CHAT_CHANNELS;
  }
}

export async function adminSaveChatChannel(
  input: Omit<ChatChannelRecord, 'id' | 'createdBy' | 'updatedAt'> & { id?: string },
  existingId?: string,
): Promise<string> {
  const current = actor();
  const id = existingId || input.id || safeId('chan');
  const payload = cleanPayload({
    slug: slugify(input.slug || input.name),
    name: input.name.trim().slice(0, 100),
    description: (input.description || '').slice(0, 300),
    accessLevel: input.accessLevel,
    order: Math.max(0, Math.round(input.order)),
    updatedAt: serverTimestamp(),
  });

  try {
    if (existingId) {
      await updateDoc(doc(db, 'chat_channels', id), payload);
    } else {
      await setDoc(doc(db, 'chat_channels', id), {
        ...payload,
        createdBy: current.uid,
      });
    }
    await logActivity(existingId ? 'update' : 'create', 'chat_channel', `Saved chat channel "${input.name}"`, id);
    return id;
  } catch (err) {
    handleFirestoreError(
      err,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      `chat_channels/${id}`,
    );
  }
}

export async function adminDeleteChatChannel(id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chat_channels', id));
    await logActivity('delete', 'chat_channel', `Deleted chat channel "${name}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chat_channels/${id}`);
  }
}

export async function listChatMessages(channelId: string, maxRows = 60): Promise<ChatMessageRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'chat_messages'),
        where('channelId', '==', channelId),
        orderBy('createdAt', 'asc'),
        limit(maxRows),
      ),
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ChatMessageRecord, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function postChatMessageToFirestore(
  input: Omit<ChatMessageRecord, 'createdAt'>,
): Promise<void> {
  const id = input.id || safeId('msg');
  const payload = cleanPayload({
    channelId: input.channelId.slice(0, 128),
    senderUid: input.senderUid.slice(0, 128),
    senderDisplayName: input.senderDisplayName.trim().slice(0, 80),
    senderRole: input.senderRole,
    senderBadge: input.senderBadge ? input.senderBadge.slice(0, 60) : undefined,
    softwareTag: input.softwareTag ? input.softwareTag.slice(0, 100) : undefined,
    body: input.body.trim().slice(0, 2000),
    createdAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'chat_messages', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chat_messages/${id}`);
  }
}

export async function adminDeleteChatMessage(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chat_messages', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chat_messages/${id}`);
  }
}

export async function adminSeedChatAndSubscriptionDefaults(): Promise<{ plans: number; channels: number }> {
  const current = actor();
  if (current.uid === 'anonymous') throw new Error('Authentication required.');
  const batch = writeBatch(db);
  for (const plan of DEFAULT_SUBSCRIPTION_PLANS) {
    const { id, ...rest } = plan;
    batch.set(
      doc(db, 'subscription_plans', id),
      cleanPayload({
        ...rest,
        updatedBy: current.uid,
        updatedAt: serverTimestamp(),
      }),
      { merge: true },
    );
  }
  for (const ch of DEFAULT_CHAT_CHANNELS) {
    const { id, ...rest } = ch;
    batch.set(
      doc(db, 'chat_channels', id),
      cleanPayload({
        ...rest,
        createdBy: current.uid,
        updatedAt: serverTimestamp(),
      }),
      { merge: true },
    );
  }
  await batch.commit();
  await logActivity('seed', 'chat_hub', 'Initialized default subscription plans and RAMTi Chat Hub channels');
  return { plans: DEFAULT_SUBSCRIPTION_PLANS.length, channels: DEFAULT_CHAT_CHANNELS.length };
}

/* ─── Project Hub File Repository, Versioning, Albums & Approvals ─────── */

export async function listProjectFiles(projectId?: string): Promise<ProjectFileRecord[]> {
  try {
    const q = projectId
      ? query(collection(db, 'project_files'), where('projectId', '==', projectId), limit(300))
      : query(collection(db, 'project_files'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProjectFileRecord, 'id'>),
    }));
  } catch (err) {
    console.warn('listProjectFiles query fallback:', err);
    return [];
  }
}

export async function adminListProjectFiles(): Promise<ProjectFileRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'project_files'), limit(400)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProjectFileRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'project_files');
  }
}

export async function createProjectFileWithVersionAndTimeline(params: {
  file: Omit<ProjectFileRecord, 'id' | 'uploadedAt' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>;
  changeSummary: string;
  albumEntry?: Omit<
    ProjectAlbumEntryRecord,
    'id' | 'createdAt' | 'updatedAt' | 'uploadedBy' | 'uploadedByName'
  > | null;
  approvalRequest?: Omit<
    ProjectApprovalRequestRecord,
    'id' | 'createdAt' | 'updatedAt' | 'requestedBy' | 'requestedByName'
  > | null;
  timelineEvent: Omit<
    ProjectTimelineEventRecord,
    'id' | 'createdAt' | 'actorId' | 'actorName'
  >;
}): Promise<{ fileId: string; versionId: string; albumEntryId?: string; approvalId?: string }> {
  const current = actor();
  if (current.uid === 'anonymous') throw new Error('Authentication required to archive files.');

  const batch = writeBatch(db);
  const fileId = params.file.fileId || safeId('pfile');
  const versionId = params.file.versionId || safeId('pver');
  const timelineId = safeId('ptim');
  let albumEntryId: string | undefined;
  let approvalId: string | undefined;

  if (params.albumEntry) {
    albumEntryId = safeId('palb');
    batch.set(
      doc(db, 'project_album_entries', albumEntryId),
      cleanPayload({
        ...params.albumEntry,
        relatedFileIds: Array.from(new Set([...(params.albumEntry.relatedFileIds || []), fileId])).slice(0, 12),
        uploadedBy: current.uid,
        uploadedByName: params.file.uploaderName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  }

  if (params.approvalRequest) {
    approvalId = safeId('papr');
    batch.set(
      doc(db, 'project_approval_requests', approvalId),
      cleanPayload({
        ...params.approvalRequest,
        targetFileId: fileId,
        targetAlbumEntryId: albumEntryId,
        requestedBy: current.uid,
        requestedByName: params.file.uploaderName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  }

  batch.set(
    doc(db, 'project_files', fileId),
    cleanPayload({
      ...params.file,
      fileId,
      versionId,
      albumEntryId,
      uploaderId: current.uid,
      createdBy: current.uid,
      updatedBy: current.uid,
      uploadedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  batch.set(
    doc(db, 'project_file_versions', versionId),
    cleanPayload({
      fileId,
      projectId: params.file.projectId,
      versionNumber: params.file.versionNumber,
      originalFilename: params.file.originalFilename,
      fileSize: params.file.fileSize,
      checksumSha256: params.file.checksumSha256,
      storageProvider: params.file.storageProvider,
      storageRef: params.file.storageRef,
      driveFileId: params.file.driveFileId,
      uploadedBy: current.uid,
      uploaderName: params.file.uploaderName,
      changeSummary: params.changeSummary.slice(0, 600),
      createdAt: serverTimestamp(),
    }),
  );

  batch.set(
    doc(db, 'project_timeline_events', timelineId),
    cleanPayload({
      ...params.timelineEvent,
      actorId: current.uid,
      actorName: params.file.uploaderName,
      relatedFileId: fileId,
      relatedAlbumEntryId: albumEntryId,
      versionNumber: params.file.versionNumber,
      createdAt: serverTimestamp(),
    }),
  );

  try {
    await batch.commit();
    return { fileId, versionId, albumEntryId, approvalId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `project_files/${fileId}`);
  }
}

export async function listProjectFileVersions(projectId?: string): Promise<ProjectFileVersionRecord[]> {
  try {
    const q = projectId
      ? query(collection(db, 'project_file_versions'), where('projectId', '==', projectId), limit(300))
      : query(collection(db, 'project_file_versions'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProjectFileVersionRecord, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function listProjectAlbumEntries(projectId?: string): Promise<ProjectAlbumEntryRecord[]> {
  try {
    const q = projectId
      ? query(collection(db, 'project_album_entries'), where('projectId', '==', projectId), limit(250))
      : query(collection(db, 'project_album_entries'), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProjectAlbumEntryRecord, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function listProjectTimelineEvents(projectId?: string): Promise<ProjectTimelineEventRecord[]> {
  try {
    const q = projectId
      ? query(collection(db, 'project_timeline_events'), where('projectId', '==', projectId), limit(300))
      : query(collection(db, 'project_timeline_events'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProjectTimelineEventRecord, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function adminListProjectApprovalRequests(): Promise<ProjectApprovalRequestRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'project_approval_requests'), limit(250)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ProjectApprovalRequestRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'project_approval_requests');
  }
}

export async function adminResolveProjectApproval(params: {
  request: ProjectApprovalRequestRecord;
  decision: 'approved' | 'rejected';
  targetProjectId?: string;
  targetProjectTitle?: string;
  visibility?: ProjectFileRecord['visibility'];
  publishAlbumEntry?: boolean;
  reviewNotes?: string;
}): Promise<void> {
  const current = actor();
  if (current.uid === 'anonymous') throw new Error('Super Admin authentication required.');
  const batch = writeBatch(db);

  batch.update(doc(db, 'project_approval_requests', params.request.id), cleanPayload({
    status: params.decision,
    projectId: params.targetProjectId || params.request.projectId,
    reviewedBy: current.uid,
    reviewNotes: (params.reviewNotes || '').slice(0, 600),
    updatedAt: serverTimestamp(),
  }));

  if (params.request.targetFileId) {
    const fileUpdate: Record<string, unknown> = {
      classificationStatus: params.decision === 'approved' ? 'approved' : 'rejected',
      updatedBy: current.uid,
      updatedAt: serverTimestamp(),
    };
    if (params.targetProjectId) {
      fileUpdate.projectId = params.targetProjectId;
    }
    if (params.targetProjectTitle) {
      fileUpdate.projectTitle = params.targetProjectTitle.slice(0, 140);
    }
    if (params.visibility) {
      fileUpdate.visibility = params.visibility;
    }
    batch.update(doc(db, 'project_files', params.request.targetFileId), cleanPayload(fileUpdate));
  }

  if (params.request.targetAlbumEntryId) {
    const albumUpdate: Record<string, unknown> = {
      publicationStatus:
        params.decision === 'approved' && params.publishAlbumEntry !== false ? 'published' : 'archived',
      approvedBy: current.uid,
      updatedAt: serverTimestamp(),
    };
    if (params.visibility) {
      albumUpdate.visibility = params.visibility;
    }
    batch.update(
      doc(db, 'project_album_entries', params.request.targetAlbumEntryId),
      cleanPayload(albumUpdate),
    );
  }

  const effectiveProjectId = params.targetProjectId || params.request.projectId;
  if (effectiveProjectId) {
    const timelineId = safeId('ptim');
    batch.set(
      doc(db, 'project_timeline_events', timelineId),
      cleanPayload({
        projectId: effectiveProjectId,
        eventType: 'approval',
        title:
          params.decision === 'approved'
            ? `Admin approved ${params.request.suggestedFilename || 'project artifact'}`
            : `Admin rejected ${params.request.suggestedFilename || 'project artifact'}`,
        description: params.reviewNotes || params.request.aiSummary || '',
        actorId: current.uid,
        actorName: current.email,
        relatedFileId: params.request.targetFileId,
        relatedAlbumEntryId: params.request.targetAlbumEntryId,
        visibility: params.visibility || 'member',
        createdAt: serverTimestamp(),
      }),
    );
  }

  try {
    await batch.commit();
    await logActivity(
      params.decision === 'approved' ? 'approve' : 'reject',
      'project_approval',
      `${params.decision.toUpperCase()} approval request ${params.request.id}`,
      params.request.id,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `project_approval_requests/${params.request.id}`);
  }
}

export async function adminDeleteProjectFile(fileId: string, originalFilename: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'project_files', fileId));
    await logActivity('delete', 'project_file', `Removed file record "${originalFilename}"`, fileId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `project_files/${fileId}`);
  }
}

export async function adminSaveAiRoutingSettingsToFirestore(
  settings: Omit<AiRoutingSettingsRecord, 'id' | 'updatedBy' | 'updatedAt'>,
): Promise<void> {
  const current = actor();
  if (current.uid === 'anonymous') throw new Error('Super Admin authentication required.');
  try {
    await setDoc(doc(db, 'ai_routing_settings', 'global'), {
      paidFallbackEnabled: Boolean(settings.paidFallbackEnabled),
      openRouterFallbackEnabled: settings.openRouterFallbackEnabled !== false,
      autoAttachConfidenceThreshold: Math.min(100, Math.max(50, Math.round(settings.autoAttachConfidenceThreshold))),
      cooldownSeconds: Math.min(3600, Math.max(10, Math.round(settings.cooldownSeconds))),
      maxRetriesPerModel: Math.min(5, Math.max(0, Math.round(settings.maxRetriesPerModel))),
      autoPublishVisualUpdates: Boolean(settings.autoPublishVisualUpdates),
      updatedBy: current.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'ai_routing_settings/global');
  }
}

// ─── RAMTi Software Update Center Repository ─────────────────────────
export async function listPublicSoftwareProducts(): Promise<SoftwareProductRecord[]> {
  try {
    const q = query(
      collection(db, 'software_products'),
      where('publicVisible', '==', true),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareProductRecord, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    console.warn('Public software products query error:', err);
    return [];
  }
}

export async function listPublicSoftwareReleases(softwareId?: string): Promise<SoftwareReleaseRecord[]> {
  try {
    const constraints = [where('status', '==', 'published')];
    if (softwareId) constraints.push(where('softwareId', '==', softwareId));
    const q = query(collection(db, 'software_releases'), ...constraints, limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareReleaseRecord, 'id'>) }))
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  } catch (err) {
    console.warn('Public software releases query error:', err);
    return [];
  }
}

export async function listPublicSoftwareNotifications(maxItems = 25): Promise<SoftwareNotificationRecord[]> {
  try {
    const q = query(
      collection(db, 'software_notifications'),
      where('status', '==', 'published'),
      limit(Math.min(Math.max(maxItems, 5), 50)),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareNotificationRecord, 'id'>) }))
      .sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
  } catch (err) {
    console.warn('Public software notifications query error:', err);
    return [];
  }
}

export async function getUserSoftwareSubscription(uid: string): Promise<SoftwareSubscriptionRecord | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'software_subscriptions', uid));
    if (!snap.exists()) return null;
    return snap.data() as SoftwareSubscriptionRecord;
  } catch {
    return null;
  }
}

export async function saveUserSoftwareSubscription(
  input: Omit<SoftwareSubscriptionRecord, 'updatedAt'>,
): Promise<void> {
  const uid = input.uid.trim();
  if (!uid) throw new Error('Signed-in user ID required.');
  const payload = cleanPayload({
    uid,
    email: input.email ? input.email.trim().slice(0, 160) : undefined,
    subscribedSoftwareIds: Array.from(new Set(input.subscribedSoftwareIds)).slice(0, 50),
    channels: Array.from(new Set(input.channels)).slice(0, 5) as SoftwareReleaseChannel[],
    inAppEnabled: Boolean(input.inAppEnabled),
    pushEnabled: Boolean(input.pushEnabled),
    pushEndpoint: input.pushEndpoint !== undefined ? input.pushEndpoint.trim().slice(0, 1000) : undefined,
    pushP256dh: input.pushP256dh !== undefined ? input.pushP256dh.trim().slice(0, 240) : undefined,
    pushAuth: input.pushAuth !== undefined ? input.pushAuth.trim().slice(0, 120) : undefined,
    updatedAt: serverTimestamp(),
  });
  try {
    await setDoc(doc(db, 'software_subscriptions', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `software_subscriptions/${uid}`);
  }
}

export async function adminListSoftwareProducts(): Promise<SoftwareProductRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'software_products'), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareProductRecord, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'software_products');
  }
}

export async function adminSaveSoftwareProduct(
  input: Omit<SoftwareProductRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const slug = slugify(input.slug || input.name);
  const id = existingId || slug || safeId('sw');
  const payload = cleanPayload({
    name: input.name.trim().slice(0, 120),
    slug,
    shortDescription: input.shortDescription.trim().slice(0, 400),
    currentStableVersion: input.currentStableVersion?.trim().slice(0, 64),
    currentBetaVersion: input.currentBetaVersion?.trim().slice(0, 64),
    latestReleaseId: input.latestReleaseId?.trim().slice(0, 128),
    platform: input.platform.trim().slice(0, 80) || 'Windows / Web',
    repositoryUrl: input.repositoryUrl?.trim().slice(0, 500),
    publicVisible: Boolean(input.publicVisible),
    status: input.status || 'active',
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'software_products', id), payload);
      await logActivity('update', 'software_product', `Updated software "${input.name}"`, id);
    } else {
      await setDoc(doc(db, 'software_products', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'software_product', `Registered software "${input.name}"`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `software_products/${id}`);
  }
}

export async function adminDeleteSoftwareProduct(id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'software_products', id));
    await logActivity('delete', 'software_product', `Removed software "${name}"`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `software_products/${id}`);
  }
}

export async function adminListSoftwareSources(): Promise<SoftwareSourceRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'software_sources'), limit(150)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareSourceRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'software_sources');
  }
}

export async function adminSaveSoftwareSource(
  input: Omit<SoftwareSourceRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId || safeId('src');
  const payload = cleanPayload({
    softwareId: input.softwareId.trim(),
    provider: input.provider,
    enabled: Boolean(input.enabled),
    repoOwner: input.repoOwner?.trim().slice(0, 100),
    repoName: input.repoName?.trim().slice(0, 120),
    driveFolderId: input.driveFolderId?.trim().slice(0, 160),
    manifestFileName: (input.manifestFileName?.trim() || 'release.json').slice(0, 120),
    pollIntervalMinutes: Math.min(1440, Math.max(1, Math.round(input.pollIntervalMinutes || 10))),
    allowedChannels: (input.allowedChannels?.length ? input.allowedChannels : ['stable']).slice(0, 5),
    lastCheckedAt: input.lastCheckedAt?.slice(0, 60),
    lastSeenRevision: input.lastSeenRevision?.slice(0, 180),
    lastError: input.lastError?.slice(0, 500),
    updatedAt: serverTimestamp(),
  });
  try {
    if (existingId) {
      await updateDoc(doc(db, 'software_sources', id), payload);
      await logActivity('update', 'software_source', `Updated ${input.provider} source for ${input.softwareId}`, id);
    } else {
      await setDoc(doc(db, 'software_sources', id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
      await logActivity('create', 'software_source', `Connected ${input.provider} source for ${input.softwareId}`, id);
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, `software_sources/${id}`);
  }
}

export async function adminDeleteSoftwareSource(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'software_sources', id));
    await logActivity('delete', 'software_source', `Removed release source ${id}`, id);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `software_sources/${id}`);
  }
}

export async function adminListSoftwareReleases(): Promise<SoftwareReleaseRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'software_releases'), limit(200)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareReleaseRecord, 'id'>) }))
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'software_releases');
  }
}

export async function adminUpdateSoftwareReleaseStatus(
  releaseId: string,
  status: SoftwareReleaseRecord['status'],
): Promise<void> {
  try {
    await updateDoc(doc(db, 'software_releases', releaseId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logActivity('update', 'software_release', `Set release ${releaseId} to ${status}`, releaseId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `software_releases/${releaseId}`);
  }
}

export async function adminListSoftwareUpdateJobs(): Promise<SoftwareUpdateJobRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'software_update_jobs'), limit(150)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SoftwareUpdateJobRecord, 'id'>) }))
      .sort((a, b) => {
        const at = (a.createdAt as { seconds?: number })?.seconds || 0;
        const bt = (b.createdAt as { seconds?: number })?.seconds || 0;
        return bt - at;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'software_update_jobs');
  }
}
