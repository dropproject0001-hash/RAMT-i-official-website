import type {
  ChatChannelAccess,
  ChatChannelRecord,
  ChatMemberRole,
  ChatMessageRecord,
  MemberSubscriptionRecord,
  OnlineChatMember,
  SubscriptionPlanRecord,
  SubscriptionTierKey,
} from './types';

export const RAMTI_SOFTWARE_PRODUCTS = [
  'Auto Electric Lab Pro Remastered',
  'RAMTi Open Remap',
  'RAMTi AutoSync',
  'Auto Electric Lab Pro V1 (Academic)',
  'RAMTi Supporter / Donator',
] as const;

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanRecord[] = [
  {
    id: 'plan-free-updates',
    name: 'Free-Tier Insider',
    slug: 'free-updates',
    tierKey: 'free_updates',
    amountCents: 0,
    currency: 'USD',
    billingInterval: 'free',
    pricingStatus: 'approved',
    tagline: 'Free-tier academic notifications, public prototype announcements, and RAMT AI Assistant access.',
    perks: [
      'Free-Tier & Academic V1 release bulletins',
      'Public open-prototype announcement alerts',
      'Direct RAMT AI Assistant tab & on-screen verification status',
    ],
    unlocksChatHub: false,
    unlocksPrototypes: false,
    unlocksPioneerGuidance: false,
    badgeLabel: 'FREE TIER ALERTS',
    order: 1,
    active: true,
    updatedBy: 'system',
  },
  {
    id: 'plan-supporter-donator',
    name: 'Supporter / Donator Pass',
    slug: 'supporter-donator',
    tierKey: 'supporter',
    amountCents: 0,
    currency: 'USD',
    billingInterval: 'one_time',
    pricingStatus: 'pending_approval',
    tagline: 'Supporter track for community contributors — final contribution pricing pending management approval.',
    perks: [
      'Eligible for live RAMTi Chat Hub rooms upon review',
      'Early-access notifications for free prototypes',
      'Verified DONATOR badge on your registered name',
    ],
    unlocksChatHub: true,
    unlocksPrototypes: true,
    unlocksPioneerGuidance: true,
    badgeLabel: 'DONATOR ACCESS',
    order: 2,
    active: true,
    updatedBy: 'system',
  },
  {
    id: 'plan-pro-software',
    name: 'Pro Software Member',
    slug: 'pro-software',
    tierKey: 'pro_software',
    amountCents: 0,
    currency: 'USD',
    billingInterval: 'monthly',
    pricingStatus: 'pending_approval',
    tagline: 'Access to Pro channels, prototype updates, and general technical guidance — final pricing pending management approval.',
    perks: [
      'Access to Pro channels & AutoElectro Lab Pro discussions',
      'Prototype updates & early calibration tooling notes',
      'General guidance with registered software name verification',
    ],
    unlocksChatHub: true,
    unlocksPrototypes: true,
    unlocksPioneerGuidance: true,
    badgeLabel: 'PRO SOFTWARE',
    order: 3,
    active: true,
    updatedBy: 'system',
  },
  {
    id: 'plan-workshop-patron',
    name: 'Workshop Patron',
    slug: 'workshop-sponsor',
    tierKey: 'workshop_sponsor',
    amountCents: 0,
    currency: 'USD',
    billingInterval: 'yearly',
    pricingStatus: 'pending_approval',
    tagline: 'Full access including live Q&A, direct troubleshooting routing, and priority updates — pricing pending management approval.',
    perks: [
      'Full access to all Chat Hub & Prototype channels',
      'Direct Q&A & troubleshooting routing to Panel Pioneers',
      'Priority software & free-tier workshop updates',
    ],
    unlocksChatHub: true,
    unlocksPrototypes: true,
    unlocksPioneerGuidance: true,
    badgeLabel: 'WORKSHOP PATRON',
    order: 4,
    active: true,
    updatedBy: 'system',
  },
];

