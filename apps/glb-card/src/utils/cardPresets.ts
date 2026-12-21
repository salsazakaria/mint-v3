import type { BackdropId, ModelStats, RarityId, StatChip } from '../types/card';

export interface RarityPreset {
  id: RarityId;
  name: string;
  shortLabel: string;
  defaultFoil: number;
  borderStops: [string, string, string, string];
  innerStroke: string;
  cornerAccent: string;
  glowColor: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  foilColors: [string, string, string, string];
  swatchColor: string;
  isLenticular?: boolean;
}

export interface BackdropPreset {
  id: BackdropId;
  name: string;
  baseTop: string;
  baseMid: string;
  baseBottom: string;
  haloColor: string;
  accentColor: string;
  pattern: 'studio' | 'solar' | 'grid' | 'cosmos' | 'frost';
  previewCss: string;
}

export const RARITY_PRESETS: Record<RarityId, RarityPreset> = {
  common: {
    id: 'common',
    name: 'Common',
    shortLabel: 'Common',
    defaultFoil: 22,
    borderStops: ['#202226', '#4a4e57', '#16171a', '#32353c'],
    innerStroke: 'rgba(255, 255, 255, 0.11)',
    cornerAccent: '#8e929c',
    glowColor: 'rgba(161, 161, 170, 0.16)',
    badgeBg: 'rgba(10, 10, 12, 0.92)',
    badgeBorder: 'rgba(142, 146, 156, 0.36)',
    badgeText: '#d4d4d8',
    foilColors: ['#d4d4d8', '#a1a1aa', '#71717a', '#e4e4e7'],
    swatchColor: '#52525b',
  },
  rare: {
    id: 'rare',
    name: 'Rare',
    shortLabel: 'Rare',
    defaultFoil: 48,
    borderStops: ['#0f2557', '#3b82f6', '#0c1938', '#2563eb'],
    innerStroke: 'rgba(96, 165, 250, 0.28)',
    cornerAccent: '#60a5fa',
    glowColor: 'rgba(37, 99, 235, 0.28)',
    badgeBg: 'rgba(8, 15, 32, 0.92)',
    badgeBorder: 'rgba(96, 165, 250, 0.45)',
    badgeText: '#bfdbfe',
    foilColors: ['#3b82f6', '#38bdf8', '#818cf8', '#2563eb'],
    swatchColor: '#2563eb',
  },
  holo: {
    id: 'holo',
    name: 'Holo',
    shortLabel: 'Holo',
    defaultFoil: 74,
    borderStops: ['#4c1d95', '#38bdf8', '#831843', '#10b981'],
    innerStroke: 'rgba(196, 181, 253, 0.34)',
    cornerAccent: '#c4b5fd',
    glowColor: 'rgba(139, 92, 246, 0.30)',
    badgeBg: 'rgba(14, 10, 26, 0.92)',
    badgeBorder: 'rgba(196, 181, 253, 0.50)',
    badgeText: '#ede9fe',
    foilColors: ['#38bdf8', '#a78bfa', '#f472b6', '#34d399'],
    swatchColor: '#8b5cf6',
  },
  ultra: {
    id: 'ultra',
    name: 'Ultra',
    shortLabel: 'Ultra',
    defaultFoil: 84,
    borderStops: ['#78350f', '#f59e0b', '#451a03', '#fbbf24'],
    innerStroke: 'rgba(251, 191, 36, 0.36)',
    cornerAccent: '#fbbf24',
    glowColor: 'rgba(217, 119, 6, 0.30)',
    badgeBg: 'rgba(24, 15, 4, 0.94)',
    badgeBorder: 'rgba(251, 191, 36, 0.55)',
    badgeText: '#fef3c7',
    foilColors: ['#fde047', '#f59e0b', '#fb923c', '#fef08a'],
    swatchColor: '#d97706',
  },
  mint: {
    id: 'mint',
    name: 'Mint Edition',
    shortLabel: 'Mint',
    defaultFoil: 78,
    borderStops: ['#064e3b', '#34d399', '#032b21', '#10b981'],
    innerStroke: 'rgba(52, 211, 153, 0.34)',
    cornerAccent: '#34d399',
    glowColor: 'rgba(16, 185, 129, 0.28)',
    badgeBg: 'rgba(4, 20, 15, 0.94)',
    badgeBorder: 'rgba(52, 211, 153, 0.52)',
    badgeText: '#d1fae5',
    foilColors: ['#34d399', '#6ee7b7', '#38bdf8', '#10b981'],
    swatchColor: '#10b981',
  },
  lenticular: {
    id: 'lenticular',
    name: 'Lenticular',
    shortLabel: 'Lenticular',
    defaultFoil: 90,
    borderStops: ['#1b1d24', '#a78bfa', '#14171f', '#38bdf8'],
    innerStroke: 'rgba(226, 232, 240, 0.32)',
    cornerAccent: '#e2e8f0',
    glowColor: 'rgba(167, 139, 250, 0.34)',
    badgeBg: 'rgba(9, 10, 15, 0.94)',
    badgeBorder: 'rgba(196, 181, 253, 0.52)',
    badgeText: '#f5f3ff',
    foilColors: ['#38bdf8', '#c084fc', '#fb7185', '#facc15'],
    swatchColor: '#c084fc',
    isLenticular: true,
  },
};

