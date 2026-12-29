import crypto from 'crypto';

export type SoftwareSourceProvider = 'github' | 'google_drive';
export type SoftwareReleaseChannel = 'stable' | 'beta' | 'rc';

export interface NormalizedReleaseCandidate {
  provider: SoftwareSourceProvider;
  sourceRef: string;
  repoOwner?: string;
  repoName?: string;
  softwareId?: string;
  version: string;
  releaseChannel: SoftwareReleaseChannel;
  releaseNotes: string;
  releaseUrl?: string;
  downloadUrl?: string;
  checksumSha256?: string;
  publishedAt: string;
}

export interface ParsedGitHubResult {
  action: 'process' | 'ignore';
  reason?: string;
  candidate?: NormalizedReleaseCandidate;
}

export interface ParsedDriveManifestResult {
  valid: boolean;
  reason?: string;
  manifest?: {
    softwareId: string;
    version: string;
    releaseChannel: SoftwareReleaseChannel;
    releaseNotes: string;
    assetFileId?: string;
    sha256?: string;
    releaseUrl?: string;
    downloadUrl?: string;
    publishedAt?: string;
  };
}

export function isSafeHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 600) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== 'string') return false;
  const trimmed = endpoint.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function sanitizeVersionKey(rawVersion: string): string {
  const cleaned = rawVersion
    .trim()
    .replace(/^v(?=\d)/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');
  return cleaned.slice(0, 64) || 'unknown';
}

export function buildReleaseDedupeId(
  softwareId: string,
  channel: SoftwareReleaseChannel,
  version: string,
): string {
  const safeApp = softwareId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const safeVer = sanitizeVersionKey(version).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return `${safeApp}__${channel}__${safeVer}`.slice(0, 128);
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function parseSemver(input: string): ParsedSemver | null {
  const trimmed = input.trim().replace(/^v(?=\d)/i, '');
  const match = trimmed.match(/^(\d+)\.(\d+)(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: match[3] ? Number(match[3]) : 0,
    prerelease: match[4] ? match[4].split('.').filter(Boolean) : [],
  };
}

/**
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 * Falls back to deterministic string compare if either version isn't SemVer.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    const na = a.trim().replace(/^v(?=\d)/i, '').toLowerCase();
    const nb = b.trim().replace(/^v(?=\d)/i, '').toLowerCase();
    if (na === nb) return 0;
    return na > nb ? 1 : -1;
  }

  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const ia = pa.prerelease[i];
    const ib = pb.prerelease[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    const isNumA = /^\d+$/.test(ia);
    const isNumB = /^\d+$/.test(ib);
    if (isNumA && isNumB) {
      const diff = Number(ia) - Number(ib);
      if (diff !== 0) return diff;
    } else if (isNumA !== isNumB) {
      return isNumA ? -1 : 1;
    } else if (ia !== ib) {
      return ia > ib ? 1 : -1;
    }
  }
  return 0;
}

export function isNewerVersion(
  candidate: string,
  current?: string | null,
  allowInitial = true,
): boolean {
  if (!current || !current.trim()) return allowInitial;
  return compareSemver(candidate, current) > 0;
}

export function inferChannelFromTag(tag: string, prereleaseFlag = false): SoftwareReleaseChannel {
  const lower = tag.toLowerCase();
  if (/(?:^|[-._])rc(?:\d|[-._]|$)/.test(lower)) return 'rc';
  if (prereleaseFlag || /(?:^|[-._])(beta|alpha|preview|dev|nightly)(?:\d|[-._]|$)/.test(lower)) {
    return 'beta';
  }
  return 'stable';
}

export function verifyGitHubSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined | null,
  secret: string | undefined | null,
): boolean {
  if (!secret || !secret.trim()) return false;
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;

  const expectedHex = crypto
    .createHmac('sha256', secret.trim())
    .update(rawBody)
    .digest('hex');
  const providedHex = signatureHeader.slice('sha256='.length).trim().toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expectedHex, 'hex'),
      Buffer.from(providedHex, 'hex'),
    );
  } catch {
    return false;
  }
}

export function parseGitHubReleasePayload(
  eventName: string | undefined,
  payload: unknown,
): ParsedGitHubResult {
  if (eventName !== 'release') {
    return { action: 'ignore', reason: `Ignored non-release event: ${eventName || 'unknown'}` };
  }
  if (!payload || typeof payload !== 'object') {
    return { action: 'ignore', reason: 'Invalid JSON payload' };
  }

  const body = payload as Record<string, unknown>;
  const releaseAction = typeof body.action === 'string' ? body.action : '';
  if (releaseAction !== 'published' && releaseAction !== 'released') {
    return { action: 'ignore', reason: `Ignored release action: ${releaseAction || 'none'}` };
  }

  const release = body.release as Record<string, unknown> | undefined;
  const repo = body.repository as Record<string, unknown> | undefined;
  if (!release || !repo) {
    return { action: 'ignore', reason: 'Missing release or repository object' };
  }
  if (release.draft === true) {
    return { action: 'ignore', reason: 'Draft release ignored' };
  }

  const tagName = typeof release.tag_name === 'string' ? release.tag_name.trim() : '';
  if (!tagName) {
    return { action: 'ignore', reason: 'Missing tag_name' };
  }

  const fullName = typeof repo.full_name === 'string' ? repo.full_name.trim() : '';
  const [repoOwner, repoName] = fullName.split('/');
  if (!repoOwner || !repoName) {
    return { action: 'ignore', reason: 'Missing repository full_name' };
  }

  const assets = Array.isArray(release.assets) ? (release.assets as Array<Record<string, unknown>>) : [];
  const primaryAsset = assets.find((a) => isSafeHttpsUrl(a?.browser_download_url));
  const releaseUrl = isSafeHttpsUrl(release.html_url) ? release.html_url.trim() : undefined;
  const downloadUrl = primaryAsset && isSafeHttpsUrl(primaryAsset.browser_download_url)
    ? primaryAsset.browser_download_url.trim()
    : releaseUrl;

  const checksum = extractSha256FromText(typeof release.body === 'string' ? release.body : '');
  const version = tagName.replace(/^v(?=\d)/i, '').slice(0, 64);
  const channel = inferChannelFromTag(tagName, release.prerelease === true);
  const releaseNotes = (typeof release.body === 'string' ? release.body.trim() : '')
    .slice(0, 7800) || `Published release ${tagName}`;
  const publishedAt = typeof release.published_at === 'string' && release.published_at.trim()
    ? release.published_at.trim().slice(0, 60)
    : new Date().toISOString();

  return {
    action: 'process',
    candidate: {
      provider: 'github',
      sourceRef: `${repoOwner}/${repoName}@${tagName}`.slice(0, 240),
      repoOwner,
      repoName,
      version,
      releaseChannel: channel,
      releaseNotes,
      releaseUrl,
      downloadUrl,
      checksumSha256: checksum,
      publishedAt,
    },
  };
}

export function extractSha256FromText(text: string): string | undefined {
  const match = text.match(/(?:sha[-_\s]?256[:=\s]+)([0-9a-fA-F]{64})/i);
  return match ? match[1].toLowerCase() : undefined;
}

export function validateDriveManifest(raw: unknown): ParsedDriveManifestResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, reason: 'Manifest must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const softwareId = typeof obj.softwareId === 'string' ? obj.softwareId.trim() : '';
  const version = typeof obj.version === 'string' ? obj.version.trim().replace(/^v(?=\d)/i, '') : '';
  const channelRaw = typeof obj.channel === 'string'
    ? obj.channel.trim().toLowerCase()
    : typeof obj.releaseChannel === 'string'
      ? obj.releaseChannel.trim().toLowerCase()
      : 'stable';

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(softwareId)) {
    return { valid: false, reason: 'Invalid or missing softwareId in release.json.' };
  }
  if (!version || version.length > 64) {
    return { valid: false, reason: 'Invalid or missing version in release.json.' };
  }
  if (channelRaw !== 'stable' && channelRaw !== 'beta' && channelRaw !== 'rc') {
    return { valid: false, reason: 'channel must be stable, beta, or rc.' };
  }

  const shaRaw = typeof obj.sha256 === 'string'
    ? obj.sha256.trim().toLowerCase()
    : typeof obj.checksumSha256 === 'string'
      ? obj.checksumSha256.trim().toLowerCase()
      : '';
  if (shaRaw && !/^[0-9a-f]{64}$/.test(shaRaw)) {
    return { valid: false, reason: 'sha256 must be a valid 64-character hex digest.' };
  }

  const releaseUrl = isSafeHttpsUrl(obj.releaseUrl) ? obj.releaseUrl.trim() : undefined;
  const downloadUrl = isSafeHttpsUrl(obj.downloadUrl) ? obj.downloadUrl.trim() : undefined;
  const assetFileId = typeof obj.assetFileId === 'string' && /^[a-zA-Z0-9_-]{6,160}$/.test(obj.assetFileId.trim())
    ? obj.assetFileId.trim()
    : undefined;
  const releaseNotes = typeof obj.releaseNotes === 'string'
    ? obj.releaseNotes.trim().slice(0, 7800)
    : `Google Drive release v${version}`;
  const publishedAt = typeof obj.publishedAt === 'string' && obj.publishedAt.trim()
    ? obj.publishedAt.trim().slice(0, 60)
    : undefined;

  return {
    valid: true,
    manifest: {
      softwareId,
      version,
      releaseChannel: channelRaw,
      releaseNotes: releaseNotes || `Release v${version}`,
      assetFileId,
      sha256: shaRaw || undefined,
      releaseUrl,
      downloadUrl,
      publishedAt,
    },
  };
}

export function buildSoftwareNotificationPayload(params: {
  softwareId: string;
  softwareName: string;
  releaseId: string;
  version: string;
  releaseChannel: SoftwareReleaseChannel;
  releaseNotes: string;
}): {
  title: string;
  summary: string;
  targetUrl: string;
} {
  const channelLabel = params.releaseChannel === 'stable'
    ? ''
    : ` (${params.releaseChannel.toUpperCase()})`;
  const title = `${params.softwareName} v${params.version}${channelLabel}`.slice(0, 160);
  const firstLine = params.releaseNotes
    .split('\n')
    .map((line) => line.replace(/^[#>*\s-]+/, '').trim())
    .find(Boolean) || 'New verified release available.';
  const summary = firstLine.slice(0, 390);
  const targetUrl = `/software-updates?software=${encodeURIComponent(params.softwareId)}&release=${encodeURIComponent(params.releaseId)}`.slice(0, 300);
  return { title, summary, targetUrl };
}
