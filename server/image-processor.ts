import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { AI_DIR, ORIGINALS_DIR, THUMBS_DIR, VAULT_DIR, ensureVaultDirs } from './paths.js';
import type { ColorSwatch, ReferenceCategory, SourcePlatform, ThemeMode, ViewportType } from './types.js';

export interface ProcessedImageResult {
  id: string;
  width: number;
  height: number;
  originalSizeBytes: number;
  aiSizeBytes: number;
  originalFilename: string;
  originalPath: string;
  thumbPath: string;
  aiPath: string;
  placeholderDataUrl: string;
  placeholderColor: string;
  colors: ColorSwatch[];
  themeMode: ThemeMode;
  viewportType: ViewportType;
  sourceHash: string;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function relativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function saturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  if (max === min) return 0;
  const l = (max + min) / 2;
  return l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
}

async function extractDesignColors(buffer: Buffer): Promise<{ colors: ColorSwatch[]; themeMode: ThemeMode }> {
  const { data, info } = await sharp(buffer)
    .resize(64, 64, { fit: 'inside' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const buckets = new Map<string, { rSum: number; gSum: number; bSum: number; count: number }>();
  const totalPixels = info.width * info.height;
  let lumSum = 0;

  for (let i = 0; i < data.length; i += 3) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    lumSum += relativeLuminance(r, g, b);

    // 24-step quantization per channel for clean perceptual clustering
    const qr = Math.round(r / 20) * 20;
    const qg = Math.round(g / 20) * 20;
    const qb = Math.round(b / 20) * 20;
    const key = `${qr},${qg},${qb}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.rSum += r;
      bucket.gSum += g;
      bucket.bSum += b;
      bucket.count += 1;
    } else {
      buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
    }
  }

  const sorted = Array.from(buckets.values())
    .map((b) => ({
      rgb: [b.rSum / b.count, b.gSum / b.count, b.bSum / b.count] as [number, number, number],
      count: b.count,
    }))
    .sort((a, b) => b.count - a.count);

  const selected: Array<{ rgb: [number, number, number]; count: number }> = [];
  for (const candidate of sorted) {
    const tooClose = selected.some((s) => colorDistance(s.rgb, candidate.rgb) < 36);
    if (!tooClose) {
      selected.push(candidate);
      if (selected.length >= 6) break;
    }
  }

  const avgLuminance = totalPixels > 0 ? lumSum / totalPixels : 0.5;
  const themeMode: ThemeMode = avgLuminance < 0.28 ? 'dark' : avgLuminance > 0.56 ? 'light' : 'mixed';

  // Assign design-semantic roles based on dominance & saturation
  const maxSatIdx = selected.reduce(
    (bestIdx, item, idx, arr) =>
      saturation(...item.rgb) > saturation(...arr[bestIdx].rgb) ? idx : bestIdx,
    0,
  );

  const colors: ColorSwatch[] = selected.map((item, idx) => {
    const [r, g, b] = item.rgb;
    const hex = rgbToHex(r, g, b);
    const percent = Math.max(1, Math.round((item.count / totalPixels) * 100));
    const sat = saturation(r, g, b);
    let role = 'Supporting';
    if (idx === 0) {
      role = 'Canvas';
    } else if (idx === maxSatIdx && sat > 0.25) {
      role = 'Accent';
    } else if (idx === 1) {
      role = 'Surface';
    } else if (sat > 0.2) {
      role = 'Highlight';
    } else {
      role = 'Ink / Neutral';
    }
    return { hex, role, percent };
  });

  return { colors, themeMode };
}

function classifyViewport(width: number, height: number): ViewportType {
  if (!width || !height) return 'desktop';
  const ratio = width / height;
  if (width <= 520 && height <= 520) return 'component';
  if (ratio < 0.72) return 'mobile';
  if (ratio > 2.1) return 'wide-banner';
  if (ratio >= 0.85 && ratio <= 1.18) return 'square';
  return 'desktop';
}

export function detectSourcePlatform(url?: string | null, fallback: SourcePlatform = 'screenshot'): SourcePlatform {
  if (!url) return fallback;
  const lower = url.toLowerCase();
  if (lower.includes('behance.net')) return 'behance';
  if (lower.includes('dribbble.com')) return 'dribbble';
  if (lower.includes('pinterest.')) return 'pinterest';
  return 'web';
}

function safeExt(filename: string, format?: string): string {
  const fromName = path.extname(filename).toLowerCase().replace(/[^a-z0-9.]/g, '');
  if (fromName && ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'].includes(fromName)) {
    return fromName;
  }
  if (format === 'jpeg') return '.jpg';
  if (format === 'png') return '.png';
  if (format === 'webp') return '.webp';
  if (format === 'gif') return '.gif';
  return '.png';
}

export async function buildPlaceholderData(
  inputBuffer: Buffer,
  fallbackHex?: string,
): Promise<{ placeholderDataUrl: string; placeholderColor: string }> {
  const thumbBuf = await sharp(inputBuffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 16, withoutEnlargement: true })
    .webp({ quality: 60 })
    .toBuffer();
  const placeholderDataUrl = `data:image/webp;base64,${thumbBuf.toString('base64')}`;

  let placeholderColor = fallbackHex || '';
  if (!placeholderColor) {
    try {
      const stats = await sharp(inputBuffer, { failOn: 'none' }).removeAlpha().stats();
      const d = stats.dominant;
      placeholderColor = rgbToHex(d.r, d.g, d.b);
    } catch {
      placeholderColor = '#1c1b1a';
    }
  }
  return { placeholderDataUrl, placeholderColor };
}

export async function regenerateThumb800(inputBuffer: Buffer, thumbRelPath: string): Promise<void> {
  const outPath = path.join(VAULT_DIR, thumbRelPath);
  await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
  await sharp(inputBuffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 800, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(outPath);
}

export async function processAndStoreImage(
  inputBuffer: Buffer,
  originalFilename: string,
): Promise<ProcessedImageResult> {
  ensureVaultDirs();
  const id = `ref-${crypto.randomUUID().slice(0, 10)}`;
  const sourceHash = crypto.createHash('sha256').update(inputBuffer).digest('hex');

  const image = sharp(inputBuffer, { failOn: 'none' }).rotate();
  const metadata = await image.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  const ext = safeExt(originalFilename, metadata.format);

  const originalRel = `originals/${id}${ext}`;
  const thumbRel = `thumbs/${id}.webp`;
  const aiRel = `ai/${id}.webp`;

  // 1. Persist exact original bytes so cleaning OS Screenshots never loses it
  await fs.promises.writeFile(path.join(ORIGINALS_DIR, `${id}${ext}`), inputBuffer);

  // 2. Generate crisp UI masonry thumbnail (max 800px wide)
  await sharp(inputBuffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 800, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(THUMBS_DIR, `${id}.webp`));

  // 3. Generate token-efficient AI-ready WebP (max 1280px, crisp quality)
  const aiBuffer = await sharp(inputBuffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  await fs.promises.writeFile(path.join(AI_DIR, `${id}.webp`), aiBuffer);

  // 4. Extract color DNA, theme mode & 16px blurred placeholder locally (0 AI credits)
  const { colors, themeMode } = await extractDesignColors(inputBuffer);
  const { placeholderDataUrl, placeholderColor } = await buildPlaceholderData(inputBuffer, colors[0]?.hex);
  const viewportType = classifyViewport(width, height);

  return {
    id,
    width,
    height,
    originalSizeBytes: inputBuffer.byteLength,
    aiSizeBytes: aiBuffer.byteLength,
    originalFilename: originalFilename || `${id}${ext}`,
    originalPath: originalRel,
    thumbPath: thumbRel,
    aiPath: aiRel,
    placeholderDataUrl,
    placeholderColor,
    colors,
    themeMode,
    viewportType,
    sourceHash,
  };
}

const SAAS_KEYWORDS = [
  'saas',
  'dashboard',
  'analytics',
  'admin',
  'crm',
  'erp',
  'console',
  'workspace',
  'billing',
  'invoice',
  'table',
  'kanban',
  'metrics',
  'kpi',
  'chart',
  'settings',
  'sidebar',
  'portal',
  'panel',
  'linear',
  'notion',
  'stripe',
  'vercel',
  'supabase',
  'figma',
  'slack',
  'jira',
  'hubspot',
  'app ui',
  'web app',
  'b2b',
  'inbox',
  'workflow',
  'calendar',
];

const LANDING_KEYWORDS = [
  'landing',
  'hero',
  'homepage',
  'home page',
  'pricing',
  'waitlist',
  'marketing',
  'agency',
  'studio',
  'portfolio',
  'editorial',
  'launch',
  'showcase',
  'promo',
  'webflow',
  'framer',
  'website',
  'manifesto',
];

const CASE_STUDY_KEYWORDS = [
  'case study',
  'case-study',
  'casestudy',
  'behance',
  'ux research',
  'user research',
  'persona',
  'empathy map',
  'user journey',
  'journey map',
  'wireframe',
  'user flow',
  'information architecture',
  'problem statement',
  'design process',
  'redesign',
  'ux process',
  'usability',
  'sitemap',
  'presentation',
  'deck',
  'slide',
  'takeaways',
  'retrospective',
  'before and after',
  'style guide',
];

const OTHER_KEYWORDS = [
  'mobile',
  'ios',
  'android',
  'iphone',
  'icon',
  'logo',
  'illustration',
  '3d',
  'poster',
  'typography',
  'typeface',
  'component',
  'button',
  'modal',
  'avatar',
  'texture',
  'wallpaper',
];

export function normalizeCategory(raw?: unknown): ReferenceCategory | 'auto' {
  if (typeof raw !== 'string') return 'auto';
  const val = raw.trim().toLowerCase();
  if (!val || val === 'auto') return 'auto';
  if (val === 'landing' || val === 'landing page') return 'Landing';
  if (val === 'saas' || val === 'dashboard') return 'SaaS';
  if (val === 'case study' || val === 'case-study' || val === 'casestudy' || val === 'ux case study') {
    return 'Case Study';
  }
  if (
    val === 'other' ||
    val === 'mobile app' ||
    val === 'component' ||
    val === 'design system' ||
    val === 'typography' ||
    val === 'illustration'
  ) {
    return 'Other';
  }
  return 'auto';
}

export function workspaceSlugForCategory(category: ReferenceCategory): string {
  if (category === 'Landing') return 'editorial-landing';
  if (category === 'SaaS') return 'saas-dashboards';
  if (category === 'Case Study') return 'case-studies';
  return 'general-inspiration';
}

function countKeywordHits(haystack: string, keywords: string[]): number {
  let hits = 0;
  for (const kw of keywords) {
    if (haystack.includes(kw)) hits += 1;
  }
  return hits;
}

export async function classifyReferenceCategory(
  inputBuffer: Buffer,
  context: {
    width: number;
    height: number;
    filename?: string;
    title?: string;
    sourceUrl?: string | null;
    sourcePlatform?: SourcePlatform;
    tags?: string[];
    whatToBorrow?: string;
  },
): Promise<ReferenceCategory> {
  const textSignals = [
    context.filename || '',
    context.title || '',
    context.sourceUrl || '',
    ...(context.tags || []),
    context.whatToBorrow || '',
  ]
    .join(' ')
    .toLowerCase();

  let saasScore = countKeywordHits(textSignals, SAAS_KEYWORDS) * 2.5;
  let landingScore = countKeywordHits(textSignals, LANDING_KEYWORDS) * 2.5;
  let caseStudyScore = countKeywordHits(textSignals, CASE_STUDY_KEYWORDS) * 2.8;
  let otherScore = countKeywordHits(textSignals, OTHER_KEYWORDS) * 2.5;

  if (context.sourcePlatform === 'behance' || textSignals.includes('behance.net')) {
    caseStudyScore += 2.0;
  }

  const { width, height } = context;
  const ratio = width > 0 && height > 0 ? width / height : 1.5;

  // Portrait mobile screens or small isolated components belong in Other unless tagged as case study
  if ((width <= 520 && height <= 520) || (ratio < 0.72 && width < 820)) {
    otherScore += 3;
  } else if (height > width * 1.65) {
    // Tall Behance presentation boards (>= 900px wide) vs tall marketing pages
    if (width >= 900) {
      caseStudyScore += 2.2;
    }
    landingScore += 2.0;
  } else if (height > width * 1.35) {
    landingScore += 2.5;
  }

  // Visual spatial analysis for desktop-proportioned screenshots
  if (width >= 720 && ratio >= 1.15 && ratio <= 2.4) {
    try {
      const w = 48;
      const h = 32;
      const { data } = await sharp(inputBuffer, { failOn: 'none' })
        .rotate()
        .resize(w, h, { fit: 'fill' })
        .grayscale()
        .raw()
        .toBuffer({ resolveWithObject: true });

      const px = (x: number, y: number) => data[y * w + x] ?? 128;

      // 1. Check for a persistent left sidebar rail boundary (x in 14%..27% => cols 7..13)
      let maxBoundaryContrast = 0;
      let bestBoundaryX = 8;
      for (let x = 7; x <= 13; x++) {
        let diffSum = 0;
        for (let y = 3; y < h - 2; y++) {
          diffSum += Math.abs(px(x, y) - px(x - 1, y));
        }
        const avgDiff = diffSum / (h - 5);
        if (avgDiff > maxBoundaryContrast) {
          maxBoundaryContrast = avgDiff;
          bestBoundaryX = x;
        }
      }

      // Check vertical uniformity inside the left rail (x < bestBoundaryX)
      let railVariance = 0;
      let railCells = 0;
      for (let y = 3; y < h - 3; y++) {
        for (let x = 1; x < bestBoundaryX - 1; x++) {
          railVariance += Math.abs(px(x, y + 1) - px(x, y));
          railCells += 1;
        }
      }
      const avgRailStep = railCells > 0 ? railVariance / railCells : 99;

      // 2. Measure UI edge density in main canvas (x >= 12, y >= 4)
      let mainEdges = 0;
      let mainCells = 0;
      for (let y = 4; y < h - 1; y++) {
        for (let x = 12; x < w - 1; x++) {
          const dx = Math.abs(px(x + 1, y) - px(x, y));
          const dy = Math.abs(px(x, y + 1) - px(x, y));
          if (dx + dy > 10) mainEdges += 1;
          mainCells += 1;
        }
      }
      const edgeDensity = mainCells > 0 ? mainEdges / mainCells : 0;

      // 3. Check top navigation bar strip activity (y = 1..2 across width)
      let topBarChanges = 0;
      for (let x = 2; x < w - 2; x++) {
        if (Math.abs(px(x + 1, 2) - px(x, 2)) > 10) topBarChanges += 1;
      }

      if (maxBoundaryContrast >= 12 && avgRailStep <= 10) {
        saasScore += 3.2;
      } else if (maxBoundaryContrast >= 12) {
        saasScore += 2.0;
      }
      if (edgeDensity >= 0.24) {
        saasScore += 1.8;
      } else if (edgeDensity <= 0.14) {
        landingScore += 1.8;
      }
      if (topBarChanges >= 5 && edgeDensity >= 0.18) {
        saasScore += 0.8;
      } else if (topBarChanges <= 4 && edgeDensity < 0.18) {
        landingScore += 1.0;
      }
    } catch {
      // ignore pixel analysis errors and rely on aspect/text signals
    }
  }

  if (caseStudyScore >= saasScore && caseStudyScore >= landingScore && caseStudyScore >= otherScore && caseStudyScore > 0) {
    return 'Case Study';
  }
  if (saasScore >= landingScore && saasScore >= otherScore && saasScore > 0) {
    return 'SaaS';
  }
  if (landingScore >= saasScore && landingScore >= otherScore && landingScore > 0) {
    return 'Landing';
  }
  if (otherScore > 0) {
    return 'Other';
  }
  return ratio >= 1.15 ? 'Landing' : 'Other';
}

export function deleteStoredFiles(paths: { originalPath: string; thumbPath: string; aiPath: string }): void {
  const candidates = [
    path.join(ORIGINALS_DIR, path.basename(paths.originalPath)),
    path.join(THUMBS_DIR, path.basename(paths.thumbPath)),
    path.join(AI_DIR, path.basename(paths.aiPath)),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }
}
