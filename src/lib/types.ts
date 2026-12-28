export const SUPER_ADMIN_EMAIL = 'dropproject0001@gmail.com';

export type PublicationStatus = 'draft' | 'private' | 'published' | 'archived';
export type DevelopmentStatus = 'Concept' | 'In Development' | 'Active' | 'Completed' | 'Maintenance';
export type VisibilityLevel = 'public' | 'private';
export type DocumentVisibility = 'private' | 'public' | 'restricted';
export type UserRole = 'super_admin' | 'editor' | 'viewer';
export type InquiryStatus = 'new' | 'read' | 'replied' | 'archived';

export interface TechSpecItem {
  label: string;
  value: string;
}

export interface MilestoneItem {
  date: string;
  title: string;
  detail: string;
}

export interface VideoDemoItem {
  title: string;
  url: string;
  caption?: string;
  duration?: string;
}

export interface TechPillarItem {
  index: string;
  title: string;
  description: string;
}

export interface SocialLinkItem {
  label: string;
  url: string;
}

export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description?: string;
  coverUrl?: string;
  logoUrl?: string;
  order: number;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProjectRecord {
  id: string;
  title: string;
  slug: string;
  tagline?: string;
  shortDescription: string;
  fullDescription?: string;
  categoryId: string;
  categoryName: string;
  developmentStatus: DevelopmentStatus;
  publicationStatus: PublicationStatus;
  featured: boolean;
  innovationHighlight: boolean;
  versionLabel?: string;
  year?: string;
  logoUrl?: string;
  bannerUrl?: string;
  thumbnailUrl?: string;
  objectives?: string[];
  features?: string[];
  specs?: TechSpecItem[];
  milestones?: MilestoneItem[];
  videos?: VideoDemoItem[];
  internalNotes?: string;
  order: number;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AlbumRecord {
  id: string;
  title: string;
  description?: string;
  projectId: string;
  projectTitle?: string;
  coverUrl?: string;
  visibility: VisibilityLevel;
  publicationStatus: PublicationStatus;
  featured: boolean;
  photoCount: number;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhotoRecord {
  id: string;
  albumId: string;
  projectId: string;
  url: string;
  thumbnailUrl?: string;
  storagePath?: string;
  caption?: string;
  altText?: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  order: number;
  visibility: VisibilityLevel;
  publicationStatus: PublicationStatus;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UpdateRecord {
  id: string;
  title: string;
  projectId: string;
  projectTitle?: string;
  updateCategory: string;
  summary?: string;
  content?: string;
  displayDate: string;
  scheduledDate?: string;
  attachments?: string[];
  milestones?: string[];
  publicationStatus: PublicationStatus;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  displayDate: string;
  linkUrl?: string;
  publicationStatus: PublicationStatus;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DocumentRecord {
  id: string;
  title: string;
  description?: string;
  projectId: string;
  projectTitle?: string;
  docType: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  fileUrl?: string;
  storagePath?: string;
  visibility: DocumentVisibility;
  publicationStatus: PublicationStatus;
  allowedEmails?: string[];
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InquiryRecord {
  id: string;
  name: string;
  email: string;
  subject: string;
  projectRef?: string;
  message: string;
  status: InquiryStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SiteSettingsRecord {
  id?: string;
  brandName: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroBannerUrl?: string;
  hubIntroTitle?: string;
  hubIntroBody?: string;
  aboutTitle?: string;
  aboutBody?: string;
  techPillars?: TechPillarItem[];
  contactEmail?: string;
  contactPhone?: string;
  location?: string;
  socialLinks?: SocialLinkItem[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface UserAccountRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  role: UserRole;
  status: 'active' | 'suspended';
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PermissionRuleRecord {
  id: string;
  role: UserRole;
  label: string;
  description?: string;
  capabilities: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLogRecord {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  actorUid: string;
  actorEmail: string;
  createdAt?: unknown;
}

export type MediaAssetKind = 'Logo' | 'Banner' | 'Photo' | 'Video' | 'Branding';

export interface MediaAssetRecord {
  id: string;
  label: string;
  kind: MediaAssetKind;
  url: string;
  thumbnailUrl?: string;
  storagePath?: string;
  mimeType?: string;
  sizeBytes?: number;
  projectId?: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AiUpdateTier = 'tier_1_monitor' | 'tier_2_organizer' | 'tier_3_implementer';
export type AiUpdateClassification =
  | 'VERIFIED'
  | 'PENDING_VALIDATION'
  | 'DUPLICATE'
  | 'CONFLICTING'
  | 'REQUIRES_APPROVAL'
  | 'SUCCESSFULLY_IMPLEMENTED'
  | 'FAILED';
export type AiUpdateApprovalStatus =
  | 'not_required'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'rolled_back';
export type AiUpdateSourceType = 'firestore_audit' | 'google_drive' | 'owner_notes';
export type AiUpdateTargetType = 'project' | 'update' | 'announcement' | 'document';
export type AiUpdateScopeCheck = 'routine_content' | 'protected_scope_blocked';

export interface AiUpdateRecord {
  id: string;
  fingerprint: string;
  title: string;
  targetProjectId: string;
  targetProjectTitle: string;
  targetEntityType: AiUpdateTargetType;
  targetEntityId?: string;
  sourceType: AiUpdateSourceType;
  sourceRef?: string;
  responsibleTier: AiUpdateTier;
  classification: AiUpdateClassification;
  approvalStatus: AiUpdateApprovalStatus;
  scopeCheck: AiUpdateScopeCheck;
  summary: string;
  rationale?: string;
  originalSnapshotJson?: string;
  proposedPatchJson: string;
  errorDetails?: string;
  stagedDraftId?: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SubscriptionTierKey = 'free_updates' | 'supporter' | 'pro_software' | 'workshop_sponsor';
export type SubscriptionInterval = 'free' | 'monthly' | 'yearly' | 'one_time';
export type ChatMemberRole =
  | 'owner'
  | 'team_panel'
  | 'pioneer_technician'
  | 'pro_member'
  | 'donator'
  | 'subscriber'
  | 'member';
export type ChatChannelAccess = 'all_subscribers' | 'pro_and_donators' | 'team_and_pioneers';

export interface SubscriptionPlanRecord {
  id: string;
  name: string;
  slug: string;
  tierKey: SubscriptionTierKey;
  amountCents: number;
  currency: 'USD' | 'PHP';
  billingInterval: SubscriptionInterval;
  tagline?: string;
  perks?: string[];
  unlocksChatHub: boolean;
  unlocksPrototypes: boolean;
  unlocksPioneerGuidance: boolean;
  badgeLabel?: string;
  order: number;
  active: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface MemberSubscriptionRecord {
  id: string;
  uid: string;
  email: string;
  registeredDisplayName: string;
  softwareProduct?: string;
  softwareLicenseRef?: string;
  specialty?: string;
  planKey: SubscriptionTierKey;
  memberRole: ChatMemberRole;
  status: 'active' | 'pending' | 'suspended';
  amountPaidCents: number;
  currency: 'USD' | 'PHP';
  chatEnabled: boolean;
  prototypeAccess: boolean;
  freeTierUpdatesOptIn: boolean;
  receiptRef?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatChannelRecord {
  id: string;
  slug: string;
  name: string;
  description?: string;
  accessLevel: ChatChannelAccess;
  order: number;
  createdBy: string;
  updatedAt?: unknown;
}

export interface ChatMessageRecord {
  id: string;
  channelId: string;
  senderUid: string;
  senderDisplayName: string;
  senderRole: ChatMemberRole;
  senderBadge?: string;
  softwareTag?: string;
  body: string;
  createdAt?: unknown;
  clientTempId?: string;
}

export interface OnlineChatMember {
  uid: string;
  registeredDisplayName: string;
  memberRole: ChatMemberRole;
  badgeLabel: string;
  softwareProduct?: string;
  specialty?: string;
  channelId: string;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 120) || 'item';
}

export function safeId(prefix = 'id'): string {
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : `${Date.now()}${Math.floor(Math.random() * 10000)}`;
  return `${prefix}-${rand}`;
}

export function safeUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimestamp(value: unknown): string {
  if (!value) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    const d = (value as { toDate: () => Date }).toDate();
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const d = new Date((value as { seconds: number }).seconds * 1000);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return '—';
}

export const DEVELOPMENT_STATUSES: DevelopmentStatus[] = [
  'Concept',
  'In Development',
  'Active',
  'Completed',
  'Maintenance',
];

export const PUBLICATION_STATUSES: PublicationStatus[] = [
  'draft',
  'private',
  'published',
  'archived',
];