export const RARITY_ORDER: RarityId[] = [
  'lenticular',
  'mint',
  'ultra',
  'holo',
  'rare',
  'common',
];

export const BACKDROP_PRESETS: Record<BackdropId, BackdropPreset> = {
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Studio',
    baseTop: '#0d0e11',
    baseMid: '#07080a',
    baseBottom: '#030305',
    haloColor: 'rgba(255, 255, 255, 0.065)',
    accentColor: 'rgba(255, 255, 255, 0.06)',
    pattern: 'studio',
    previewCss: 'radial-gradient(circle at 50% 35%, #181a1f 0%, #090a0c 58%, #030305 100%)',
  },
  solar: {
    id: 'solar',
    name: 'Solar Gold',
    baseTop: '#160f06',
    baseMid: '#0b0703',
    baseBottom: '#040302',
    haloColor: 'rgba(245, 168, 45, 0.17)',
    accentColor: 'rgba(251, 191, 36, 0.11)',
    pattern: 'solar',
    previewCss: 'radial-gradient(circle at 50% 36%, #31200a 0%, #100a04 55%, #040302 100%)',
  },
  cyber: {
    id: 'cyber',
    name: 'Cyber Grid',
    baseTop: '#060d18',
    baseMid: '#040810',
    baseBottom: '#020408',
    haloColor: 'rgba(56, 189, 248, 0.16)',
    accentColor: 'rgba(56, 189, 248, 0.13)',
    pattern: 'grid',
    previewCss: 'radial-gradient(circle at 50% 34%, #0b1e33 0%, #050a14 58%, #020408 100%)',
  },
  cosmos: {
    id: 'cosmos',
    name: 'Deep Cosmos',
    baseTop: '#0d091c',
    baseMid: '#070511',
    baseBottom: '#030207',
    haloColor: 'rgba(167, 139, 250, 0.18)',
    accentColor: 'rgba(244, 114, 182, 0.11)',
    pattern: 'cosmos',
    previewCss: 'radial-gradient(circle at 50% 32%, #1d133a 0%, #090614 56%, #030207 100%)',
  },
  mintFrost: {
    id: 'mintFrost',
    name: 'Mint Frost',
    baseTop: '#061410',
    baseMid: '#040c0a',
    baseBottom: '#020605',
    haloColor: 'rgba(16, 185, 129, 0.18)',
    accentColor: 'rgba(110, 231, 183, 0.12)',
    pattern: 'frost',
    previewCss: 'radial-gradient(circle at 50% 35%, #0b261f 0%, #05110e 58%, #020605 100%)',
  },
};

export const BACKDROP_ORDER: BackdropId[] = ['obsidian', 'solar', 'cyber', 'cosmos', 'mintFrost'];

export function clampTilt(deg: number, maxDeg = 16): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.max(-maxDeg, Math.min(maxDeg, deg));
}

export function mapPointerToTilt(
  nx: number,
  ny: number,
  maxDeg = 16
): { rx: number; ry: number } {
  const clampedMax = Math.max(0, Math.min(16, Number.isFinite(maxDeg) ? maxDeg : 16));
  const cx = Number.isFinite(nx) ? Math.max(-1, Math.min(1, nx)) : 0;
  const cy = Number.isFinite(ny) ? Math.max(-1, Math.min(1, ny)) : 0;
  return {
    rx: clampTilt(-cy * clampedMax, 16) || 0,
    ry: clampTilt(cx * clampedMax, 16) || 0,
  };
}

export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '0';
  if (count >= 1_000_000) {
    const val = count / 1_000_000;
    return `${val >= 10 ? val.toFixed(1) : val.toFixed(2).replace(/\.00$/, '')}M`;
  }
  if (count >= 1_000) {
    const val = count / 1_000;
    return `${val >= 100 ? Math.round(val) : val.toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(Math.round(count));
}

export function formatSizeLabel(maxDimMeters: number): string {
  if (!Number.isFinite(maxDimMeters) || maxDimMeters <= 0) return '0.00m';
  if (maxDimMeters < 0.1) {
    return `${(maxDimMeters * 100).toFixed(1)}cm`;
  }
  if (maxDimMeters >= 100) {
    return `${Math.round(maxDimMeters)}m`;
  }
  if (maxDimMeters >= 10) {
    return `${maxDimMeters.toFixed(1)}m`;
  }
  return `${maxDimMeters.toFixed(2)}m`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeFilename(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'glb-card';
}

export function deriveTitleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.glb$/i, '');
  const spaced = withoutExt
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spaced) return 'Untitled Artifact';
  const titled = spaced
    .split(' ')
    .map((word) => (word.length > 0 ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
  return titled.slice(0, 32);
}

export function createStatsFromModel(stats: ModelStats): [StatChip, StatChip, StatChip] {
  return [
    { label: 'TRIS', value: formatCompactCount(stats.triangleCount) },
    { label: 'PARTS', value: formatCompactCount(stats.meshCount) },
    { label: 'SIZE', value: formatSizeLabel(stats.maxDimMeters) },
  ];
}
