import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Link2,
  Loader2,
  Play,
  Search,
  Square,
  Volume2,
} from 'lucide-react';
import { listPublicAlbums, listPublicPhotos, listPublicProjects } from '../../lib/repository';
import {
  buildAlbumShareUrl,
  classifyMediaCategory,
  parseVideoEmbedUrl,
  type MediaCategoryFilter,
} from '../../lib/hubUtils';
import type { AlbumRecord, PhotoRecord, ProjectRecord, VideoDemoItem } from '../../lib/types';
import { SafeImage } from '../../components/SafeImage';
import { AdaptiveMediaCard } from '../../components/AdaptiveMediaCard';
import { CountUpNumber } from '../../components/CountUpNumber';
import { Lightbox } from '../../components/Lightbox';
import {
  NARRATION_VOICES,
  useCaptionNarration,
  type NarrationVoiceId,
} from '../../hooks/useCaptionNarration';
import type { PublicOutletContext } from '../../components/PublicLayout';

const MEDIA_TABS: Array<{ id: MediaCategoryFilter; label: string }> = [
  { id: 'all', label: 'All Media' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'hardware', label: 'Hardware' },
  { id: 'video', label: 'Videos' },
];

interface GalleryVideoItem {
  id: string;
  projectId: string;
  projectTitle: string;
  video: VideoDemoItem;
  parsed: ReturnType<typeof parseVideoEmbedUrl>;
}

const AdaptiveAlbumCover: React.FC<{ src?: string; alt: string }> = ({ src, alt }) => {
  const [containMode, setContainMode] = useState(false);
  return (
    <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--ramti-border)] bg-[var(--ramti-bg)] flex items-center justify-center">
      <SafeImage
        src={src}
        alt={alt}
        fallbackLabel={alt}
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            const ratio = img.naturalWidth / img.naturalHeight;
            setContainMode(ratio <= 1.25 || ratio >= 2.05);
          }
        }}
        className={
          containMode
            ? 'h-full w-full object-contain p-3 transition-transform duration-300 group-hover:scale-[1.03]'
            : 'h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]'
        }
      />
    </div>
  );
};

