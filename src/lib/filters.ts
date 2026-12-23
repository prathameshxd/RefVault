import type { ReferenceItem } from '../types';

export const COLOR_FAMILIES = [
  'Neutral',
  'Red',
  'Coral',
  'Orange',
  'Amber',
  'Yellow',
  'Lime',
  'Green',
  'Teal',
  'Cyan',
  'Blue',
  'Purple',
] as const;

export type ColorFamily = (typeof COLOR_FAMILIES)[number];

export const COLOR_DOT_SWATCH: Record<ColorFamily, string> = {
  Neutral: '#8a8984',
  Red: '#e24b4a',
  Coral: '#eb6f52',
  Orange: '#e6843c',
  Amber: '#e5a73b',
  Yellow: '#e5cf4b',
  Lime: '#9cd93f',
  Green: '#44b876',
  Teal: '#2ea89c',
  Cyan: '#35a9d9',
  Blue: '#4876f2',
  Purple: '#9768f0',
};

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return null;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
  return [r, g, b];
}

export function rgbDistance(a: string, b: string): number {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return Infinity;
  return Math.hypot(ra[0] - rb[0], ra[1] - rb[1], ra[2] - rb[2]);
}

export function colorFamily(hex: string): ColorFamily {
  const rgb = hexToRgb(hex);
  if (!rgb) return 'Neutral';
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.08 || (max - min) / (max || 1) < 0.14) return 'Neutral';
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue = Math.round(hue * 60);
  if (hue < 0) hue += 360;
  if (hue < 12 || hue >= 342) return 'Red';
  if (hue < 25) return 'Coral';
  if (hue < 38) return 'Orange';
  if (hue < 50) return 'Amber';
  if (hue < 66) return 'Yellow';
  if (hue < 96) return 'Lime';
  if (hue < 152) return 'Green';
  if (hue < 182) return 'Teal';
  if (hue < 208) return 'Cyan';
  if (hue < 258) return 'Blue';
  return 'Purple';
}

export function referenceColorFamily(ref: ReferenceItem): ColorFamily | null {
  const vibrant = ref.colors.find((c) => colorFamily(c.hex) !== 'Neutral');
  if (vibrant) return colorFamily(vibrant.hex);
  return ref.colors[0] ? colorFamily(ref.colors[0].hex) : null;
}

export function collectTags(refs: ReferenceItem[]): Array<{ tag: string; count: number }> {
  const map = new Map<string, number>();
  for (const ref of refs) {
    for (const raw of ref.tags) {
      const tag = raw.trim().toLowerCase();
      if (!tag) continue;
      map.set(tag, (map.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(map.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export type DateRangeFilter = 'all' | 'today' | '7d' | '30d';

export interface LibraryFiltersState {
  category: string;
  platform: string;
  theme: string;
  color: string;
  tag: string;
  viewport?: string;
  date?: DateRangeFilter;
  swatchHex?: string;
}

export interface LibraryFilters extends LibraryFiltersState {
  query: string;
}

export function matchesFilters(ref: ReferenceItem, filters: LibraryFilters): boolean {
  if (filters.category !== 'all' && ref.category !== filters.category) return false;
  if (filters.platform !== 'all' && ref.sourcePlatform !== filters.platform) return false;
  if (filters.theme !== 'all' && ref.themeMode !== filters.theme) return false;
  if (filters.viewport && filters.viewport !== 'all' && ref.viewportType !== filters.viewport) return false;

  if (filters.date && filters.date !== 'all') {
    const created = Date.parse(ref.createdAt);
    if (!Number.isNaN(created)) {
      const ageMs = Date.now() - created;
      const maxMs =
        filters.date === 'today'
          ? 24 * 60 * 60 * 1000
          : filters.date === '7d'
            ? 7 * 24 * 60 * 60 * 1000
            : 30 * 24 * 60 * 60 * 1000;
      if (ageMs > maxMs) return false;
    }
  }

  if (filters.swatchHex) {
    const match = ref.colors.some((c) => rgbDistance(c.hex, filters.swatchHex!) <= 68);
    if (!match) return false;
  }

  if (filters.color !== 'all') {
    const matchesAny = ref.colors.some((c) => colorFamily(c.hex) === filters.color);
    if (!matchesAny) return false;
  }
  if (filters.tag !== 'all') {
    const target = filters.tag.toLowerCase();
    if (!ref.tags.some((t) => t.trim().toLowerCase() === target)) return false;
  }
  if (filters.query.trim()) {
    const q = filters.query.trim().toLowerCase();
    const hay = [
      ref.title,
      ref.whatToBorrow,
      ref.whatToAvoid,
      ref.category,
      ref.sourcePlatform,
      ...ref.tags,
      ...ref.colors.map((c) => c.hex),
      ref.aiAnalysis?.summary ?? '',
    ]
      .join(' ')
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}
