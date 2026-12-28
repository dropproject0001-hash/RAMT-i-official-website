import type {
  AlbumRecord,
  DocumentRecord,
  ProjectRecord,
  PublicationStatus,
  UpdateRecord,
} from './types';

export type VideoEmbedKind = 'youtube' | 'vimeo' | 'direct' | 'invalid';

export interface ParsedVideoSource {
  kind: VideoEmbedKind;
  embedUrl?: string;
  directUrl?: string;
}

/**
 * Safely parses YouTube, Vimeo, or direct MP4/WebM/Ogg URLs into safe embed/playback targets.
 */
export function parseVideoEmbedUrl(rawUrl?: string | null): ParsedVideoSource {
  if (!rawUrl) return { kind: 'invalid' };
  const trimmed = rawUrl.trim();
  if (!trimmed) return { kind: 'invalid' };

  if (trimmed.startsWith('/')) {
    if (/\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(trimmed)) {
      return { kind: 'direct', directUrl: trimmed };
    }
    return { kind: 'invalid' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { kind: 'invalid' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { kind: 'invalid' };
  }

  const host = parsed.hostname.toLowerCase();

  // YouTube
  if (host === 'youtu.be' || host.endsWith('youtube.com')) {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.replace(/^\//, '').split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.replace('/embed/', '').split('/')[0] || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.replace('/shorts/', '').split('/')[0] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }

    if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        kind: 'youtube',
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
      };
    }
    return { kind: 'invalid' };
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
    if (match?.[1]) {
      return {
        kind: 'vimeo',
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
      };
    }
    return { kind: 'invalid' };
  }

  // Direct HTML5 video or Firebase Storage URL
  if (
    /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(parsed.pathname) ||
    host.includes('firebasestorage.googleapis.com') ||
    host.endsWith('.firebasestorage.app')
  ) {
    return { kind: 'direct', directUrl: trimmed };
  }

  return { kind: 'invalid' };
}

/**
 * Determines whether a published item with an optional scheduledDate (YYYY-MM-DD) is live as of referenceDate.
 */
export function isScheduledReleaseLive(
  publicationStatus: PublicationStatus,
  scheduledDate?: string | null,
  referenceDateISO?: string,
): boolean {
  if (publicationStatus !== 'published') return false;
  const trimmed = (scheduledDate || '').trim();
  if (!trimmed) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return true;
  const todayISO = referenceDateISO || new Date().toISOString().slice(0, 10);
  return trimmed <= todayISO;
}

export type DocumentPreviewKind = 'pdf' | 'text' | 'image' | 'external';

/**
 * Classifies a document for the inline Technical Documentation Viewer.
 */
export function getDocumentPreviewKind(mimeType?: string, fileName?: string, fileUrl?: string): DocumentPreviewKind {
  const mime = (mimeType || '').toLowerCase();
  const target = `${fileName || ''} ${fileUrl || ''}`.toLowerCase();

  if (mime.includes('pdf') || /\.pdf(\?|$)/.test(target)) return 'pdf';
  if (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg)(\?|$)/.test(target)
  ) {
    return 'image';
  }
  if (
    mime.startsWith('text/') ||
    /\.(md|markdown|txt|csv|json|log)(\?|$)/.test(target)
  ) {
    return 'text';
  }
  return 'external';
}

export interface GlobalSearchHit {
  id: string;
  kind: 'project' | 'update' | 'album' | 'document';
  title: string;
  subtitle: string;
  href: string;
  score: number;
  externalUrl?: string;
}

/**
 * Searches published public entities and ranks matches deterministically.
 */
export function searchPublicCatalog(
  queryText: string,
  catalog: {
    projects: ProjectRecord[];
    updates: UpdateRecord[];
    albums: AlbumRecord[];
    documents: DocumentRecord[];
  },
): GlobalSearchHit[] {
  const q = queryText.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);

  const scoreText = (primary: string, secondary: string): number => {
    const p = primary.toLowerCase();
    const s = secondary.toLowerCase();
    let score = 0;
    if (p === q) score += 100;
    else if (p.startsWith(q)) score += 60;
    else if (p.includes(q)) score += 40;

    for (const t of tokens) {
      if (p.includes(t)) score += 20;
      if (s.includes(t)) score += 8;
    }
    return score;
  };

  const hits: GlobalSearchHit[] = [];

  for (const p of catalog.projects) {
    const secondary = [
      p.tagline || '',
      p.shortDescription || '',
      p.categoryName || '',
      ...(p.features || []),
      ...(p.specs || []).map((sp) => `${sp.label} ${sp.value}`),
    ].join(' ');
    const score = scoreText(p.title, secondary);
    if (score > 0) {
      hits.push({
        id: p.id,
        kind: 'project',
        title: p.title,
        subtitle: `${p.categoryName} · ${p.developmentStatus}`,
        href: `/projects/${p.slug}`,
        score: score + (p.featured ? 5 : 0),
      });
    }
  }

  for (const u of catalog.updates) {
    const secondary = `${u.summary || ''} ${u.content || ''} ${u.projectTitle || ''} ${u.updateCategory}`;
    const score = scoreText(u.title, secondary);
    if (score > 0) {
      hits.push({
        id: u.id,
        kind: 'update',
        title: u.title,
        subtitle: `${u.displayDate} · ${u.projectTitle || 'Innovation Hub'}`,
        href: '/updates',
        score,
      });
    }
  }

  for (const a of catalog.albums) {
    const secondary = `${a.description || ''} ${a.projectTitle || ''}`;
    const score = scoreText(a.title, secondary);
    if (score > 0) {
      hits.push({
        id: a.id,
        kind: 'album',
        title: a.title,
        subtitle: `Album · ${a.projectTitle || 'Portfolio'}`,
        href: `/gallery?album=${encodeURIComponent(a.id)}`,
        score,
      });
    }
  }

  for (const d of catalog.documents) {
    const secondary = `${d.description || ''} ${d.docType} ${d.projectTitle || ''}`;
    const score = scoreText(d.title, secondary);
    if (score > 0) {
      hits.push({
        id: d.id,
        kind: 'document',
        title: d.title,
        subtitle: `${d.docType} · ${d.projectTitle || 'Innovation Hub'}`,
        href: '/technology',
        score,
        externalUrl: d.fileUrl,
      });
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, 20);
}

