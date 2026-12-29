import crypto from 'crypto';
import * as webpush from 'web-push';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminFirestore, getAdminReadiness } from './firebaseAdmin.ts';
import {
  buildReleaseDedupeId,
  buildSoftwareNotificationPayload,
  isNewerVersion,
  isValidPushEndpoint,
  validateDriveManifest,
  type NormalizedReleaseCandidate,
  type SoftwareReleaseChannel,
  type SoftwareSourceProvider,
} from './softwareUpdateHelpers.ts';

export type JobTrigger = 'webhook' | 'poll' | 'manual' | 'retry';

export interface ProcessReleaseResult {
  ok: boolean;
  status: 'succeeded' | 'skipped' | 'failed';
  releaseId?: string;
  jobId?: string;
  pushSentCount?: number;
  pushFailedCount?: number;
  message: string;
}

interface EnvReadiness {
  adminSdk: ReturnType<typeof getAdminReadiness>;
  githubWebhookConfigured: boolean;
  driveOAuthConfigured: boolean;
  vapidConfigured: boolean;
  pollIntervalMinutes: number;
  pollerRunning: boolean;
  lastPollAt?: string;
}

let pollTimer: NodeJS.Timeout | null = null;
let lastPollAt: string | undefined;
let cachedDriveToken: { token: string; expiresAtMs: number } | null = null;

function isConfiguredEnv(name: string): boolean {
  const value = process.env[name]?.trim();
  return Boolean(value && !value.startsWith('MY_'));
}

export function getVapidPublicKey(): string | null {
  if (!isConfiguredEnv('VAPID_PUBLIC_KEY') || !isConfiguredEnv('VAPID_PRIVATE_KEY')) {
    return null;
  }
  return process.env.VAPID_PUBLIC_KEY!.trim();
}

function ensureWebPushConfigured(): boolean {
  const pub = getVapidPublicKey();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@ramti.local';
  if (!pub || !priv) return false;
  webpush.setVapidDetails(subject, pub, priv);
  return true;
}

export function getSoftwareUpdateReadiness(): EnvReadiness {
  const rawInterval = Number(process.env.DRIVE_POLL_INTERVAL_MINUTES || '10');
  const pollIntervalMinutes = Number.isFinite(rawInterval)
    ? Math.min(Math.max(Math.round(rawInterval), 2), 1440)
    : 10;
  return {
    adminSdk: getAdminReadiness(),
    githubWebhookConfigured: isConfiguredEnv('GITHUB_WEBHOOK_SECRET'),
    driveOAuthConfigured:
      isConfiguredEnv('GOOGLE_OAUTH_CLIENT_ID') &&
      isConfiguredEnv('GOOGLE_OAUTH_CLIENT_SECRET') &&
      isConfiguredEnv('GOOGLE_DRIVE_REFRESH_TOKEN'),
    vapidConfigured: isConfiguredEnv('VAPID_PUBLIC_KEY') && isConfiguredEnv('VAPID_PRIVATE_KEY'),
    pollIntervalMinutes,
    pollerRunning: Boolean(pollTimer),
    ...(lastPollAt ? { lastPollAt } : {}),
  };
}

function makeJobId(prefix = 'job'): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function shortError(err: unknown): string {
  if (err instanceof Error) return err.message.slice(0, 480);
  return String(err).slice(0, 480);
}

async function getDriveAccessToken(): Promise<string> {
  if (cachedDriveToken && cachedDriveToken.expiresAtMs > Date.now() + 30_000) {
    return cachedDriveToken.token;
  }
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Google Drive OAuth server credentials are not configured.');
  }

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!resp.ok) {
    throw new Error(`Google OAuth token refresh failed (HTTP ${resp.status}).`);
  }
  const data = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Google OAuth response did not include an access_token.');
  }
  cachedDriveToken = {
    token: data.access_token,
    expiresAtMs: Date.now() + (data.expires_in || 3500) * 1000,
  };
  return data.access_token;
}