export const DEFAULT_CHAT_CHANNELS: ChatChannelRecord[] = [
  {
    id: 'chan-general-free-tiers',
    slug: 'general-free-tiers',
    name: 'Free-Tier & Prototype Updates',
    description: 'Latest free-access prototype builds, Academic NC II/NC III updates, and subscriber introductions.',
    accessLevel: 'all_subscribers',
    order: 1,
    createdBy: 'system',
  },
  {
    id: 'chan-pioneer-guidance',
    slug: 'pioneer-technician-desk',
    name: 'Pioneer Technician Desk',
    description: 'Live automotive electrical & diagnostic guidance directly with online pioneer technicians and panel specialists.',
    accessLevel: 'all_subscribers',
    order: 2,
    createdBy: 'system',
  },
  {
    id: 'chan-pro-software',
    slug: 'pro-software-prototypes',
    name: 'Pro Software & Calibration Lab',
    description: 'Registered Pro Software members, Donators, and engineering team discussing Auto Electric Lab Pro, Open Remap & AutoSync.',
    accessLevel: 'pro_and_donators',
    order: 3,
    createdBy: 'system',
  },
  {
    id: 'chan-bmw-euro-lab',
    slug: 'bmw-italian-diagnostics',
    name: 'BMW & Euro Electrical Specialist',
    description: 'BMW, Italian supercar, CAN-Bus, and complex electrical fault-finding hosted with Florida specialist guidance.',
    accessLevel: 'all_subscribers',
    order: 4,
    createdBy: 'system',
  },
];

export const PANEL_DIRECTORY_PROFILES: Array<{
  id: string;
  name: string;
  role: ChatMemberRole;
  roleLabel: string;
  specialty: string;
}> = [
  {
    id: 'dir-ruben',
    name: 'Ruben Llego',
    role: 'owner',
    roleLabel: 'OWNER · SOFTWARE HEAD ENGINEER',
    specialty: 'RAMT-INNOVATIONS Founder & Autoelectrical Technician; leads AutoElectro Lab Pro, RA MTI Remap, and RAMTi AutoSync.',
  },
  {
    id: 'dir-dan-ong',
    name: 'Elnombre Dan-Ong',
    role: 'team_panel',
    roleLabel: 'CO-OWNER · FINANCIAL MANAGER',
    specialty: 'Foundation Partner in RAMT-INNOVATIONS · Autoelectrical Technician & Expert in ECU Remapping and Repair.',
  },
  {
    id: 'dir-bmw-nerd',
    name: 'Sean Schultz (BMWnerd)',
    role: 'pioneer_technician',
    roleLabel: 'CO-OWNER · FUSE LAB ENGINEER',
    specialty: 'Florida Autoelectrical Mechanic & Expert with Italian Cars and BMW Electrical Systems.',
  },
];

export function formatCurrencyCents(amountCents: number, currency: 'USD' | 'PHP' = 'USD'): string {
  const safe = Math.max(0, Number.isFinite(amountCents) ? amountCents : 0);
  if (safe === 0) return 'Free';
  const symbol = currency === 'PHP' ? '₱' : '$';
  const whole = safe / 100;
  return Number.isInteger(whole) ? `${symbol}${whole}` : `${symbol}${whole.toFixed(2)}`;
}

export function isPricingPending(plan: Pick<SubscriptionPlanRecord, 'tierKey' | 'pricingStatus' | 'amountCents'>): boolean {
  if (plan.tierKey === 'free_updates') return false;
  if (plan.pricingStatus === 'approved' && plan.amountCents > 0) return false;
  return plan.pricingStatus === 'pending_approval' || plan.amountCents === 0 || !plan.pricingStatus;
}

export type VerificationStatusKind =
  | 'owner_verified'
  | 'active_verified'
  | 'pending_review'
  | 'free_alerts_only'
  | 'suspended'
  | 'unverified';

export interface VerificationDisplayState {
  kind: VerificationStatusKind;
  headline: string;
  detail: string;
  canLiveChat: boolean;
}

export function getVerificationDisplayState(
  member: Pick<
    MemberSubscriptionRecord,
    'status' | 'chatEnabled' | 'memberRole' | 'planKey' | 'registeredDisplayName' | 'softwareLicenseRef'
  > | null,
  isSuperAdmin = false,
): VerificationDisplayState {
  if (isSuperAdmin) {
    return {
      kind: 'owner_verified',
      headline: 'Owner · Full Panel Access',
      detail: 'Authenticated as RAMT Owner & Architect.',
      canLiveChat: true,
    };
  }
  if (!member) {
    return {
      kind: 'unverified',
      headline: 'No Verified Subscription Found',
      detail: 'No active Pro or Patron record was found on file. Review your tier or submit verification details below.',
      canLiveChat: false,
    };
  }
  if (member.status === 'suspended') {
    return {
      kind: 'suspended',
      headline: 'Access Suspended',
      detail: 'This membership is currently paused pending Panel review.',
      canLiveChat: false,
    };
  }
  if (member.status === 'pending') {
    return {
      kind: 'pending_review',
      headline: 'Pending Verification · Under Panel Review',
      detail: `Submitted as "${member.registeredDisplayName}"${member.softwareLicenseRef ? ` (Ref: ${member.softwareLicenseRef})` : ''}. Chat rooms unlock once management approves.`,
      canLiveChat: false,
    };
  }
  if (member.chatEnabled || isStaffOrPioneerRole(member.memberRole)) {
    return {
      kind: 'active_verified',
      headline: `${getChatRoleLabel(member.memberRole)} · Verified Active`,
      detail: `Verified access active under "${member.registeredDisplayName}".`,
      canLiveChat: true,
    };
  }
  return {
    kind: 'free_alerts_only',
    headline: 'Free-Tier Insider · Alerts Only',
    detail: 'Receive prototype notices and use the RAMT AI Assistant. Submit Pro or Patron verification to join live channels.',
    canLiveChat: false,
  };
}

