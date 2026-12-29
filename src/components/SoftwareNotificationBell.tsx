import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, ArrowUpRight, BellOff, BellRing } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import {
  listPublicSoftwareNotifications,
  listPublicSoftwareProducts,
  getUserSoftwareSubscription,
  saveUserSoftwareSubscription,
} from '../lib/repository';
import {
  fetchVapidPublicConfig,
  getBrowserPushState,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from '../lib/softwarePush';
import type {
  SoftwareNotificationRecord,
  SoftwareProductRecord,
  SoftwareReleaseChannel,
} from '../lib/types';

const READ_CURSOR_KEY = 'ramti_sw_notif_last_read_v1';

function readCursor(): number {
  try {
    const raw = window.localStorage.getItem(READ_CURSOR_KEY);
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

function writeCursor(ts: number): void {
  try {
    window.localStorage.setItem(READ_CURSOR_KEY, String(ts));
  } catch {
    // Ignore storage quota errors
  }
}

function createdSeconds(item: SoftwareNotificationRecord): number {
  const c = item.createdAt as { seconds?: number } | undefined;
  return typeof c?.seconds === 'number' ? c.seconds * 1000 : 0;
}

export const SoftwareNotificationBell: React.FC = () => {
  const { user } = useAuth();
  const isEmailVerified = Boolean(user?.emailVerified);
  const { toast } = useToast();
  const pushToast = (variant: 'success' | 'error' | 'info', message: string) => toast(message, variant);
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<SoftwareNotificationRecord[]>([]);
  const [products, setProducts] = useState<SoftwareProductRecord[]>([]);
  const [subscribedIds, setSubscribedIds] = useState<string[]>([]);
  const [channels, setChannels] = useState<SoftwareReleaseChannel[]>(['stable']);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [lastReadMs, setLastReadMs] = useState<number>(() => (typeof window !== 'undefined' ? readCursor() : 0));
  const panelRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(async () => {
    const [notifs, prods, pushState, vapid] = await Promise.all([
      listPublicSoftwareNotifications(15),
      listPublicSoftwareProducts(),
      getBrowserPushState(),
      fetchVapidPublicConfig(),
    ]);
    setNotifications(notifs);
    setProducts(prods);
    setPushSupported(pushState.supported);
    setVapidPublicKey(vapid.publicKey);
    if (user && isEmailVerified) {
      const sub = await getUserSoftwareSubscription(user.uid);
      if (sub) {
        setSubscribedIds(sub.subscribedSoftwareIds || []);
        setChannels(sub.channels?.length ? sub.channels : ['stable']);
        setPushEnabled(Boolean(sub.pushEnabled && pushState.subscribed));
      } else {
        setSubscribedIds([]);
        setChannels(['stable']);
        setPushEnabled(false);
      }
    }
  }, [user, isEmailVerified]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const unreadCount = notifications.filter((n) => createdSeconds(n) > lastReadMs).length;

  const markAllRead = () => {
    const newest = notifications.reduce((max, n) => Math.max(max, createdSeconds(n)), Date.now());
    setLastReadMs(newest);
    writeCursor(newest);
  };

  const toggleProductSub = async (softwareId: string) => {
    if (!user || !isEmailVerified) {
      pushToast('info', 'Sign in with a verified account to save per-software alert preferences.');
      return;
    }
    const next = subscribedIds.includes(softwareId)
      ? subscribedIds.filter((id) => id !== softwareId)
      : [...subscribedIds, softwareId];
    setSubscribedIds(next);
    try {
      await saveUserSoftwareSubscription({
        uid: user.uid,
        email: user.email || undefined,
        subscribedSoftwareIds: next,
        channels,
        inAppEnabled: true,
        pushEnabled,
      });
    } catch {
      pushToast('error', 'Could not update subscription preference.');
    }
  };

  const toggleBrowserPush = async () => {
    if (!user || !isEmailVerified) {
      pushToast('info', 'Sign in with a verified account to enable browser push alerts.');
      return;
    }
    if (!vapidPublicKey) {
      pushToast('info', 'Browser push alerts are not configured on this server yet.');
      return;
    }
    setPushBusy(true);
    try {
      if (pushEnabled) {
        await unsubscribeBrowserPush();
        await saveUserSoftwareSubscription({
          uid: user.uid,
          email: user.email || undefined,
          subscribedSoftwareIds: subscribedIds,
          channels,
          inAppEnabled: true,
          pushEnabled: false,
          pushEndpoint: '',
          pushP256dh: '',
          pushAuth: '',
        });
        setPushEnabled(false);
        pushToast('info', 'Browser push alerts disabled.');
      } else {
        const result = await subscribeBrowserPush(vapidPublicKey);
        if (!result.ok || !result.endpoint) {
          pushToast('error', result.error || 'Could not enable browser push alerts.');
          return;
        }
        await saveUserSoftwareSubscription({
          uid: user.uid,
          email: user.email || undefined,
          subscribedSoftwareIds: subscribedIds,
          channels,
          inAppEnabled: true,
          pushEnabled: true,
          pushEndpoint: result.endpoint,
          pushP256dh: result.p256dh,
          pushAuth: result.auth,
        });
        setPushEnabled(true);
        pushToast('success', 'Browser push alerts enabled for RAMTi software releases.');
      }
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <div ref={panelRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadData();
        }}
        aria-label="Software update notifications"
        aria-expanded={open}
        className="relative p-2 text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Bell className="w-[17px] h-[17px]" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 flex items-center justify-center rounded-full bg-[var(--accent)] text-white text-[10px] font-mono tabular font-medium leading-none">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Software release notifications"
          className="fixed sm:absolute right-4 sm:right-0 top-[68px] sm:top-[calc(100%+12px)] w-[min(360px,calc(100vw-2rem))] bg-[var(--bg-alt)] border border-[var(--rule-strong)] shadow-2xl z-[120] text-[var(--ink)]"
        >
          <div className="px-4 py-3 border-b border-[var(--rule)] flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-subtle)]">
                Software Updates
              </p>
              <p className="text-[13px] font-medium">
                {unreadCount > 0 ? `${unreadCount} unread release notice${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
              </p>
            </div>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-[11px] font-mono text-[var(--ink-muted)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark read
              </button>
            )}
          </div>

          <div className="max-h-[280px] overflow-y-auto divide-y divide-[var(--rule)]">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-[13px] text-[var(--ink-muted)]">No software releases published yet.</p>
                <p className="text-[11px] font-mono text-[var(--ink-subtle)] mt-1">
                  New verified GitHub &amp; Drive releases appear here.
                </p>
              </div>
            ) : (
              notifications.slice(0, 8).map((item) => {
                const isUnread = createdSeconds(item) > lastReadMs;
                return (
                  <Link
                    key={item.id}
                    to={item.targetUrl || '/software-updates'}
                    onClick={() => {
                      setOpen(false);
                      markAllRead();
                    }}
                    className="block px-4 py-3 hover:bg-[var(--bg)] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[13px] font-medium leading-snug text-[var(--ink)]">
                        {isUnread && (
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--accent)] mr-1.5 align-middle" />
                        )}
                        {item.title}
                      </p>
                      <span className="font-mono text-[10px] uppercase text-[var(--ink-subtle)] shrink-0">
                        {item.releaseChannel}
                      </span>
                    </div>
                    <p className="text-[12px] text-[var(--ink-muted)] mt-1 line-clamp-2">
                      {item.summary}
                    </p>
                  </Link>
                );
              })
            )}
          </div>

          {products.length > 0 && (
            <div className="px-4 py-2.5 border-t border-[var(--rule)] bg-[var(--bg)]">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--ink-subtle)] mb-2">
                Follow Apps
              </p>
              <div className="space-y-1.5 max-h-[110px] overflow-y-auto">
                {products.slice(0, 6).map((prod) => {
                  const active = subscribedIds.includes(prod.id);
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      onClick={() => void toggleProductSub(prod.id)}
                      className="w-full flex items-center justify-between text-left text-[12px] py-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <span className="truncate pr-2">{prod.name}</span>
                      <span className={`font-mono text-[10px] uppercase ${active ? 'text-[var(--accent)]' : 'text-[var(--ink-subtle)]'}`}>
                        {active ? 'Following' : 'Follow'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="px-4 py-3 border-t border-[var(--rule)] flex items-center justify-between gap-2">
            {pushSupported && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void toggleBrowserPush()}
                className="text-[11px] font-mono inline-flex items-center gap-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] disabled:opacity-50 cursor-pointer"
              >
                {pushEnabled ? (
                  <>
                    <BellRing className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Push On
                  </>
                ) : (
                  <>
                    <BellOff className="w-3.5 h-3.5" />
                    Enable Push
                  </>
                )}
              </button>
            )}
            <Link
              to="/software-updates"
              onClick={() => setOpen(false)}
              className="ml-auto text-[12px] font-medium text-[var(--accent)] hover:opacity-80 inline-flex items-center gap-1"
            >
              View ledger
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};
