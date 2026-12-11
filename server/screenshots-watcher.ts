import fs from 'node:fs';
import path from 'node:path';
import { getAppSettings, isSourceImported } from './db.js';
import type { ScreenshotInboxItem } from './types.js';

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);

export function resolveSafeScreenshotPath(filename: string): string | null {
  const settings = getAppSettings();
  const baseDir = path.resolve(settings.screenshotsDir);
  if (!filename || filename.includes('..') || path.isAbsolute(filename)) {
    return null;
  }
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  const ext = path.extname(resolved).toLowerCase();
  if (!IMAGE_EXTS.has(ext)) {
    return null;
  }
  return resolved;
}

export function scanScreenshotsInbox(): {
  dir: string;
  exists: boolean;
  items: ScreenshotInboxItem[];
} {
  const settings = getAppSettings();
  const dir = path.resolve(settings.screenshotsDir);
  if (!fs.existsSync(dir)) {
    return { dir, exists: false, items: [] };
  }

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { dir, exists: false, items: [] };
  }

  const items: ScreenshotInboxItem[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) continue;
    const fullPath = path.join(dir, entry.name);
    try {
      const stat = fs.statSync(fullPath);
      items.push({
        filename: entry.name,
        fullPath,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
        alreadyImported: isSourceImported(fullPath),
      });
    } catch {
      // Ignore transient/locked screenshot file
    }
  }

  items.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return { dir, exists: true, items };
}