export function getChatRoleLabel(role: ChatMemberRole): string {
  switch (role) {
    case 'owner':
      return 'OWNER';
    case 'team_panel':
      return 'PANEL TEAM';
    case 'pioneer_technician':
      return 'PIONEER TECH';
    case 'pro_member':
      return 'PRO SOFTWARE';
    case 'donator':
      return 'DONATOR';
    case 'subscriber':
      return 'SUBSCRIBER';
    case 'ai_assistant':
      return 'RAMT AI';
    default:
      return 'MEMBER';
  }
}

export function isStaffOrPioneerRole(role: ChatMemberRole): boolean {
  return role === 'owner' || role === 'team_panel' || role === 'pioneer_technician';
}

export function canUseChatHub(
  member: Pick<MemberSubscriptionRecord, 'status' | 'chatEnabled' | 'memberRole'> | null,
  isSuperAdmin = false,
): boolean {
  if (isSuperAdmin) return true;
  if (!member) return false;
  if (member.status !== 'active') return false;
  if (isStaffOrPioneerRole(member.memberRole)) return true;
  return member.chatEnabled === true;
}

export function canAccessChannel(
  accessLevel: ChatChannelAccess,
  member: Pick<MemberSubscriptionRecord, 'status' | 'chatEnabled' | 'memberRole' | 'planKey'> | null,
  isSuperAdmin = false,
): boolean {
  if (isSuperAdmin) return true;
  if (!canUseChatHub(member, false) || !member) return false;
  if (isStaffOrPioneerRole(member.memberRole)) return true;

  if (accessLevel === 'all_subscribers') return true;
  if (accessLevel === 'pro_and_donators') {
    return (
      member.memberRole === 'pro_member' ||
      member.memberRole === 'donator' ||
      member.planKey === 'supporter' ||
      member.planKey === 'pro_software' ||
      member.planKey === 'workshop_sponsor'
    );
  }
  return false;
}

export function sanitizeRegisteredName(raw: string, fallback = 'RAMTi Member'): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 80);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function deriveRoleFromPlan(planKey: SubscriptionTierKey): ChatMemberRole {
  switch (planKey) {
    case 'supporter':
      return 'donator';
    case 'pro_software':
    case 'workshop_sponsor':
      return 'pro_member';
    default:
      return 'member';
  }
}

export function isValidReceiptFormat(receiptRef?: string | null): boolean {
  if (!receiptRef) return false;
  return /^ramti_sub_[a-zA-Z0-9_-]{8,100}$/.test(receiptRef.trim());
}

export function appendUniqueMessage(
  existing: ChatMessageRecord[],
  incoming: ChatMessageRecord,
): ChatMessageRecord[] {
  const exists = existing.some(
    (m) =>
      m.id === incoming.id ||
      (incoming.clientTempId && m.clientTempId && m.clientTempId === incoming.clientTempId),
  );
  if (exists) {
    return existing.map((m) =>
      m.id === incoming.id || (incoming.clientTempId && m.clientTempId === incoming.clientTempId)
        ? { ...incoming }
        : m,
    );
  }
  return [...existing, incoming];
}

export function partitionOnlineRoster(roster: OnlineChatMember[]): {
  leadershipAndPioneers: OnlineChatMember[];
  subscribersAndMembers: OnlineChatMember[];
} {
  const leadershipAndPioneers: OnlineChatMember[] = [];
  const subscribersAndMembers: OnlineChatMember[] = [];
  for (const m of roster) {
    if (isStaffOrPioneerRole(m.memberRole)) {
      leadershipAndPioneers.push(m);
    } else {
      subscribersAndMembers.push(m);
    }
  }
  return { leadershipAndPioneers, subscribersAndMembers };
}
