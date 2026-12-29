import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../contexts/ThemeContext';

const FX_STORAGE_KEY = 'ramti_visual_fx_enabled_v1';

export function readVisualFxEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(FX_STORAGE_KEY);
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function writeVisualFxEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(FX_STORAGE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('ramti-fx-change', { detail: enabled }));
  } catch {
    // Ignore storage errors
  }
}

export const VisualEffectsLayer: React.FC = () => {
  const { isLight } = useTheme();
  const [fxEnabled, setFxEnabled] = useState<boolean>(readVisualFxEnabled);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const spotlightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncFx = () => setFxEnabled(readVisualFxEnabled());
    window.addEventListener('ramti-fx-change', syncFx);
    return () => window.removeEventListener('ramti-fx-change', syncFx);
  }, []);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!fxEnabled || prefersReducedMotion) return;

    let rafScroll = 0;
    const updateScroll = () => {
      rafScroll = 0;
      const bar = progressBarRef.current;
      if (!bar) return;
      const scrollTop = window.scrollY;
      const docHeight = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const progress = Math.max(0, Math.min(1, scrollTop / docHeight));
      bar.style.transform = `scaleX(${progress})`;
    };

    const onScroll = () => {
      if (!rafScroll) rafScroll = requestAnimationFrame(updateScroll);
    };

    let rafMouse = 0;
    let pointerX = window.innerWidth * 0.5;
    let pointerY = window.innerHeight * 0.35;

    const updateSpotlight = () => {
      rafMouse = 0;
      const spot = spotlightRef.current;
      if (!spot) return;
      spot.style.transform = `translate3d(${pointerX - 280}px, ${pointerY - 280}px, 0)`;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointerX = e.clientX;
      pointerY = e.clientY;
      if (!rafMouse) rafMouse = requestAnimationFrame(updateSpotlight);
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      cancelAnimationFrame(rafScroll);
      cancelAnimationFrame(rafMouse);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [fxEnabled]);

  if (!fxEnabled) return null;

  return (
    <>
      {/* Compositor-only top reading progress bar */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[2px] z-[60] pointer-events-none"
      >
        <div
          ref={progressBarRef}
          className="h-full w-full origin-left"
          style={{
            backgroundColor: 'var(--accent)',
            transform: 'scaleX(0)',
            willChange: 'transform',
          }}
        />
      </div>

      {/* Subtle architectural pointer spotlight (compositor translate3d only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden hidden md:block"
      >
        <div
          ref={spotlightRef}
          className="h-[560px] w-[560px] rounded-full transition-opacity duration-300"
          style={{
            background: isLight
              ? 'radial-gradient(circle, rgba(200, 55, 30, 0.065) 0%, transparent 68%)'
              : 'radial-gradient(circle, rgba(82, 160, 255, 0.095) 0%, transparent 68%)',
            transform: 'translate3d(240px, 120px, 0)',
            willChange: 'transform',
          }}
        />
      </div>
    </>
  );
};
