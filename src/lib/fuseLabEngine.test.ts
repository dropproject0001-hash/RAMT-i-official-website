import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FUSE_LAB_TARGETS,
  clampEditedByte,
  computeBytesCrc32,
  countModifiedBytes,
  formatByteHex,
  getFuseLabTarget,
} from './fuseLabEngine';

test('FUSE_LAB_TARGETS exposes BMWnerd & Italian car targets', () => {
  assert.equal(FUSE_LAB_TARGETS.length, 3);
  const bmw = getFuseLabTarget('bmw-mevd17');
  assert.match(bmw.specialistNote, /Sean Schultz/i);
  const alfa = getFuseLabTarget('alfa-marelli');
  assert.match(alfa.name, /Alfa Romeo/i);
  const ferrari = getFuseLabTarget('ferrari-med9');
  assert.match(ferrari.name, /Ferrari/i);
});

test('computeBytesCrc32 changes deterministically whenever an edited ECU byte changes', () => {
  const base = [0x14, 0x18, 0x1c, 0x21];
  const modified = [0x14, 0x19, 0x1c, 0x21];
  const crcBase = computeBytesCrc32(base);
  const crcMod = computeBytesCrc32(modified);
  assert.equal(crcBase.length, 8);
  assert.notEqual(crcBase, crcMod);
  assert.equal(computeBytesCrc32(base), crcBase);
});

test('formatByteHex, clampEditedByte, and countModifiedBytes handle boundaries accurately', () => {
  assert.equal(formatByteHex(15), '0F');
  assert.equal(formatByteHex(255), 'FF');
  assert.equal(clampEditedByte(-5), 0);
  assert.equal(clampEditedByte(300), 255);

  const bmw = getFuseLabTarget('bmw-mevd17');
  const cloned = bmw.sectors.map((s) => [...s.stockBytes]);
  assert.equal(countModifiedBytes(bmw.sectors, cloned), 0);
  cloned[0][2] += 1;
  cloned[1][0] -= 2;
  assert.equal(countModifiedBytes(bmw.sectors, cloned), 2);
});