export async function sendPushToSubscribers(params: {
  softwareId: string;
  releaseChannel: SoftwareReleaseChannel;
  title: string;
  body: string;
  targetUrl: string;
  releaseId: string;
  onlyUid?: string;
}): Promise<{ sent: number; failed: number; pruned: number }> {
  const db = getAdminFirestore();
  if (!db || !ensureWebPushConfigured()) {
    return { sent: 0, failed: 0, pruned: 0 };
  }

  const payload = JSON.stringify({
    title: params.title,
    body: params.body,
    url: params.targetUrl,
    tag: `ramti-sw-${params.releaseId}`,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
  });

  let sent = 0;
  let failed = 0;
  let pruned = 0;

  try {
    const snap = params.onlyUid
      ? await db.collection('software_subscriptions').where('uid', '==', params.onlyUid).limit(1).get()
      : await db.collection('software_subscriptions').where('pushEnabled', '==', true).limit(500).get();

    for (const docSnap of snap.docs) {
      const sub = docSnap.data() as {
        uid?: string;
        subscribedSoftwareIds?: string[];
        channels?: string[];
        pushEnabled?: boolean;
        pushEndpoint?: string;
        pushP256dh?: string;
        pushAuth?: string;
      };
      if (!sub.pushEnabled || !isValidPushEndpoint(sub.pushEndpoint) || !sub.pushP256dh || !sub.pushAuth) {
        continue;
      }
      if (!params.onlyUid) {
        const apps = Array.isArray(sub.subscribedSoftwareIds) ? sub.subscribedSoftwareIds : [];
        const channels = Array.isArray(sub.channels) ? sub.channels : ['stable'];
        const appMatches = apps.length === 0 || apps.includes(params.softwareId) || apps.includes('*');
        const channelMatches = channels.includes(params.releaseChannel);
        if (!appMatches || !channelMatches) continue;
      }

      try {
        await webpush.sendNotification(
          {
            endpoint: sub.pushEndpoint,
            keys: {
              p256dh: sub.pushP256dh,
              auth: sub.pushAuth,
            },
          },
          payload,
          { TTL: 86400 },
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          pruned += 1;
          await docSnap.ref.update({
            pushEnabled: false,
            pushEndpoint: '',
            pushP256dh: '',
            pushAuth: '',
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }
    }
  } catch (err) {
    console.error('Web Push broadcast failed:', shortError(err));
  }

  return { sent, failed, pruned };
}

export async function processNormalizedRelease(params: {
  sourceId: string;
  softwareId: string;
  provider: SoftwareSourceProvider;
  trigger: JobTrigger;
  candidate: NormalizedReleaseCandidate;
  allowedChannels: SoftwareReleaseChannel[];
  existingJobId?: string;
}): Promise<ProcessReleaseResult> {
  const db = getAdminFirestore();
  if (!db) {
    return {
      ok: false,
      status: 'failed',
      message: 'Firebase Admin SDK is not initialized on this server.',
    };
  }

  const jobId = params.existingJobId || makeJobId('job');
  const jobRef = db.collection('software_update_jobs').doc(jobId);

  try {
    if (params.existingJobId) {
      await jobRef.update({
        status: 'processing',
        attempts: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      await jobRef.set({
        sourceId: params.sourceId.slice(0, 128),
        softwareId: params.softwareId.slice(0, 128),
        provider: params.provider,
        trigger: params.trigger,
        status: 'processing',
        versionCandidate: params.candidate.version.slice(0, 64),
        attempts: 1,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    if (!params.allowedChannels.includes(params.candidate.releaseChannel)) {
      await jobRef.update({
        status: 'skipped',
        errorMessage: `Channel ${params.candidate.releaseChannel} is not enabled for this source.`,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return {
        ok: true,
        status: 'skipped',
        jobId,
        message: `Skipped: channel ${params.candidate.releaseChannel} not allowed.`,
      };
    }

    const productRef = db.collection('software_products').doc(params.softwareId);
    const productSnap = await productRef.get();
    if (!productSnap.exists) {
      await jobRef.update({
        status: 'failed',
        errorMessage: `Registered software product "${params.softwareId}" not found.`,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { ok: false, status: 'failed', jobId, message: 'Software product not found.' };
    }

    const product = productSnap.data() as {
      name?: string;
      currentStableVersion?: string;
      currentBetaVersion?: string;
    };
    const softwareName = (product.name || params.softwareId).slice(0, 120);
    const releaseId = buildReleaseDedupeId(
      params.softwareId,
      params.candidate.releaseChannel,
      params.candidate.version,
    );
    const releaseRef = db.collection('software_releases').doc(releaseId);
    const existingRelease = await releaseRef.get();
    if (existingRelease.exists) {
      await jobRef.update({
        status: 'skipped',
        releaseId,
        errorMessage: `Duplicate release ${releaseId} already recorded.`,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return {
        ok: true,
        status: 'skipped',
        releaseId,
        jobId,
        message: `Skipped duplicate release ${params.candidate.version}.`,
      };
    }

    const previousVersion = params.candidate.releaseChannel === 'stable'
      ? product.currentStableVersion
      : product.currentBetaVersion;

    const releaseDoc: Record<string, unknown> = {
      softwareId: params.softwareId,
      softwareName,
      version: params.candidate.version.slice(0, 64),
      sourceProvider: params.provider,
      sourceRef: params.candidate.sourceRef.slice(0, 240),
      releaseChannel: params.candidate.releaseChannel,
      status: 'published',
      releaseNotes: params.candidate.releaseNotes.slice(0, 8000),
      publishedAt: params.candidate.publishedAt.slice(0, 60),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (previousVersion) releaseDoc.previousVersion = previousVersion.slice(0, 64);
    if (params.candidate.releaseUrl) releaseDoc.releaseUrl = params.candidate.releaseUrl.slice(0, 600);
    if (params.candidate.downloadUrl) releaseDoc.downloadUrl = params.candidate.downloadUrl.slice(0, 600);
    if (params.candidate.checksumSha256) releaseDoc.checksumSha256 = params.candidate.checksumSha256.slice(0, 128);

    await releaseRef.set(releaseDoc);

    const productUpdate: Record<string, unknown> = {
      latestReleaseId: releaseId,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (
      params.candidate.releaseChannel === 'stable' &&
      isNewerVersion(params.candidate.version, product.currentStableVersion, true)
    ) {
      productUpdate.currentStableVersion = params.candidate.version.slice(0, 64);
    }
    if (
      (params.candidate.releaseChannel === 'beta' || params.candidate.releaseChannel === 'rc') &&
      isNewerVersion(params.candidate.version, product.currentBetaVersion, true)
    ) {
      productUpdate.currentBetaVersion = params.candidate.version.slice(0, 64);
    }
    await productRef.update(productUpdate);

    const notice = buildSoftwareNotificationPayload({
      softwareId: params.softwareId,
      softwareName,
      releaseId,
      version: params.candidate.version,
      releaseChannel: params.candidate.releaseChannel,
      releaseNotes: params.candidate.releaseNotes,
    });
    const notificationId = `notif-${releaseId}`.slice(0, 128);
    await db.collection('software_notifications').doc(notificationId).set({
      softwareId: params.softwareId,
      softwareName,
      releaseId,
      version: params.candidate.version.slice(0, 64),
      releaseChannel: params.candidate.releaseChannel,
      title: notice.title,
      summary: notice.summary,
      targetUrl: notice.targetUrl,
      status: 'published',
      createdAt: FieldValue.serverTimestamp(),
    });

    const sourceRef = db.collection('software_sources').doc(params.sourceId);
    const sourceSnap = await sourceRef.get();
    if (sourceSnap.exists) {
      await sourceRef.update({
        lastCheckedAt: new Date().toISOString(),
        lastSeenRevision: params.candidate.sourceRef.slice(0, 180),
        lastError: '',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const pushResult = await sendPushToSubscribers({
      softwareId: params.softwareId,
      releaseChannel: params.candidate.releaseChannel,
      title: notice.title,
      body: notice.summary,
      targetUrl: notice.targetUrl,
      releaseId,
    });

    await jobRef.update({
      status: 'succeeded',
      releaseId,
      pushSentCount: pushResult.sent,
      pushFailedCount: pushResult.failed,
      errorMessage: '',
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      ok: true,
      status: 'succeeded',
      releaseId,
      jobId,
      pushSentCount: pushResult.sent,
      pushFailedCount: pushResult.failed,
      message: `Published ${softwareName} v${params.candidate.version}.`,
    };
  } catch (err) {
    const message = shortError(err);
    await jobRef.set(
      {
        sourceId: params.sourceId.slice(0, 128),
        softwareId: params.softwareId.slice(0, 128),
        provider: params.provider,
        trigger: params.trigger,
        status: 'failed',
        attempts: 1,
        errorMessage: message,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    ).catch(() => undefined);

    return {
      ok: false,
      status: 'failed',
      jobId,
      message,
    };
  }
}

export interface MatchedGitHubSource {
  id: string;
  softwareId: string;
  repoOwner?: string;
  repoName?: string;
  allowedChannels?: SoftwareReleaseChannel[];
}

export async function findGitHubSources(repoOwner: string, repoName: string) {
  const db = getAdminFirestore();
  if (!db) return { ok: false as const, error: 'Firebase Admin SDK is not initialized.' };
  const snap = await db
    .collection('software_sources')
    .where('provider', '==', 'github')
    .where('enabled', '==', true)
    .get();

  const matches: MatchedGitHubSource[] = snap.docs
    .map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MatchedGitHubSource, 'id'>),
    }))
    .filter((s) => {
      const o = String(s.repoOwner || '').trim().toLowerCase();
      const r = String(s.repoName || '').trim().toLowerCase();
      return o === repoOwner.toLowerCase() && r === repoName.toLowerCase();
    });

  return { ok: true as const, sources: matches };
}

export async function pollGoogleDriveSources(trigger: 'poll' | 'manual' = 'poll'): Promise<{
  ok: boolean;
  checked: number;
  published: number;
  skipped: number;
  failed: number;
  error?: string;
}> {
  const db = getAdminFirestore();
  if (!db) {
    return {
      ok: false,
      checked: 0,
      published: 0,
      skipped: 0,
      failed: 0,
      error: 'Firebase Admin SDK is not initialized.',
    };
  }

  let accessToken: string;
  try {
    accessToken = await getDriveAccessToken();
  } catch (err) {
    return {
      ok: false,
      checked: 0,
      published: 0,
      skipped: 0,
      failed: 0,
      error: shortError(err),
    };
  }

  lastPollAt = new Date().toISOString();
  let checked = 0;
  let published = 0;
  let skipped = 0;
  let failed = 0;

  try {
    const snap = await db
      .collection('software_sources')
      .where('provider', '==', 'google_drive')
      .where('enabled', '==', true)
      .get();

    for (const docSnap of snap.docs) {
      const source = docSnap.data() as {
        softwareId: string;
        driveFolderId?: string;
        manifestFileName?: string;
        allowedChannels?: SoftwareReleaseChannel[];
        lastSeenRevision?: string;
      };
      const folderId = (source.driveFolderId || '').trim();
      if (!folderId || !/^[a-zA-Z0-9_-]{6,160}$/.test(folderId)) {
        skipped += 1;
        continue;
      }

      checked += 1;
      const manifestName = (source.manifestFileName || 'release.json').trim().replace(/'/g, '');
      const allowedChannels: SoftwareReleaseChannel[] =
        Array.isArray(source.allowedChannels) && source.allowedChannels.length > 0
          ? source.allowedChannels
          : ['stable'];

      try {
        const query = encodeURIComponent(
          `'${folderId}' in parents and name = '${manifestName}' and trashed = false`,
        );
        const listResp = await fetch(
          `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime,webViewLink)&pageSize=5&orderBy=modifiedTime%20desc`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        if (!listResp.ok) {
          throw new Error(`Drive list failed (HTTP ${listResp.status}).`);
        }
        const listJson = (await listResp.json()) as {
          files?: Array<{ id: string; name: string; modifiedTime?: string; webViewLink?: string }>;
        };
        const file = listJson.files?.[0];
        if (!file) {
          await docSnap.ref.update({
            lastCheckedAt: new Date().toISOString(),
            lastError: `Manifest "${manifestName}" not found in folder.`,
            updatedAt: FieldValue.serverTimestamp(),
          });
          skipped += 1;
          continue;
        }

        const revision = `${file.id}@${file.modifiedTime || ''}`.slice(0, 180);
        if (source.lastSeenRevision === revision && trigger === 'poll') {
          await docSnap.ref.update({
            lastCheckedAt: new Date().toISOString(),
            lastError: '',
            updatedAt: FieldValue.serverTimestamp(),
          });
          skipped += 1;
          continue;
        }

        const downloadResp = await fetch(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
          { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        if (!downloadResp.ok) {
          throw new Error(`Drive manifest download failed (HTTP ${downloadResp.status}).`);
        }
        const rawManifest = (await downloadResp.json()) as unknown;
        const parsed = validateDriveManifest(rawManifest);
        if (!parsed.valid || !parsed.manifest) {
          throw new Error(parsed.reason || 'Invalid release.json manifest.');
        }

        if (parsed.manifest.softwareId !== source.softwareId) {
          throw new Error(
            `Manifest softwareId "${parsed.manifest.softwareId}" does not match source "${source.softwareId}".`,
          );
        }

        const driveDownloadUrl = parsed.manifest.downloadUrl
          || (parsed.manifest.assetFileId
            ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(parsed.manifest.assetFileId)}`
            : file.webViewLink);

        const result = await processNormalizedRelease({
          sourceId: docSnap.id,
          softwareId: source.softwareId,
          provider: 'google_drive',
          trigger,
          allowedChannels,
          candidate: {
            provider: 'google_drive',
            sourceRef: revision,
            softwareId: source.softwareId,
            version: parsed.manifest.version,
            releaseChannel: parsed.manifest.releaseChannel,
            releaseNotes: parsed.manifest.releaseNotes,
            releaseUrl: parsed.manifest.releaseUrl || file.webViewLink,
            downloadUrl: driveDownloadUrl,
            checksumSha256: parsed.manifest.sha256,
            publishedAt: parsed.manifest.publishedAt || file.modifiedTime || new Date().toISOString(),
          },
        });

        if (result.status === 'succeeded') published += 1;
        else if (result.status === 'skipped') skipped += 1;
        else failed += 1;
      } catch (err) {
        failed += 1;
        await docSnap.ref.update({
          lastCheckedAt: new Date().toISOString(),
          lastError: shortError(err),
          updatedAt: FieldValue.serverTimestamp(),
        }).catch(() => undefined);
      }
    }

    return { ok: true, checked, published, skipped, failed };
  } catch (err) {
    return {
      ok: false,
      checked,
      published,
      skipped,
      failed,
      error: shortError(err),
    };
  }
}

export async function reNotifyRelease(releaseId: string): Promise<{
  ok: boolean;
  sent: number;
  failed: number;
  error?: string;
}> {
  const db = getAdminFirestore();
  if (!db) return { ok: false, sent: 0, failed: 0, error: 'Firebase Admin SDK is not initialized.' };

  const relSnap = await db.collection('software_releases').doc(releaseId).get();
  if (!relSnap.exists) return { ok: false, sent: 0, failed: 0, error: 'Release not found.' };

  const rel = relSnap.data() as {
    softwareId: string;
    softwareName: string;
    version: string;
    releaseChannel: SoftwareReleaseChannel;
    releaseNotes: string;
    status: string;
  };
  if (rel.status !== 'published') {
    return { ok: false, sent: 0, failed: 0, error: 'Only published releases can notify subscribers.' };
  }

  const notice = buildSoftwareNotificationPayload({
    softwareId: rel.softwareId,
    softwareName: rel.softwareName,
    releaseId,
    version: rel.version,
    releaseChannel: rel.releaseChannel,
    releaseNotes: rel.releaseNotes || '',
  });
  const push = await sendPushToSubscribers({
    softwareId: rel.softwareId,
    releaseChannel: rel.releaseChannel,
    title: notice.title,
    body: notice.summary,
    targetUrl: notice.targetUrl,
    releaseId,
  });

  return { ok: true, sent: push.sent, failed: push.failed };
}

export async function retryUpdateJob(jobId: string): Promise<ProcessReleaseResult> {
  const db = getAdminFirestore();
  if (!db) {
    return { ok: false, status: 'failed', message: 'Firebase Admin SDK is not initialized.' };
  }
  const jobSnap = await db.collection('software_update_jobs').doc(jobId).get();
  if (!jobSnap.exists) {
    return { ok: false, status: 'failed', message: 'Job not found.' };
  }
  const job = jobSnap.data() as {
    provider: SoftwareSourceProvider;
    sourceId: string;
    softwareId: string;
    releaseId?: string;
    attempts?: number;
  };

  if (job.provider === 'google_drive') {
    const res = await pollGoogleDriveSources('manual');
    await jobSnap.ref.update({
      attempts: (job.attempts || 0) + 1,
      status: res.ok && res.failed === 0 ? 'succeeded' : 'failed',
      errorMessage: res.error || '',
      updatedAt: FieldValue.serverTimestamp(),
    });
    return {
      ok: res.ok,
      status: res.ok && res.failed === 0 ? 'succeeded' : 'failed',
      jobId,
      message: res.ok ? `Drive poll retried: ${res.published} published, ${res.skipped} skipped.` : (res.error || 'Drive poll failed.'),
    };
  }

  if (job.releaseId) {
    const notifyRes = await reNotifyRelease(job.releaseId);
    await jobSnap.ref.update({
      attempts: (job.attempts || 0) + 1,
      status: notifyRes.ok ? 'succeeded' : 'failed',
      pushSentCount: notifyRes.sent,
      pushFailedCount: notifyRes.failed,
      errorMessage: notifyRes.error || '',
      updatedAt: FieldValue.serverTimestamp(),
    });
    return {
      ok: notifyRes.ok,
      status: notifyRes.ok ? 'succeeded' : 'failed',
      jobId,
      releaseId: job.releaseId,
      pushSentCount: notifyRes.sent,
      pushFailedCount: notifyRes.failed,
      message: notifyRes.ok ? `Notification retried (${notifyRes.sent} sent).` : (notifyRes.error || 'Retry failed.'),
    };
  }

  return {
    ok: false,
    status: 'skipped',
    jobId,
    message: 'GitHub webhook jobs without a saved release must be redelivered from GitHub.',
  };
}

export function startDrivePollingScheduler(): void {
  if (pollTimer) return;
  const readiness = getSoftwareUpdateReadiness();
  if (!readiness.adminSdk.initialized || !readiness.driveOAuthConfigured) {
    return;
  }
  const intervalMs = readiness.pollIntervalMinutes * 60 * 1000;
  pollTimer = setInterval(() => {
    void pollGoogleDriveSources('poll');
  }, intervalMs);
  pollTimer.unref?.();
}
