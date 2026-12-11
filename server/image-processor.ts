import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { AI_DIR, ORIGINALS_DIR, THUMBS_DIR, ensureVaultDirs } from './paths.js';
import type { ColorSwatch, SourcePlatform, ThemeMode, ViewportType } from './types.js';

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

  // 2. Generate crisp UI masonry thumbnail (max 560px wide)
  await sharp(inputBuffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 560, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(THUMBS_DIR, `${id}.webp`));

  // 3. Generate token-efficient AI-ready WebP (max 1280px, crisp quality)
  const aiBuffer = await sharp(inputBuffer, { failOn: 'none' })
    .rotate()
    .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  await fs.promises.writeFile(path.join(AI_DIR, `${id}.webp`), aiBuffer);

  // 4. Extract color DNA & theme mode locally (0 AI credits)
  const { colors, themeMode } = await extractDesignColors(inputBuffer);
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
    colors,
    themeMode,
    viewportType,
    sourceHash,
  };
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
