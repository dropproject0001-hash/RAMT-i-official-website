import React, { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { listPublicAlbums, listPublicPhotos } from '../../lib/repository';
import type { AlbumRecord } from '../../lib/types';
import type { PublicOutletContext } from '../../components/PublicLayout';
import {
  AutoSyncBenchAnalyzer,
  type DriveMode,
} from '../../components/editorial/AutoSyncBenchAnalyzer';
import {
  PlatformSimulatorModal,
  type PlatformModalType,
} from '../../components/editorial/PlatformSimulatorModal';
import {
  EditorialLightbox,
  type EditorialLightboxAlbum,
} from '../../components/editorial/EditorialLightbox';
import { TeamCredentialsSection } from '../../components/TeamCredentialsSection';
import { Live3DSoftwareModules } from '../../components/Live3DSoftwareModules';
import { FuseLabHighlightSection } from '../../components/FuseLabHighlightSection';
import { VisualEffectsLayer } from '../../components/editorial/VisualEffectsLayer';
import { HeroFeatureTicker } from '../../components/editorial/HeroFeatureTicker';
import type { SoftwareModuleId } from '../../lib/software3dModules';

import heroStudioCoupe from '../../assets/images/hero_studio_coupe_1798576927310.jpg';
import spreadEcuPcb from '../../assets/images/spread_ecu_pcb_1798576928290.jpg';
import spreadEngineBay from '../../assets/images/spread_engine_bay_1798576929705.jpg';
import spreadInstrumentCluster from '../../assets/images/spread_instrument_cluster_1798576928383.jpg';
import archiveBenchHarness from '../../assets/images/archive_bench_harness_1798576927907.jpg';

const OFFICIAL_SITE_URL = 'https://ramti-official-website.vercel.app/';
const HERO_COVER_BANNER_SRC = '/assets/aistudio/file_000000002e149211af4b984f4ad140e6_236da618.png';

const CURATED_ARCHIVE: EditorialLightboxAlbum[] = [
  {
    id: 'curated-01',
    name: 'Auto Electric Lab Remastered — Bench Test',
    slides: [
      {
        src: spreadEcuPcb,
        caption: 'High-speed CAN transceiver and finned aluminum MOSFET thermal rail PCB.',
      },
      {
        src: archiveBenchHarness,
        caption: '23-pin diagnostic bench harness and multimeter continuity verification.',
      },
    ],
  },
  {
    id: 'curated-02',
    name: 'RA MTI Remap — Calibration Suite',
    slides: [
      {
        src: spreadEngineBay,
        caption: 'Turbocharged inline-6 bay inspection following SHA-256 baseline snapshot capture.',
      },
      {
        src: spreadInstrumentCluster,
        caption: 'High-RPM sweep validation on closed instrument cluster bench.',
      },
    ],
  },
  {
    id: 'curated-03',
    name: 'Workshop Diagnostics & Harness Prototypes',
    slides: [
      {
        src: archiveBenchHarness,
        caption: 'Live workshop bench diagnostics using the 23-pin connector harness.',
      },
      {
        src: heroStudioCoupe,
        caption: 'Studio reference vehicle prepped for CAN-FD telemetry logging.',
      },
    ],
  },
];

interface ArchiveCardItem {
  id: string;
  name: string;
  caption: string;
  cover: string;
  frameCount: number;
  firestoreAlbumId?: string;
  fallbackSlides?: EditorialLightboxAlbum['slides'];
}

export const HomePage: React.FC = () => {
  const { openDirectInstaller, openSubscription } = useOutletContext<PublicOutletContext>();
  const [albums, setAlbums] = useState<AlbumRecord[]>([]);
  const [activePlatformModal, setActivePlatformModal] = useState<PlatformModalType>(null);
  const [externalBenchMode, setExternalBenchMode] = useState<DriveMode | null>(null);
  const [active3dModule, setActive3dModule] = useState<SoftwareModuleId>('ael-pro');
  const [lightboxAlbum, setLightboxAlbum] = useState<EditorialLightboxAlbum | null>(null);

  useEffect(() => {
    let active = true;
    void listPublicAlbums()
      .then((items) => {
        if (active) setAlbums(items);
      })
      .catch(() => {
        // Gracefully fall back to curated studio captures
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    const el = document.getElementById(id);
    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const jumpToSectionId = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const inspectModuleIn3D = (moduleId: SoftwareModuleId) => {
    setActive3dModule(moduleId);
    const el = document.getElementById('modules-3d');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenArchiveCard = async (item: ArchiveCardItem) => {
    if (item.firestoreAlbumId) {
      try {
        const photos = await listPublicPhotos(item.firestoreAlbumId);
        if (photos.length > 0) {
          setLightboxAlbum({
            id: item.id,
            name: item.name,
            slides: photos.map((p) => ({
              src: p.url,
              caption: p.caption || p.altText || item.name,
            })),
          });
          return;
        }
      } catch {
        // Fallback to single cover frame below
      }
    }
    setLightboxAlbum({
      id: item.id,
      name: item.name,
      slides:
        item.fallbackSlides && item.fallbackSlides.length > 0
          ? item.fallbackSlides
          : [{ src: item.cover, caption: item.caption }],
    });
  };

  const archiveItems: ArchiveCardItem[] =
    albums.length > 0
      ? albums.slice(0, 6).map((a, idx) => ({
          id: a.id,
          name: a.title,
          caption: a.description || 'Documented workshop and calibration capture.',
          cover:
            a.coverUrl ||
            CURATED_ARCHIVE[idx % CURATED_ARCHIVE.length].slides[0].src,
          frameCount: Math.max(1, a.photoCount || 1),
          firestoreAlbumId: a.id,
        }))
      : CURATED_ARCHIVE.map((c, idx) => ({
          id: c.id,
          name: c.name,
          caption:
            idx === 0
              ? 'High-speed CAN bench load testing at 4,200 RPM with thermal throttling verified at 85°C.'
              : idx === 1
                ? 'BMW N55 ignition and boost map validation with SHA-256 baseline backup and CRC32 check.'
                : 'Field workshop testing using the 23-pin connector harness and isolated OBD-II bridge.',
          cover: c.slides[0].src,
          frameCount: c.slides.length,
          fallbackSlides: c.slides,
        }));

  return (
    <div style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)' }} className="relative">
      <VisualEffectsLayer />
      {/* 1. UNCROPPED STUDIO COVER BANNER + FLASHING & RUNNING SOFTWARE TICKER + HERO */}
      <section className="relative w-full pt-16 bg-[#07080b] text-[#f5f4f0] overflow-hidden">
        {/* Top Visual Effects (subtle grid & scan beam) + Uncropped 16:9 Cover Showcase */}
        <div className="relative w-full bg-[#050608] border-b border-white/10 overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 ramti-circuit-grid opacity-30"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 top-0 ramti-scan-beam"
            aria-hidden="true"
          />
          <div className="relative max-w-[1440px] mx-auto px-0 sm:px-6 lg:px-10">
            <div className="relative w-full aspect-video max-h-[68vh] mx-auto overflow-hidden flex items-center justify-center bg-[#050608]">
              <img
                src={HERO_COVER_BANNER_SRC}
                alt="Auto Electric Lab Pro — Modern tech diagnostic tools made in the Philippines in collaboration with Florida USA tech"
                referrerPolicy="no-referrer"
                data-testid="hero-cover-banner"
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>

        {/* Running & Flashing Software Feature Context Ticker */}
        <HeroFeatureTicker onJumpToSection={jumpToSectionId} />

        {/* Clean Editorial Proposition & Primary Navigation Row Below Cover Artwork */}
        <div className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-10 py-10 sm:py-12 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-3xl">
            <p className="text-[12px] sm:text-[13px] tracking-wide text-white/70 mb-3">
              RAMTi Innovation Hub — Automotive Engineering · Philippines &amp; Florida, USA
            </p>
            <h1 className="font-display text-3xl sm:text-5xl lg:text-[56px] font-medium tracking-[-0.03em] leading-[1.02]">
              Precision diagnostics
              <br />
              from first principles.
            </h1>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4 mt-7 text-[14px]">
              <a
                href="#systems"
                onClick={(e) => scrollToSection(e, 'systems')}
                className="link-line font-medium"
              >
                <span>Explore the suite</span>
                <span aria-hidden="true">→</span>
              </a>
              <a
                href="#fuse-lab"
                onClick={(e) => scrollToSection(e, 'fuse-lab')}
                className="opacity-85 hover:opacity-100 transition-opacity"
              >
                Fuse Lab Live ECU
              </a>
              <a
                href="#modules-3d"
                onClick={(e) => scrollToSection(e, 'modules-3d')}
                className="opacity-85 hover:opacity-100 transition-opacity"
              >
                Live 3D modules
              </a>
              <button
                type="button"
                onClick={openDirectInstaller}
                className="opacity-85 hover:opacity-100 transition-opacity"
              >
                Direct app install
              </button>
              <a
                href={OFFICIAL_SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="opacity-85 hover:opacity-100 transition-opacity"
              >
                Official site ↗
              </a>
            </div>
          </div>

          {/* Quiet Editorial Chapter Index */}
          <div className="hidden lg:flex items-center gap-7 text-[12px] tracking-wide opacity-75 pb-1 shrink-0">
            <a
              href="#systems"
              onClick={(e) => scrollToSection(e, 'systems')}
              className="hover:opacity-100 transition-opacity whitespace-nowrap"
            >
              01 Diagnostics
            </a>
            <a
              href="#system-remap"
              onClick={(e) => scrollToSection(e, 'system-remap')}
              className="hover:opacity-100 transition-opacity whitespace-nowrap"
            >
              02 Calibration
            </a>
            <a
              href="#modules-3d"
              onClick={(e) => scrollToSection(e, 'modules-3d')}
              className="hover:opacity-100 transition-opacity whitespace-nowrap"
            >
              03 Live 3D
            </a>
            <a
              href="#fuse-lab"
              onClick={(e) => scrollToSection(e, 'fuse-lab')}
              className="hover:opacity-100 transition-opacity whitespace-nowrap"
            >
              04 Fuse Lab
            </a>
          </div>
        </div>
      </section>

      {/* 2. MANIFESTO & KEY FIGURES (WARM PAPER) */}
      <section className="py-24 sm:py-32 px-5 sm:px-10 rule-b" style={{ backgroundColor: 'var(--bg)' }}>
        <div className="max-w-[1440px] mx-auto">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-3 text-[13px]" style={{ color: 'var(--ink-muted)' }}>
              Engineering Philosophy
            </div>
            <div className="lg:col-span-9">
              <p className="font-display text-2xl sm:text-4xl lg:text-[42px] font-normal tracking-[-0.025em] leading-[1.18] max-w-4xl">
                Modern workshops deserve instruments as disciplined as the machines they service. RAMTi unifies circuit simulation, ECU calibration, and live CAN-FD telemetry inside one cohesive platform.
              </p>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mt-16 pt-10 rule-t">
                <div>
                  <div className="font-display text-3xl sm:text-4xl font-medium tabular tracking-[-0.03em]">
                    500<span className="text-lg opacity-60 ml-1">kbps</span>
                  </div>
                  <div className="text-[13px] mt-2" style={{ color: 'var(--ink-muted)' }}>
                    High-speed CAN-FD bench bus
                  </div>
                </div>
                <div>
                  <div className="font-display text-3xl sm:text-4xl font-medium tabular tracking-[-0.03em]">
                    &lt;10<span className="text-lg opacity-60 ml-1">ms</span>
                  </div>
                  <div className="text-[13px] mt-2" style={{ color: 'var(--ink-muted)' }}>
                    Real-time telemetry latency
                  </div>
                </div>
                <div>
                  <div className="font-display text-3xl sm:text-4xl font-medium tabular tracking-[-0.03em]">
                    85<span className="text-lg opacity-60 ml-1">°C</span>
                  </div>
                  <div className="text-[13px] mt-2" style={{ color: 'var(--ink-muted)' }}>
                    Active MOSFET thermal cutoff
                  </div>
                </div>
                <div>
                  <div className="font-display text-3xl sm:text-4xl font-medium tabular tracking-[-0.03em]">
                    CRC32
                  </div>
                  <div className="text-[13px] mt-2" style={{ color: 'var(--ink-muted)' }}>
                    Mandatory flash verification
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. FLAGSHIP SYSTEMS: ASYMMETRIC MAGAZINE SPREADS */}
      <section id="systems" style={{ backgroundColor: 'var(--bg-alt)' }}>
        <div className="max-w-[1440px] mx-auto px-5 sm:px-10">
          {/* Spread 01: Auto Electric Lab Pro Remastered */}
          <div className="py-20 sm:py-28 grid lg:grid-cols-12 gap-10 lg:gap-16 items-center rule-b">
            <div className="lg:col-span-7 photo-frame overflow-hidden bg-[#141414]">
              <img
                src={spreadEcuPcb}
                alt="Macro automotive electronics circuit board"
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full aspect-[16/10] object-cover"
              />
            </div>
            <div className="lg:col-span-5 space-y-6">
              <div className="text-[12px] font-mono" style={{ color: 'var(--ink-subtle)' }}>
                01 — Diagnostics &amp; Simulation
              </div>
              <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.06]">
                Auto Electric Lab
                <br />
                Pro Remastered
              </h2>
              <p className="text-[15px] leading-[1.65]" style={{ color: 'var(--ink-muted)' }}>
                Component-level bench diagnostics paired with OEM 23-pin wiring references and live thermal simulation across finned MOSFET power rails.
              </p>
              <div className="pt-4 space-y-2 text-[13px] rule-t" style={{ color: 'var(--ink-muted)' }}>
                <div className="flex justify-between py-1.5 rule-b">
                  <span>Reference Harness</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>23-Pin Bench</span>
                </div>
                <div className="flex justify-between py-1.5 rule-b">
                  <span>Thermal Protection</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>Auto-throttle at 85°C</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Impedance Target</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>60 Ω CAN Termination</span>
                </div>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-6">
                <button
                  type="button"
                  onClick={() => setActivePlatformModal('lab')}
                  data-testid="open-lab-sim-btn"
                  className="link-line text-[14px] font-medium"
                >
                  <span>Open thermal bench simulator</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => inspectModuleIn3D('ael-pro')}
                  className="text-[13px] font-medium hover:opacity-65 transition-opacity"
                  style={{ color: 'var(--accent)' }}
                >
                  Inspect 3D rig →
                </button>
                <button
                  type="button"
                  onClick={openSubscription}
                  className="text-[13px] hover:opacity-65 transition-opacity"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  Pro license plans
                </button>
              </div>
            </div>
          </div>

          {/* Spread 02: RA MTI Remap (Reversed Asymmetric Spread) */}
          <div id="system-remap" className="py-20 sm:py-28 grid lg:grid-cols-12 gap-10 lg:gap-16 items-center rule-b">
            <div className="lg:col-span-5 order-2 lg:order-1 space-y-6">
              <div className="text-[12px] font-mono" style={{ color: 'var(--ink-subtle)' }}>
                02 — ECU Calibration
              </div>
              <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.06]">
                RA MTI Remap
              </h2>
              <p className="text-[15px] leading-[1.65]" style={{ color: 'var(--ink-muted)' }}>
                Precision calibration software engineered around repeatability. Every modified ignition or boost map is compared against a locked factory baseline before flashing.
              </p>
              <div className="pt-4 space-y-2 text-[13px] rule-t" style={{ color: 'var(--ink-muted)' }}>
                <div className="flex justify-between py-1.5 rule-b">
                  <span>Engine Profiles</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>BMW N55 &amp; Multi-ECU</span>
                </div>
                <div className="flex justify-between py-1.5 rule-b">
                  <span>Backup Policy</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>SHA-256 Baseline</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Write Guard</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>CRC32 + Rail Voltage</span>
                </div>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-6">
                <button
                  type="button"
                  onClick={() => setActivePlatformModal('remap')}
                  data-testid="open-remap-sim-btn"
                  className="link-line text-[14px] font-medium"
                >
                  <span>Inspect calibration matrix</span>
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => inspectModuleIn3D('ra-remap')}
                  className="text-[13px] font-medium hover:opacity-65 transition-opacity"
                  style={{ color: 'var(--accent)' }}
                >
                  View 3D surface →
                </button>
              </div>
            </div>
            <div className="lg:col-span-7 order-1 lg:order-2 photo-frame overflow-hidden bg-[#141414]">
              <img
                src={spreadEngineBay}
                alt="BMW performance inline-6 engine bay"
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full aspect-[16/10] object-cover"
              />
            </div>
          </div>

          {/* Spread 03: AutoSync Telemetry */}
          <div className="py-20 sm:py-28 grid lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            <div className="lg:col-span-7 photo-frame overflow-hidden bg-[#141414]">
              <img
                src={spreadInstrumentCluster}
                alt="High performance automotive instrument gauges"
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full aspect-[16/10] object-cover"
              />
            </div>
            <div className="lg:col-span-5 space-y-6">
              <div className="text-[12px] font-mono" style={{ color: 'var(--ink-subtle)' }}>
                03 — Live Telemetry
              </div>
              <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.06]">
                AutoSync Telemetry
              </h2>
              <p className="text-[15px] leading-[1.65]" style={{ color: 'var(--ink-muted)' }}>
                Real-time OBD-II and CAN-FD instrumentation with multi-channel signal traces, cursor-accurate sample inspection, and live decoded hex packets.
              </p>
              <div className="pt-4 space-y-2 text-[13px] rule-t" style={{ color: 'var(--ink-muted)' }}>
                <div className="flex justify-between py-1.5 rule-b">
                  <span>Protocols</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>OBD-II / CAN-FD</span>
                </div>
                <div className="flex justify-between py-1.5 rule-b">
                  <span>Sampling</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>Up to 100 Hz</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Inspection</span>
                  <span className="font-mono" style={{ color: 'var(--ink)' }}>Live Crosshair Scrub</span>
                </div>
              </div>
              <div className="pt-2 flex flex-wrap items-center gap-6">
                <a
                  href="#telemetry"
                  onClick={(e) => {
                    setExternalBenchMode('dyno');
                    scrollToSection(e, 'telemetry');
                  }}
                  className="link-line text-[14px] font-medium"
                >
                  <span>Enter live cockpit below</span>
                  <span aria-hidden="true">→</span>
                </a>
                <button
                  type="button"
                  onClick={() => inspectModuleIn3D('autosync')}
                  className="text-[13px] font-medium hover:opacity-65 transition-opacity"
                  style={{ color: 'var(--accent)' }}
                >
                  Inspect 3D CAN bus →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3B. INTERACTIVE LIVE 3D SOFTWARE MODULES */}
      <Live3DSoftwareModules
        activeModule={active3dModule}
        onSelectModule={setActive3dModule}
      />

      {/* 3C. HIGHLIGHT SPOTLIGHT: FUSE LAB LIVE ECU READING & EDITING */}
      <FuseLabHighlightSection
        onInspectFuseLab3D={() => inspectModuleIn3D('fuse-lab')}
      />

      {/* 4. FULL-BLEED DARK-ROOM BAND: LIVE AUTOSYNC BENCH ANALYZER */}
      <AutoSyncBenchAnalyzer externalMode={externalBenchMode} />

      {/* 5. LAB ARCHIVE */}
      <section id="archive" className="py-24 sm:py-32 px-5 sm:px-10" style={{ backgroundColor: 'var(--bg)' }}>
        <div className="max-w-[1440px] mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-10 rule-b mb-12">
            <div>
              <div className="text-[12px] font-mono mb-2" style={{ color: 'var(--ink-subtle)' }}>
                Documentation Archive
              </div>
              <h2 className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em]">
                Selected Lab Captures
              </h2>
            </div>
            <Link to="/gallery" className="link-line text-[14px] font-medium self-start sm:self-auto">
              <span>Explore full archive &amp; upload</span>
              <span aria-hidden="true">+</span>
            </Link>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-14">
            {archiveItems.map((item, idx) => (
              <article
                key={item.id}
                onClick={() => void handleOpenArchiveCard(item)}
                className="group cursor-pointer"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void handleOpenArchiveCard(item);
                  }
                }}
              >
                <div className="photo-frame overflow-hidden bg-[#181818] aspect-[4/3] mb-4">
                  <img
                    src={item.cover}
                    alt={item.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-baseline justify-between gap-4 pb-2 rule-b mb-2.5">
                  <span className="font-mono text-[12px]" style={{ color: 'var(--ink-subtle)' }}>
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="font-mono text-[11px] tabular" style={{ color: 'var(--ink-subtle)' }}>
                    {item.frameCount} {item.frameCount === 1 ? 'frame' : 'frames'}
                  </span>
                </div>
                <h3 className="font-display text-xl font-medium tracking-[-0.02em] leading-snug group-hover:opacity-65 transition-opacity">
                  {item.name}
                </h3>
                <p className="text-[13px] mt-1.5 leading-relaxed line-clamp-2" style={{ color: 'var(--ink-muted)' }}>
                  {item.caption}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 6. TEAM & LEADERSHIP CREDENTIALS */}
      <TeamCredentialsSection variant="editorial" />

      {/* Modals */}
      <PlatformSimulatorModal
        type={activePlatformModal}
        onClose={() => setActivePlatformModal(null)}
      />

      <EditorialLightbox
        album={lightboxAlbum}
        onClose={() => setLightboxAlbum(null)}
      />
    </div>
  );
};
