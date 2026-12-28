import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Eye,
  FileText,
  Link2,
  Lock,
  Mail,
  Play,
  Video,
} from 'lucide-react';
import {
  getPublicProjectBySlug,
  listPublicProjects,
  listPublicAlbums,
  listPublicPhotos,
  listPublicUpdates,
  listPublicDocuments,
} from '../../lib/repository';
import {
  buildProjectInquiryPath,
  buildProjectShareUrl,
  classifyMediaCategory,
  parseVideoEmbedUrl,
  type MediaCategoryFilter,
} from '../../lib/hubUtils';
import { parseSingleQuantitativeMetric } from '../../lib/countUp';
import { EXECUTIVE_COLLECTION_MEDIA, GENERATED_BANNERS } from '../../lib/seedData';
import {
  formatBytes,
  safeUrl,
  type ProjectRecord,
  type AlbumRecord,
  type PhotoRecord,
  type UpdateRecord,
  type DocumentRecord,
} from '../../lib/types';
import { SafeImage, ProjectEmblem } from '../../components/SafeImage';
import { AdaptiveMediaCard } from '../../components/AdaptiveMediaCard';
import { ProjectArchitectureDiagram } from '../../components/ProjectArchitectureDiagram';
import { CountUpNumber } from '../../components/CountUpNumber';
import {
  LabBenchmarksSection,
  PROJECT_LAB_BENCHMARKS,
  type BenchmarkMetricItem,
} from '../../components/LabBenchmarksSection';
import { Lightbox } from '../../components/Lightbox';
import { DocumentViewerModal } from '../../components/DocumentViewerModal';

const InteractivePcbViewer = lazy(() =>
  import('../../components/InteractivePcbViewer').then((m) => ({
    default: m.InteractivePcbViewer,
  })),
);

const AutoSyncTelemetryChart = lazy(() =>
  import('../../components/AutoSyncTelemetryChart').then((m) => ({
    default: m.AutoSyncTelemetryChart,
  })),
);

const SimulatedRemapCard = lazy(() =>
  import('../../components/SimulatedRemapCard').then((m) => ({
    default: m.SimulatedRemapCard,
  })),
);

const GALLERY_TABS: Array<{ id: Exclude<MediaCategoryFilter, 'video'>; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'desktop', label: 'Desktop' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'hardware', label: 'Hardware' },
];