/**
 * Splits large arrays into bounded chunks (e.g. for Firestore 500-write batch limits).
 */
export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) return [items];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    out.push(items.slice(i, i + chunkSize));
  }
  return out;
}

export type MediaOrientation = 'portrait' | 'landscape' | 'square';
export type MediaCategoryFilter = 'all' | 'desktop' | 'mobile' | 'hardware' | 'video';

export interface MediaClassifiable {
  width?: number;
  height?: number;
  url?: string;
  caption?: string;
  altText?: string;
  mimeType?: string;
}

const PORTRAIT_FILE_HINTS = [
  '125215',
  '125351',
  '125414',
  '125543',
  '020739',
  '021627',
  '211325',
  '211354',
];

/**
 * Classifies a photo as portrait, landscape, or square using explicit pixel dimensions
 * when available, falling back to safe filename/caption heuristics before image load.
 */
export function classifyMediaOrientation(item: MediaClassifiable): MediaOrientation {
  if (item.width && item.height && item.width > 0 && item.height > 0) {
    const ratio = item.width / item.height;
    if (ratio < 0.85) return 'portrait';
    if (ratio > 1.18) return 'landscape';
    return 'square';
  }

  const haystack = `${item.url || ''} ${item.caption || ''} ${item.altText || ''}`.toLowerCase();
  if (haystack.includes('landscape')) return 'landscape';
  if (PORTRAIT_FILE_HINTS.some((hint) => haystack.includes(hint))) return 'portrait';
  if (
    haystack.includes('app-icon') ||
    haystack.includes('app_icon') ||
    haystack.includes('emblem') ||
    haystack.includes('instapay_qr')
  ) {
    return 'square';
  }
  return 'landscape';
}

/**
 * Maps a media record into a public gallery filter bucket: desktop, mobile, hardware, or video.
 */
export function classifyMediaCategory(item: MediaClassifiable): Exclude<MediaCategoryFilter, 'all'> {
  const mime = (item.mimeType || '').toLowerCase();
  const url = (item.url || '').toLowerCase();
  if (mime.startsWith('video/') || /\.(mp4|webm|ogg|mov)(\?|$)/.test(url)) {
    return 'video';
  }

  const text = `${item.url || ''} ${item.caption || ''} ${item.altText || ''}`.toLowerCase();
  const hardwareKeywords = [
    'esp32',
    'opendiag',
    'hardware',
    'enclosure',
    'cnc',
    'pcb',
    'board',
    'ecu',
    'heatsink',
    'harness',
    'bench',
    'obd-ii telemetry connector',
    'connector housing',
    'pinout',
  ];

  // Explicitly portrait mobile captures belong under Mobile unless clearly hardware photos
  const orientation = classifyMediaOrientation(item);
  if (
    text.includes('opendiag') ||
    text.includes('esp32') ||
    text.includes('pcb') ||
    text.includes('enclosure') ||
    text.includes('heatsink') ||
    text.includes('cnc-machined') ||
    text.includes('bench')
  ) {
    if (orientation !== 'portrait' || text.includes('board photo') || text.includes('schematic overlay')) {
      return 'hardware';
    }
  }

  if (orientation === 'portrait' || text.includes('mobile') || text.includes('landscape mobile')) {
    return 'mobile';
  }

  if (hardwareKeywords.some((kw) => text.includes(kw))) {
    return 'hardware';
  }

  return 'desktop';
}

/**
 * Immutably moves an array item from fromIndex to toIndex for drag-and-drop reordering.
 */
export function reorderItemsByIndex<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Builds a canonical shareable project URL.
 */
export function buildProjectShareUrl(slug: string, origin?: string): string {
  const cleanOrigin = (origin || '').replace(/\/+$/, '');
  const cleanSlug = encodeURIComponent(slug.trim());
  return `${cleanOrigin}/projects/${cleanSlug}`;
}

/**
 * Builds a canonical shareable gallery album deep link with optional media filter.
 */
export function buildAlbumShareUrl(
  albumId: string,
  filter?: MediaCategoryFilter,
  origin?: string,
): string {
  const cleanOrigin = (origin || '').replace(/\/+$/, '');
  const params = new URLSearchParams();
  if (albumId) params.set('album', albumId);
  if (filter && filter !== 'all') params.set('media', filter);
  const qs = params.toString();
  return qs ? `${cleanOrigin}/gallery?${qs}` : `${cleanOrigin}/gallery`;
}

/**
 * Builds an internal /contact path pre-populated with a project slug and optional demo topic.
 */
export function buildProjectInquiryPath(
  slug: string,
  options?: { topic?: 'demo' | 'licensing' | 'general' },
): string {
  const params = new URLSearchParams();
  if (slug.trim()) params.set('project', slug.trim());
  if (options?.topic && options.topic !== 'general') {
    params.set('topic', options.topic);
  }
  const qs = params.toString();
  return qs ? `/contact?${qs}` : '/contact';
}

