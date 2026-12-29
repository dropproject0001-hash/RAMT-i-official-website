import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOFTWARE_3D_MODULES,
  computeCalibrationBarHeight,
  computeThermalGlowRatio,
  getSoftware3dModule,
} from './software3dModules';

test('SOFTWARE_3D_MODULES includes all 4 core RAMTi software capabilities including Fuse Lab', () => {
  assert.equal(SOFTWARE_3D_MODULES.length, 4);
  const ids = SOFTWARE_3D_MODULES.map((m) => m.id);
  assert.deepEqual(ids, ['ael-pro', 'ra-remap', 'autosync', 'fuse-lab']);
  assert.match(getSoftware3dModule('fuse-lab').name, /Fuse Lab.*Live ECU Reading & Editing/i);
});

test('computeThermalGlowRatio clamps between 0 and 1 across 5A–45A range', () => {
  assert.equal(computeThermalGlowRatio(5), 0);
  assert.equal(computeThermalGlowRatio(45), 1);
  assert.equal(computeThermalGlowRatio(25), 0.5);
  assert.equal(computeThermalGlowRatio(-10), 0);
  assert.equal(computeThermalGlowRatio(99), 1);
});

test('computeCalibrationBarHeight scales monotonically from stock -> stage1 -> track', () => {
  const stock = computeCalibrationBarHeight(4, 4, 'stock');
  const stage1 = computeCalibrationBarHeight(4, 4, 'stage1');
  const track = computeCalibrationBarHeight(4, 4, 'track');
  assert.ok(stage1 > stock);
  assert.ok(track > stage1);
});