export const ProjectDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [updates, setUpdates] = useState<UpdateRecord[]>([]);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [related, setRelated] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [mediaFilter, setMediaFilter] = useState<Exclude<MediaCategoryFilter, 'video'>>('all');
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setProject(null);
    setMediaFilter('all');
    setActiveVideoIndex(0);
    setLightboxIndex(null);

    getPublicProjectBySlug(slug)
      .then(async (found) => {
        if (!active) return;
        setProject(found);
        if (!found) {
          setLoading(false);
          return;
        }
        const [a, p, u, d, all] = await Promise.all([
          listPublicAlbums(found.id),
          listPublicPhotos(),
          listPublicUpdates(found.id),
          listPublicDocuments(found.id),
          listPublicProjects(),
        ]);
        if (!active) return;
        setAlbums(a);
        setPhotos(p.filter((ph) => ph.projectId === found.id));
        setUpdates(u);
        setDocs(d);
        setRelated(all.filter((item) => item.id !== found.id).slice(0, 3));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const photoCounts = useMemo(() => {
    const counts: Record<Exclude<MediaCategoryFilter, 'video'>, number> = {
      all: photos.length,
      desktop: 0,
      mobile: 0,
      hardware: 0,
    };
    for (const ph of photos) {
      const cat = classifyMediaCategory(ph);
      if (cat !== 'video') {
        counts[cat] = (counts[cat] || 0) + 1;
      }
    }
    return counts;
  }, [photos]);

  const filteredPhotos = useMemo(() => {
    if (mediaFilter === 'all') return photos;
    return photos.filter((ph) => classifyMediaCategory(ph) === mediaFilter);
  }, [photos, mediaFilter]);

  const handleShareProject = async () => {
    if (!project) return;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const url = buildProjectShareUrl(project.slug, origin);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 space-y-6">
        <div className="h-8 w-40 rounded bg-[var(--ramti-surface)] animate-pulse" />
        <div className="h-80 w-full rounded-xl bg-[var(--ramti-surface)] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="h-32 rounded-xl bg-[var(--ramti-surface)] animate-pulse" />
          <div className="h-32 rounded-xl bg-[var(--ramti-surface)] animate-pulse" />
          <div className="h-32 rounded-xl bg-[var(--ramti-surface)] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="mx-auto max-w-3xl px-5 sm:px-8 py-24 text-center">
        <Lock className="h-8 w-8 text-[var(--ramti-muted)] mx-auto mb-4" />
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ramti-text)]">
          Project unavailable
        </h1>
        <p className="mt-3 text-sm text-[var(--ramti-muted)] leading-relaxed">
          This project does not exist or is currently unpublished, private, or archived inside Admin Headquarters.
        </p>
        <Link
          to="/projects"
          className="mt-7 inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#52A0FF] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to Published Projects
        </Link>
      </div>
    );
  }

  const validVideos = (project.videos || [])
    .map((v) => ({ item: v, parsed: parseVideoEmbedUrl(v.url) }))
    .filter((x) => x.parsed.kind !== 'invalid');
  const safeVideoIdx = Math.min(activeVideoIndex, Math.max(0, validVideos.length - 1));
  const currentVideo = validVideos[safeVideoIdx];

  const projectBenchmarks: BenchmarkMetricItem[] = PROJECT_LAB_BENCHMARKS[project.slug] || [
    {
      label: 'Engineering Objectives',
      value: project.objectives?.length || 0,
      detail: 'Documented technical goals guiding this platform release',
    },
    {
      label: 'Verified Capabilities',
      value: project.features?.length || 0,
      detail: 'Core system features validated across workshop workflows',
    },
    {
      label: 'Published Captures',
      value: photos.length,
      detail: 'Approved desktop, mobile, and hardware gallery frames',
    },
    {
      label: 'Timeline Milestones',
      value: project.milestones?.length || 0,
      detail: 'Recorded development phases and engineering releases',
    },
  ];

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative overflow-hidden border-b border-[#1E2636] executive-spotlight">
        <div className="pointer-events-none absolute inset-0 dot-grid-subtle opacity-50" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-5 sm:px-8 pt-10 pb-14">
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ramti-muted)] hover:text-[var(--ramti-text)] transition-colors mb-8"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Projects
          </Link>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex items-center gap-4 mb-5">
                <ProjectEmblem logoUrl={project.logoUrl} title={project.title} size="lg" />
                <div className="text-xs text-[var(--ramti-muted)] space-y-1">
                  <div>{project.categoryName}</div>
                  <div>
                    <span>{project.developmentStatus}</span>
                    {project.versionLabel && (
                      <>
                        <span className="mx-2 text-[#3F4D63]" aria-hidden="true">·</span>
                        <span>{project.versionLabel}</span>
                      </>
                    )}
                    {project.year && (
                      <>
                        <span className="mx-2 text-[#3F4D63]" aria-hidden="true">·</span>
                        <span className="font-mono-nums">{project.year}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--ramti-text)] text-balance">
                {project.title}
              </h1>
              {project.tagline && (
                <p className="mt-3 text-base font-medium text-[#52A0FF]">{project.tagline}</p>
              )}
              <p className="mt-4 text-base leading-relaxed text-[var(--ramti-muted)]">
                {project.shortDescription}
              </p>

              {/* Direct Inquiry & Share Actions */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link
                  to={buildProjectInquiryPath(project.slug, { topic: 'demo' })}
                  className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#52A0FF] transition-colors whitespace-nowrap"
                >
                  <Mail className="h-4 w-4" />
                  Request Demo / Inquire
                </Link>
                <button
                  type="button"
                  onClick={() => void handleShareProject()}
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-4 py-2.5 text-sm font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60 transition-colors whitespace-nowrap"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" />
                      Link Copied
                    </>
                  ) : (
                    <>
                      <Link2 className="h-4 w-4 text-[#52A0FF]" />
                      Share Link
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative overflow-hidden rounded-xl border border-[#2A3548] bg-[#0E131B] aspect-[16/10] lg:h-full lg:aspect-auto shadow-[0_24px_64px_rgba(0,0,0,0.58)]">
                <SafeImage
                  src={
                    project.slug === 'auto-electric-lab-remastered-executive-edition' &&
                    (project.bannerUrl || project.thumbnailUrl) === EXECUTIVE_COLLECTION_MEDIA.bannerFlagship
                      ? GENERATED_BANNERS.executiveStudio
                      : project.bannerUrl || project.thumbnailUrl
                  }
                  alt={project.title}
                  loading="eager"
                  fallbackLabel={project.title}
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#7CB7FF]/45 to-transparent" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-16 space-y-20">
        {/* Introduction & Technical Specs */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-10">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)]">Overview</h2>
              <p className="mt-4 text-base leading-relaxed text-[var(--ramti-text)] whitespace-pre-line">
                {project.fullDescription || project.shortDescription}
              </p>
            </div>

            {project.objectives && project.objectives.length > 0 && (
              <div>
                <h3 className="font-display text-xl font-semibold text-[var(--ramti-text)]">Objectives</h3>
                <ul className="mt-4 divide-y divide-[var(--ramti-border)] border-t border-b border-[var(--ramti-border)]">
                  {project.objectives.map((obj, idx) => (
                    <li key={idx} className="py-3.5 flex gap-4 text-sm text-[var(--ramti-text)]">
                      <span className="font-mono-nums text-xs text-[#52A0FF] mt-0.5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{obj}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {project.features && project.features.length > 0 && (
              <div>
                <h3 className="font-display text-xl font-semibold text-[var(--ramti-text)]">Key Features</h3>
                <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {project.features.map((feat, idx) => (
                    <li key={idx} className="border-t border-[var(--ramti-border)] pt-3 text-sm text-[var(--ramti-text)] leading-relaxed">
                      {feat}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-10">
            {project.specs && project.specs.length > 0 && (
              <div>
                <h2 className="font-display text-xl font-semibold text-[var(--ramti-text)] mb-4">
                  Technical Specifications
                </h2>
                <dl className="divide-y divide-[var(--ramti-border)] border-t border-b border-[var(--ramti-border)]">
                  {project.specs.map((spec, idx) => {
                    const parsedSpec = parseSingleQuantitativeMetric(spec.label, spec.value);
                    return (
                      <div key={idx} className="py-3.5 flex items-baseline justify-between gap-4 text-sm">
                        <dt className="text-[var(--ramti-muted)]">{spec.label}</dt>
                        <dd className="text-[var(--ramti-text)] font-medium text-right font-mono-nums">
                          {parsedSpec.animatable ? (
                            <CountUpNumber
                              value={parsedSpec.target}
                              decimals={parsedSpec.decimals}
                              prefix={parsedSpec.prefix}
                              suffix={parsedSpec.suffix}
                              useGrouping={parsedSpec.useGrouping}
                              durationMs={850}
                            />
                          ) : (
                            spec.value
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            )}

            {/* Public Documentation */}
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--ramti-text)] mb-4">
                Public Documentation
              </h2>
              {docs.length === 0 ? (
                <p className="text-sm text-[var(--ramti-muted)] border-t border-[var(--ramti-border)] pt-4">
                  No public manuals or specifications have been released for this project yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--ramti-border)] border-t border-b border-[var(--ramti-border)]">
                  {docs.map((docItem) => {
                    const href = safeUrl(docItem.fileUrl);
                    return (
                      <div key={docItem.id} className="py-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <FileText className="h-4 w-4 text-[#52A0FF] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--ramti-text)] truncate">{docItem.title}</div>
                            <div className="text-xs text-[var(--ramti-muted)]">
                              {docItem.docType}
                              {docItem.sizeBytes ? ` · ${formatBytes(docItem.sizeBytes)}` : ''}
                            </div>
                          </div>
                        </div>
                        {href && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(docItem)}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#52A0FF]" />
                              Preview
                            </button>
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]"
                              aria-label={`Open ${docItem.title}`}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Project Performance & Lab Benchmarks */}
        <LabBenchmarksSection
          title="Performance & Lab Benchmarks"
          subtitle={`Measured system parameters and engineering capacity for ${project.title}.`}
          metrics={projectBenchmarks}
          compact
        />

        {/* AutoSync Full Live D3 Telemetry Console */}
        {project.slug === 'autosync' && (
          <Suspense
            fallback={
              <section className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-6">
                <div className="h-[380px] w-full rounded-lg bg-[var(--ramti-surface)] animate-pulse" />
              </section>
            }
          >
            <AutoSyncTelemetryChart variant="full" />
          </Suspense>
        )}

        {/* RA MTI Remap Simulated Flash Verification Demo */}
        {project.slug === 'ra-mti-remap' && (
          <Suspense
            fallback={
              <section className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-6">
                <div className="h-52 w-full rounded-lg bg-[var(--ramti-surface)] animate-pulse" />
              </section>
            }
          >
            <SimulatedRemapCard />
          </Suspense>
        )}

        {/* System Architecture Blueprint */}
        <ProjectArchitectureDiagram
          slug={project.slug}
          title={project.title}
          categoryName={project.categoryName}
          specsCount={project.specs?.length || 0}
        />

        {/* Interactive 3D Component & PCB Inspection Viewer */}
        <Suspense
          fallback={
            <section className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] p-6 sm:p-8">
              <div className="h-6 w-48 rounded bg-[var(--ramti-surface)] animate-pulse" />
              <div className="mt-4 h-[440px] sm:h-[520px] w-full rounded-lg bg-[var(--ramti-surface)] animate-pulse" />
            </section>
          }
        >
          <InteractivePcbViewer
            slug={project.slug}
            title={project.title}
            categoryName={project.categoryName}
          />
        </Suspense>

        {/* Video Demonstrations OR Demo Walkthrough Slot */}
        {currentVideo ? (
          <section>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)]">
                  Video Demonstrations
                </h2>
                <p className="mt-1 text-sm text-[var(--ramti-muted)]">
                  Recorded bench tests, diagnostic walkthroughs, and live system demos.
                </p>
              </div>
              {currentVideo.item.duration && (
                <span className="font-mono-nums text-xs text-[var(--ramti-muted)]">
                  Duration · {currentVideo.item.duration}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 overflow-hidden rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)]">
                <div className="aspect-video w-full bg-black">
                  {currentVideo.parsed.kind === 'direct' && currentVideo.parsed.directUrl ? (
                    <video
                      key={currentVideo.parsed.directUrl}
                      src={currentVideo.parsed.directUrl}
                      controls
                      preload="metadata"
                      className="h-full w-full object-contain"
                    />
                  ) : currentVideo.parsed.embedUrl ? (
                    <iframe
                      key={currentVideo.parsed.embedUrl}
                      src={currentVideo.parsed.embedUrl}
                      title={currentVideo.item.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full border-0"
                    />
                  ) : null}
                </div>
                <div className="p-4 border-t border-[var(--ramti-border)]">
                  <div className="font-display text-base font-semibold text-[var(--ramti-text)]">
                    {currentVideo.item.title}
                  </div>
                  {currentVideo.item.caption && (
                    <p className="mt-1 text-sm text-[var(--ramti-muted)]">{currentVideo.item.caption}</p>
                  )}
                </div>
              </div>

              {validVideos.length > 1 && (
                <div className="lg:col-span-4 space-y-2.5">
                  {validVideos.map((entry, idx) => (
                    <button
                      key={`${entry.item.title}-${idx}`}
                      type="button"
                      onClick={() => setActiveVideoIndex(idx)}
                      className={`w-full text-left flex items-start gap-3 rounded-lg border p-3.5 transition-colors ${
                        idx === safeVideoIdx
                          ? 'border-[#2E8BFF] bg-[var(--ramti-elevated)]'
                          : 'border-[var(--ramti-border)] bg-[var(--ramti-surface)] hover:border-[#3E4C63]'
                      }`}
                    >
                      <Play className="h-4 w-4 text-[#52A0FF] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--ramti-text)] truncate">{entry.item.title}</div>
                        {entry.item.duration && (
                          <div className="mt-0.5 font-mono-nums text-xs text-[var(--ramti-muted)]">{entry.item.duration}</div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="rounded-xl border border-dashed border-[#334055] bg-[var(--ramti-bg)] p-7 sm:p-9">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#52A0FF]">
                  <Video className="h-4 w-4" />
                  Live Demonstration Channel
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ramti-text)]">
                  Demo walkthrough scheduled for release
                </h2>
                <p className="text-sm text-[var(--ramti-muted)] leading-relaxed">
                  No public recording has been uploaded for {project.title} yet. Request a private engineering walkthrough or technical briefing directly with headquarters.
                </p>
              </div>
              <Link
                to={buildProjectInquiryPath(project.slug, { topic: 'demo' })}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-[#2E8BFF]/60 bg-[var(--ramti-elevated)] px-5 py-2.5 text-sm font-medium text-[var(--ramti-text)] hover:bg-[#2E8BFF] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Mail className="h-4 w-4" />
                Request Walkthrough
              </Link>
            </div>
          </section>
        )}

        {/* Development Milestones */}
        {project.milestones && project.milestones.length > 0 && (
          <section>
            <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)] mb-6">
              Development Timeline
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {project.milestones.map((ms, idx) => (
                <div key={idx} className="border-t border-[var(--ramti-border)] pt-4">
                  <div className="font-mono-nums text-xs text-[#52A0FF]">{ms.date}</div>
                  <h3 className="mt-1.5 font-display text-lg font-semibold text-[var(--ramti-text)]">
                    {ms.title}
                  </h3>
                  <p className="mt-2 text-sm text-[var(--ramti-muted)] leading-relaxed">{ms.detail}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Adaptive Photographs & Public Albums */}
        {(photos.length > 0 || albums.length > 0) && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)]">
                  Project Gallery
                </h2>
                <p className="mt-1 text-sm text-[var(--ramti-muted)]">
                  Adaptive framing preserves full portrait mobile interfaces and wide desktop workstations.
                </p>
              </div>
              <Link
                to={albums[0] ? `/gallery?album=${encodeURIComponent(albums[0].id)}` : '/gallery'}
                className="text-xs font-medium text-[#52A0FF] hover:text-white whitespace-nowrap shrink-0"
              >
                Open Full Gallery
              </Link>
            </div>

            {photos.length > 0 && (
              <>
                <div
                  className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#1E2533]"
                  role="tablist"
                  aria-label="Filter project photographs"
                >
                  {GALLERY_TABS.map((tab) => {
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
                        className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 mb-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-[#2E8BFF] text-white'
                            : 'border border-[var(--ramti-border)] bg-[var(--ramti-surface)] text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className={`font-mono-nums text-[11px] ${active ? 'text-white/85' : 'text-[var(--ramti-muted)]'}`}>
                          <CountUpNumber value={photoCounts[tab.id]} durationMs={600} />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {filteredPhotos.length === 0 ? (
                  <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-10 text-center text-sm text-[var(--ramti-muted)]">
                    No photographs match the selected category.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                    {filteredPhotos.map((photo, idx) => (
                      <AdaptiveMediaCard
                        key={photo.id}
                        photo={photo}
                        fallbackLabel={project.title}
                        onClick={() => setLightboxIndex(idx)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Published Updates */}
        {updates.length > 0 && (
          <section>
            <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)] mb-6">
              Published Updates
            </h2>
            <div className="divide-y divide-[var(--ramti-border)] border-t border-b border-[var(--ramti-border)]">
              {updates.map((upd) => (
                <div key={upd.id} className="py-5 grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-3 text-xs text-[var(--ramti-muted)] font-mono-nums">
                    {upd.displayDate} · {upd.updateCategory}
                  </div>
                  <div className="md:col-span-9">
                    <h3 className="font-display text-lg font-semibold text-[var(--ramti-text)]">{upd.title}</h3>
                    {upd.content && (
                      <p className="mt-2 text-sm text-[var(--ramti-muted)] leading-relaxed">{upd.content}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Related Projects */}
        {related.length > 0 && (
          <section className="pt-4 border-t border-[var(--ramti-border)]">
            <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)] mb-6">
              Related Projects
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {related.map((item) => (
                <Link
                  key={item.id}
                  to={`/projects/${item.slug}`}
                  className="group flex items-center gap-4 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-5 hover:border-[#2E8BFF]/60 transition-colors"
                >
                  <ProjectEmblem logoUrl={item.logoUrl} title={item.title} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-base font-semibold text-[var(--ramti-text)] truncate">
                      {item.title}
                    </div>
                    <div className="mt-1 text-xs text-[var(--ramti-muted)]">{item.developmentStatus}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#52A0FF] shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      <Lightbox
        photos={filteredPhotos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={(next) => setLightboxIndex(next)}
      />

      <DocumentViewerModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
};
