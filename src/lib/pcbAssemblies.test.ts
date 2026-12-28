import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampExplodeFactor,
  computeExplodedLayerOffsets,
  findComponentById,
  getNextComponentId,
  getPcbProfileForProject,
  getSolderMaskTheme,
  PROJECT_PCB_PROFILES,
} from './pcbAssemblies.ts';

test('clampExplodeFactor bounds out-of-range and non-finite inputs', () => {
  assert.equal(clampExplodeFactor(-0.4), 0);
  assert.equal(clampExplodeFactor(0.5), 0.5);
  assert.equal(clampExplodeFactor(1.75), 1);
  assert.equal(clampExplodeFactor(Number.NaN), 0);
});

test('computeExplodedLayerOffsets separates layers monotonically without collisions', () => {
  const assembled = computeExplodedLayerOffsets(0);
  assert.equal(assembled.enclosure, 0);
  assert.equal(assembled.pcb, 0);
  assert.equal(assembled.shield, 0);

  const exploded = computeExplodedLayerOffsets(1);
  assert.ok(exploded.enclosure < exploded.standoffs);
  assert.ok(exploded.standoffs < exploded.pcb);
  assert.ok(exploded.pcb < exploded.traces);
  assert.ok(exploded.traces < exploded.components);
  assert.ok(exploded.components < exploded.heatsink);
  assert.ok(exploded.heatsink < exploded.shield);
});

test('getPcbProfileForProject returns tailored profiles and safe fallback', () => {
  const exec = getPcbProfileForProject(
    'auto-electric-lab-remastered-executive-edition',
    'Executive Edition',
    'Auto Electric Lab',
  );
  assert.equal(exec.boardCode, 'RAMTI-LABPRO-X4');
  assert.ok(exec.components.length >= 8);
  assert.ok(Object.keys(PROJECT_PCB_PROFILES).length === 9);

  const fallback = getPcbProfileForProject('custom-sensor-rig', 'Custom Sensor Rig', 'R&D');
  assert.equal(fallback.slug, 'custom-sensor-rig');
  assert.ok(fallback.boardCode.includes('CUSTOM'));
  assert.ok(fallback.components.some((c) => c.id === 'u1-mcu'));
});

test('component lookup and cyclic navigation helpers work cleanly', () => {
  const profile = PROJECT_PCB_PROFILES.autosync;
  assert.equal(findComponentById(profile, 'u1-mcu')?.designator, 'U1');
  assert.equal(findComponentById(profile, 'missing-id'), null);

  const first = getNextComponentId(profile, null, 1);
  assert.equal(first, profile.components[0].id);
  const second = getNextComponentId(profile, first, 1);
  assert.equal(second, profile.components[1].id);
  const wrappedBack = getNextComponentId(profile, first, -1);
  assert.equal(wrappedBack, profile.components[profile.components.length - 1].id);

  assert.equal(getSolderMaskTheme('emerald').id, 'emerald');
});
