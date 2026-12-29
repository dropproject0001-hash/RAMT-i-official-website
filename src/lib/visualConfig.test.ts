import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VISUAL_CONFIG,
  sanitizeVisualHref,
  normalizeVisualConfig,
  moveSectionByIndex,
  duplicateSectionById,
  removeSectionById,
  createHistoryState,
  pushHistoryState,
  undoHistory,
  redoHistory,
} from './visualConfig';

test('sanitizeVisualHref blocks dangerous schemes and preserves safe internal/external links', () => {
  assert.equal(sanitizeVisualHref('/projects'), '/projects');
  assert.equal(sanitizeVisualHref('https://ramti.tech/docs'), 'https://ramti.tech/docs');
  assert.equal(sanitizeVisualHref('mailto:team@ramti.tech'), 'mailto:team@ramti.tech');
  assert.equal(sanitizeVisualHref('#search'), '#search');
  assert.equal(sanitizeVisualHref('javascript:alert(1)', '/'), '/');
  assert.equal(sanitizeVisualHref('data:text/html,<script>alert(1)</script>', '/'), '/');
  assert.equal(sanitizeVisualHref('//evil.example/phish', '/'), '/');
});

test('normalizeVisualConfig clamps numeric bounds and recovers invalid colors safely', () => {
  const normalized = normalizeVisualConfig({
    theme: {
      primaryColor: 'not-a-color',
      baseFontScale: 99,
      cardRadius: 2,
    },
    sections: [
      {
        id: 'sec-test',
        type: 'custom_banner',
        label: 'Banner',
        heading: 'Hello',
        media: {
          url: '/img.jpg',
          focalX: 150,
          focalY: -20,
          zoom: 5,
          overlayOpacity: 2.5,
        },
      },
    ],
  });

  assert.equal(normalized.theme.primaryColor, DEFAULT_VISUAL_CONFIG.theme.primaryColor);
  assert.equal(normalized.theme.baseFontScale, 1.15);
  assert.equal(normalized.theme.cardRadius, 6);
  assert.equal(normalized.sections[0].media?.focalX, 100);
  assert.equal(normalized.sections[0].media?.focalY, 0);
  assert.equal(normalized.sections[0].media?.zoom, 2);
  assert.equal(normalized.sections[0].media?.overlayOpacity, 0.95);
});

test('section reorder, duplicate, and remove helpers stay immutable and preserve at least one section', () => {
  const base = DEFAULT_VISUAL_CONFIG.sections;
  const moved = moveSectionByIndex(base, 0, 2);
  assert.equal(moved[2].id, base[0].id);
  assert.equal(base[0].id, 'sec-hero');

  const dup = duplicateSectionById(base, base[0].id);
  assert.equal(dup.sections.length, base.length + 1);
  assert.ok(dup.newId);
  assert.notEqual(dup.sections[1].id, base[0].id);

  const removed = removeSectionById(base, base[0].id);
  assert.equal(removed.length, base.length - 1);

  const single = [base[0]];
  assert.equal(removeSectionById(single, base[0].id).length, 1);
});

test('undo and redo history stack manages branching and bounds accurately', () => {
  const h0 = createHistoryState(DEFAULT_VISUAL_CONFIG);
  const v1 = { ...DEFAULT_VISUAL_CONFIG, presetName: 'One' };
  const v2 = { ...DEFAULT_VISUAL_CONFIG, presetName: 'Two' };
  const v3 = { ...DEFAULT_VISUAL_CONFIG, presetName: 'Branch' };

  const h1 = pushHistoryState(h0, v1);
  const h2 = pushHistoryState(h1, v2);
  assert.equal(h2.present.presetName, 'Two');
  assert.equal(h2.past.length, 2);

  const u1 = undoHistory(h2);
  assert.equal(u1.present.presetName, 'One');
  assert.equal(u1.future.length, 1);

  const r1 = redoHistory(u1);
  assert.equal(r1.present.presetName, 'Two');

  const branch = pushHistoryState(u1, v3);
  assert.equal(branch.present.presetName, 'Branch');
  assert.equal(branch.future.length, 0);
});

