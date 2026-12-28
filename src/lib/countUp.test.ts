import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp01,
  easeOutExpo,
  formatAnimatedNumber,
  interpolateMetricValue,
  parseSingleQuantitativeMetric,
} from './countUp';

test('clamp01 and easeOutExpo produce bounded monotonic easing endpoints', () => {
  assert.equal(clamp01(-0.2), 0);
  assert.equal(clamp01(1.5), 1);
  assert.equal(easeOutExpo(0), 0);
  assert.equal(easeOutExpo(1), 1);
  assert.ok(easeOutExpo(0.5) > 0.9);
  assert.ok(easeOutExpo(0.25) < easeOutExpo(0.75));
});

test('interpolateMetricValue respects decimal precision and endpoints', () => {
  assert.equal(interpolateMetricValue(0, 2464, 0, 0), 0);
  assert.equal(interpolateMetricValue(0, 2464, 1, 0), 2464);
  assert.equal(interpolateMetricValue(0, 96.2, 1, 1), 96.2);
  const mid = interpolateMetricValue(0, 6.38, 0.5, 2);
  assert.ok(mid > 0 && mid <= 6.38);
  assert.equal(Math.round(mid * 100) / 100, mid);
});

test('formatAnimatedNumber supports grouping, fixed decimals, and zero-padding', () => {
  assert.equal(formatAnimatedNumber(2464), '2,464');
  assert.equal(formatAnimatedNumber(96.2, { decimals: 1 }), '96.2');
  assert.equal(formatAnimatedNumber(6.3, { decimals: 2 }), '6.30');
  assert.equal(formatAnimatedNumber(4, { useGrouping: false, padZero: 2 }), '04');
});

test('parseSingleQuantitativeMetric animates real metrics and skips standards or ranges', () => {
  const cavities = parseSingleQuantitativeMetric('Mapped Cavities', '2,464 cavities');
  assert.equal(cavities.animatable, true);
  assert.equal(cavities.target, 2464);
  assert.equal(cavities.suffix, ' cavities');

  const pct = parseSingleQuantitativeMetric('Match Rate', '96.2%');
  assert.equal(pct.animatable, true);
  assert.equal(pct.target, 96.2);
  assert.equal(pct.decimals, 1);
  assert.equal(pct.suffix, '%');

  const iso = parseSingleQuantitativeMetric('Protocols', 'ISO 15765-4 CAN');
  assert.equal(iso.animatable, false);

  const voltageRange = parseSingleQuantitativeMetric('Voltage Target', 'Regulated 12V / 24V Bench');
  assert.equal(voltageRange.animatable, false);

  const standaloneYear = parseSingleQuantitativeMetric('Release', '2026');
  assert.equal(standaloneYear.animatable, false);
});
