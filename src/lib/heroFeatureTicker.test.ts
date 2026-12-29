import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HERO_MARQUEE_SEGMENTS,
  HERO_SOFTWARE_FEATURES,
  getNextHeroFeatureIndex,
} from './heroFeatureTicker';

test('HERO_SOFTWARE_FEATURES covers all core software project contexts', () => {
  const ids = HERO_SOFTWARE_FEATURES.map((item) => item.id);
  assert.ok(ids.includes('ael-pro'));
  assert.ok(ids.includes('ra-remap'));
  assert.ok(ids.includes('fuse-lab'));
  assert.ok(ids.includes('autosync'));
  assert.ok(ids.includes('modules-3d'));
  assert.ok(HERO_MARQUEE_SEGMENTS.length >= 4);
});

test('getNextHeroFeatureIndex wraps around cleanly and guards invalid inputs', () => {
  assert.equal(getNextHeroFeatureIndex(0, 5), 1);
  assert.equal(getNextHeroFeatureIndex(4, 5), 0);
  assert.equal(getNextHeroFeatureIndex(-3, 5), 0);
  assert.equal(getNextHeroFeatureIndex(2, 0), 0);
});
