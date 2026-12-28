import React, { useEffect, useRef } from 'react';
import type { VisualEffectsConfig, VisualThemeTokens } from '../lib/visualConfig';

interface AmbientBackdropProps {
  effects: VisualEffectsConfig;
  theme: VisualThemeTokens;
}

export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({ effects, theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!effects.enabled || effects.lowEffectsMode || !effects.particles) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const isMobile = width < 768;
    const count = isMobile ? 16 : 30;
    const speedFactor = Math.max(0.3, Math.min(1.8, effects.speed));

    const pts = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.28 * speedFactor,
      vy: (Math.random() - 0.5) * 0.24 * speedFactor,
      r: Math.random() * 1.5 + 0.6,
    }));

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize, { passive: true });

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = `${theme.secondaryColor}88`;
      ctx.strokeStyle = `${theme.primaryColor}28`;
      ctx.lineWidth = 0.6;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 15000) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [effects.enabled, effects.lowEffectsMode, effects.particles, effects.speed, theme.primaryColor, theme.secondaryColor]);

  if (!effects.enabled) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {effects.ambientGlow && (
        <>
          <div
            className="ramti-ambient-orb absolute -top-44 -right-28 h-[560px] w-[560px] rounded-full"
            style={{
              backgroundImage: `radial-gradient(circle, ${theme.primaryColor}24 0%, transparent 68%)`,
            }}
          />
          <div
            className="ramti-ambient-orb absolute top-[35%] -left-44 h-[480px] w-[480px] rounded-full"
            style={{
              backgroundImage: `radial-gradient(circle, ${theme.secondaryColor}1A 0%, transparent 68%)`,
            }}
          />
        </>
      )}

      {effects.circuitGrid && !effects.lowEffectsMode && (
        <div
          className="ramti-circuit-grid absolute inset-0 opacity-60"
          style={{
            maskImage: 'radial-gradient(ellipse 85% 75% at 50% 25%, rgba(0,0,0,0.85), transparent 90%)',
            WebkitMaskImage: 'radial-gradient(ellipse 85% 75% at 50% 25%, rgba(0,0,0,0.85), transparent 90%)',
          }}
        />
      )}

      {effects.scanSweep && !effects.lowEffectsMode && (
        <div className="ramti-scan-beam absolute inset-x-0 top-0" />
      )}

      {effects.particles && !effects.lowEffectsMode && (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-55" />
      )}
    </div>
  );
};