export const GalleryPage: React.FC = () => {
  const { openSearch } = useOutletContext<PublicOutletContext>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [queryText, setQueryText] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'albums' | 'media'>('albums');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [loading, setLoading] = useState(true);
  const narration = useCaptionNarration();

  const activeAlbumId = searchParams.get('album');
  const rawMediaParam = searchParams.get('media') as MediaCategoryFilter | null;
  const mediaFilter: MediaCategoryFilter =
    rawMediaParam && MEDIA_TABS.some((t) => t.id === rawMediaParam) ? rawMediaParam : 'all';

  useEffect(() => {
    if (rawMediaParam && !activeAlbumId) {
      setViewMode('media');
    }
  }, [rawMediaParam, activeAlbumId]);

  useEffect(() => {
    let active = true;
    Promise.all([listPublicAlbums(), listPublicPhotos(), listPublicProjects()])
      .then(([a, ph, pr]) => {
        if (!active) return;
        setAlbums(a);
        setPhotos(ph);
        setProjects(pr);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeAlbum = useMemo(
    () => albums.find((a) => a.id === activeAlbumId) || null,
    [albums, activeAlbumId],
  );

  const setMediaFilter = (next: MediaCategoryFilter) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') {
      params.delete('media');
    } else {
      params.set('media', next);
    }
    setSearchParams(params);
  };

  const allVideos = useMemo<GalleryVideoItem[]>(() => {
    const out: GalleryVideoItem[] = [];
    for (const proj of projects) {
      for (let i = 0; i < (proj.videos || []).length; i += 1) {
        const video = proj.videos![i];
        const parsed = parseVideoEmbedUrl(video.url);
        if (parsed.kind !== 'invalid') {
          out.push({
            id: `${proj.id}-vid-${i}`,
            projectId: proj.id,
            projectTitle: proj.title,
            video,
            parsed,
          });
        }
      }
    }
    return out;
  }, [projects]);

  const filteredAlbums = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return albums.filter((a) => {
      if (projectFilter !== 'all' && a.projectId !== projectFilter) return false;
      if (q) {
        const hay = `${a.title} ${a.description || ''} ${a.projectTitle || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [albums, projectFilter, queryText]);

  const scopedPhotos = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return photos.filter((p) => {
      if (activeAlbum) return p.albumId === activeAlbum.id;
      if (projectFilter !== 'all' && p.projectId !== projectFilter) return false;
      if (q) {
        const hay = `${p.caption || ''} ${p.altText || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [photos, activeAlbum, projectFilter, queryText]);

  const scopedVideos = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return allVideos.filter((v) => {
      if (activeAlbum) return v.projectId === activeAlbum.projectId;
      if (projectFilter !== 'all' && v.projectId !== projectFilter) return false;
      if (q) {
        const hay = `${v.video.title} ${v.video.caption || ''} ${v.projectTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allVideos, activeAlbum, projectFilter, queryText]);

  const mediaCounts = useMemo(() => {
    const counts: Record<MediaCategoryFilter, number> = {
      all: scopedPhotos.length + scopedVideos.length,
      desktop: 0,
      mobile: 0,
      hardware: 0,
      video: scopedVideos.length,
    };
    for (const p of scopedPhotos) {
      const kind = classifyMediaCategory(p);
      counts[kind] = (counts[kind] || 0) + 1;
    }
    return counts;
  }, [scopedPhotos, scopedVideos]);

  const filteredPhotos = useMemo(() => {
    if (mediaFilter === 'video') return [];
    if (mediaFilter === 'all') return scopedPhotos;
    return scopedPhotos.filter((p) => classifyMediaCategory(p) === mediaFilter);
  }, [scopedPhotos, mediaFilter]);

  const visibleVideos = useMemo(() => {
    if (mediaFilter === 'all' || mediaFilter === 'video') return scopedVideos;
    return [];
  }, [scopedVideos, mediaFilter]);

  const handleCopyShareLink = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = activeAlbum
      ? buildAlbumShareUrl(activeAlbum.id, mediaFilter, origin)
      : buildAlbumShareUrl('', mediaFilter, origin);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const renderMediaFilterBar = () => (
    <div
      className="flex items-center gap-1.5 overflow-x-auto pb-1"
      role="tablist"
      aria-label="Filter gallery media by type"
    >
      {MEDIA_TABS.map((tab) => {
        const active = mediaFilter === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              setLightboxIndex(null);
              setMediaFilter(tab.id);
            }}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              active
                ? 'bg-[#2E8BFF] text-white'
                : 'border border-[var(--ramti-border)] bg-[var(--ramti-surface)] text-[var(--ramti-muted)] hover:text-[var(--ramti-text)] hover:border-[#3E4C63]'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`font-mono-nums text-[11px] ${
                active ? 'text-white/85' : 'text-[var(--ramti-muted)]'
              }`}
            >
              <CountUpNumber value={mediaCounts[tab.id]} durationMs={600} triggerOnView={false} />
            </span>
          </button>
        );
      })}
    </div>
  );

  const renderVideosSection = () => {
    if (visibleVideos.length === 0) return null;
    return (
      <div className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-[#1E2533] pb-2">
          <h2 className="font-display text-lg font-semibold text-[var(--ramti-text)]">
            Video Demonstrations
          </h2>
          <span className="font-mono-nums text-xs text-[#7E8DA3]">
            {visibleVideos.length} {visibleVideos.length === 1 ? 'clip' : 'clips'}
          </span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visibleVideos.map((entry) => (
            <div
              key={entry.id}
              className="overflow-hidden rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)]"
            >
              <div className="aspect-video w-full bg-black border-b border-[#1E2533]">
                {entry.parsed.kind === 'direct' && entry.parsed.directUrl ? (
                  <video
                    src={entry.parsed.directUrl}
                    controls
                    preload="metadata"
                    className="h-full w-full object-contain"
                  />
                ) : entry.parsed.embedUrl ? (
                  <iframe
                    src={entry.parsed.embedUrl}
                    title={entry.video.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full border-0"
                  />
                ) : null}
              </div>
              <div className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#7E8DA3]">
                  <span className="inline-flex items-center gap-1.5 text-[#52A0FF]">
                    <Play className="h-3 w-3" />
                    {entry.projectTitle}
                  </span>
                  {entry.video.duration && (
                    <span className="font-mono-nums">{entry.video.duration}</span>
                  )}
                </div>
                <h3 className="font-display text-base font-semibold text-[var(--ramti-text)]">
                  {entry.video.title}
                </h3>
                {entry.video.caption && (
                  <p className="text-xs text-[var(--ramti-muted)] leading-relaxed">{entry.video.caption}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderPhotosGrid = (emptyLabel: string) => {
    if (mediaFilter === 'video') return null;
    if (filteredPhotos.length === 0) {
      return (
        <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-10 text-center text-sm text-[var(--ramti-muted)]">
          {emptyLabel}
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {filteredPhotos.map((photo, idx) => (
          <AdaptiveMediaCard
            key={photo.id}
            photo={photo}
            fallbackLabel={activeAlbum?.title || 'Gallery photograph'}
            onClick={() => setLightboxIndex(idx)}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="executive-spotlight">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14 sm:py-16">
      {activeAlbum ? (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                narration.stop();
                setLightboxIndex(null);
                setSearchParams({});
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Albums
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {(() => {
                const albumKey = `album:${activeAlbum.id}`;
                const albumScript = [activeAlbum.title, activeAlbum.description || '']
                  .filter(Boolean)
                  .join('. ');
                const isAlbumActive = narration.activeKey === albumKey;
                const isAlbumLoading = isAlbumActive && narration.status === 'loading';
                const isAlbumPlaying = isAlbumActive && narration.status === 'playing';
                const isAlbumError = isAlbumActive && narration.status === 'error';
                return (
                  <>
                    <select
                      value={narration.voiceId}
                      onChange={(e) => narration.setVoiceId(e.target.value as NarrationVoiceId)}
                      aria-label="Album narration voice"
                      data-testid="album-voice-select"
                      className="rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-2.5 py-2 text-xs font-medium text-[var(--ramti-text)] focus:border-[#2E8BFF] focus:outline-none"
                    >
                      {NARRATION_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      data-testid="album-narrate-btn"
                      onClick={() => void narration.narrate(albumKey, albumScript)}
                      aria-pressed={isAlbumPlaying || isAlbumLoading}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isAlbumPlaying
                          ? 'border-[var(--ramti-secondary)] bg-[var(--ramti-secondary)]/15 text-[var(--ramti-secondary)]'
                          : isAlbumLoading
                            ? 'border-[var(--ramti-primary)] bg-[var(--ramti-primary)]/12 text-[var(--ramti-primary)]'
                            : 'border-[var(--ramti-border)] bg-[var(--ramti-surface)] text-[var(--ramti-text)] hover:border-[var(--ramti-primary)]'
                      }`}
                    >
                      {isAlbumLoading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Generating...
                        </>
                      ) : isAlbumPlaying ? (
                        <>
                          <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                          Stop Narration
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5 text-[var(--ramti-primary)]" aria-hidden="true" />
                          {isAlbumError ? 'Retry Audio' : 'Listen to Album'}
                        </>
                      )}
                    </button>
                  </>
                );
              })()}
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60 transition-colors"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5 text-[#52A0FF]" />
                    Share Album Link
                  </>
                )}
              </button>
            </div>
          </div>

          {narration.activeKey === `album:${activeAlbum.id}` &&
            narration.status === 'error' &&
            narration.errorMessage && (
              <div
                role="alert"
                data-testid="album-narration-error"
                className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-200"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{narration.errorMessage}</span>
              </div>
            )}

          <div className="max-w-3xl">
            <div className="text-xs text-[var(--ramti-muted)]">
              {activeAlbum.projectTitle || 'Innovation Hub'}
              <span className="mx-2 text-[#3F4D63]" aria-hidden="true">·</span>
              <CountUpNumber value={scopedPhotos.length} suffix=" photos" durationMs={700} triggerOnView={false} />
              {scopedVideos.length > 0 && (
                <>
                  <span className="mx-2 text-[#3F4D63]" aria-hidden="true">·</span>
                  <CountUpNumber value={scopedVideos.length} suffix=" video" durationMs={700} triggerOnView={false} />
                </>
              )}
            </div>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ramti-text)] text-balance">
              {activeAlbum.title}
            </h1>
            {activeAlbum.description && (
              <p className="mt-3 text-base text-[var(--ramti-muted)] leading-relaxed">{activeAlbum.description}</p>
            )}
          </div>

          <div className="border-t border-b border-[#252D3C]/80 py-4">
            {renderMediaFilterBar()}
          </div>

          {renderVideosSection()}
          {renderPhotosGrid('No published photographs match the selected media filter in this album.')}

          <Lightbox
            photos={filteredPhotos}
            activeIndex={lightboxIndex}
            onClose={() => setLightboxIndex(null)}
            onChangeIndex={(next) => setLightboxIndex(next)}
            narration={narration}
          />
        </div>
      ) : (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="font-mono-nums text-[11px] uppercase tracking-[0.2em] text-[#52A0FF] mb-3">
                Visual Archive
              </div>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--ramti-text)]">
                Gallery
              </h1>
              <p className="mt-3 text-base text-[var(--ramti-muted)] leading-relaxed">
                Browse published albums and adaptive captures across desktop workstations, mobile diagnostics, hardware rigs, and demo videos.
              </p>
            </div>
            <div className="inline-flex items-center rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-1 self-start">
              <button
                type="button"
                onClick={() => setViewMode('albums')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  viewMode === 'albums'
                    ? 'bg-[var(--ramti-elevated)] text-[var(--ramti-text)]'
                    : 'text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]'
                }`}
              >
                Albums
              </button>
              <button
                type="button"
                onClick={() => setViewMode('media')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  viewMode === 'media'
                    ? 'bg-[var(--ramti-elevated)] text-[var(--ramti-text)]'
                    : 'text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]'
                }`}
              >
                All Media
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--ramti-border)]/70 rounded-xl border border-[#252D3C]/80 bg-[#0B0E14]/75">
            <div className="px-6 py-5">
              <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
                <CountUpNumber value={albums.length} loading={loading} durationMs={800} triggerOnView={false} />
              </div>
              <div className="mt-1 text-xs text-[var(--ramti-muted)]">Published albums</div>
            </div>
            <div className="px-6 py-5">
              <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
                <CountUpNumber value={photos.length} loading={loading} durationMs={950} triggerOnView={false} />
              </div>
              <div className="mt-1 text-xs text-[var(--ramti-muted)]">Verified captures</div>
            </div>
            <div className="px-6 py-5">
              <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
                <CountUpNumber value={allVideos.length} loading={loading} durationMs={1050} triggerOnView={false} />
              </div>
              <div className="mt-1 text-xs text-[var(--ramti-muted)]">Video walkthroughs</div>
            </div>
            <div className="px-6 py-5">
              <div className="font-display text-2xl sm:text-3xl font-semibold text-[#52A0FF]">
                <CountUpNumber
                  value={new Set(albums.map((a) => a.projectId)).size}
                  loading={loading}
                  durationMs={1150}
                  triggerOnView={false}
                />
              </div>
              <div className="mt-1 text-xs text-[var(--ramti-muted)]">Showcased projects</div>
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-b border-[var(--ramti-border)] py-5">
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ramti-muted)]" />
                <input
                  type="search"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder={viewMode === 'albums' ? 'Search album titles...' : 'Search captions, rigs, or demos...'}
                  className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] pl-10 pr-4 py-2 text-sm text-[var(--ramti-text)] placeholder:text-[var(--ramti-muted)] focus:border-[#2E8BFF] focus:outline-none"
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  aria-label="Filter gallery by project"
                  className="w-full sm:w-auto max-w-full min-w-0 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3.5 py-2 text-sm text-[var(--ramti-text)] focus:border-[#2E8BFF] focus:outline-none"
                >
                  <option value="all">All Projects</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => openSearch('catalog')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Search className="h-3.5 w-3.5 text-[#52A0FF]" />
                  Search Hub
                </button>
              </div>
            </div>

            {viewMode === 'media' && renderMediaFilterBar()}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-72 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] animate-pulse" />
              ))}
            </div>
          ) : viewMode === 'media' ? (
            <div className="space-y-10">
              {renderVideosSection()}
              {renderPhotosGrid('No matching published media found for this filter.')}
              <Lightbox
                photos={filteredPhotos}
                activeIndex={lightboxIndex}
                onClose={() => setLightboxIndex(null)}
                onChangeIndex={(next) => setLightboxIndex(next)}
                narration={narration}
              />
            </div>
          ) : filteredAlbums.length === 0 ? (
            <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-12 text-center text-sm text-[var(--ramti-muted)]">
              No matching public albums found.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredAlbums.map((album) => {
                const count = photos.filter((p) => p.albumId === album.id).length;
                return (
                  <button
                    key={album.id}
                    type="button"
                    onClick={() => setSearchParams({ album: album.id })}
                    className="executive-card group flex flex-col h-full overflow-hidden rounded-xl text-left"
                  >
                    <AdaptiveAlbumCover src={album.coverUrl} alt={album.title} />
                    <div className="flex flex-col flex-1 p-5">
                      <div className="flex items-center justify-between gap-3 text-xs text-[var(--ramti-muted)]">
                        <span className="truncate">{album.projectTitle || 'Innovation Hub'}</span>
                        <span className="font-mono-nums whitespace-nowrap shrink-0 text-[#7E8DA3]">{count} photos</span>
                      </div>
                      <h2 className="mt-2 font-display text-lg font-semibold text-[var(--ramti-text)]">{album.title}</h2>
                      {album.description && (
                        <p className="mt-1.5 text-sm text-[var(--ramti-muted)] line-clamp-2">{album.description}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
