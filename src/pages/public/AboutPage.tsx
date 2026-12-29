import React from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { INITIAL_SITE_SETTINGS, GENERATED_BANNERS } from '../../lib/seedData';
import type { SiteSettingsRecord } from '../../lib/types';
import { SafeImage } from '../../components/SafeImage';
import { CountUpNumber } from '../../components/CountUpNumber';
import { TeamCredentialsSection } from '../../components/TeamCredentialsSection';

export const AboutPage: React.FC = () => {
  const { settings } = useOutletContext<{ settings: SiteSettingsRecord | null }>();
  const pillars = settings?.techPillars || INITIAL_SITE_SETTINGS.techPillars || [];

  return (
    <div className="executive-spotlight">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14 sm:py-16 space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="font-mono-nums text-[11px] uppercase tracking-[0.2em] text-[#52A0FF] mb-3">
              About the Hub
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--ramti-text)] text-balance">
              {settings?.aboutTitle || INITIAL_SITE_SETTINGS.aboutTitle}
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[var(--ramti-muted)] whitespace-pre-line">
              {settings?.aboutBody || INITIAL_SITE_SETTINGS.aboutBody}
            </p>
            <div className="mt-8 flex items-center gap-4">
              <Link
                to="/projects"
                className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#52A0FF] transition-colors shadow-[0_8px_28px_-6px_rgba(46,139,255,0.55)]"
              >
                View Projects
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/contact" className="text-sm font-medium text-[var(--ramti-text)] hover:text-[#52A0FF] transition-colors">
                Contact Headquarters
              </Link>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-2xl border border-[var(--ramti-border)] bg-[var(--ramti-bg)] aspect-[16/10] lg:h-full lg:aspect-auto shadow-[0_28px_72px_-24px_rgba(0,0,0,0.85)]">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#52A0FF]/50 to-transparent z-10" />
              <SafeImage
                src={settings?.heroBannerUrl || GENERATED_BANNERS.hero}
                alt="Personal Innovation Hub laboratory"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>

        <section className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--ramti-border)] rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)]">
          <div className="px-6 py-5">
            <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
              <CountUpNumber value={9} durationMs={850} />
            </div>
            <div className="mt-1 text-xs text-[var(--ramti-muted)]">Integrated platforms</div>
          </div>
          <div className="px-6 py-5">
            <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
              <CountUpNumber value={2464} durationMs={1050} />
            </div>
            <div className="mt-1 text-xs text-[var(--ramti-muted)]">Mapped OEM cavities</div>
          </div>
          <div className="px-6 py-5">
            <div className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ramti-text)]">
              <CountUpNumber value={2080} durationMs={1150} />
            </div>
            <div className="mt-1 text-xs text-[var(--ramti-muted)]">Diagnostic scenarios</div>
          </div>
          <div className="px-6 py-5">
            <div className="font-display text-2xl sm:text-3xl font-semibold text-[#52A0FF]">
              <CountUpNumber value={12} durationMs={1200} />
            </div>
            <div className="mt-1 text-xs text-[var(--ramti-muted)]">Guided competency labs</div>
          </div>
        </section>

        <section className="border-t border-[#252D3C]/80 pt-14">
          <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)] mb-8">
            Core Focus Areas
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
            {pillars.map((p) => (
              <div key={p.index} className="border-t border-[#252D3C]/80 pt-5">
                <div className="font-mono-nums text-xs text-[#52A0FF]">{p.index}.</div>
                <h3 className="mt-1.5 font-display text-xl font-semibold text-[var(--ramti-text)]">{p.title}</h3>
                <p className="mt-2 text-sm text-[var(--ramti-muted)] leading-relaxed">{p.description}</p>
              </div>
            ))}
          </div>
        </section>

        <TeamCredentialsSection variant="hub" />
      </div>
    </div>
  );
};