test('effects, sound default-OFF policy, and executive defaults normalize safely', () => {
  const normalized = normalizeVisualConfig({
    effects: { speed: 10, particles: false },
    sound: { enabledByDefault: true, masterVolume: 5 },
    executives: [],
  });

  assert.equal(normalized.effects.speed, 1.8);
  assert.equal(normalized.effects.particles, false);
  // Visitor sound MUST remain OFF by default even if config tries to force true
  assert.equal(normalized.sound.enabledByDefault, false);
  assert.equal(normalized.sound.masterVolume, 1);

  assert.equal(normalized.executives.length, 3);
  assert.equal(normalized.executives[0].name, 'Ruben Llego');
  assert.equal(normalized.executives[0].roleBadge, 'OWNER');
  assert.equal(normalized.executives[0].designation, 'Owner / Software Head Engineer');
  assert.equal(normalized.executives[0].avatarUrl, '');
  assert.equal(normalized.executives[1].id, 'partner');
  assert.equal(normalized.executives[1].name, 'Elnombre Dan-Ong');
  assert.equal(normalized.executives[1].roleBadge, 'CO-OWNER');
  assert.equal(normalized.executives[1].designation, 'Co-Owner / Financial Manager');
  assert.equal(normalized.executives[1].avatarUrl, '');
  assert.equal(normalized.executives[2].id, 'partner-bmw-nerd');
  assert.equal(normalized.executives[2].name, 'Sean Schultz (BMWnerd)');
  assert.equal(normalized.executives[2].roleBadge, 'CO-OWNER');
  assert.equal(normalized.executives[2].designation, 'Co-Owner / Fuse Lab Engineer · BMWnerd');

  // Legacy configs with custom avatars or edits cleanly upgrade to canonical team credentials while preserving avatars
  const legacy = normalizeVisualConfig({
    executives: [
      {
        id: 'owner',
        name: 'Ruben Llego',
        designation: 'Owner & Head Developer',
        category: 'Lead Systems Architect',
        avatarUrl: 'https://example.com/ruben-avatar.jpg',
      },
      {
        id: 'partner',
        name: 'Dan Ong (Mine Ong)',
        designation: 'Investor & Co-owner · Strategic Partner',
        avatarUrl: 'https://example.com/custom-avatar.jpg',
      },
      {
        id: 'partner-bmw-nerd',
        name: 'BMW Nerd',
        designation: 'Technical Partner · Pioneer & Specialist',
        avatarUrl: 'https://example.com/sean-avatar.jpg',
      },
    ],
  });
  assert.equal(legacy.executives.length, 3);
  assert.equal(legacy.executives[0].designation, 'Owner / Software Head Engineer');
  assert.equal(legacy.executives[0].avatarUrl, 'https://example.com/ruben-avatar.jpg');
  assert.equal(legacy.executives[1].name, 'Elnombre Dan-Ong');
  assert.equal(legacy.executives[1].roleBadge, 'CO-OWNER');
  assert.equal(legacy.executives[1].avatarUrl, 'https://example.com/custom-avatar.jpg');
  assert.equal(legacy.executives[2].id, 'partner-bmw-nerd');
  assert.equal(legacy.executives[2].name, 'Sean Schultz (BMWnerd)');
  assert.equal(legacy.executives[2].designation, 'Co-Owner / Fuse Lab Engineer · BMWnerd');
  assert.equal(legacy.executives[2].avatarUrl, 'https://example.com/sean-avatar.jpg');

  // Custom future edits made in Visual Editor are preserved
  const customized = normalizeVisualConfig({
    executives: [
      { ...normalized.executives[0], summary: 'Updated custom owner summary' },
      { ...normalized.executives[1], summary: 'Updated custom Elnombre summary' },
      { ...normalized.executives[2], summary: 'Updated custom Sean summary' },
    ],
  });
  assert.equal(customized.executives[0].summary, 'Updated custom owner summary');
  assert.equal(customized.executives[1].summary, 'Updated custom Elnombre summary');
  assert.equal(customized.executives[2].summary, 'Updated custom Sean summary');
});

