import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { listPublicProjects } from '../../lib/repository';
import type { ProjectRecord } from '../../lib/types';
import { SafeImage, ProjectEmblem } from '../../components/SafeImage';
import { CountUpNumber } from '../../components/CountUpNumber';
import { EXECUTIVE_COLLECTION_MEDIA, GENERATED_BANNERS } from '../../lib/seedData';

export const InnovationsPage: React.FC = () => {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listPublicProjects()
      .then((list) => {
        if (active) setProjects(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const highlighted = projects.filter((p) => p.innovationHighlight || p.featured);
  const displayList = highlighted.length > 0 ? highlighted : projects;

  const getShowcaseBanner = (proj: ProjectRecord): string => {
    const raw = proj.bannerUrl || proj.thumbnailUrl || '';
    if (proj.slug === 'auto-electric-lab-remastered-executive-edition' && raw === EXECUTIVE_COLLECTION_MEDIA.bannerFlagship) {
      return GENERATED_BANNERS.executiveStudio;
    }
    return raw || GENERATED_BANNERS.hero;
  };

  return (
    <div className="executive-spotlight min-h-[calc(100vh-4rem)]">
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14 sm:py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-[#52A0FF] mb-2">Flagship Releases</p>
        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--ramti-text)]">
          Innovations
        </h1>
        <p className="mt-3 text-base text-[#9AA8BE]">
          Selected engineering breakthroughs across electrical simulation, ECU calibration, live monitoring, and modular hardware.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 border-t border-b border-[var(--ramti-border)] py-6 lg:divide-x lg:divide-[var(--ramti-border)]">
        <div className="pb-3 lg:pb-0 lg:pr-6">
          <div className="text-2xl font-semibold text-[var(--ramti-text)]">
            <CountUpNumber value={displayList.length} loading={loading} durationMs={850} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Flagship innovations</div>
        </div>
        <div className="pb-3 lg:pb-0 lg:px-6">
          <div className="text-2xl font-semibold text-[var(--ramti-text)]">
            <CountUpNumber value={17} durationMs={950} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Verified OEM profiles</div>
        </div>
        <div className="pt-3 lg:pt-0 lg:px-6 border-t border-[#1A212E] lg:border-t-0">
          <div className="text-2xl font-semibold text-[var(--ramti-text)]">
            <CountUpNumber value={2464} durationMs={1100} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Mapped pinout cavities</div>
        </div>
        <div className="pt-3 lg:pt-0 lg:pl-6 border-t border-[#1A212E] lg:border-t-0">
          <div className="text-2xl font-semibold text-[#52A0FF]">
            <CountUpNumber value={96.2} decimals={1} suffix="%" durationMs={1200} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Dual-OEM correlation</div>
        </div>
      </div>

      {loading ? (
        <div className="mt-10 space-y-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] animate-pulse" />
          ))}
        </div>
      ) : displayList.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-12 text-center text-sm text-[var(--ramti-muted)]">
          Featured innovations will appear once approved and published from Admin Headquarters.
        </div>
      ) : (
        <div className="mt-12 space-y-8">
          {displayList.map((proj, idx) => (
            <article
              key={proj.id}
              className="group executive-card grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-xl items-stretch"
            >
              <div className={`lg:col-span-6 ${idx % 2 === 1 ? 'lg:order-2' : ''}`}>
                <div className="aspect-[16/10] lg:h-full lg:aspect-auto overflow-hidden bg-[var(--ramti-bg)]">
                  <SafeImage
                    src={getShowcaseBanner(proj)}
                    alt={proj.title}
                    fallbackLabel={proj.title}
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  />
                </div>
              </div>
              <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center">
                <div className="flex items-center gap-3.5 mb-5">
                  <ProjectEmblem logoUrl={proj.logoUrl} title={proj.title} size="md" />
                  <div className="text-xs text-[var(--ramti-muted)]">
                    <span>{proj.developmentStatus}</span>
                    <span className="mx-2 text-[#3F4D63]" aria-hidden="true">·</span>
                    <span className="font-mono-nums">{proj.year || '2026'}</span>
                  </div>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
                  {proj.title}
                </h2>
                {proj.tagline && (
                  <p className="mt-2 text-sm font-medium text-[#52A0FF]">{proj.tagline}</p>
                )}
                <p className="mt-4 text-sm sm:text-base leading-relaxed text-[var(--ramti-muted)]">
                  {proj.fullDescription || proj.shortDescription}
                </p>
                <div className="mt-7">
                  <Link
                    to={`/projects/${proj.slug}`}
                    className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#52A0FF] transition-colors"
                  >
                    Explore Project
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
    </div>
  );
};
