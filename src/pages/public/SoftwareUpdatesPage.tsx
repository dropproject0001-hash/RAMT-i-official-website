import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Bell, BellOff, Download, ExternalLink, ShieldCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  listPublicSoftwareProducts,
  listPublicSoftwareReleases,
  getUserSoftwareSubscription,
  saveUserSoftwareSubscription,
} from '../../lib/repository';
import {
  fetchVapidPublicConfig,
  getBrowserPushState,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from '../../lib/softwarePush';
import { safeUrl, type SoftwareProductRecord, type SoftwareReleaseChannel, type SoftwareReleaseRecord } from '../../lib/types';

const CHANNELS: Array<{ id: 'all' | SoftwareReleaseChannel; label: string }> = [
  { id: 'all', label: 'All Channels' },
  { id: 'stable', label: 'Stable' },
  { id: 'beta', label: 'Beta' },
  { id: 'rc', label: 'RC' },
];

export const SoftwareUpdatesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedSoftwareParam = searchParams.get('software') || 'all';
  const highlightedReleaseId = searchParams.get('release') || '';

  const { user } = useAuth();
  const isEmailVerified = Boolean(user?.emailVerified);
  const { toast } = useToast();
  const pushToast = (variant: 'success' | 'error' | 'info', message: string) => toast(message, variant);

  const [products, setProducts] = useState<SoftwareProductRecord[]>([]);
  const [releases, setReleases] = useState<SoftwareReleaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [channelFilter, setChannelFilter] = useState<'all' | SoftwareReleaseChannel>('all');

  const [subscribedIds, setSubscribedIds] = useState<string[]>([]);
  const [subChannels, setSubChannels] = useState<SoftwareReleaseChannel[]>(['stable']);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, rels, pushState, vapid] = await Promise.all([
        listPublicSoftwareProducts(),
        listPublicSoftwareReleases(),
        getBrowserPushState(),
        fetchVapidPublicConfig(),
      ]);
      setProducts(prods);
      setReleases(rels);
      setPushSupported(pushState.supported);
      setVapidPublicKey(vapid.publicKey);
      if (user && isEmailVerified) {
        const sub = await getUserSoftwareSubscription(user.uid);
        if (sub) {
          setSubscribedIds(sub.subscribedSoftwareIds || []);
          setSubChannels(sub.channels?.length ? sub.channels : ['stable']);
          setPushEnabled(Boolean(sub.pushEnabled && pushState.subscribed));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user, isEmailVerified]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredReleases = useMemo(() => {
    return releases.filter((r) => {
      if (selectedSoftwareParam !== 'all' && r.softwareId !== selectedSoftwareParam) return false;
      if (channelFilter !== 'all' && r.releaseChannel !== channelFilter) return false;
      return true;
    });
  }, [releases, selectedSoftwareParam, channelFilter]);

  const selectSoftware = (softwareId: string) => {
    const next = new URLSearchParams(searchParams);
    if (softwareId === 'all') next.delete('software');
    else next.set('software', softwareId);
    next.delete('release');
    setSearchParams(next, { replace: true });
  };

  const toggleFollow = async (softwareId: string) => {
    if (!user || !isEmailVerified) {
      pushToast('info', 'Sign in with a verified account to subscribe to release notifications.');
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
        channels: subChannels,
        inAppEnabled: true,
        pushEnabled,
      });
      pushToast('success', next.includes(softwareId) ? 'Following software release alerts.' : 'Alerts muted for this software.');
    } catch {
      pushToast('error', 'Could not save subscription preferences.');
    }
  };

  const togglePush = async () => {
    if (!user || !isEmailVerified) {
      pushToast('info', 'Sign in with a verified account to enable browser push notifications.');
      return;
    }
    if (!vapidPublicKey) {
      pushToast('info', 'Browser push keys are not configured on the server yet.');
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
          channels: subChannels,
          inAppEnabled: true,
          pushEnabled: false,
          pushEndpoint: '',
          pushP256dh: '',
          pushAuth: '',
        });
        setPushEnabled(false);
        pushToast('info', 'Browser push notifications turned off.');
      } else {
        const res = await subscribeBrowserPush(vapidPublicKey);
        if (!res.ok || !res.endpoint) {
          pushToast('error', res.error || 'Could not enable push notifications.');
          return;
        }
        await saveUserSoftwareSubscription({
          uid: user.uid,
          email: user.email || undefined,
          subscribedSoftwareIds: subscribedIds,
          channels: subChannels,
          inAppEnabled: true,
          pushEnabled: true,
          pushEndpoint: res.endpoint,
          pushP256dh: res.p256dh,
          pushAuth: res.auth,
        });
        setPushEnabled(true);
        pushToast('success', 'Browser push notifications enabled.');
      }
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] pt-24 pb-24">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        {/* Editorial Header */}
        <header className="pb-10 border-b border-[var(--rule)] flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--accent)] mb-3">
              Software Update Center
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.05]">
              Verified Releases &amp; Firmware Ledger
            </h1>
            <p className="mt-4 text-[15px] text-[var(--ink-muted)] leading-relaxed">
              Automatically synced from published GitHub releases and verified Google Drive manifests.
              Every package requires manual download and verification — RAMTi never auto-installs binaries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {pushSupported && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void togglePush()}
                className="px-4 py-2.5 border border-[var(--rule-strong)] text-[12px] font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-alt)] transition-colors cursor-pointer disabled:opacity-50"
              >
                {pushEnabled ? (
                  <>
                    <Bell className="w-4 h-4 text-[var(--accent)]" />
                    Browser Push Active
                  </>
                ) : (
                  <>
                    <BellOff className="w-4 h-4 text-[var(--ink-muted)]" />
                    Enable Push Alerts
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAll()}
              className="px-3.5 py-2.5 border border-[var(--rule)] text-[12px] font-mono text-[var(--ink-muted)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </header>

        {/* Registered Applications Directory */}
        {products.length > 0 && (
          <section className="py-8 border-b border-[var(--rule)]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--ink-subtle)]">
                Tracked Software ({products.length})
              </h2>
              {selectedSoftwareParam !== 'all' && (
                <button
                  type="button"
                  onClick={() => selectSoftware('all')}
                  className="text-[12px] font-mono text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Show all apps
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
              {products.map((prod) => {
                const isSelected = selectedSoftwareParam === prod.id;
                const isFollowing = subscribedIds.includes(prod.id);
                return (
                  <article
                    key={prod.id}
                    className={`border-t pt-4 transition-colors ${isSelected ? 'border-[var(--accent)]' : 'border-[var(--rule)]'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => selectSoftware(prod.id)}
                        className="text-left cursor-pointer group"
                      >
                        <h3 className="font-display text-[18px] font-semibold tracking-[-0.015em] group-hover:text-[var(--accent)] transition-colors">
                          {prod.name}
                        </h3>
                        <p className="font-mono text-[11px] text-[var(--ink-subtle)] mt-0.5 tabular">
                          {prod.platform} · {prod.currentStableVersion ? `v${prod.currentStableVersion}` : 'No stable release yet'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleFollow(prod.id)}
                        className={`text-[11px] font-mono uppercase tracking-[0.08em] px-2 py-1 border cursor-pointer shrink-0 ${
                          isFollowing
                            ? 'border-[var(--accent)] text-[var(--accent)]'
                            : 'border-[var(--rule)] text-[var(--ink-muted)] hover:border-[var(--rule-strong)]'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Notify'}
                      </button>
                    </div>
                    <p className="text-[13px] text-[var(--ink-muted)] mt-2 line-clamp-2">
                      {prod.shortDescription}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Filter Bar */}
        <div className="py-5 border-b border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-5">
            {CHANNELS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannelFilter(ch.id)}
                className={`text-[12px] font-mono uppercase tracking-[0.1em] pb-1 border-b-2 transition-colors cursor-pointer ${
                  channelFilter === ch.id
                    ? 'border-[var(--accent)] text-[var(--ink)] font-medium'
                    : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>
          <p className="font-mono text-[11px] text-[var(--ink-subtle)] tabular">
            {filteredReleases.length} release{filteredReleases.length === 1 ? '' : 's'}
          </p>
        </div>

        {/* Releases Ledger */}
        <section className="divide-y divide-[var(--rule)]">
          {loading ? (
            <div className="py-16 text-center text-[14px] text-[var(--ink-muted)]">
              Loading verified release ledger…
            </div>
          ) : filteredReleases.length === 0 ? (
            <div className="py-16 text-center max-w-md mx-auto">
              <p className="font-display text-xl font-medium">No published software releases yet</p>
              <p className="text-[14px] text-[var(--ink-muted)] mt-2">
                Once a tracked GitHub release or Google Drive release manifest is published, it will appear here with version history, checksums, and release notes.
              </p>
              <Link
                to="/updates"
                className="inline-block mt-6 text-[13px] font-medium text-[var(--accent)] hover:underline"
              >
                Browse Development Journal Updates →
              </Link>
            </div>
          ) : (
            filteredReleases.map((rel) => {
              const dlUrl = safeUrl(rel.downloadUrl);
              const viewUrl = safeUrl(rel.releaseUrl);
              const isHighlighted = highlightedReleaseId && highlightedReleaseId === rel.id;
              return (
                <article
                  key={rel.id}
                  className={`py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 transition-colors ${
                    isHighlighted ? 'bg-[var(--bg-alt)] -mx-4 px-4 border-l-2 border-[var(--accent)]' : ''
                  }`}
                >
                  <div className="lg:col-span-3 space-y-1.5">
                    <p className="font-display text-2xl font-semibold tracking-[-0.02em] tabular">
                      v{rel.version}
                    </p>
                    <p className="text-[13px] font-medium text-[var(--ink)]">{rel.softwareName}</p>
                    <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--ink-subtle)]">
                      {rel.releaseChannel} · {rel.sourceProvider === 'github' ? 'GitHub' : 'Google Drive'}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--ink-subtle)] tabular">
                      {rel.publishedAt.slice(0, 10)}
                    </p>
                    {rel.previousVersion && (
                      <p className="font-mono text-[11px] text-[var(--ink-muted)] tabular">
                        Prev: v{rel.previousVersion} → v{rel.version}
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-6">
                    <div className="text-[14px] leading-relaxed text-[var(--ink-muted)] whitespace-pre-wrap break-words">
                      {rel.releaseNotes}
                    </div>
                    {rel.checksumSha256 && (
                      <p className="mt-4 font-mono text-[11px] text-[var(--ink-subtle)] break-all flex items-start gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                        <span>SHA-256: {rel.checksumSha256}</span>
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-3 flex lg:flex-col items-start lg:items-end gap-2.5">
                    {dlUrl && (
                      <a
                        href={dlUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 bg-[var(--ink)] text-[var(--bg)] text-[12px] font-medium inline-flex items-center gap-2 hover:opacity-85 transition-opacity"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Build
                      </a>
                    )}
                    {viewUrl && (
                      <a
                        href={viewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 border border-[var(--rule-strong)] text-[12px] font-medium inline-flex items-center gap-2 hover:bg-[var(--bg-alt)] transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        View Source Release
                      </a>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
};
