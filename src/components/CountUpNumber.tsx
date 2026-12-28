import React, { useEffect, useRef, useState } from 'react';
import { formatAnimatedNumber, interpolateMetricValue } from '../lib/countUp';

export interface CountUpNumberProps {
  value: number;
  decimals?: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  useGrouping?: boolean;
  padZero?: number;
  loading?: boolean;
  loadingPlaceholder?: string;
  className?: string;
  triggerOnView?: boolean;
}

/**
 * Smoothly counts up numeric statistics and lab benchmarks with tabular figures,
 * IntersectionObserver viewport activation, and reduced-motion compliance.
 */
export const CountUpNumber: React.FC<CountUpNumberProps> = ({
  value,
  decimals = 0,
  durationMs = 950,
  prefix = '',
  suffix = '',
  useGrouping = true,
  padZero = 0,
  loading = false,
  loadingPlaceholder = '—',
  className = '',
  triggerOnView = true,
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const currentRenderedRef = useRef<number>(0);
  const hasAnimatedRef = useRef<boolean>(false);
  const [inView, setInView] = useState<boolean>(() => !triggerOnView);
  const [displayValue, setDisplayValue] = useState<number>(0);

  // Observe when the metric enters the viewport
  useEffect(() => {
    if (!triggerOnView) {
      setInView(true);
      return;
    }

    const node = spanRef.current;
    if (!node) return;

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0) {
            setInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -24px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [triggerOnView]);

  // Animate from previous rendered value (or 0 on first reveal) to safeTarget
  useEffect(() => {
    if (loading || !inView) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || durationMs <= 0) {
      currentRenderedRef.current = safeTarget;
      hasAnimatedRef.current = true;
      setDisplayValue(safeTarget);
      return;
    }

    const startValue = hasAnimatedRef.current ? currentRenderedRef.current : 0;
    if (startValue === safeTarget && hasAnimatedRef.current) {
      setDisplayValue(safeTarget);
      return;
    }

    let frameId = 0;
    let startTimestamp: number | null = null;

    const step = (timestamp: number) => {
      if (startTimestamp === null) {
        startTimestamp = timestamp;
      }
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(1, elapsed / durationMs);
      const nextVal = interpolateMetricValue(startValue, safeTarget, progress, decimals);
      currentRenderedRef.current = nextVal;
      setDisplayValue(nextVal);

      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      } else {
        currentRenderedRef.current = safeTarget;
        hasAnimatedRef.current = true;
        setDisplayValue(safeTarget);
      }
    };

    frameId = window.requestAnimationFrame(step);
    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [safeTarget, decimals, durationMs, inView, loading]);

  const finalFormatted = `${prefix}${formatAnimatedNumber(safeTarget, {
    decimals,
    useGrouping,
    padZero,
  })}${suffix}`;

  if (loading) {
    return (
      <span ref={spanRef} className={`font-mono-nums ${className}`}>
        {loadingPlaceholder}
      </span>
    );
  }

  const animatedText = `${prefix}${formatAnimatedNumber(displayValue, {
    decimals,
    useGrouping,
    padZero,
  })}${suffix}`;

  return (
    <span
      ref={spanRef}
      aria-label={finalFormatted}
      data-target-value={finalFormatted}
      className={`font-mono-nums ${className}`}
    >
      {animatedText}
    </span>
  );
};
