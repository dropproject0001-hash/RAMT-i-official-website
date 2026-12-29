import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { FileText, Download, Eye, Sparkles } from 'lucide-react';
import { listPublicDocuments } from '../../lib/repository';
import { INITIAL_SITE_SETTINGS } from '../../lib/seedData';
import { formatBytes, safeUrl, type DocumentRecord } from '../../lib/types';
import { DocumentViewerModal } from '../../components/DocumentViewerModal';
import { CountUpNumber } from '../../components/CountUpNumber';
import { LabBenchmarksSection } from '../../components/LabBenchmarksSection';
import type { PublicOutletContext } from '../../components/PublicLayout';

export const TechnologyPage: React.FC = () => {
  const { settings, openSearch } = useOutletContext<PublicOutletContext>();
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);

  useEffect(() => {
    let active = true;
    listPublicDocuments()
      .then((list) => {
        if (active) setDocs(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const pillars = settings?.techPillars || INITIAL_SITE_SETTINGS.techPillars || [];

  return (
    <div className="executive-spotlight">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14 sm:py-16 space-y-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <div className="font-mono-nums text-[11px] uppercase tracking-[0.2em] text-[#52A0FF] mb-3">
              Engineering Standards
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--ramti-text)] text-balance">
              Technology & Research
            </h1>
            <p className="mt-3 text-base text-[var(--ramti-muted)] leading-relaxed">
              Core engineering foundations, hardware interfacing standards, and approved public documentation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openSearch('ai')}
            className="inline-flex items-center gap-2 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-4 py-2 text-xs font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60 transition-colors shrink-0 self-start sm:self-auto"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#52A0FF]" />
            Ask AI Tech Search
          </button>
        </div>

        <LabBenchmarksSection
          title="Lab & Instrumentation Benchmarks"
          subtitle="Measured protocol coverage, sampling speeds, and hardware pinout capacity across the Personal Innovation Hub suite."
        />

        <section className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-12 border-t border-[#252D3C]/80 pt-14">
          {pillars.map((pillar) => (
            <div key={pillar.index} className="border-t border-[#252D3C]/80 pt-6">
              <div className="font-mono-nums text-xs text-[#52A0FF] mb-2">{pillar.index}.</div>
              <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)]">{pillar.title}</h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--ramti-muted)]">{pillar.description}</p>
            </div>
          ))}
        </section>

        <section className="border-t border-[var(--ramti-border)] pt-14">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--ramti-border)] rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] mb-12">
            <div className="px-6 py-5">
              <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
                <CountUpNumber value={docs.length} loading={loading} durationMs={850} />
              </div>
              <div className="mt-1 text-xs text-[var(--ramti-muted)]">Public technical manuals</div>
            </div>
            <div className="px-6 py-5">
              <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
                <CountUpNumber value={96} durationMs={950} />
              </div>
              <div className="mt-1 text-xs text-[var(--ramti-muted)]">OEM directory plugins</div>
            </div>
            <div className="px-6 py-5">
              <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
                <CountUpNumber value={2080} durationMs={1100} />
              </div>
              <div className="mt-1 text-xs text-[var(--ramti-muted)]">Repair & DTC scenarios</div>
            </div>
            <div className="px-6 py-5">
              <div className="font-display text-2xl sm:text-3xl font-semibold text-[#52A0FF]">
                <CountUpNumber value={12} durationMs={1200} />
              </div>
              <div className="mt-1 text-xs text-[var(--ramti-muted)]">Guided competency labs</div>
            </div>
          </div>
          <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)]">
            Public Technical Library
          </h2>
        <p className="mt-2 text-sm text-[var(--ramti-muted)]">
          Only documents explicitly approved as Public appear here. Private and restricted archives remain locked inside Headquarters.
        </p>

        {loading ? (
          <div className="mt-8 h-32 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] animate-pulse" />
        ) : docs.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-8 text-sm text-[var(--ramti-muted)]">
            No public reference manuals or specifications have been released yet.
          </div>
        ) : (
          <div className="mt-8 divide-y divide-[var(--ramti-border)] border-t border-b border-[var(--ramti-border)]">
            {docs.map((docItem) => {
              const href = safeUrl(docItem.fileUrl);
              return (
                <div key={docItem.id} className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <FileText className="h-5 w-5 text-[#52A0FF] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium text-[var(--ramti-text)]">{docItem.title}</div>
                      <div className="mt-1 text-xs text-[var(--ramti-muted)]">
                        {docItem.projectTitle || 'Innovation Hub'} · {docItem.docType}
                        {docItem.sizeBytes ? ` · ${formatBytes(docItem.sizeBytes)}` : ''}
                      </div>
                      {docItem.description && (
                        <p className="mt-1.5 text-sm text-[var(--ramti-muted)]">{docItem.description}</p>
                      )}
                    </div>
                  </div>
                  {href && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(docItem)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#52A0FF]" />
                        Preview
                      </button>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-3.5 py-2 text-xs font-medium text-[var(--ramti-muted)] hover:text-[var(--ramti-text)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <DocumentViewerModal
        document={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
      </div>
    </div>
  );
};
