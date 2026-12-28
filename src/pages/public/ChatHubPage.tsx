import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import {
  Check,
  Crown,
  Lock,
  MessageSquare,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { auth, memberGoogleProvider } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  appendUniqueMessage,
  canAccessChannel,
  canUseChatHub,
  formatCurrencyCents,
  getChatRoleLabel,
  PANEL_DIRECTORY_PROFILES,
  partitionOnlineRoster,
  RAMTI_SOFTWARE_PRODUCTS,
  sanitizeRegisteredName,
} from '../../lib/chatAndSubscriptions';
import {
  getMyMemberSubscription,
  listChatChannels,
  listChatMessages,
  listPublicSubscriptionPlans,
  postChatMessageToFirestore,
  saveSelfMemberSubscription,
} from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import {
  formatTimestamp,
  safeId,
  type ChatChannelRecord,
  type ChatMemberRole,
  type ChatMessageRecord,
  type MemberSubscriptionRecord,
  type OnlineChatMember,
  type SubscriptionPlanRecord,
} from '../../lib/types';

const GoogleButtonIcon = () => (
  <svg viewBox="0 0 48 48" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

function roleTextTone(role: ChatMemberRole): string {
  switch (role) {
    case 'owner':
      return 'text-amber-300';
    case 'team_panel':
      return 'text-[#22D3EE]';
    case 'pioneer_technician':
      return 'text-emerald-400';
    case 'pro_member':
      return 'text-[#52A0FF]';
    case 'donator':
      return 'text-violet-300';
    default:
      return 'text-[var(--ramti-muted)]';
  }
}

export const ChatHubPage: React.FC = () => {
  const { user, authReady, isSuperAdmin } = useAuth();
  const toast = useToast();

  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [channels, setChannels] = useState<ChatChannelRecord[]>([]);
  const [membership, setMembership] = useState<MemberSubscriptionRecord | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  // Checkout / registration state
  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlanRecord | null>(null);
  const [registeredName, setRegisteredName] = useState('');
  const [softwareProduct, setSoftwareProduct] = useState<string>(RAMTI_SOFTWARE_PRODUCTS[0]);
  const [softwareLicenseRef, setSoftwareLicenseRef] = useState('');
  const [customSupportUsd, setCustomSupportUsd] = useState('15');
  const [freeTierOptIn, setFreeTierOptIn] = useState(true);
  const [submittingCheckout, setSubmittingCheckout] = useState(false);

  // Live Chat Hub state
  const [activeChannelId, setActiveChannelId] = useState('chan-general-free-tiers');
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [onlineRoster, setOnlineRoster] = useState<OnlineChatMember[]>([]);
  const [wsState, setWsState] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [composerText, setComposerText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const hasChatAccess = canUseChatHub(membership, isSuperAdmin);

  const loadInitialData = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [planList, channelList] = await Promise.all([
        listPublicSubscriptionPlans(),
        listChatChannels(),
      ]);
      setPlans(planList);
      setChannels(channelList);
      if (channelList.length > 0) {
        setActiveChannelId((prev) =>
          channelList.some((c) => c.id === prev) ? prev : channelList[0].id,
        );
      }

      if (user) {
        const sub = await getMyMemberSubscription(user.uid);
        setMembership(sub);
        if (sub?.registeredDisplayName) {
          setRegisteredName(sub.registeredDisplayName);
        } else if (user.displayName) {
          setRegisteredName(user.displayName);
        }
        if (sub?.softwareProduct) setSoftwareProduct(sub.softwareProduct);
        if (sub?.softwareLicenseRef) setSoftwareLicenseRef(sub.softwareLicenseRef);
      } else {
        setMembership(null);
      }

      // Fetch real sanitized presence count
      try {
        const pResp = await fetch('/api/chat/presence');
        if (pResp.ok) {
          const pData = (await pResp.json()) as { roster?: OnlineChatMember[] };
          if (Array.isArray(pData.roster)) setOnlineRoster(pData.roster);
        }
      } catch {
        // Ignore transient presence check error
      }
    } finally {
      setLoadingInit(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authReady) return;
    void loadInitialData();
  }, [authReady, loadInitialData]);

  // Load persisted Firestore messages for selected channel whenever chat access & channel change
  const loadChannelHistory = useCallback(
    async (channelId: string) => {
      if (!user || !hasChatAccess) return;
      setLoadingHistory(true);
      try {
        const rows = await listChatMessages(channelId, 75);
        setMessages((prev) => {
          const merged = [...rows];
          for (const wsMsg of prev) {
            if (wsMsg.channelId === channelId && !merged.some((m) => m.id === wsMsg.id)) {
              merged.push(wsMsg);
            }
          }
          return merged;
        });
      } finally {
        setLoadingHistory(false);
      }
    },
    [user, hasChatAccess],
  );

  useEffect(() => {
    if (user && hasChatAccess && activeChannelId) {
      void loadChannelHistory(activeChannelId);
    }
  }, [user, hasChatAccess, activeChannelId, loadChannelHistory]);

  // Live WebSocket connection when authorized to chat
  useEffect(() => {
    if (!user || !hasChatAccess) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsState('disconnected');
      return;
    }

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connectSocket = async () => {
      if (cancelled || !user) return;
      setWsState('connecting');
      let idToken = '';
      try {
        idToken = await user.getIdToken();
      } catch {
        setWsState('disconnected');
        return;
      }
      if (cancelled) return;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws/chat`);
      wsRef.current = socket;

      socket.onopen = () => {
        if (cancelled) {
          socket.close();
          return;
        }
        socket.send(
          JSON.stringify({
            type: 'auth',
            idToken,
            channelId: activeChannelId,
          }),
        );
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (data.type === 'auth:ok') {
          setWsState('connected');
          if (Array.isArray(data.roster)) {
            setOnlineRoster(data.roster as OnlineChatMember[]);
          }
          if (Array.isArray(data.history)) {
            setMessages((prev) => {
              let next = [...prev];
              for (const h of data.history as ChatMessageRecord[]) {
                next = appendUniqueMessage(next, h);
              }
              return next;
            });
          }
        } else if (data.type === 'presence:update' && Array.isArray(data.roster)) {
          setOnlineRoster(data.roster as OnlineChatMember[]);
        } else if (data.type === 'channel:joined' && Array.isArray(data.history)) {
          setMessages((prev) => {
            let next = [...prev];
            for (const h of data.history as ChatMessageRecord[]) {
              next = appendUniqueMessage(next, h);
            }
            return next;
          });
        } else if (data.type === 'chat:message' && data.message) {
          const incoming = data.message as ChatMessageRecord;
          setMessages((prev) => appendUniqueMessage(prev, incoming));
        } else if (data.type === 'error' && typeof data.error === 'string') {
          toast.error(data.error);
        }
      };

      socket.onclose = () => {
        if (wsRef.current === socket) wsRef.current = null;
        if (!cancelled) {
          setWsState('disconnected');
          reconnectTimer = setTimeout(() => {
            void connectSocket();
          }, 3000);
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    void connectSocket();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [user, hasChatAccess]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notify server when switching channels
  useEffect(() => {
    const socket = wsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN && activeChannelId) {
      socket.send(JSON.stringify({ type: 'join_channel', channelId: activeChannelId }));
    }
  }, [activeChannelId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeChannelId]);

  const handleMemberGoogleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, memberGoogleProvider);
      GoogleAuthProvider.credentialFromResult(cred);
      toast.success(`Signed in as ${cred.user.displayName || cred.user.email}.`);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const openSubscribeModal = (plan: SubscriptionPlanRecord) => {
    setCheckoutPlan(plan);
    setCustomSupportUsd(plan.amountCents > 0 ? String(plan.amountCents / 100) : '0');
    if (!registeredName && user?.displayName) {
      setRegisteredName(user.displayName);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !checkoutPlan) return;

    const cleanName = sanitizeRegisteredName(registeredName, user.displayName || 'RAMTi Member');
    const amountCents =
      checkoutPlan.tierKey === 'free_updates'
        ? 0
        : checkoutPlan.tierKey === 'supporter'
          ? Math.max(500, Math.round((Number(customSupportUsd) || 15) * 100))
          : checkoutPlan.amountCents;

    setSubmittingCheckout(true);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/subscriptions/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          planKey: checkoutPlan.tierKey,
          registeredDisplayName: cleanName,
          softwareProduct,
          softwareLicenseRef: softwareLicenseRef.trim(),
          amountCents,
          currency: checkoutPlan.currency,
          freeTierUpdatesOptIn: freeTierOptIn,
        }),
      });

      const payload = (await resp.json()) as {
        error?: string;
        registeredDisplayName?: string;
        softwareProduct?: string;
        softwareLicenseRef?: string;
        planKey?: SubscriptionPlanRecord['tierKey'];
        memberRole?: ChatMemberRole;
        amountPaidCents?: number;
        currency?: 'USD' | 'PHP';
        chatEnabled?: boolean;
        prototypeAccess?: boolean;
        freeTierUpdatesOptIn?: boolean;
        receiptRef?: string;
      };

      if (!resp.ok) {
        toast.error(payload.error || 'Could not verify subscription checkout.');
        return;
      }

      const existing = membership !== null;
      await saveSelfMemberSubscription(
        user.uid,
        user.email || 'member@ramti.local',
        {
          registeredDisplayName: payload.registeredDisplayName || cleanName,
          softwareProduct: payload.softwareProduct || softwareProduct,
          softwareLicenseRef: payload.softwareLicenseRef || softwareLicenseRef.trim(),
          specialty: membership?.specialty || '',
          planKey: payload.planKey || checkoutPlan.tierKey,
          memberRole:
            membership?.memberRole === 'pioneer_technician' ||
            membership?.memberRole === 'team_panel' ||
            membership?.memberRole === 'owner'
              ? membership.memberRole
              : payload.memberRole || 'subscriber',
          status: 'active',
          amountPaidCents: payload.amountPaidCents ?? amountCents,
          currency: payload.currency || checkoutPlan.currency,
          chatEnabled: Boolean(payload.chatEnabled),
          prototypeAccess: Boolean(payload.prototypeAccess),
          freeTierUpdatesOptIn: Boolean(payload.freeTierUpdatesOptIn),
          receiptRef: payload.receiptRef || '',
        },
        existing,
      );

      toast.success(
        payload.chatEnabled
          ? `${checkoutPlan.name} activated — welcome to the live RAMTi Chat Hub!`
          : 'Free-Tier prototype alert preferences saved.',
      );
      setCheckoutPlan(null);
      await loadInitialData();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSubmittingCheckout(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = composerText.trim();
    if (!text || !user || !hasChatAccess || sendingMsg) return;

    const currentChannel = channels.find((c) => c.id === activeChannelId);
    if (currentChannel && !canAccessChannel(currentChannel.accessLevel, membership, isSuperAdmin)) {
      toast.error('Upgrade to Pro Software or Supporter Pass to post in this channel.');
      return;
    }

    const msgId = safeId('msg');
    const tempId = `tmp-${msgId}`;
    const displayName = sanitizeRegisteredName(
      membership?.registeredDisplayName || user.displayName || (isSuperAdmin ? 'Ruben Llego' : 'Member'),
    );
    const senderRole: ChatMemberRole = isSuperAdmin
      ? 'owner'
      : membership?.memberRole || 'subscriber';
    const softwareTag =
      membership?.softwareProduct || (isSuperAdmin ? 'RAMTi Founder Suite' : 'RAMTi Member');

    const optimistic: ChatMessageRecord = {
      id: msgId,
      clientTempId: tempId,
      channelId: activeChannelId,
      senderUid: user.uid,
      senderDisplayName: displayName,
      senderRole,
      senderBadge: getChatRoleLabel(senderRole),
      softwareTag,
      body: text,
      createdAt: new Date().toISOString(),
    };

    setSendingMsg(true);
    setComposerText('');
    setMessages((prev) => appendUniqueMessage(prev, optimistic));

    try {
      const socket = wsRef.current;
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            type: 'chat:send',
            channelId: activeChannelId,
            body: text,
            messageId: msgId,
            clientTempId: tempId,
          }),
        );
      }

      await postChatMessageToFirestore({
        id: msgId,
        channelId: activeChannelId,
        senderUid: user.uid,
        senderDisplayName: displayName,
        senderRole,
        senderBadge: getChatRoleLabel(senderRole),
        softwareTag,
        body: text,
      });
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSendingMsg(false);
    }
  };

  const visibleMessages = useMemo(
    () => messages.filter((m) => m.channelId === activeChannelId),
    [messages, activeChannelId],
  );

  const groupedRoster = useMemo(() => partitionOnlineRoster(onlineRoster), [onlineRoster]);
  const activeChannel = channels.find((c) => c.id === activeChannelId) || channels[0];

  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-10 sm:py-14 space-y-12">
      {/* Header Section */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[var(--ramti-border)] pb-8">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono-nums font-semibold tracking-wider text-[var(--ramti-secondary)]">
            <Radio className="h-3.5 w-3.5" />
            RAMTi COMMUNITY & PRO WORKSPACE
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ramti-text)]">
            RAMTi Chat Hub &amp; Subscriber Tiers
          </h1>
          <p className="text-sm sm:text-base text-[var(--ramti-muted)] leading-relaxed">
            Direct technical workspace for subscribed members, website donators, and registered Pro software users. Ask questions, stay notified on free-tier &amp; early-access prototypes, and collaborate live with Owners, Panel Team, and Online Pioneer Technicians.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!user ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleMemberGoogleSignIn()}
              className="inline-flex items-center gap-3 rounded-md border border-[#DADCE0] bg-white px-4 py-2.5 text-sm font-medium text-[#1F1F1F] hover:bg-[#F8FAFC] disabled:opacity-60 transition-colors"
            >
              <GoogleButtonIcon />
              <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          ) : (
            <div className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-4 py-2.5 flex items-center gap-3">
              <UserCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <div className="text-xs">
                <div className="font-semibold text-[var(--ramti-text)]">
                  {membership?.registeredDisplayName || user.displayName || 'Signed-in Member'}
                </div>
                <div className="font-mono-nums text-[11px] text-[var(--ramti-secondary)]">
                  {isSuperAdmin
                    ? 'OWNER · FULL ACCESS'
                    : hasChatAccess
                      ? `${getChatRoleLabel(membership?.memberRole || 'subscriber')} · CHAT UNLOCKED`
                      : 'FREE TIER · SUBSCRIBE TO CHAT'}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Live Chat Hub (Shown Prominently for Authorized Subscribers & Owners / Pioneer Techs) */}
      {user && hasChatAccess && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-[var(--ramti-text)] flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[var(--ramti-secondary)]" />
              Live Technical Chat Rooms
            </h2>
            <div className="flex items-center gap-3 text-xs font-mono-nums">
              <span className="inline-flex items-center gap-1.5 text-[var(--ramti-muted)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    wsState === 'connected'
                      ? 'bg-emerald-400'
                      : wsState === 'connecting'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-slate-500'
                  }`}
                />
                {wsState === 'connected' ? 'WebSocket Live' : wsState === 'connecting' ? 'Connecting…' : 'Offline Retry'}
              </span>
              <span className="text-[var(--ramti-border)]">|</span>
              <span className="text-[var(--ramti-secondary)]">{onlineRoster.length} Online Now</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] overflow-hidden min-h-[540px]">
            {/* Left Sidebar: Channels + Real-time Online Roster */}
            <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--ramti-border)] flex flex-col bg-[var(--ramti-bg)]/60">
              <div className="p-4 border-b border-[var(--ramti-border)] space-y-2">
                <div className="text-[11px] font-mono-nums font-semibold tracking-wider text-[var(--ramti-muted)]">
                  CHANNELS
                </div>
                <div className="space-y-1">
                  {channels.map((ch) => {
                    const allowed = canAccessChannel(ch.accessLevel, membership, isSuperAdmin);
                    const active = ch.id === activeChannelId;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={!allowed}
                        onClick={() => setActiveChannelId(ch.id)}
                        className={`w-full text-left rounded-md px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-[var(--ramti-primary)]/18 text-[var(--ramti-text)] border border-[var(--ramti-primary)]/40 font-semibold'
                            : allowed
                              ? 'text-[var(--ramti-muted)] hover:bg-white/5 hover:text-[var(--ramti-text)]'
                              : 'opacity-45 cursor-not-allowed text-[var(--ramti-muted)]'
                        }`}
                      >
                        <span className="truncate"># {ch.name}</span>
                        {!allowed && <Lock className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 space-y-4 flex-1 overflow-y-auto">
                <div>
                  <div className="text-[11px] font-mono-nums font-semibold tracking-wider text-[var(--ramti-secondary)] mb-2">
                    ONLINE PANEL &amp; PIONEERS ({groupedRoster.leadershipAndPioneers.length})
                  </div>
                  {groupedRoster.leadershipAndPioneers.length === 0 ? (
                    <p className="text-xs text-[var(--ramti-muted)]">
                      No panel or pioneer specialists currently connected to live socket.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {groupedRoster.leadershipAndPioneers.map((m) => (
                        <li key={m.uid} className="flex items-start gap-2 text-xs">
                          <span className="mt-1.5 h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--ramti-text)] truncate">
                              {m.registeredDisplayName}
                            </div>
                            <div className={`font-mono-nums text-[10px] ${roleTextTone(m.memberRole)}`}>
                              {m.badgeLabel}
                              {m.softwareProduct ? ` · ${m.softwareProduct}` : ''}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--ramti-border)]">
                  <div className="text-[11px] font-mono-nums font-semibold tracking-wider text-[var(--ramti-muted)] mb-2">
                    ONLINE SUBSCRIBERS ({groupedRoster.subscribersAndMembers.length})
                  </div>
                  {groupedRoster.subscribersAndMembers.length === 0 ? (
                    <p className="text-xs text-[var(--ramti-muted)]">
                      Waiting for other subscribers to join live room.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {groupedRoster.subscribersAndMembers.map((m) => (
                        <li key={m.uid} className="flex items-start gap-2 text-xs">
                          <span className="mt-1.5 h-2 w-2 rounded-full bg-[#52A0FF] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-[var(--ramti-text)] truncate">
                              {m.registeredDisplayName}
                            </div>
                            <div className={`font-mono-nums text-[10px] ${roleTextTone(m.memberRole)}`}>
                              {m.badgeLabel}
                              {m.softwareProduct ? ` · ${m.softwareProduct}` : ''}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </aside>

            {/* Right Workspace: Message Feed & Composer */}
            <div className="lg:col-span-8 flex flex-col min-h-[460px]">
              <div className="px-5 py-3.5 border-b border-[var(--ramti-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-[var(--ramti-text)]">
                    # {activeChannel?.name || 'RAMTi Live Room'}
                  </h3>
                  {activeChannel?.description && (
                    <p className="text-xs text-[var(--ramti-muted)]">{activeChannel.description}</p>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[380px]">
                {loadingHistory && visibleMessages.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[var(--ramti-muted)]">
                    Loading conversation history…
                  </div>
                ) : visibleMessages.length === 0 ? (
                  <div className="py-12 text-center text-sm text-[var(--ramti-muted)]">
                    No messages posted in this channel yet. Start the discussion with your registered software question or feedback!
                  </div>
                ) : (
                  visibleMessages.map((msg) => (
                    <div key={msg.id} className="space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2 text-xs">
                        <span className="font-semibold text-[var(--ramti-text)]">
                          {msg.senderDisplayName}
                        </span>
                        <span className={`font-mono-nums text-[10px] font-semibold ${roleTextTone(msg.senderRole)}`}>
                          {msg.senderBadge || getChatRoleLabel(msg.senderRole)}
                        </span>
                        {msg.softwareTag && (
                          <span className="font-mono-nums text-[10px] text-[var(--ramti-muted)]">
                            · {msg.softwareTag}
                          </span>
                        )}
                        <span className="font-mono-nums text-[10px] text-[var(--ramti-muted)] ml-auto">
                          {formatTimestamp(msg.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--ramti-text)]/90 whitespace-pre-wrap leading-relaxed pl-0.5">
                        {msg.body}
                      </p>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={(e) => void handleSendMessage(e)}
                className="p-4 border-t border-[var(--ramti-border)] bg-[var(--ramti-bg)]/40 flex items-center gap-3"
              >
                <input
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  maxLength={2000}
                  placeholder={`Message as ${membership?.registeredDisplayName || user.displayName || 'Member'}…`}
                  className="flex-1 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3.5 py-2.5 text-sm text-[var(--ramti-text)] focus:outline-none focus:border-[var(--ramti-primary)]"
                />
                <button
                  type="submit"
                  disabled={!composerText.trim() || sendingMsg}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ramti-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          </div>
        </section>
      )}

      {/* Panel Team & Pioneer Technician Specialists Directory */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--ramti-text)] flex items-center gap-2">
            <Wrench className="h-5 w-5 text-[var(--ramti-secondary)]" />
            Owners, Panel Team &amp; Pioneer Technician Mentors
          </h2>
          <p className="mt-1 text-sm text-[var(--ramti-muted)]">
            Subscribed members receive technical guidance from RAMTi Owners, Panel Leadership, and Pioneer Auto Electrical Specialists inside the Chat Hub.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PANEL_DIRECTORY_PROFILES.map((person) => {
            const isOnlineNow = onlineRoster.some(
              (r) =>
                r.memberRole === person.role ||
                r.registeredDisplayName.toLowerCase().includes(person.name.toLowerCase()),
            );
            return (
              <div
                key={person.id}
                className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-mono-nums text-[11px] font-semibold ${roleTextTone(person.role)}`}>
                    {person.roleLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono-nums text-[11px] text-[var(--ramti-muted)]">
                    <span className={`h-2 w-2 rounded-full ${isOnlineNow ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                    {isOnlineNow ? 'Online Now' : 'Directory'}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--ramti-text)]">
                  {person.name}
                </h3>
                <p className="text-xs text-[var(--ramti-muted)] leading-relaxed">{person.specialty}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subscription & Contribution Plans */}
      <section className="space-y-5">
        <div className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold text-[var(--ramti-text)] flex items-center gap-2">
            <Crown className="h-5 w-5 text-amber-400" />
            Subscription Tiers &amp; Free-Access Prototype Updates
          </h2>
          <p className="mt-1 text-sm text-[var(--ramti-muted)]">
            Choose a supporter contribution or Pro Software subscription tier to unlock live Chat Hub access under your registered software or donator name, get pioneer guidance, and stay updated on Free Tiers &amp; Early Prototypes.
          </p>
        </div>

        {loadingInit ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-64 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {plans.map((plan) => {
              const isCurrent = membership?.planKey === plan.tierKey && membership.status === 'active';
              const priceText = formatCurrencyCents(plan.amountCents, plan.currency);
              const suffix =
                plan.billingInterval === 'monthly'
                  ? '/month'
                  : plan.billingInterval === 'yearly'
                    ? '/year'
                    : plan.billingInterval === 'one_time'
                      ? 'one-time'
                      : '';
              return (
                <div
                  key={plan.id}
                  className={`rounded-xl border p-5 flex flex-col justify-between gap-5 ${
                    plan.tierKey === 'pro_software'
                      ? 'border-[var(--ramti-primary)]/60 bg-[var(--ramti-surface)]'
                      : 'border-[var(--ramti-border)] bg-[var(--ramti-surface)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-nums text-[11px] font-semibold text-[var(--ramti-secondary)]">
                        {plan.badgeLabel || plan.tierKey.toUpperCase()}
                      </span>
                      {isCurrent && (
                        <span className="font-mono-nums text-[10px] font-semibold text-emerald-400">
                          ACTIVE PLAN
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-[var(--ramti-text)]">
                        {plan.name}
                      </h3>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span className="font-display text-2xl font-bold text-[var(--ramti-text)]">
                          {priceText}
                        </span>
                        {suffix && (
                          <span className="text-xs text-[var(--ramti-muted)]">{suffix}</span>
                        )}
                      </div>
                    </div>
                    {plan.tagline && (
                      <p className="text-xs text-[var(--ramti-muted)] leading-relaxed">
                        {plan.tagline}
                      </p>
                    )}
                    <ul className="space-y-1.5 pt-2 border-t border-[var(--ramti-border)]">
                      {(plan.perks || []).map((perk, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-xs text-[var(--ramti-text)]/85">
                          <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {!user ? (
                    <button
                      type="button"
                      onClick={() => void handleMemberGoogleSignIn()}
                      className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-4 py-2 text-xs font-semibold text-[var(--ramti-text)] hover:border-[var(--ramti-primary)] transition-colors"
                    >
                      Sign in with Google to Select
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openSubscribeModal(plan)}
                      className={`w-full rounded-md px-4 py-2.5 text-xs font-semibold transition-opacity hover:opacity-90 ${
                        plan.unlocksChatHub
                          ? 'bg-[var(--ramti-primary)] text-white'
                          : 'border border-[var(--ramti-border)] bg-[var(--ramti-bg)] text-[var(--ramti-text)]'
                      }`}
                    >
                      {isCurrent
                        ? 'Update Name / Preferences'
                        : plan.unlocksChatHub
                          ? `Activate ${priceText}`
                          : 'Register Free-Tier Alerts'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Subscription Checkout & Software Name Binding Modal */}
      {checkoutPlan && user && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono-nums text-[11px] font-semibold text-[var(--ramti-secondary)]">
                  SUBSCRIPTION &amp; REGISTERED NAME
                </div>
                <h3 className="font-display text-xl font-bold text-[var(--ramti-text)] mt-0.5">
                  {checkoutPlan.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="text-[var(--ramti-muted)] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCheckoutSubmit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--ramti-muted)] mb-1">
                  Registered Software or Subscriber Display Name *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={registeredName}
                  onChange={(e) => setRegisteredName(e.target.value)}
                  placeholder="e.g., Workshop Bay 03 · Marco"
                  className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-sm text-[var(--ramti-text)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ramti-muted)] mb-1">
                  Associated RAMTi Software / Contribution
                </label>
                <select
                  value={softwareProduct}
                  onChange={(e) => setSoftwareProduct(e.target.value)}
                  className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-sm text-[var(--ramti-text)]"
                >
                  {RAMTI_SOFTWARE_PRODUCTS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {checkoutPlan.tierKey === 'pro_software' || checkoutPlan.tierKey === 'workshop_sponsor' ? (
                <div>
                  <label className="block text-xs font-medium text-[var(--ramti-muted)] mb-1">
                    Software License Reference (Optional)
                  </label>
                  <input
                    maxLength={80}
                    value={softwareLicenseRef}
                    onChange={(e) => setSoftwareLicenseRef(e.target.value)}
                    placeholder="e.g., AELP-PRO-2026-XXXX"
                    className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-sm text-[var(--ramti-text)] font-mono-nums"
                  />
                </div>
              ) : null}

              {checkoutPlan.tierKey === 'supporter' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--ramti-muted)] mb-1">
                    Contribution Amount ({checkoutPlan.currency}, min $5)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={5000}
                    value={customSupportUsd}
                    onChange={(e) => setCustomSupportUsd(e.target.value)}
                    className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3 py-2 text-sm text-[var(--ramti-text)] font-mono-nums"
                  />
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-[var(--ramti-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={freeTierOptIn}
                  onChange={(e) => setFreeTierOptIn(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Notify me on Free-Tier releases, Academic NC II/NC III tools, and Early-Access Prototypes.
                </span>
              </label>

              <div className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/70 p-3 text-xs text-[var(--ramti-muted)] flex items-center justify-between">
                <span>Selected Tier Total</span>
                <span className="font-mono-nums text-sm font-bold text-[var(--ramti-text)]">
                  {checkoutPlan.tierKey === 'supporter'
                    ? `$${Math.max(5, Number(customSupportUsd) || 15)}`
                    : formatCurrencyCents(checkoutPlan.amountCents, checkoutPlan.currency)}
                </span>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setCheckoutPlan(null)}
                  className="rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-4 py-2 text-xs text-[var(--ramti-text)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCheckout || registeredName.trim().length < 2}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--ramti-primary)] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {submittingCheckout ? 'Verifying…' : 'Confirm & Activate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
