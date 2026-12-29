import React, { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import {
  HERO_MARQUEE_SEGMENTS,
  HERO_SOFTWARE_FEATURES,
  getNextHeroFeatureIndex,
} from '../../lib/heroFeatureTicker';

interface HeroFeatureTickerProps {
  onJumpToSection: (sectionId: string) => void;
}

export const HeroFeatureTicker: React.FC<HeroFeatureTickerProps> = ({
  onJumpToSection,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [flashPulse, setFlashPulse] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let pulseTimer: number | undefined;
    const interval = window.setInterval(() => {
      setFlashPulse(true);
      setActiveIndex((prev) => getNextHeroFeatureIndex(prev, HERO_SOFTWARE_FEATURES.length));
      pulseTimer = window.setTimeout(() => setFlashPulse(false), 450);
    }, 3600);

    return () => {
      window.clearInterval(interval);
      if (pulseTimer !== undefined) window.clearTimeout(pulseTimer);
    };
  }, []);

  const activeFeature = HERO_SOFTWARE_FEATURES[activeIndex] || HERO_SOFTWARE_FEATURES[0];

  return (
    <div
      className="w-full border-y border-white/15 bg-[#0b0c10]/95 text-[#f5f4f0]"
      data-testid="hero-feature-ticker"
    >
      {/* Row 1: Flashing Live Feature Context Bar (cycles automatically & clickable) */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-10 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-white/10">
        <button
          type="button"
          onClick={() => onJumpToSection(activeFeature.targetId)}
          data-testid="hero-flashing-feature"
          className="group flex items-center gap-3 text-left min-w-0 flex-1 hover:opacity-95 transition-opacity"
        >
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono tracking-wider uppercase shrink-0 border transition-opacity ${
              flashPulse ? 'ramti-flash-text' : ''
            }`}
            style={{
              backgroundColor: 'rgba(200, 55, 30, 0.22)',
              borderColor: 'rgba(200, 55, 30, 0.72)',
              color: '#ff8f7a',
            }}
          >
            <Zap className="h-3 w-3 shrink-0" />
            <span>{activeFeature.code}</span>
          </span>

          <div
            key={activeFeature.id}
            className={`min-w-0 flex-1 transition-opacity duration-300 ${
              flashPulse ? 'opacity-65' : 'opacity-100'
            }`}
          >
            <div className="text-[12px] sm:text-[13px] font-medium truncate">
              <span className="text-white">{activeFeature.project}</span>
              <span className="text-white/45 mx-2">·</span>
              <span className="text-white/85">{activeFeature.headline}</span>
            </div>
            <div className="text-[11px] font-mono text-white/55 truncate">
              {activeFeature.spec}
            </div>
          </div>
        </button>

        {/* Manual selector dots for quick inspection across all 5 software contexts */}
        <div
          className="flex items-center gap-1.5 shrink-0"
          role="tablist"
          aria-label="Highlight software feature"
        >
          {HERO_SOFTWARE_FEATURES.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Highlight ${item.project}`}
                onClick={() => setActiveIndex(idx)}
                className="px-2 py-1 text-[10px] font-mono border transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  borderColor: active ? 'var(--accent)' : 'rgba(255,255,255,0.18)',
                  color: active ? '#ffffff' : 'rgba(255,255,255,0.68)',
                }}
              >
                0{idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Continuous Running Text Ticker (Compositor translate3d marquee) */}
      <div
        className="relative overflow-hidden py-2 bg-[#07080b]"
        aria-label="RAMTi software features running ticker"
        data-testid="hero-running-marquee"
      >
        <div className="ramti-marquee-track flex w-max items-center whitespace-nowrap">
          {[0, 1].map((dupIndex) => (
            <div
              key={dupIndex}
              className="flex items-center shrink-0"
              aria-hidden={dupIndex === 1}
            >
              {HERO_MARQUEE_SEGMENTS.map((segment, segIdx) => (
                <span
                  key={`${dupIndex}-${segIdx}`}
                  className="inline-flex items-center gap-4 px-5 text-[11px] font-mono tracking-[0.06em] uppercase text-white/80"
                >
                  <span
                    className="ramti-flash-text inline-block h-1.5 w-1.5 shrink-0"
                    style={{ backgroundColor: 'var(--accent)' }}
                    aria-hidden="true"
                  />
                  <span>{segment}</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
