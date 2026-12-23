import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { DB_PATH, detectDefaultScreenshotsDir, ensureVaultDirs } from './paths.js';
import type {
  AppSettings,
  ColorSwatch,
  DesignAnalysis,
  ReferenceCategory,
  ReferenceItem,
  SourcePlatform,
  ThemeMode,
  ViewportType,
  Workspace,
} from './types.js';

ensureVaultDirs();

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    design_direction TEXT NOT NULL DEFAULT '',
    accent_color TEXT NOT NULL DEFAULT '#D96B43',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS references_tbl (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    title TEXT NOT NULL,
    source_platform TEXT NOT NULL DEFAULT 'screenshot',
    source_url TEXT,
    category TEXT NOT NULL DEFAULT 'Other',
    tags_json TEXT NOT NULL DEFAULT '[]',
    what_to_borrow TEXT NOT NULL DEFAULT '',
    what_to_avoid TEXT NOT NULL DEFAULT '',
    ai_analysis_json TEXT,
    colors_json TEXT NOT NULL DEFAULT '[]',
    theme_mode TEXT NOT NULL DEFAULT 'light',
    viewport_type TEXT NOT NULL DEFAULT 'desktop',
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    original_size_bytes INTEGER NOT NULL DEFAULT 0,
    ai_size_bytes INTEGER NOT NULL DEFAULT 0,
    original_filename TEXT NOT NULL,
    original_path TEXT NOT NULL,
    thumb_path TEXT NOT NULL,
    ai_path TEXT NOT NULL,
    placeholder_data_url TEXT NOT NULL DEFAULT '',
    placeholder_color TEXT NOT NULL DEFAULT '',
    source_hash TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS imported_sources (
    source_path TEXT PRIMARY KEY,
    reference_id TEXT NOT NULL,
    imported_at TEXT NOT NULL
  );
`);

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'workspace';
}

function nowIso(): string {
  return new Date().toISOString();
}

function seedDefaults(): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM workspaces').get() as { cnt: number };
  if (countRow.cnt === 0) {
    const now = nowIso();
    const defaults = [
      {
        id: 'ws-general',
        name: 'General Inspiration',
        slug: 'general-inspiration',
        description: 'Everyday UI gems, interactions, and visual craft collected from Behance, Dribbble, and Pinterest.',
        designDirection: 'High-craft modern interfaces with deliberate typography, clean hierarchy, and tactile micro-details.',
        accentColor: '#D96B43',
      },
      {
        id: 'ws-saas',
        name: 'SaaS & Dashboards',
        slug: 'saas-dashboards',
        description: 'Navigation patterns, data density, bento cards, empty states, and settings layouts.',
        designDirection: 'Restrained studio surfaces, 1px hairline borders, crisp tabular metrics, and high signal-to-noise ratio.',
        accentColor: '#4F7CAC',
      },
      {
        id: 'ws-landing',
        name: 'Editorial & Landing',
        slug: 'editorial-landing',
        description: 'Hero compositions, serif/sans pairings, pricing sections, and storytelling grids.',
        designDirection: 'Asymmetric editorial rhythm, expressive display headlines paired with highly legible body copy.',
        accentColor: '#6B8F71',
      },
      {
        id: 'ws-case-studies',
        name: 'Case Studies',
        slug: 'case-studies',
        description: 'Behance UX/UI case study layouts, problem-solution storytelling, research artifacts, and portfolio slides.',
        designDirection: 'Clear narrative pacing, alternating section bands, annotated wireframes, user flows, and crisp presentation mockups.',
        accentColor: '#C98A4B',
      },
    ];
    const stmt = db.prepare(`
      INSERT INTO workspaces (id, name, slug, description, design_direction, accent_color, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const w of defaults) {
      stmt.run(w.id, w.name, w.slug, w.description, w.designDirection, w.accentColor, now, now);
    }
  }

  // Ensure Case Studies workspace exists once for existing vaults
  const seededCaseStudy = db.prepare('SELECT value FROM settings WHERE key = ?').get('caseStudyWsSeeded');
  if (!seededCaseStudy) {
    const now = nowIso();
    db.prepare(`
      INSERT OR IGNORE INTO workspaces (id, name, slug, description, design_direction, accent_color, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'ws-case-studies',
      'Case Studies',
      'case-studies',
      'Behance UX/UI case study layouts, problem-solution storytelling, research artifacts, and portfolio slides.',
      'Clear narrative pacing, alternating section bands, annotated wireframes, user flows, and crisp presentation mockups.',
      '#C98A4B',
      now,
      now,
    );
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('caseStudyWsSeeded', 'true');
  }

  const defaultSettings: Record<string, string> = {
    screenshotsDir: detectDefaultScreenshotsDir(),
    deleteScreenshotAfterImport: 'false',
    aiProvider: 'none',
    aiApiKey: '',
    aiModel: '',
  };
  const getSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
  const setSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaultSettings)) {
    const existing = getSetting.get(k);
    if (!existing) {
      setSetting.run(k, v);
    }
  }
}

function migrateCategories(): void {
  db.prepare(`UPDATE references_tbl SET category = 'Landing' WHERE category = 'Landing Page'`).run();
  db.prepare(`UPDATE references_tbl SET category = 'SaaS' WHERE category = 'Dashboard'`).run();
  db.prepare(
    `UPDATE references_tbl SET category = 'Other' WHERE category NOT IN ('Landing', 'SaaS', 'Case Study', 'Other')`,
  ).run();
}

function ensureReferenceColumns(): void {
  const cols = db.prepare('PRAGMA table_info(references_tbl)').all() as Array<{ name: string }>;
  const existing = new Set(cols.map((c) => c.name));
  if (!existing.has('placeholder_data_url')) {
    db.exec(`ALTER TABLE references_tbl ADD COLUMN placeholder_data_url TEXT NOT NULL DEFAULT ''`);
  }
  if (!existing.has('placeholder_color')) {
    db.exec(`ALTER TABLE references_tbl ADD COLUMN placeholder_color TEXT NOT NULL DEFAULT ''`);
  }
}

ensureReferenceColumns();
seedDefaults();
migrateCategories();

function mapWorkspace(row: Record<string, unknown>): Workspace {
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description ?? ''),
    designDirection: String(row.design_direction ?? ''),
    accentColor: String(row.accent_color ?? '#D96B43'),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    referenceCount: typeof row.reference_count === 'number' ? row.reference_count : undefined,
  };
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeStoredCategory(raw: unknown): ReferenceCategory {
  if (raw === 'Landing' || raw === 'Landing Page') return 'Landing';
  if (raw === 'SaaS' || raw === 'Dashboard') return 'SaaS';
  if (raw === 'Case Study') return 'Case Study';
  return 'Other';
}

function mapReference(row: Record<string, unknown>): ReferenceItem {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    title: String(row.title),
    sourcePlatform: (row.source_platform as SourcePlatform) || 'screenshot',
    sourceUrl: row.source_url ? String(row.source_url) : null,
    category: normalizeStoredCategory(row.category),
    tags: safeJsonParse<string[]>(row.tags_json, []),
    whatToBorrow: String(row.what_to_borrow ?? ''),
    whatToAvoid: String(row.what_to_avoid ?? ''),
    aiAnalysis: safeJsonParse<DesignAnalysis | null>(row.ai_analysis_json, null),
    colors: safeJsonParse<ColorSwatch[]>(row.colors_json, []),
    themeMode: (row.theme_mode as ThemeMode) || 'light',
    viewportType: (row.viewport_type as ViewportType) || 'desktop',
    width: Number(row.width ?? 0),
    height: Number(row.height ?? 0),
    originalSizeBytes: Number(row.original_size_bytes ?? 0),
    aiSizeBytes: Number(row.ai_size_bytes ?? 0),
    originalFilename: String(row.original_filename ?? ''),
    originalPath: String(row.original_path ?? ''),
    thumbPath: String(row.thumb_path ?? ''),
    aiPath: String(row.ai_path ?? ''),
    placeholderDataUrl: String(row.placeholder_data_url ?? ''),
    placeholderColor: String(row.placeholder_color ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listWorkspaces(): Workspace[] {
  const rows = db
    .prepare(`
      SELECT w.*, COUNT(r.id) as reference_count
      FROM workspaces w
      LEFT JOIN references_tbl r ON r.workspace_id = w.id
      GROUP BY w.id
      ORDER BY w.created_at ASC
    `)
    .all() as Record<string, unknown>[];
  return rows.map(mapWorkspace);
}

export function getWorkspaceByIdOrSlug(idOrSlug: string): Workspace | null {
  const row = db
    .prepare(`
      SELECT w.*, COUNT(r.id) as reference_count
      FROM workspaces w
      LEFT JOIN references_tbl r ON r.workspace_id = w.id
      WHERE w.id = ? OR w.slug = ?
      GROUP BY w.id
    `)
    .get(idOrSlug, idOrSlug) as Record<string, unknown> | undefined;
  return row ? mapWorkspace(row) : null;
}

export function createWorkspace(input: {
  name: string;
  description?: string;
  designDirection?: string;
  accentColor?: string;
}): Workspace {
  const id = `ws-${crypto.randomUUID().slice(0, 8)}`;
  let slug = slugify(input.name);
  const existing = db.prepare('SELECT id FROM workspaces WHERE slug = ?').get(slug);
  if (existing) {
    slug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;
  }
  const now = nowIso();
  db.prepare(`
    INSERT INTO workspaces (id, name, slug, description, design_direction, accent_color, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.name.trim(),
    slug,
    (input.description ?? '').trim(),
    (input.designDirection ?? '').trim(),
    input.accentColor || '#D96B43',
    now,
    now,
  );
  return getWorkspaceByIdOrSlug(id)!;
}

export function updateWorkspace(
  id: string,
  patch: Partial<{ name: string; description: string; designDirection: string; accentColor: string }>,
): Workspace | null {
  const current = getWorkspaceByIdOrSlug(id);
  if (!current) return null;
  const now = nowIso();
  db.prepare(`
    UPDATE workspaces
    SET name = ?, description = ?, design_direction = ?, accent_color = ?, updated_at = ?
    WHERE id = ?
  `).run(
    patch.name?.trim() || current.name,
    patch.description !== undefined ? patch.description.trim() : current.description,
    patch.designDirection !== undefined ? patch.designDirection.trim() : current.designDirection,
    patch.accentColor || current.accentColor,
    now,
    id,
  );
  return getWorkspaceByIdOrSlug(id);
}

export function deleteWorkspace(id: string): boolean {
  const count = db.prepare('SELECT COUNT(*) as cnt FROM workspaces').get() as { cnt: number };
  if (count.cnt <= 1) {
    throw new Error('Cannot delete the last remaining workspace.');
  }
  const result = db.prepare('DELETE FROM workspaces WHERE id = ?').run(id);
  return result.changes > 0;
}

export function listReferences(filter?: {
  workspaceId?: string;
  platform?: string;
  themeMode?: string;
  category?: string;
  query?: string;
  tag?: string;
}): ReferenceItem[] {
  const conditions: string[] = [];
  const params: string[] = [];

  if (filter?.workspaceId && filter.workspaceId !== 'all') {
    conditions.push('workspace_id = ?');
    params.push(filter.workspaceId);
  }
  if (filter?.platform && filter.platform !== 'all') {
    conditions.push('source_platform = ?');
    params.push(filter.platform);
  }
  if (filter?.themeMode && filter.themeMode !== 'all') {
    conditions.push('theme_mode = ?');
    params.push(filter.themeMode);
  }
  if (filter?.category && filter.category !== 'all') {
    conditions.push('category = ?');
    params.push(filter.category);
  }
  if (filter?.query?.trim()) {
    const q = `%${filter.query.trim().toLowerCase()}%`;
    conditions.push(
      '(LOWER(title) LIKE ? OR LOWER(what_to_borrow) LIKE ? OR LOWER(tags_json) LIKE ? OR LOWER(COALESCE(ai_analysis_json, \'\')) LIKE ?)',
    );
    params.push(q, q, q, q);
  }
  if (filter?.tag?.trim()) {
    conditions.push('LOWER(tags_json) LIKE ?');
    params.push(`%"${filter.tag.trim().toLowerCase()}"%`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM references_tbl ${where} ORDER BY created_at DESC`)
    .all(...params) as Record<string, unknown>[];
  return rows.map(mapReference);
}

export function getReferenceById(id: string): ReferenceItem | null {
  const row = db.prepare('SELECT * FROM references_tbl WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return row ? mapReference(row) : null;
}

export function insertReference(ref: Omit<ReferenceItem, 'createdAt' | 'updatedAt'> & { sourceHash?: string }): ReferenceItem {
  const now = nowIso();
  db.prepare(`
    INSERT INTO references_tbl (
      id, workspace_id, title, source_platform, source_url, category,
      tags_json, what_to_borrow, what_to_avoid, ai_analysis_json, colors_json,
      theme_mode, viewport_type, width, height, original_size_bytes, ai_size_bytes,
      original_filename, original_path, thumb_path, ai_path,
      placeholder_data_url, placeholder_color, source_hash, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    ref.id,
    ref.workspaceId,
    ref.title,
    ref.sourcePlatform,
    ref.sourceUrl,
    ref.category,
    JSON.stringify(ref.tags),
    ref.whatToBorrow,
    ref.whatToAvoid,
    ref.aiAnalysis ? JSON.stringify(ref.aiAnalysis) : null,
    JSON.stringify(ref.colors),
    ref.themeMode,
    ref.viewportType,
    ref.width,
    ref.height,
    ref.originalSizeBytes,
    ref.aiSizeBytes,
    ref.originalFilename,
    ref.originalPath,
    ref.thumbPath,
    ref.aiPath,
    ref.placeholderDataUrl ?? '',
    ref.placeholderColor ?? '',
    ref.sourceHash ?? null,
    now,
    now,
  );
  return getReferenceById(ref.id)!;
}

export function updateReference(
  id: string,
  patch: Partial<{
    workspaceId: string;
    title: string;
    sourcePlatform: SourcePlatform;
    sourceUrl: string | null;
    category: ReferenceCategory;
    tags: string[];
    whatToBorrow: string;
    whatToAvoid: string;
    aiAnalysis: DesignAnalysis | null;
  }>,
): ReferenceItem | null {
  const current = getReferenceById(id);
  if (!current) return null;
  const now = nowIso();
  db.prepare(`
    UPDATE references_tbl
    SET workspace_id = ?, title = ?, source_platform = ?, source_url = ?, category = ?,
        tags_json = ?, what_to_borrow = ?, what_to_avoid = ?, ai_analysis_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    patch.workspaceId ?? current.workspaceId,
    patch.title !== undefined ? patch.title.trim() || current.title : current.title,
    patch.sourcePlatform ?? current.sourcePlatform,
    patch.sourceUrl !== undefined ? patch.sourceUrl : current.sourceUrl,
    patch.category ?? current.category,
    JSON.stringify(patch.tags ?? current.tags),
    patch.whatToBorrow !== undefined ? patch.whatToBorrow : current.whatToBorrow,
    patch.whatToAvoid !== undefined ? patch.whatToAvoid : current.whatToAvoid,
    patch.aiAnalysis !== undefined ? (patch.aiAnalysis ? JSON.stringify(patch.aiAnalysis) : null) : (current.aiAnalysis ? JSON.stringify(current.aiAnalysis) : null),
    now,
    id,
  );
  return getReferenceById(id);
}

export function updateReferencePlaceholder(id: string, placeholderDataUrl: string, placeholderColor: string): void {
  db.prepare(`UPDATE references_tbl SET placeholder_data_url = ?, placeholder_color = ? WHERE id = ?`).run(
    placeholderDataUrl,
    placeholderColor,
    id,
  );
}

export function deleteReference(id: string): ReferenceItem | null {
  const current = getReferenceById(id);
  if (!current) return null;
  db.prepare('DELETE FROM imported_sources WHERE reference_id = ?').run(id);
  db.prepare('DELETE FROM references_tbl WHERE id = ?').run(id);
  return current;
}

export function markSourceImported(sourcePath: string, referenceId: string): void {
  db.prepare('INSERT OR REPLACE INTO imported_sources (source_path, reference_id, imported_at) VALUES (?, ?, ?)').run(
    sourcePath,
    referenceId,
    nowIso(),
  );
}

export function isSourceImported(sourcePath: string): boolean {
  const row = db.prepare('SELECT source_path FROM imported_sources WHERE source_path = ?').get(sourcePath);
  return Boolean(row);
}

export function getRawSettings(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const out: Record<string, string> = {};
  for (const row of rows) {
    out[row.key] = row.value;
  }
  return out;
}

export function setSettingValue(key: string, value: string): void {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
}

export function getAppSettings(): AppSettings {
  const raw = getRawSettings();
  return {
    screenshotsDir: raw.screenshotsDir || detectDefaultScreenshotsDir(),
    deleteScreenshotAfterImport: raw.deleteScreenshotAfterImport === 'true',
    aiProvider: (raw.aiProvider as AppSettings['aiProvider']) || 'none',
    aiApiKeySet: Boolean(raw.aiApiKey && raw.aiApiKey.trim().length > 0),
    aiModel: raw.aiModel || '',
  };
}

export function updateAppSettings(patch: Partial<{
  screenshotsDir: string;
  deleteScreenshotAfterImport: boolean;
  aiProvider: 'none' | 'anthropic' | 'openai' | 'gemini';
  aiApiKey: string;
  aiModel: string;
}>): AppSettings {
  const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  if (patch.screenshotsDir !== undefined) stmt.run('screenshotsDir', patch.screenshotsDir.trim());
  if (patch.deleteScreenshotAfterImport !== undefined) {
    stmt.run('deleteScreenshotAfterImport', patch.deleteScreenshotAfterImport ? 'true' : 'false');
  }
  if (patch.aiProvider !== undefined) stmt.run('aiProvider', patch.aiProvider);
  if (patch.aiApiKey !== undefined) stmt.run('aiApiKey', patch.aiApiKey.trim());
  if (patch.aiModel !== undefined) stmt.run('aiModel', patch.aiModel.trim());
  return getAppSettings();
}
