import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PALETTE_ID,
  THEME_PALETTES,
  THEME_PALETTE_MAP,
  isValidPaletteId,
  resolvePaletteTokens,
  type ThemePaletteId,
} from './themePalettes';

describe('themePalettes', () => {
  it('defines exactly four distinct automotive palette configurations', () => {
    assert.equal(THEME_PALETTES.length, 4);
    const ids = THEME_PALETTES.map((p) => p.id);
    assert.deepEqual(ids, [
      'electric-cyan',
      'monza-red',
      'high-voltage-amber',
      'bavarian-ice-blue',
    ]);
  });

  it('validates palette IDs strictly', () => {
    assert.equal(isValidPaletteId('electric-cyan'), true);
    assert.equal(isValidPaletteId('monza-red'), true);
    assert.equal(isValidPaletteId('high-voltage-amber'), true);
    assert.equal(isValidPaletteId('bavarian-ice-blue'), true);
    assert.equal(isValidPaletteId('invalid-theme'), false);
    assert.equal(isValidPaletteId(null), false);
    assert.equal(isValidPaletteId(undefined), false);
  });

  it('provides complete dark and light tokens for each palette with valid hex codes', () => {
    const hexRegex = /^#[0-9A-Fa-f]{6}$/;
    for (const palette of THEME_PALETTES) {
      assert.ok(palette.name.length > 0, `${palette.id} must have a name`);
      assert.ok(palette.darkSubtitle.length > 0, `${palette.id} must have a dark subtitle`);
      assert.ok(palette.lightSubtitle.length > 0, `${palette.id} must have a light subtitle`);

      for (const mode of ['dark', 'light'] as const) {
        const tokens = palette[mode];
        assert.match(tokens.primaryColor, hexRegex, `${palette.id} ${mode} primaryColor`);
        assert.match(tokens.secondaryColor, hexRegex, `${palette.id} ${mode} secondaryColor`);
        assert.match(tokens.bgBase, hexRegex, `${palette.id} ${mode} bgBase`);
        assert.match(tokens.surfaceColor, hexRegex, `${palette.id} ${mode} surfaceColor`);
        assert.match(tokens.elevatedColor, hexRegex, `${palette.id} ${mode} elevatedColor`);
        assert.match(tokens.borderColor, hexRegex, `${palette.id} ${mode} borderColor`);
        assert.match(tokens.textPrimary, hexRegex, `${palette.id} ${mode} textPrimary`);
        assert.match(tokens.textSecondary, hexRegex, `${palette.id} ${mode} textSecondary`);
      }
    }
  });

  it('resolves dark and light palette tokens accurately with safe fallback', () => {
    const darkCyan = resolvePaletteTokens('dark', 'electric-cyan');
    assert.equal(darkCyan.primaryColor, '#2E8BFF');
    assert.equal(darkCyan.bgBase, '#060B14');

    const lightCyan = resolvePaletteTokens('light', 'electric-cyan');
    assert.equal(lightCyan.primaryColor, '#0284C7');
    assert.equal(lightCyan.bgBase, '#F8FAFC');

    const darkMonza = resolvePaletteTokens('dark', 'monza-red');
    assert.equal(darkMonza.primaryColor, '#EF4444');

    const lightAmber = resolvePaletteTokens('light', 'high-voltage-amber');
    assert.equal(lightAmber.primaryColor, '#D97706');

    const darkBmw = resolvePaletteTokens('dark', 'bavarian-ice-blue');
    assert.equal(darkBmw.primaryColor, '#3B82F6');

    // Safe fallback for unverified ID
    const fallback = resolvePaletteTokens('dark', 'unknown-id' as ThemePaletteId);
    assert.equal(fallback.primaryColor, THEME_PALETTE_MAP[DEFAULT_PALETTE_ID].dark.primaryColor);
  });

  it('ensures light mode canvas uses crisp high-contrast white and platinum tones', () => {
    for (const palette of THEME_PALETTES) {
      const light = palette.light;
      // Light background must be near white / platinum
      assert.ok(
        light.bgBase.toUpperCase().startsWith('#F') || light.bgBase.toUpperCase().startsWith('#FFF'),
        `${palette.id} light bgBase must be cleanroom white/platinum`,
      );
      assert.equal(light.surfaceColor.toUpperCase(), '#FFFFFF');
      // Dark text for high contrast on light canvas
      assert.ok(
        light.textPrimary === '#0F172A' || light.textPrimary === '#1C1917',
        `${palette.id} light textPrimary must be deep charcoal for WCAG legibility`,
      );
    }
  });
});
