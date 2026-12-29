import React, { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, Search, Sparkles } from 'lucide-react';
import { listPublicCategories, listPublicProjects } from '../../lib/repository';
import { DEVELOPMENT_STATUSES, type CategoryRecord, type ProjectRecord } from '../../lib/types';
import { SafeImage, ProjectEmblem } from '../../components/SafeImage';
import { CountUpNumber } from '../../components/CountUpNumber';
import { EXECUTIVE_COLLECTION_MEDIA, GENERATED_BANNERS } from '../../lib/seedData';
import type { PublicOutletContext } from '../../components/PublicLayout';

export const ProjectsPage: React.FC = () => {
  const { openSearch } = useOutletContext<PublicOutletContext>();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [queryText, setQueryText] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([listPublicProjects(), listPublicCategories()])
      .then(([p, c]) => {
        if (!active) return;
        setProjects(p);
        setCategories(c);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return projects.filter((p) => {
      if (selectedCat !== 'all' && p.categoryId !== selectedCat) return false;
      if (selectedStatus !== 'all' && p.developmentStatus !== selectedStatus) return false;
      if (q) {
        const hay = `${p.title} ${p.shortDescription} ${p.categoryName} ${p.tagline || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, selectedCat, selectedStatus, queryText]);

  const getCardCover = (proj: ProjectRecord): string => {
    const raw = proj.thumbnailUrl || proj.bannerUrl || '';
    if (proj.slug === 'auto-electric-lab-remastered-executive-edition' && raw === EXECUTIVE_COLLECTION_MEDIA.bannerFlagship) {
      return GENERATED_BANNERS.executiveStudio;
    }
    return raw || GENERATED_BANNERS.hero;
  };

  return (
    <div className="executive-spotlight min-h-[calc(100vh-4rem)]">
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14 sm:py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-medium mb-2" style={{ color: 'var(--accent)' }}>Portfolio Catalog</p>
        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--ramti-text)]">
          All Projects
        </h1>
        <p className="mt-3 text-base text-[var(--ramti-muted)]">
          Published automotive engineering systems, diagnostic labs, calibration platforms, and research tracks.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 border-t border-[var(--ramti-border)] pt-6 lg:divide-x lg:divide-[var(--ramti-border)]">
        <div className="pb-3 lg:pb-0 lg:pr-6">
          <div className="text-2xl font-semibold text-[var(--ramti-text)]">
            <CountUpNumber value={projects.length} loading={loading} durationMs={850} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Published platforms</div>
        </div>
        <div className="pb-3 lg:pb-0 lg:px-6">
          <div className="text-2xl font-semibold text-[var(--ramti-text)]">
            <CountUpNumber
              value={projects.filter((p) => p.developmentStatus === 'Active').length}
              loading={loading}
              durationMs={950}
              triggerOnView={false}
            />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Active engineering tracks</div>
        </div>
        <div className="pt-3 lg:pt-0 lg:px-6 border-t border-[var(--ramti-border)] lg:border-t-0">
          <div className="text-2xl font-semibold text-[var(--ramti-text)]">
            <CountUpNumber value={categories.length} loading={loading} durationMs={1050} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Project categories</div>
        </div>
        <div className="pt-3 lg:pt-0 lg:pl-6 border-t border-[var(--ramti-border)] lg:border-t-0">
          <div className="text-2xl font-semibold" style={{ color: 'var(--accent)' }}>
            <CountUpNumber value={filtered.length} loading={loading} durationMs={650} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Matching results</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="mt-8 flex flex-col gap-4 border-t border-b border-[var(--ramti-border)] py-5">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ramti-muted)]" />
              <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search projects, platforms, or descriptions..."
              className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] pl-10 pr-4 py-2 text-sm text-[var(--ramti-text)] placeholder:text-[var(--ramti-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              aria-label="Filter by development status"
              className="rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3.5 py-2 text-sm text-[var(--ramti-text)] focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              {DEVELOPMENT_STATUSES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => openSearch('ai')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ramti-text)] hover:border-[var(--accent)] transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              Ask AI
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-1">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className="rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors border"
            style={
              selectedCat === 'all'
                ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: '#ffffff' }
                : { backgroundColor: 'var(--ramti-surface)', borderColor: 'var(--ramti-border)', color: 'var(--ramti-muted)' }
            }
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.id)}
              className="rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors border"
              style={
                selectedCat === cat.id
                  ? { backgroundColor: 'var(--accent)', borderColor: 'var(--accent)', color: '#ffffff' }
                  : { backgroundColor: 'var(--ramti-surface)', borderColor: 'var(--ramti-border)', color: 'var(--ramti-muted)' }
              }
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-80 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-12 text-center">
          <p className="text-base font-medium text-[var(--ramti-text)]">No matching published projects found.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedCat('all');
              setSelectedStatus('all');
              setQueryText('');
            }}
            className="mt-4 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-elevated)] px-4 py-2 text-xs font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((proj) => (
            <Link
              key={proj.id}
              to={`/projects/${proj.slug}`}
              className="group executive-card flex flex-col overflow-hidden rounded-xl"
            >
              <div className="aspect-[16/10] overflow-hidden border-b border-[var(--ramti-border)] bg-[var(--ramti-bg)]">
                <SafeImage
                  src={getCardCover(proj)}
                  alt={proj.title}
                  fallbackLabel={proj.title}
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center gap-3 mb-3">
                  <ProjectEmblem logoUrl={proj.logoUrl} title={proj.title} size="sm" />
                  <div className="min-w-0 text-xs text-[var(--ramti-muted)] truncate">
                    <span>{proj.developmentStatus}</span>
                    <span className="mx-1.5 text-[#3F4D63]" aria-hidden="true">·</span>
                    <span className="font-mono-nums">{proj.year || '2026'}</span>
                  </div>
                </div>
                <h2 className="font-display text-lg font-semibold text-[var(--ramti-text)]">{proj.title}</h2>
                <p className="mt-2 flex-1 text-sm text-[var(--ramti-muted)] leading-relaxed line-clamp-3">
                  {proj.shortDescription}
                </p>
                <div className="mt-5 pt-4 border-t border-[var(--ramti-border)] flex items-center justify-between text-xs font-medium" style={{ color: 'var(--accent)' }}>
                  <span>View Project</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
    </div>
  );
};
