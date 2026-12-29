import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import {
  AlertCircle,
  Bot,
  Check,
  Clock,
  Crown,
  FolderKanban,
  Lock,
  MessageSquare,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { ProjectHubWorkspace } from '../../components/ProjectHubWorkspace';
import { auth, memberGoogleProvider } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  appendUniqueMessage,
  canAccessChannel,
  canUseChatHub,
  formatCurrencyCents,
  getChatRoleLabel,
  getVerificationDisplayState,
  isPricingPending,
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
      return 'text-[var(--ramti-secondary)]';
    case 'pioneer_technician':
      return 'text-emerald-400';
    case 'pro_member':
      return 'text-[var(--ramti-primary)]';
    case 'donator':
      return 'text-violet-400';
    case 'ai_assistant':
      return 'text-[var(--ramti-secondary)]';
    default:
      return 'text-[var(--ramti-muted)]';
  }
}

interface AssistantTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

const AI_STARTER_PROMPTS = [
  'Ano ang current verification status ng subscription ko?',
  'Comparison ng Pro Software Member vs Workshop Patron access?',
  'May BMW / Italian supercar electrical issue ako — sino sa panel ang dapat kausapin?',
  'Gabay sa AutoElectro Lab Pro at ECU remapping support',
];

export const ChatHubPage: React.FC = () => {
  const { user, authReady, isSuperAdmin } = useAuth();
  const toast = useToast();

  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [channels, setChannels] = useState<ChatChannelRecord[]>([]);
  const [membership, setMembership] = useState<MemberSubscriptionRecord | null>(null);
  const [loadingInit, setLoadingInit] = useState(true);
  const [signingIn, setSigningIn] = useState(false);

  // Workspace view tabs
  const [workspaceTab, setWorkspaceTab] = useState<'channels' | 'assistant' | 'project_hub'>('channels');

  // Tier Verification / Registration Modal State
  const [verifyPlan, setVerifyPlan] = useState<SubscriptionPlanRecord | null>(null);
  const [registeredName, setRegisteredName] = useState('');
  const [softwareProduct, setSoftwareProduct] = useState<string>(RAMTI_SOFTWARE_PRODUCTS[0]);
  const [softwareLicenseRef, setSoftwareLicenseRef] = useState('');
  const [freeTierOptIn, setFreeTierOptIn] = useState(true);
  const [submittingVerify, setSubmittingVerify] = useState(false);

  // Live Chat Hub state
  const [activeChannelId, setActiveChannelId] = useState('chan-general-free-tiers');
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [onlineRoster, setOnlineRoster] = useState<OnlineChatMember[]>([]);
  const [wsState, setWsState] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [composerText, setComposerText] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [mentionBusy, setMentionBusy] = useState(false);

  // Dedicated RAMT AI Assistant Tab State
  const [assistantTurns, setAssistantTurns] = useState<AssistantTurn[]>([]);
  const [assistantInput, setAssistantInput] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const assistantEndRef = useRef<HTMLDivElement | null>(null);
  const plansSectionRef = useRef<HTMLElement | null>(null);

  const hasChatAccess = canUseChatHub(membership, isSuperAdmin);
  const verificationState = useMemo(
    () => getVerificationDisplayState(membership, isSuperAdmin),
    [membership, isSuperAdmin],
  );

  useEffect(() => {
    if (user && !hasChatAccess && workspaceTab === 'channels') {
      setWorkspaceTab('assistant');
    }
  }, [user, hasChatAccess, workspaceTab]);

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

  useEffect(() => {
    const socket = wsRef.current;
    if (socket && socket.readyState === WebSocket.OPEN && activeChannelId) {
      socket.send(JSON.stringify({ type: 'join_channel', channelId: activeChannelId }));
    }
  }, [activeChannelId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeChannelId]);

  useEffect(() => {
    assistantEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [assistantTurns, assistantBusy]);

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

  const openVerifyModal = (plan: SubscriptionPlanRecord) => {
    setVerifyPlan(plan);
    if (!registeredName && user?.displayName) {
      setRegisteredName(user.displayName);
    }
  };

  const handleVerificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !verifyPlan) return;

    const cleanName = sanitizeRegisteredName(registeredName, user.displayName || 'RAMTi Member');
    setSubmittingVerify(true);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/subscriptions/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          planKey: verifyPlan.tierKey,
          registeredDisplayName: cleanName,
          softwareProduct,
          softwareLicenseRef: softwareLicenseRef.trim(),
          amountCents: 0,
          currency: verifyPlan.currency,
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
        status?: 'active' | 'pending' | 'suspended';
        amountPaidCents?: number;
        currency?: 'USD' | 'PHP';
        chatEnabled?: boolean;
        prototypeAccess?: boolean;
        freeTierUpdatesOptIn?: boolean;
        receiptRef?: string;
      };

      if (!resp.ok) {
        toast.error(payload.error || 'Could not submit tier verification.');
        return;
      }

      const existing = membership !== null;
      const resolvedStatus = payload.status || (verifyPlan.tierKey === 'free_updates' ? 'active' : 'pending');
      const isPreservingApprovedStaff =
        membership?.memberRole === 'pioneer_technician' ||
        membership?.memberRole === 'team_panel' ||
        membership?.memberRole === 'owner';

      await saveSelfMemberSubscription(
        user.uid,
        user.email || 'member@ramti.local',
        {
          registeredDisplayName: payload.registeredDisplayName || cleanName,
          softwareProduct: payload.softwareProduct || softwareProduct,
          softwareLicenseRef: payload.softwareLicenseRef || softwareLicenseRef.trim(),
          specialty: membership?.specialty || '',
          planKey: payload.planKey || verifyPlan.tierKey,
          memberRole: isPreservingApprovedStaff
            ? membership!.memberRole
            : payload.memberRole || 'subscriber',
          status: resolvedStatus,
          amountPaidCents: payload.amountPaidCents ?? 0,
          currency: payload.currency || verifyPlan.currency,
          chatEnabled: Boolean(payload.chatEnabled),
          prototypeAccess: Boolean(payload.prototypeAccess),
          freeTierUpdatesOptIn: Boolean(payload.freeTierUpdatesOptIn),
          receiptRef: payload.receiptRef || '',
        },
        existing,
      );

      if (resolvedStatus === 'pending') {
        toast.success(`${verifyPlan.name} verification submitted — status is Pending Panel Review.`);
      } else if (payload.chatEnabled) {
        toast.success(`${verifyPlan.name} updated with full Panel chat access.`);
      } else {
        toast.success('Free-Tier prototype alert preferences saved.');
      }

      setVerifyPlan(null);
      await loadInitialData();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSubmittingVerify(false);
    }
  };

  const triggerChannelMentionReply = async (
    channelId: string,
    channelName: string,
    promptText: string,
    recentChannelMessages: ChatMessageRecord[],
  ) => {
    if (!user) return;
    setMentionBusy(true);
    try {
      const idToken = await user.getIdToken();
      const history = recentChannelMessages.slice(-6).map((m) => ({
        role: (m.senderRole === 'ai_assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: `${m.senderDisplayName}: ${m.body}`,
      }));

      const resp = await fetch('/api/chat/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: promptText,
          channelId,
          channelName,
          mode: 'channel_mention',
          history,
        }),
      });

      const payload = (await resp.json()) as {
        error?: string;
        reply?: string;
        channelMessage?: ChatMessageRecord;
      };

      if (!resp.ok || !payload.reply) {
        toast.error(payload.error || 'RAMT AI Assistant could not reply right now.');
        return;
      }

      const aiMsgId = payload.channelMessage?.id || safeId('msg-ai');
      const aiMsg: ChatMessageRecord = {
        id: aiMsgId,
        channelId,
        senderUid: `ramt-ai-${user.uid}`,
        senderDisplayName: 'RAMT AI Assistant',
        senderRole: 'ai_assistant',
        senderBadge: 'RAMT AI',
        softwareTag: 'Official Workspace Guide',
        body: payload.reply,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => appendUniqueMessage(prev, aiMsg));
      await postChatMessageToFirestore({
        id: aiMsgId,
        channelId,
        senderUid: aiMsg.senderUid,
        senderDisplayName: aiMsg.senderDisplayName,
        senderRole: 'ai_assistant',
        senderBadge: 'RAMT AI',
        softwareTag: aiMsg.softwareTag,
        body: aiMsg.body,
      });
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setMentionBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = composerText.trim();
    if ((!text && !attachedFile) || !user || !hasChatAccess || sendingMsg) return;

    const currentChannel = channels.find((c) => c.id === activeChannelId);
    if (currentChannel && !canAccessChannel(currentChannel.accessLevel, membership, isSuperAdmin)) {
      toast.error('Upgrade to Pro Software or Workshop Patron to post in this channel.');
      return;
    }

    const body = attachedFile
      ? `${text ? text + '\n' : ''}[📎 Diagnostic Attachment: ${attachedFile.name} (${Math.round(attachedFile.size / 1024)} KB)]`
      : text;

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
      body,
      createdAt: new Date().toISOString(),
    };

    const snapshotRecent = messages.filter((m) => m.channelId === activeChannelId);
    setSendingMsg(true);
    setComposerText('');
    setAttachedFile(null);
    setMessages((prev) => appendUniqueMessage(prev, optimistic));

    try {
      const socket = wsRef.current;
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            type: 'chat:send',
            channelId: activeChannelId,
            body,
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
        body,
      });

      if (/@ramt\b/i.test(text)) {
        await triggerChannelMentionReply(
          activeChannelId,
          currentChannel?.name || 'RAMTi Live Room',
          text,
          [...snapshotRecent, optimistic],
        );
      }
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSendingMsg(false);
    }
  };

  const askAssistantDirect = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || !user || assistantBusy) return;

    const userTurn: AssistantTurn = {
      id: safeId('turn-u'),
      role: 'user',
      content: clean,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const historySnapshot = assistantTurns.slice(-8).map((t) => ({
      role: t.role,
      content: t.content,
    }));

    setAssistantInput('');
    setAssistantTurns((prev) => [...prev, userTurn]);
    setAssistantBusy(true);

    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/chat/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          message: clean,
          channelName: 'RAMT AI Assistant Desk',
          mode: 'assistant_tab',
          history: historySnapshot,
        }),
      });

      const payload = (await resp.json()) as { error?: string; reply?: string };
      if (!resp.ok || !payload.reply) {
        toast.error(payload.error || 'RAMT AI Assistant could not respond.');
        return;
      }

      setAssistantTurns((prev) => [
        ...prev,
        {
          id: safeId('turn-a'),
          role: 'assistant',
          content: payload.reply!,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setAssistantBusy(false);
    }
  };

  const handleAssistantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void askAssistantDirect(assistantInput);
  };

  const visibleMessages = useMemo(
    () => messages.filter((m) => m.channelId === activeChannelId),
    [messages, activeChannelId],
  );

  const groupedRoster = useMemo(() => partitionOnlineRoster(onlineRoster), [onlineRoster]);
  const activeChannel = channels.find((c) => c.id === activeChannelId) || channels[0];

  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-10 sm:py-14 space-y-12">
      {/* Header & On-Screen Verification Status */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[var(--ramti-border)] pb-8">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono-nums font-semibold tracking-wider text-[var(--ramti-secondary)]">
            <Radio className="h-3.5 w-3.5" />
            RAMT COMMUNITY &amp; PRO WORKSPACE CHAT HUB
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ramti-text)]">
            RAMT Community &amp; Pro Workspace
          </h1>
          <p className="text-sm sm:text-base text-[var(--ramti-muted)] leading-relaxed">
            Technical guidance, Pro channel discussions, and AI-assisted member routing connected with Owners, Co-owners, and Pioneer Technicians. Subscription pricing is pending management approval—review your verification status on screen below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!user ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleMemberGoogleSignIn()}
              className="inline-flex items-center gap-3 rounded-md border border-[var(--ramti-border)] bg-white px-4 py-2.5 text-sm font-medium text-[#1F1F1F] hover:bg-[#F8FAFC] disabled:opacity-60 transition-colors"
            >
              <GoogleButtonIcon />
              <span>{signingIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          ) : (
            <div className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-4 py-3 flex items-start gap-3 max-w-sm">
              {verificationState.canLiveChat ? (
                <UserCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : verificationState.kind === 'pending_review' ? (
                <Clock className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[var(--ramti-secondary)] shrink-0 mt-0.5" />
              )}
              <div className="text-xs space-y-0.5 min-w-0">
                <div className="font-semibold text-[var(--ramti-text)] truncate">
                  {membership?.registeredDisplayName || user.displayName || 'Signed-in Member'}
                </div>
                <div className="font-mono-nums text-[11px] font-semibold text-[var(--ramti-secondary)]">
                  {verificationState.headline}
                </div>
                <p className="text-[11px] text-[var(--ramti-muted)] leading-snug">
                  {verificationState.detail}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Workspace Shell (Visible for Signed-In Members: Live Channels + Dedicated AI Assistant Tab) */}
      {user ? (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-1 self-start">
              <button
                type="button"
                onClick={() => setWorkspaceTab('channels')}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  workspaceTab === 'channels'
                    ? 'bg-[var(--ramti-primary)] text-white'
                    : 'text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Live Channels
                {!hasChatAccess && <Lock className="h-3 w-3 opacity-75" />}
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab('assistant')}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  workspaceTab === 'assistant'
                    ? 'bg-[var(--ramti-primary)] text-white'
                    : 'text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]'
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                RAMT AI Assistant
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceTab('project_hub')}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                  workspaceTab === 'project_hub'
                    ? 'bg-[var(--ramti-primary)] text-white'
                    : 'text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]'
                }`}
              >
                <FolderKanban className="h-3.5 w-3.5" />
                Project Hub
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono-nums">
              {workspaceTab === 'channels' && hasChatAccess ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-[var(--ramti-muted)]">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        wsState === 'connected'
                          ? 'bg-emerald-400'
                          : wsState === 'connecting'
                            ? 'bg-amber-400'
                            : 'bg-slate-500'
                      }`}
                    />
                    {wsState === 'connected'
                      ? 'WebSocket Live'
                      : wsState === 'connecting'
                        ? 'Connecting…'
                        : 'Offline Retry'}
                  </span>
                  <span className="text-[var(--ramti-border)]">|</span>
                  <span className="text-[var(--ramti-secondary)]">{onlineRoster.length} Online Now</span>
                </>
              ) : workspaceTab === 'project_hub' ? (
                <span className="text-[var(--ramti-muted)]">
                  Project Vaults · SHA-256 Versions · Update Albums
                </span>
              ) : (
                <span className="text-[var(--ramti-muted)]">
                  Bilingual Taglish &amp; English · Verified Tier Routing
                </span>
              )}
            </div>
          </div>

          {workspaceTab === 'project_hub' ? (
            <ProjectHubWorkspace
              user={user}
              isSuperAdmin={isSuperAdmin}
              membership={membership}
              hasChatAccess={hasChatAccess}
            />
          ) : workspaceTab === 'channels' ? (
            hasChatAccess ? (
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
                              <span className="mt-1.5 h-2 w-2 rounded-full bg-[var(--ramti-primary)] shrink-0" />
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
                    <button
                      type="button"
                      onClick={() =>
                        setComposerText((prev) =>
                          prev.includes('@RAMT') ? prev : `@RAMT ${prev}`.trimStart(),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-2.5 py-1 text-[11px] font-mono-nums font-semibold text-[var(--ramti-secondary)] hover:border-[var(--ramti-secondary)]/60 shrink-0"
                    >
                      <Sparkles className="h-3 w-3" />
                      Mention @RAMT
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[380px]">
                    {loadingHistory && visibleMessages.length === 0 ? (
                      <div className="py-12 text-center text-xs text-[var(--ramti-muted)]">
                        Loading conversation history…
                      </div>
                    ) : visibleMessages.length === 0 ? (
                      <div className="py-12 text-center text-sm text-[var(--ramti-muted)]">
                        No messages posted in this channel yet. Start the discussion or type <span className="font-mono-nums text-[var(--ramti-secondary)]">@RAMT</span> to ask the official AI guide!
                      </div>
                    ) : (
                      visibleMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`space-y-1 ${
                            msg.senderRole === 'ai_assistant'
                              ? 'rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/70 p-3'
                              : ''
                          }`}
                        >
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
                    {mentionBusy && (
                      <div className="text-xs font-mono-nums text-[var(--ramti-secondary)]">
                        RAMT AI Assistant is composing a reply…
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  <form
                    onSubmit={(e) => void handleSendMessage(e)}
                    className="p-4 border-t border-[var(--ramti-border)] bg-[var(--ramti-bg)]/40 space-y-3"
                  >
                    {attachedFile && (
                      <div className="flex items-center justify-between rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3 py-1.5 text-xs text-[var(--ramti-text)]">
                        <span className="truncate font-mono-nums flex items-center gap-1.5">
                          📎 Attached Diagnostic: <strong className="text-[var(--ramti-primary)]">{attachedFile.name}</strong> ({Math.round(attachedFile.size / 1024)} KB)
                        </span>
                        <button
                          type="button"
                          onClick={() => setAttachedFile(null)}
                          className="text-[var(--ramti-muted)] hover:text-red-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <label
                        title="Attach diagnostic ZIP archive or screenshot photos"
                        className="flex items-center justify-center h-10 w-10 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] text-[var(--ramti-muted)] hover:text-[var(--ramti-text)] hover:border-[var(--ramti-primary)] cursor-pointer shrink-0"
                      >
                        <input
                          type="file"
                          accept=".zip,.rar,.bin,.dat,.png,.jpg,.jpeg,.webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              if (f.size > 20 * 1024 * 1024) {
                                toast.error('Attachment size exceeds 20MB limit.');
                                return;
                              }
                              setAttachedFile(f);
                              toast.success(`Attached ${f.name} for transmission.`);
                            }
                          }}
                        />
                        <FolderKanban className="h-4 w-4" />
                      </label>
                      <input
                        value={composerText}
                        onChange={(e) => setComposerText(e.target.value)}
                        maxLength={2000}
                        placeholder={`Message as ${membership?.registeredDisplayName || user.displayName || 'Member'} (attach ZIP / screenshot or use @RAMT)…`}
                        className="flex-1 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3.5 py-2.5 text-sm text-[var(--ramti-text)] focus:outline-none focus:border-[var(--ramti-primary)]"
                      />
                      <button
                        type="submit"
                        disabled={(!composerText.trim() && !attachedFile) || sendingMsg}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ramti-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            ) : (
              /* On-screen Verification Prompt when Live Channels require verification */
              <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="font-mono-nums text-xs font-semibold text-[var(--ramti-secondary)]">
                    LIVE CHANNELS VERIFICATION REQUIRED
                  </div>
                  <h3 className="font-display text-xl font-bold text-[var(--ramti-text)]">
                    {verificationState.headline}
                  </h3>
                  <p className="text-sm text-[var(--ramti-muted)] leading-relaxed">
                    {verificationState.detail} Meanwhile, you can use the <strong className="text-[var(--ramti-text)]">RAMT AI Assistant</strong> tab for technical Q&amp;A, tier comparison, or escalation to Ruben Llego, Elnombre Dan-Ong, or Sean Schultz (BMWnerd).
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => plansSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                    className="rounded-md bg-[var(--ramti-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Review Subscription Tier
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkspaceTab('assistant')}
                    className="rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--ramti-text)] hover:border-[var(--ramti-primary)]"
                  >
                    Open RAMT AI Assistant
                  </button>
                </div>
              </div>
            )
          ) : (
            /* Dedicated RAMT AI Assistant Tab */
            <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] overflow-hidden min-h-[540px]">
              {/* Left Rail: On-Screen Verification Summary + Escalation Panel */}
              <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--ramti-border)] p-5 space-y-5 bg-[var(--ramti-bg)]/60">
                <div className="space-y-2">
                  <div className="font-mono-nums text-[11px] font-semibold tracking-wider text-[var(--ramti-secondary)]">
                    ON-SCREEN VERIFICATION STATUS
                  </div>
                  <div className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-3.5 space-y-1.5">
                    <div className="text-xs font-semibold text-[var(--ramti-text)]">
                      {verificationState.headline}
                    </div>
                    <p className="text-xs text-[var(--ramti-muted)] leading-relaxed">
                      {verificationState.detail}
                    </p>
                    <div className="pt-1 font-mono-nums text-[11px] text-[var(--ramti-muted)] tabular-nums">
                      Pricing Policy: Pending Management Approval
                    </div>
                  </div>
                </div>

                <div className="space-y-2 border-t border-[var(--ramti-border)] pt-4">
                  <div className="font-mono-nums text-[11px] font-semibold tracking-wider text-[var(--ramti-muted)]">
                    TIER ACCESS GUIDE
                  </div>
                  <div className="space-y-2 text-xs text-[var(--ramti-muted)]">
                    <p>
                      <strong className="text-[var(--ramti-text)]">Pro Software Member:</strong> Pro channels, prototype updates, at pangkalahatang gabay.
                    </p>
                    <p>
                      <strong className="text-[var(--ramti-text)]">Workshop Patron:</strong> Full access kabilang Q&amp;A, direct troubleshooting, at priority updates.
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-[var(--ramti-border)] pt-4">
                  <div className="font-mono-nums text-[11px] font-semibold tracking-wider text-[var(--ramti-muted)]">
                    HANDS-ON PANEL ESCALATION
                  </div>
                  <ul className="space-y-1.5 text-xs text-[var(--ramti-muted)]">
                    <li>
                      <strong className="text-[var(--ramti-text)]">Ruben Llego</strong> — Owner / Software Head Engineer · RAMT-INNOVATIONS Founder · Autoelectrical Technician
                    </li>
                    <li>
                      <strong className="text-[var(--ramti-text)]">Elnombre Dan-Ong</strong> — Co-Owner / Financial Manager · Foundation Partner · ECU Remapping &amp; Repair
                    </li>
                    <li>
                      <strong className="text-[var(--ramti-text)]">Sean Schultz (BMWnerd)</strong> — Co-Owner / Fuse Lab Engineer · Florida Autoelectrical Mechanic (Italian Cars)
                    </li>
                  </ul>
                </div>
              </aside>

              {/* Right Pane: AI Assistant Conversation */}
              <div className="lg:col-span-8 flex flex-col min-h-[460px]">
                <div className="px-5 py-3.5 border-b border-[var(--ramti-border)]">
                  <h3 className="font-display text-base font-semibold text-[var(--ramti-text)] flex items-center gap-2">
                    <Bot className="h-4 w-4 text-[var(--ramti-secondary)]" />
                    Official RAMT Community &amp; Pro Workspace AI Assistant
                  </h3>
                  <p className="text-xs text-[var(--ramti-muted)]">
                    Magtanong sa Taglish o English tungkol sa RAMT software, prototype updates, o tamang panel routing.
                  </p>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[380px]">
                  {assistantTurns.length === 0 ? (
                    <div className="space-y-4 py-4">
                      <p className="text-sm text-[var(--ramti-muted)] leading-relaxed">
                        Kamusta, <strong className="text-[var(--ramti-text)]">{membership?.registeredDisplayName || user.displayName || 'Member'}</strong>! I am the official RAMT AI Assistant. Piliin ang isang starter question o mag-type ng tanong sa ibaba:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {AI_STARTER_PROMPTS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => void askAssistantDirect(q)}
                            className="text-left rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/60 p-3 text-xs text-[var(--ramti-text)] hover:border-[var(--ramti-primary)] transition-colors"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    assistantTurns.map((turn) => (
                      <div
                        key={turn.id}
                        className={`rounded-lg p-3.5 space-y-1 ${
                          turn.role === 'assistant'
                            ? 'border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/70'
                            : 'border border-[var(--ramti-primary)]/30 bg-[var(--ramti-primary)]/10 ml-6'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-nums">
                          <span className="font-semibold text-[var(--ramti-secondary)]">
                            {turn.role === 'assistant'
                              ? 'RAMT AI ASSISTANT'
                              : (membership?.registeredDisplayName || user.displayName || 'YOU').toUpperCase()}
                          </span>
                          <span className="text-[var(--ramti-muted)]">{turn.timestamp}</span>
                        </div>
                        <p className="text-sm text-[var(--ramti-text)] whitespace-pre-wrap leading-relaxed">
                          {turn.content}
                        </p>
                      </div>
                    ))
                  )}
                  {assistantBusy && (
                    <div className="text-xs font-mono-nums text-[var(--ramti-secondary)]">
                      RAMT AI Assistant is verifying your tier and preparing guidance…
                    </div>
                  )}
                  <div ref={assistantEndRef} />
                </div>

                <form
                  onSubmit={handleAssistantSubmit}
                  className="p-4 border-t border-[var(--ramti-border)] bg-[var(--ramti-bg)]/40 flex items-center gap-3"
                >
                  <input
                    value={assistantInput}
                    onChange={(e) => setAssistantInput(e.target.value)}
                    maxLength={2000}
                    placeholder="Ask in Taglish or English (e.g., How do I verify Pro Software access?)…"
                    className="flex-1 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3.5 py-2.5 text-sm text-[var(--ramti-text)] focus:outline-none focus:border-[var(--ramti-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={!assistantInput.trim() || assistantBusy}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[var(--ramti-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Ask AI
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="font-mono-nums text-xs font-semibold text-[var(--ramti-secondary)]">
              SUBSCRIPTION &amp; AI WORKSPACE ACCESS
            </div>
            <h2 className="font-display text-lg font-bold text-[var(--ramti-text)]">
              Sign in with Google to verify your subscription status or ask RAMT AI
            </h2>
            <p className="text-xs text-[var(--ramti-muted)]">
              Signing in checks your real Firestore membership status on-screen without assuming or inventing paid access.
            </p>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void handleMemberGoogleSignIn()}
            className="inline-flex items-center gap-2.5 rounded-md bg-[var(--ramti-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 shrink-0"
          >
            {signingIn ? 'Signing in…' : 'Sign in to Verify'}
          </button>
        </section>
      )}

      {/* Owners, Panel Team & Pioneer Technician Mentors Directory */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--ramti-text)] flex items-center gap-2">
            <Wrench className="h-5 w-5 text-[var(--ramti-secondary)]" />
            Leadership Panel &amp; Pioneer Technician Mentors
          </h2>
          <p className="mt-1 text-sm text-[var(--ramti-muted)]">
            Hands-on ECU calibration, AutoElectro Lab Pro diagnostics, and automotive electrical troubleshooting route directly to the RAMT leadership &amp; pioneer panel.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PANEL_DIRECTORY_PROFILES.map((person) => {
            const isOnlineNow = onlineRoster.some(
              (r) =>
                r.registeredDisplayName.toLowerCase().includes(person.name.split(' ')[0].toLowerCase()),
            );
            return (
              <div
                key={person.id}
                className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-mono-nums text-[10px] font-semibold ${roleTextTone(person.role)}`}>
                    {person.roleLabel}
                  </span>
                  <span className="font-mono-nums text-[10px] text-[var(--ramti-muted)]">
                    {isOnlineNow ? 'Online Now' : 'Panel'}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-[var(--ramti-text)]">
                  {person.name}
                </h3>
                <p className="text-xs text-[var(--ramti-muted)] leading-relaxed">{person.specialty}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subscription Tiers & Management Approval Pricing */}
      <section ref={plansSectionRef} className="space-y-5">
        <div className="max-w-3xl space-y-1.5">
          <h2 className="font-display text-2xl font-bold text-[var(--ramti-text)] flex items-center gap-2">
            <Crown className="h-5 w-5 text-amber-400" />
            Subscription Tiers &amp; On-Screen Verification
          </h2>
          <p className="text-sm text-[var(--ramti-muted)]">
            Pricing for paid workspace tiers is currently <strong className="text-[var(--ramti-text)]">Pending Management Approval</strong>. Submit your registered software name or license reference on screen for Panel verification—no unauthorized charges are processed.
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
              const isCurrentActive = membership?.planKey === plan.tierKey && membership.status === 'active';
              const isCurrentPending = membership?.planKey === plan.tierKey && membership.status === 'pending';
              const pendingPricing = isPricingPending(plan);
              const priceText = pendingPricing
                ? 'Pending Approval'
                : formatCurrencyCents(plan.amountCents, plan.currency);
              const suffix =
                !pendingPricing && plan.amountCents > 0
                  ? plan.billingInterval === 'monthly'
                    ? '/month'
                    : plan.billingInterval === 'yearly'
                      ? '/year'
                      : plan.billingInterval === 'one_time'
                        ? 'one-time'
                        : ''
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
                      {isCurrentActive && (
                        <span className="font-mono-nums text-[10px] font-semibold text-emerald-400">
                          ACTIVE
                        </span>
                      )}
                      {isCurrentPending && (
                        <span className="font-mono-nums text-[10px] font-semibold text-amber-400">
                          PENDING REVIEW
                        </span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-[var(--ramti-text)]">
                        {plan.name}
                      </h3>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span
                          className={`font-display font-bold ${
                            pendingPricing
                              ? 'text-base text-amber-300'
                              : 'text-2xl text-[var(--ramti-text)]'
                          }`}
                        >
                          {priceText}
                        </span>
                        {suffix && (
                          <span className="text-xs text-[var(--ramti-muted)]">{suffix}</span>
                        )}
                      </div>
                      {pendingPricing && (
                        <div className="mt-0.5 text-[11px] font-mono-nums text-[var(--ramti-muted)]">
                          Undecided · Pending Management Approval
                        </div>
                      )}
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
                      Sign in with Google to Verify
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openVerifyModal(plan)}
                      className={`w-full rounded-md px-4 py-2.5 text-xs font-semibold transition-opacity hover:opacity-90 ${
                        plan.unlocksChatHub
                          ? 'bg-[var(--ramti-primary)] text-white'
                          : 'border border-[var(--ramti-border)] bg-[var(--ramti-bg)] text-[var(--ramti-text)]'
                      }`}
                    >
                      {isCurrentActive
                        ? 'Update Name / Preferences'
                        : isCurrentPending
                          ? 'Update Pending Submission'
                          : plan.unlocksChatHub
                            ? 'Submit Tier Verification'
                            : 'Register Free-Tier Alerts'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* On-Screen Subscription & Registered Software Verification Modal */}
      {verifyPlan && user && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono-nums text-[11px] font-semibold text-[var(--ramti-secondary)]">
                  ON-SCREEN SUBSCRIPTION VERIFICATION
                </div>
                <h3 className="font-display text-xl font-bold text-[var(--ramti-text)] mt-0.5">
                  {verifyPlan.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVerifyPlan(null)}
                className="text-[var(--ramti-muted)] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleVerificationSubmit(e)} className="space-y-4">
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
                  Associated RAMTi Software / Track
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

              {verifyPlan.tierKey === 'pro_software' || verifyPlan.tierKey === 'workshop_sponsor' ? (
                <div>
                  <label className="block text-xs font-medium text-[var(--ramti-muted)] mb-1">
                    Software License / Verification Reference (Optional)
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

              <div className="rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]/70 p-3 text-xs text-[var(--ramti-muted)] space-y-1">
                <div className="flex items-center justify-between">
                  <span>Pricing Status</span>
                  <span className="font-mono-nums font-semibold text-amber-300">
                    {isPricingPending(verifyPlan)
                      ? 'Pending Management Approval'
                      : formatCurrencyCents(verifyPlan.amountCents, verifyPlan.currency)}
                  </span>
                </div>
                {verifyPlan.tierKey !== 'free_updates' && !isSuperAdmin && (
                  <p className="text-[11px] leading-snug">
                    Submitting places your account in <strong className="text-[var(--ramti-text)]">Pending Review</strong> until Ruben Llego or Panel Management verifies your license or patron status.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setVerifyPlan(null)}
                  className="rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-4 py-2 text-xs text-[var(--ramti-text)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingVerify || registeredName.trim().length < 2}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--ramti-primary)] px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {submittingVerify ? 'Submitting…' : 'Submit for Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Movable Floating Message Button */}
      <DraggableFloatingMessageButton
        onClick={() => {
          setWorkspaceTab('assistant');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    </div>
  );
};

const DraggableFloatingMessageButton: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const [position, setPosition] = useState({
    x: typeof window !== 'undefined' ? window.innerWidth - 80 : 300,
    y: typeof window !== 'undefined' ? window.innerHeight - 120 : 400,
  });
  const [dragging, setDragging] = useState(false);
  const dragOffset = useRef({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    dragOffset.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const newX = Math.max(16, Math.min(window.innerWidth - 70, e.clientX - dragOffset.current.x));
    const newY = Math.max(16, Math.min(window.innerHeight - 70, e.clientY - dragOffset.current.y));
    setPosition({ x: newX, y: newY });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragging) {
      setDragging(false);
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  return (
    <div
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
      className="fixed z-50 cursor-grab active:cursor-grabbing touch-none select-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onClick={() => {
        if (!dragging) onClick();
      }}
      title="Hold press and drag to move · Click to open AI Chat Assistant"
    >
      <div className="relative group flex items-center justify-center h-14 w-14 rounded-full bg-gradient-to-r from-[var(--ramti-primary)] to-[var(--ramti-secondary)] text-white shadow-2xl shadow-[var(--ramti-primary)]/40 hover:scale-105 transition-transform">
        <MessageSquare className="h-6 w-6" />
        <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-bold text-white ring-2 ring-[var(--ramti-bg)]">
          AI
        </span>
      </div>
    </div>
  );
};
