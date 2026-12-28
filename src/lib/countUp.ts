/**
 * Pure deterministic helpers for smooth count-up animations and benchmark formatting.
 */

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Exponential ease-out curve matching refined executive instrumentation settling.
 */
export function easeOutExpo(progress: number): number {
  const t = clamp01(progress);
  if (t === 1) return 1;
  if (t === 0) return 0;
  return 1 - Math.pow(2, -10 * t);
}

/**
 * Computes an eased intermediate number rounded to the requested decimal precision.
 */
export function interpolateMetricValue(
  start: number,
  end: number,
  progress: number,
  decimals = 0,
): number {
  const safeDecimals = Math.max(0, Math.min(4, Math.floor(decimals)));
  const factor = Math.pow(10, safeDecimals);
  const eased = easeOutExpo(progress);
  const raw = start + (end - start) * eased;
  const rounded = Math.round(raw * factor) / factor;
  // Normalize -0 to 0
  return Object.is(rounded, -0) ? 0 : rounded;
}

export interface FormatMetricOptions {
  decimals?: number;
  useGrouping?: boolean;
  padZero?: number;
}

/**
 * Formats a numeric benchmark value consistently with tabular-safe separators.
 */
export function formatAnimatedNumber(
  value: number,
  options: FormatMetricOptions = {},
): string {
  const { decimals = 0, useGrouping = true, padZero = 0 } = options;
  const safeDecimals = Math.max(0, Math.min(4, Math.floor(decimals)));
  const safeValue = Number.isFinite(value) ? value : 0;

  if (padZero > 0 && safeDecimals === 0 && !useGrouping) {
    const rounded = Math.round(safeValue);
    const sign = rounded < 0 ? '-' : '';
    return `${sign}${String(Math.abs(rounded)).padStart(padZero, '0')}`;
  }

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: safeDecimals,
    maximumFractionDigits: safeDecimals,
    useGrouping,
  }).format(safeValue);
}

export interface ParsedBenchmarkMetric {
  animatable: boolean;
  target: number;
  decimals: number;
  prefix: string;
  suffix: string;
  useGrouping: boolean;
}

/**
 * Inspects a technical specification or benchmark value (e.g. "500 kbps", "96.2% match")
 * to determine if it is a single clean quantitative metric safe to count up, while
 * preserving standard identifiers (e.g. "ISO 15765-4", "12V / 24V", "Q1 2026") untouched.
 */
export function parseSingleQuantitativeMetric(
  label: string,
  rawValue: string,
): ParsedBenchmarkMetric {
  const trimmed = (rawValue || '').trim();
  const nonAnimatable: ParsedBenchmarkMetric = {
    animatable: false,
    target: 0,
    decimals: 0,
    prefix: '',
    suffix: trimmed,
    useGrouping: true,
  };

  if (!trimmed) return nonAnimatable;

  const lowerLabel = (label || '').toLowerCase();
  if (
    lowerLabel.includes('year') ||
    lowerLabel.includes('version') ||
    lowerLabel.includes('edition') ||
    lowerLabel.includes('protocol') ||
    lowerLabel.includes('standard')
  ) {
    return nonAnimatable;
  }

  // Must match exactly ONE numeric token with optional unit prefix/suffix (no ranges/slashes/hyphens like 12V / 24V or ISO 15765-4)
  const match = trimmed.match(/^([+~<>]?\s*)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(\s*(?:%|kbps|kHz|MHz|Hz|V|A|Ω|ms|s|pins?|cavities|profiles|labs?|modules?|PIDs?|scenarios|plugins)?)$/i);
  if (!match) return nonAnimatable;

  const [, prefix, wholePart, fracPart, suffix] = match;
  const numeric = Number(`${wholePart.replace(/,/g, '')}${fracPart ? `.${fracPart}` : ''}`);
  if (!Number.isFinite(numeric) || numeric <= 0) return nonAnimatable;

  // Avoid animating 4-digit calendar years when standalone without unit
  if (!suffix.trim() && numeric >= 1990 && numeric <= 2099 && !fracPart) {
    return nonAnimatable;
  }

  return {
    animatable: true,
    target: numeric,
    decimals: fracPart ? fracPart.length : 0,
    prefix: prefix || '',
    suffix: suffix || '',
    useGrouping: wholePart.includes(',') || numeric >= 1000,
  };
}
