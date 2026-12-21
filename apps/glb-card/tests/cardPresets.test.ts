import { describe, expect, it } from 'vitest';
import {
  BACKDROP_ORDER,
  BACKDROP_PRESETS,
  clampTilt,
  createStatsFromModel,
  deriveTitleFromFilename,
  escapeHtml,
  formatCompactCount,
  formatSizeLabel,
  mapPointerToTilt,
  RARITY_ORDER,
  RARITY_PRESETS,
  sanitizeFilename,
} from '../src/utils/cardPresets';

describe('Tilt clamping & pointer-to-angle mapping', () => {
  it('clamps tilt degrees strictly within ±16°', () => {
    expect(clampTilt(0)).toBe(0);
    expect(clampTilt(14)).toBe(14);
    expect(clampTilt(-14)).toBe(-14);
    expect(clampTilt(45)).toBe(16);
    expect(clampTilt(-99)).toBe(-16);
    expect(clampTilt(Number.NaN)).toBe(0);
    expect(clampTilt(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('maps pointer center (0, 0) to (0, 0) and corners to expected signs & bounds', () => {
    expect(mapPointerToTilt(0, 0, 16)).toEqual({ rx: 0, ry: 0 });
    // Top-right corner (nx = +1, ny = -1) tilts rx positive (top away/toward) and ry positive
    expect(mapPointerToTilt(1, -1, 16)).toEqual({ rx: 16, ry: 16 });
    // Bottom-left corner (nx = -1, ny = +1) tilts negative on both axes
    expect(mapPointerToTilt(-1, 1, 16)).toEqual({ rx: -16, ry: -16 });
    // Bottom-right corner (nx = +1, ny = +1)
    expect(mapPointerToTilt(1, 1, 16)).toEqual({ rx: -16, ry: 16 });
    // Out-of-bounds pointer and excessive maxDeg still clamp to ±16°
    expect(mapPointerToTilt(5, -5, 40)).toEqual({ rx: 16, ry: 16 });
    expect(mapPointerToTilt(-3, 3, 12)).toEqual({ rx: -12, ry: -12 });
  });
});

describe('Stat formatting helpers', () => {
  it('formats compact triangle and mesh counts accurately', () => {
    expect(formatCompactCount(0)).toBe('0');
    expect(formatCompactCount(42)).toBe('42');
    expect(formatCompactCount(999)).toBe('999');
    expect(formatCompactCount(1000)).toBe('1k');
    expect(formatCompactCount(2400)).toBe('2.4k');
    expect(formatCompactCount(125400)).toBe('125k');
    expect(formatCompactCount(1_250_000)).toBe('1.25M');
    expect(formatCompactCount(12_400_000)).toBe('12.4M');
    expect(formatCompactCount(-5)).toBe('0');
  });

  it('formats physical size labels for tiny, medium, and huge dimensions', () => {
    expect(formatSizeLabel(0.05)).toBe('5.0cm');
    expect(formatSizeLabel(0.012)).toBe('1.2cm');
    expect(formatSizeLabel(0.8)).toBe('0.80m');
    expect(formatSizeLabel(2.47)).toBe('2.47m');
    expect(formatSizeLabel(15)).toBe('15.0m');
    expect(formatSizeLabel(142.3)).toBe('142m');
    expect(formatSizeLabel(0)).toBe('0.00m');
  });

  it('builds TRIS, PARTS, and SIZE stat chips from ModelStats', () => {
    const chips = createStatsFromModel({
      triangleCount: 3500,
      meshCount: 4,
      dimensionsMeters: { x: 0.4, y: 0.8, z: 0.4 },
      maxDimMeters: 0.8,
    });
    expect(chips).toEqual([
      { label: 'TRIS', value: '3.5k' },
      { label: 'PARTS', value: '4' },
      { label: 'SIZE', value: '0.80m' },
    ]);
  });
});

describe('HTML escaping & filename sanitization', () => {
  it('escapes HTML injection payloads including <, >, &, ", and single quotes', () => {
    const xssImg = `<img src=x onerror=alert(1)>`;
    const escapedImg = escapeHtml(xssImg);
    expect(escapedImg).toBe('&lt;img src=x onerror=alert(1)&gt;');
    expect(escapedImg).not.toContain('<');
    expect(escapedImg).not.toContain('>');

    const xssScript = `<script>alert(1)</script>"test" & 'quoted'`;
    const escapedScript = escapeHtml(xssScript);
    expect(escapedScript).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;&quot;test&quot; &amp; &#39;quoted&#39;'
    );
  });

  it('sanitizes filenames cleanly against path traversal and illegal chars', () => {
    expect(sanitizeFilename('Aegis Core')).toBe('aegis-core');
    expect(sanitizeFilename('../../evil:name*?<script>|"test"')).toBe(
      'evil-name-script-test'
    );
    expect(sanitizeFilename('   ___   ')).toBe('glb-card');
    expect(deriveTitleFromFilename('sample_relic-v2.glb')).toBe('Sample Relic V2');
  });
});

describe('Rarity & Backdrop presets integrity', () => {
  it('exposes valid non-empty style fields for all rarity presets', () => {
    const requiredCore = ['common', 'rare', 'holo', 'ultra', 'mint'] as const;
    for (const id of requiredCore) {
      expect(RARITY_PRESETS[id]).toBeDefined();
    }
    expect(RARITY_ORDER[0]).toBe('lenticular');
    expect(RARITY_ORDER[RARITY_ORDER.length - 1]).toBe('common');

    for (const id of RARITY_ORDER) {
      const p = RARITY_PRESETS[id];
      expect(p.id).toBe(id);
      expect(p.name.trim().length).toBeGreaterThan(0);
      expect(p.shortLabel.trim().length).toBeGreaterThan(0);
      expect(p.defaultFoil).toBeGreaterThanOrEqual(0);
      expect(p.defaultFoil).toBeLessThanOrEqual(100);
      expect(p.borderStops).toHaveLength(4);
      expect(p.foilColors).toHaveLength(4);
      for (const color of [...p.borderStops, ...p.foilColors]) {
        expect(color.trim().length).toBeGreaterThan(0);
      }
      expect(p.innerStroke.trim().length).toBeGreaterThan(0);
      expect(p.cornerAccent.trim().length).toBeGreaterThan(0);
      expect(p.glowColor.trim().length).toBeGreaterThan(0);
      expect(p.badgeBg.trim().length).toBeGreaterThan(0);
      expect(p.badgeBorder.trim().length).toBeGreaterThan(0);
      expect(p.badgeText.trim().length).toBeGreaterThan(0);
    }
  });

  it('exposes valid non-empty style fields for all 5 backdrop presets', () => {
    expect(BACKDROP_ORDER).toHaveLength(5);
    for (const id of BACKDROP_ORDER) {
      const b = BACKDROP_PRESETS[id];
      expect(b.id).toBe(id);
      expect(b.name.trim().length).toBeGreaterThan(0);
      expect(b.baseTop.trim().length).toBeGreaterThan(0);
      expect(b.baseMid.trim().length).toBeGreaterThan(0);
      expect(b.baseBottom.trim().length).toBeGreaterThan(0);
      expect(b.haloColor.trim().length).toBeGreaterThan(0);
      expect(b.accentColor.trim().length).toBeGreaterThan(0);
      expect(b.previewCss.trim().length).toBeGreaterThan(0);
    }
  });
});
