import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Search } from 'lucide-react';
import { listPublicAnnouncements, listPublicProjects, listPublicUpdates } from '../../lib/repository';
import type { AnnouncementRecord, ProjectRecord, UpdateRecord } from '../../lib/types';
import { SafeImage } from '../../components/SafeImage';
import { CountUpNumber } from '../../components/CountUpNumber';
import type { PublicOutletContext } from '../../components/PublicLayout';

export const UpdatesPage: React.FC = () => {
  const { openSearch } = useOutletContext<PublicOutletContext>();
  const [updates, setUpdates] = useState<UpdateRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [projectFilter, setProjectFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([listPublicUpdates(), listPublicAnnouncements(), listPublicProjects()])
      .then(([u, a, p]) => {
        if (!active) return;
        setUpdates(u);
        setAnnouncements(a);
        setProjects(p);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(
    () => updates.filter((u) => projectFilter === 'all' || u.projectId === projectFilter),
    [updates, projectFilter],
  );

  return (
    <div className="executive-spotlight">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14 sm:py-16 space-y-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <div className="font-mono-nums text-[11px] uppercase tracking-[0.2em] text-[#52A0FF] mb-3">
            Development Journal
          </div>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--ramti-text)]">
            Latest Updates
          </h1>
          <p className="mt-3 text-base text-[var(--ramti-muted)] leading-relaxed">
            Approved development logs, milestone announcements, and engineering journal entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter updates by project"
            className="rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3.5 py-2 text-sm text-[var(--ramti-text)] focus:border-[#2E8BFF] focus:outline-none"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => openSearch('catalog')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60 transition-colors"
          >
            <Search className="h-3.5 w-3.5 text-[#52A0FF]" />
            Search Hub
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--ramti-border)]/70 rounded-xl border border-[#252D3C]/80 bg-[#0B0E14]/75">
        <div className="px-6 py-5">
          <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
            <CountUpNumber value={updates.length} loading={loading} durationMs={800} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Published updates</div>
        </div>
        <div className="px-6 py-5">
          <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
            <CountUpNumber value={announcements.length} loading={loading} durationMs={900} triggerOnView={false} />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Active announcements</div>
        </div>
        <div className="px-6 py-5">
          <div className="font-display text-2xl sm:text-3xl font-semibold text-[#52A0FF]">
            <CountUpNumber
              value={new Set(updates.map((u) => u.projectId)).size}
              loading={loading}
              durationMs={1000}
              triggerOnView={false}
            />
          </div>
          <div className="mt-1 text-xs text-[var(--ramti-muted)]">Active project logs</div>
        </div>
      </div>

      {announcements.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {announcements.map((ann) => (
            <div key={ann.id} className="executive-surface rounded-xl p-6">
              <div className="text-xs text-[#52A0FF] font-mono-nums">{ann.displayDate} · Announcement</div>
              <h2 className="mt-2 font-display text-xl font-semibold text-[var(--ramti-text)]">{ann.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ramti-muted)]">{ann.body}</p>
            </div>
          ))}
        </section>
      )}

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-12 text-center text-sm text-[var(--ramti-muted)]">
          No published updates match this filter yet.
        </div>
      ) : (
        <div className="divide-y divide-[var(--ramti-border)] border-t border-b border-[var(--ramti-border)]">
          {filtered.map((upd) => (
            <article key={upd.id} className="py-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-3 space-y-1 text-xs text-[var(--ramti-muted)]">
                <div className="font-mono-nums text-[var(--ramti-text)]">{upd.displayDate}</div>
                <div>{upd.updateCategory}</div>
                <div>{upd.projectTitle || 'Innovation Hub'}</div>
              </div>
              <div className="lg:col-span-9 space-y-4">
                <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)]">{upd.title}</h2>
                {upd.content && (
                  <p className="text-base leading-relaxed text-[var(--ramti-text)] whitespace-pre-line">{upd.content}</p>
                )}
                {upd.milestones && upd.milestones.length > 0 && (
                  <ul className="pt-2 space-y-1.5 text-sm text-[var(--ramti-muted)]">
                    {upd.milestones.map((m, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="text-[#52A0FF]">—</span>
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {upd.attachments && upd.attachments.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                    {upd.attachments.map((imgUrl, idx) => (
                      <div key={idx} className="aspect-[16/10] overflow-hidden rounded-lg border border-[var(--ramti-border)] bg-[var(--ramti-bg)]">
                        <SafeImage src={imgUrl} alt={`${upd.title} attachment ${idx + 1}`} className="h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      </div>
    </div>
  );
};
