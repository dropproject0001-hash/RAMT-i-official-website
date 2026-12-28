import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileText, FolderKanban, Image as ImageIcon, Loader2, Newspaper, Search, Sparkles, X } from 'lucide-react';
import { getPublicCatalogForSearch } from '../lib/repository';
import { searchPublicCatalog, type GlobalSearchHit } from '../lib/hubUtils';
import type { AlbumRecord, DocumentRecord, ProjectRecord, UpdateRecord } from '../lib/types';

interface GlobalSearchModalProps {
  open: boolean;
  initialMode?: 'catalog' | 'ai';
  onClose: () => void;
  onPreviewDocument?: (docItem: DocumentRecord) => void;
}

interface CatalogState {
  projects: ProjectRecord[];
  updates: UpdateRecord[];
  albums: AlbumRecord[];
  documents: DocumentRecord[];
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  initialMode = 'catalog',
  onClose,
  onPreviewDocument,
}) => {
  const [mode, setMode] = useState<'catalog' | 'ai'>(initialMode);
  const [queryText, setQueryText] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | GlobalSearchHit['kind']>('all');
  const [catalog, setCatalog] = useState<CatalogState | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiAnswer, setAiAnswer] = useState('');
  const [aiRecommendedSlugs, setAiRecommendedSlugs] = useState<string[]>([]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || catalog) return;
    let active = true;
    setLoadingCatalog(true);
    getPublicCatalogForSearch()
      .then((res) => {
        if (active) setCatalog(res);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [open, catalog]);

  const hits = useMemo(() => {
    if (!catalog) return [];
    const results = searchPublicCatalog(queryText, catalog);
    if (kindFilter === 'all') return results;
    return results.filter((h) => h.kind === kindFilter);
  }, [catalog, queryText, kindFilter]);

  const defaultProjects = useMemo(
    () => (catalog?.projects || []).slice(0, 6),
    [catalog],
  );

  const recommendedProjects = useMemo(() => {
    if (!catalog || aiRecommendedSlugs.length === 0) return [];
    return aiRecommendedSlugs
      .map((slug) => catalog.projects.find((p) => p.slug === slug))
      .filter((p): p is ProjectRecord => Boolean(p));
  }, [catalog, aiRecommendedSlugs]);

  const handleAiSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = aiQuery.trim();
    if (q.length < 2) {
      setAiError('Enter at least 2 characters to query published specifications.');
      return;
    }

    setAiLoading(true);
    setAiError('');
    setAiAnswer('');
    setAiRecommendedSlugs([]);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const cat =
        catalog ||
        (await Promise.race([
          getPublicCatalogForSearch(),
          new Promise<CatalogState>((resolve) =>
            setTimeout(() => resolve({ projects: [], updates: [], albums: [], documents: [] }), 800),
          ),
        ]));
      if (!catalog && cat.projects.length > 0) setCatalog(cat);

      const compactCatalog = cat.projects.map((p) => ({
        slug: p.slug,
        title: p.title,
        category: p.categoryName,
        status: p.developmentStatus,
        summary: p.shortDescription,
        specs: (p.specs || []).slice(0, 12).map((s) => `${s.label}: ${s.value}`),
      }));

      const resp = await fetch('/api/ai/tech-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, catalog: compactCatalog }),
        signal: controller.signal,
      });

      const body = (await resp.json()) as {
        answer?: string;
        recommendedSlugs?: string[];
        error?: string;
      };

      if (!resp.ok) {
        setAiError(body.error || 'AI tech search could not be completed.');
        return;
      }

      setAiAnswer(body.answer || '');
      setAiRecommendedSlugs(body.recommendedSlugs || []);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setAiError('AI tech search timed out. Try a shorter query or standard catalog search.');
      } else {
        setAiError('Network error reaching AI tech search service.');
      }
    } finally {
      clearTimeout(timeoutId);
      setAiLoading(false);
    }
  };

  if (!open) return null;

  const renderKindIcon = (kind: GlobalSearchHit['kind']) => {
    if (kind === 'project') return <FolderKanban className="h-4 w-4 text-[#52A0FF] shrink-0" />;
    if (kind === 'update') return <Newspaper className="h-4 w-4 text-[#52A0FF] shrink-0" />;
    if (kind === 'album') return <ImageIcon className="h-4 w-4 text-[#52A0FF] shrink-0" />;
    return <FileText className="h-4 w-4 text-[#52A0FF] shrink-0" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/85 p-4 sm:pt-16"
      role="dialog"
      aria-modal="true"
      aria-label="Global Innovation Hub Search"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-[#252D3C] bg-[#0B0E14] shadow-2xl">
        {/* Header & Mode Switch */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252D3C] bg-[#11151D] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('catalog')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'catalog'
                  ? 'bg-[#2E8BFF] text-white'
                  : 'border border-[#252D3C] bg-[#171C26] text-[#93A0B4] hover:text-[#E8ECF2]'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              Catalog Search
            </button>
            <button
              type="button"
              onClick={() => setMode('ai')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'ai'
                  ? 'bg-[#2E8BFF] text-white'
                  : 'border border-[#252D3C] bg-[#171C26] text-[#93A0B4] hover:text-[#E8ECF2]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ask AI Tech Search
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline font-mono-nums text-[11px] text-[#6E7C91]">ESC to close</span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close global search"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#252D3C] bg-[#171C26] text-[#93A0B4] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {mode === 'catalog' ? (
          <div>
            <div className="border-b border-[#252D3C] p-4 space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6E7C91]" />
                <input
                  type="search"
                  autoFocus
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Search published projects, specs, updates, albums, or manuals..."
                  className="w-full rounded-md border border-[#252D3C] bg-[#11151D] pl-10 pr-4 py-2.5 text-sm text-[#E8ECF2] placeholder:text-[#6E7C91] focus:border-[#2E8BFF] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'project', label: 'Projects' },
                  { id: 'update', label: 'Updates' },
                  { id: 'album', label: 'Albums' },
                  { id: 'document', label: 'Documents' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setKindFilter(tab.id as 'all' | GlobalSearchHit['kind'])}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      kindFilter === tab.id
                        ? 'bg-[#171C26] text-[#F1F5FA] border border-[#2E8BFF]/60'
                        : 'text-[#93A0B4] hover:text-[#E8ECF2] border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[58vh] overflow-y-auto p-4">
              {loadingCatalog ? (
                <div className="py-10 text-center text-sm text-[#93A0B4]">Loading published catalog…</div>
              ) : !queryText.trim() ? (
                <div>
                  <div className="text-xs font-medium text-[#6E7C91] mb-3">
                    Quick Access · Published Projects
                  </div>
                  {defaultProjects.length === 0 ? (
                    <p className="text-sm text-[#93A0B4] py-4">No published projects found yet.</p>
                  ) : (
                    <div className="divide-y divide-[#1D2432] border-t border-b border-[#1D2432]">
                      {defaultProjects.map((proj) => (
                        <Link
                          key={proj.id}
                          to={`/projects/${proj.slug}`}
                          onClick={onClose}
                          className="flex items-center justify-between gap-4 py-3 px-2 hover:bg-[#11151D] rounded transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#F1F5FA] truncate">{proj.title}</div>
                            <div className="text-xs text-[#93A0B4] truncate">
                              {proj.categoryName} · {proj.developmentStatus}
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 text-[#52A0FF] shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ) : hits.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-[#93A0B4]">No matching published entries for "{queryText}".</p>
                  <button
                    type="button"
                    onClick={() => {
                      setAiQuery(queryText);
                      setMode('ai');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-3.5 py-2 text-xs font-medium text-[#52A0FF] hover:border-[#2E8BFF]/60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Ask AI Tech Search instead
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#1D2432]">
                  {hits.map((hit) => {
                    const matchedDoc =
                      hit.kind === 'document' && onPreviewDocument
                        ? catalog?.documents.find((d) => d.id === hit.id)
                        : undefined;
                    if (matchedDoc && onPreviewDocument) {
                      return (
                        <button
                          key={`${hit.kind}-${hit.id}`}
                          type="button"
                          onClick={() => {
                            onClose();
                            onPreviewDocument(matchedDoc);
                          }}
                          className="w-full text-left flex items-center justify-between gap-4 py-3 px-2 hover:bg-[#11151D] rounded transition-colors"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="mt-0.5">{renderKindIcon(hit.kind)}</div>
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[#F1F5FA] truncate">{hit.title}</div>
                              <div className="text-xs text-[#93A0B4] truncate">{hit.subtitle}</div>
                            </div>
                          </div>
                          <span className="text-xs text-[#52A0FF] shrink-0">Preview</span>
                        </button>
                      );
                    }
                    return (
                      <Link
                        key={`${hit.kind}-${hit.id}`}
                        to={hit.href}
                        onClick={onClose}
                        className="flex items-center justify-between gap-4 py-3 px-2 hover:bg-[#11151D] rounded transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="mt-0.5">{renderKindIcon(hit.kind)}</div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#F1F5FA] truncate">{hit.title}</div>
                            <div className="text-xs text-[#93A0B4] truncate">{hit.subtitle}</div>
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 text-[#52A0FF] shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-5 max-h-[68vh] overflow-y-auto">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F1F5FA]">
                AI Technical Catalog Search
              </h2>
              <p className="mt-1 text-xs text-[#93A0B4]">
                Ask about published capabilities, ECU calibration workflows, diagnostic interfaces, or telemetry systems. Answers use only publicly approved projects.
              </p>
            </div>

            <form onSubmit={handleAiSearch} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                autoFocus
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder="e.g. Which project handles live OBD-II telemetry and ECU remapping?"
                className="flex-1 rounded-md border border-[#252D3C] bg-[#11151D] px-3.5 py-2.5 text-sm text-[#E8ECF2] placeholder:text-[#6E7C91] focus:border-[#2E8BFF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#52A0FF] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {aiLoading ? 'Searching…' : 'Ask AI'}
              </button>
            </form>

            {aiError && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                {aiError}
              </div>
            )}

            {aiAnswer && (
              <div className="space-y-4 rounded-lg border border-[#252D3C] bg-[#11151D] p-5">
                <div className="text-sm leading-relaxed text-[#E8ECF2] whitespace-pre-line">
                  {aiAnswer}
                </div>

                {recommendedProjects.length > 0 && (
                  <div className="border-t border-[#252D3C] pt-4 space-y-2">
                    <div className="text-xs font-medium text-[#93A0B4]">Referenced Published Projects</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {recommendedProjects.map((proj) => (
                        <Link
                          key={proj.id}
                          to={`/projects/${proj.slug}`}
                          onClick={onClose}
                          className="flex items-center justify-between gap-3 rounded-md border border-[#252D3C] bg-[#0B0E14] px-3.5 py-2.5 hover:border-[#2E8BFF]/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#F1F5FA] truncate">{proj.title}</div>
                            <div className="text-[11px] text-[#93A0B4] truncate">{proj.developmentStatus}</div>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 text-[#52A0FF] shrink-0" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
