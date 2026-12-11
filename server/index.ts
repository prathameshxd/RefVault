import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import {
  createWorkspace,
  deleteReference,
  deleteWorkspace,
  getAppSettings,
  getReferenceById,
  getWorkspaceByIdOrSlug,
  insertReference,
  listReferences,
  listWorkspaces,
  markSourceImported,
  updateAppSettings,
  updateReference,
  updateWorkspace,
} from './db.js';
import { analyzeReferenceWithAI } from './ai-analyzer.js';
import { generateReferenceBriefMarkdown, generateWorkspaceBriefMarkdown } from './brief-generator.js';
import { deleteStoredFiles, detectSourcePlatform, processAndStoreImage } from './image-processor.js';
import { ROOT_DIR, VAULT_DIR, ensureVaultDirs } from './paths.js';
import { resolveSafeScreenshotPath, scanScreenshotsInbox } from './screenshots-watcher.js';
import type { ReferenceCategory, SourcePlatform } from './types.js';

ensureVaultDirs();

const app = express();
const PORT = Number(process.env.PORT || 4321);

app.use(cors());
app.use(express.json({ limit: '25mb' }));

// Serve vaulted images (originals, thumbs, ai-optimized webp)
app.use('/vault', express.static(VAULT_DIR, { maxAge: '7d' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

function cleanTitleFromFilename(name: string): string {
  return path
    .basename(name, path.extname(name))
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Untitled Reference';
}

// Health & MCP integration info
app.get('/api/health', (_req, res) => {
  const mcpScriptPath = path.join(ROOT_DIR, 'server', 'mcp.ts');
  const tsxCliPath = path.join(ROOT_DIR, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  res.json({
    ok: true,
    vaultDir: VAULT_DIR,
    port: PORT,
    mcpConfig: {
      mcpServers: {
        refvault: {
          command: process.execPath,
          args: [tsxCliPath, mcpScriptPath],
          cwd: ROOT_DIR,
        },
      },
      tsxExists: fs.existsSync(tsxCliPath),
    },
  });
});

// Workspaces
app.get('/api/workspaces', (_req, res) => {
  res.json({ workspaces: listWorkspaces() });
});

app.post('/api/workspaces', (req, res) => {
  const { name, description, designDirection, accentColor } = req.body ?? {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'Workspace name is required.' });
    return;
  }
  const ws = createWorkspace({ name, description, designDirection, accentColor });
  res.status(201).json({ workspace: ws });
});

app.patch('/api/workspaces/:id', (req, res) => {
  const ws = updateWorkspace(req.params.id, req.body ?? {});
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }
  res.json({ workspace: ws });
});

app.delete('/api/workspaces/:id', (req, res) => {
  try {
    const deleted = deleteWorkspace(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Delete failed.' });
  }
});

// References listing & single
app.get('/api/references', (req, res) => {
  const refs = listReferences({
    workspaceId: typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined,
    platform: typeof req.query.platform === 'string' ? req.query.platform : undefined,
    themeMode: typeof req.query.themeMode === 'string' ? req.query.themeMode : undefined,
    category: typeof req.query.category === 'string' ? req.query.category : undefined,
    query: typeof req.query.query === 'string' ? req.query.query : undefined,
    tag: typeof req.query.tag === 'string' ? req.query.tag : undefined,
  });
  res.json({ references: refs });
});

app.get('/api/references/:id', (req, res) => {
  const ref = getReferenceById(req.params.id);
  if (!ref) {
    res.status(404).json({ error: 'Reference not found.' });
    return;
  }
  res.json({ reference: ref });
});

// Multipart upload (drag-and-drop / file picker / clipboard blob)
app.post('/api/references/upload', upload.array('files', 20), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: 'No image files provided.' });
      return;
    }
    const workspaceId =
      typeof req.body.workspaceId === 'string' && getWorkspaceByIdOrSlug(req.body.workspaceId)
        ? getWorkspaceByIdOrSlug(req.body.workspaceId)!.id
        : listWorkspaces()[0].id;
    const sourceUrl = typeof req.body.sourceUrl === 'string' && req.body.sourceUrl.trim() ? req.body.sourceUrl.trim() : null;
    const sourcePlatform =
      (req.body.sourcePlatform as SourcePlatform) || detectSourcePlatform(sourceUrl, 'screenshot');
    const category = (req.body.category as ReferenceCategory) || 'Other';
    const tags = parseTags(req.body.tags);
    const whatToBorrow = typeof req.body.whatToBorrow === 'string' ? req.body.whatToBorrow.trim() : '';
    const whatToAvoid = typeof req.body.whatToAvoid === 'string' ? req.body.whatToAvoid.trim() : '';

    const created = [];
    for (const file of files) {
      const processed = await processAndStoreImage(file.buffer, file.originalname);
      const title =
        files.length === 1 && typeof req.body.title === 'string' && req.body.title.trim()
          ? req.body.title.trim()
          : cleanTitleFromFilename(file.originalname);

      const item = insertReference({
        ...processed,
        workspaceId,
        title,
        sourcePlatform,
        sourceUrl,
        category,
        tags,
        whatToBorrow,
        whatToAvoid,
        aiAnalysis: null,
      });
      created.push(item);
    }

    res.status(201).json({ references: created });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to upload image.' });
  }
});

// JSON capture (from Browser Extension, Bookmarklet, or base64 clipboard / remote image URL)
app.post('/api/references/capture', async (req, res) => {
  try {
    const {
      imageDataUrl,
      imageUrl,
      sourceUrl,
      title,
      workspaceId: rawWorkspaceId,
      sourcePlatform: rawPlatform,
      category,
      tags,
      whatToBorrow,
      whatToAvoid,
    } = req.body ?? {};

    let buffer: Buffer | null = null;
    let filename = 'capture.png';

    if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
      const match = imageDataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
      if (!match) {
        res.status(400).json({ error: 'Invalid image data URL.' });
        return;
      }
      const ext = match[1] === 'jpeg' ? 'jpg' : match[1].replace('+xml', '');
      filename = `capture.${ext}`;
      buffer = Buffer.from(match[2], 'base64');
    } else if (typeof imageUrl === 'string' && /^https?:\/\//i.test(imageUrl)) {
      const fetched = await fetch(imageUrl, {
        headers: { 'User-Agent': 'RefVault-Capture/1.0' },
      });
      if (!fetched.ok) {
        res.status(400).json({ error: `Could not fetch image URL (${fetched.status}).` });
        return;
      }
      const contentType = fetched.headers.get('content-type') || '';
      if (!contentType.startsWith('image/')) {
        res.status(400).json({ error: `URL did not return an image (got ${contentType || 'unknown'}).` });
        return;
      }
      const arr = await fetched.arrayBuffer();
      buffer = Buffer.from(arr);
      const urlPath = new URL(imageUrl).pathname;
      filename = path.basename(urlPath) || 'remote-image.png';
    } else {
      res.status(400).json({ error: 'Provide either imageDataUrl or imageUrl.' });
      return;
    }

    const ws =
      (typeof rawWorkspaceId === 'string' && getWorkspaceByIdOrSlug(rawWorkspaceId)) ||
      listWorkspaces()[0];

    const processed = await processAndStoreImage(buffer, filename);
    const platform =
      (rawPlatform as SourcePlatform) || detectSourcePlatform(sourceUrl || imageUrl, 'web');

    const item = insertReference({
      ...processed,
      workspaceId: ws.id,
      title: typeof title === 'string' && title.trim() ? title.trim() : cleanTitleFromFilename(filename),
      sourcePlatform: platform,
      sourceUrl: typeof sourceUrl === 'string' && sourceUrl.trim() ? sourceUrl.trim() : imageUrl || null,
      category: (category as ReferenceCategory) || 'Other',
      tags: parseTags(tags),
      whatToBorrow: typeof whatToBorrow === 'string' ? whatToBorrow.trim() : '',
      whatToAvoid: typeof whatToAvoid === 'string' ? whatToAvoid.trim() : '',
      aiAnalysis: null,
    });

    res.status(201).json({ reference: item });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Capture failed.' });
  }
});

app.patch('/api/references/:id', (req, res) => {
  const body = req.body ?? {};
  const updated = updateReference(req.params.id, {
    workspaceId: typeof body.workspaceId === 'string' ? body.workspaceId : undefined,
    title: typeof body.title === 'string' ? body.title : undefined,
    sourcePlatform: body.sourcePlatform,
    sourceUrl: body.sourceUrl !== undefined ? body.sourceUrl : undefined,
    category: body.category,
    tags: body.tags !== undefined ? parseTags(body.tags) : undefined,
    whatToBorrow: typeof body.whatToBorrow === 'string' ? body.whatToBorrow : undefined,
    whatToAvoid: typeof body.whatToAvoid === 'string' ? body.whatToAvoid : undefined,
    aiAnalysis: body.aiAnalysis !== undefined ? body.aiAnalysis : undefined,
  });
  if (!updated) {
    res.status(404).json({ error: 'Reference not found.' });
    return;
  }
  res.json({ reference: updated });
});

app.delete('/api/references/:id', (req, res) => {
  const removed = deleteReference(req.params.id);
  if (!removed) {
    res.status(404).json({ error: 'Reference not found.' });
    return;
  }
  deleteStoredFiles(removed);
  res.json({ ok: true });
});

// Optional AI Vision UI Spec enrichment
app.post('/api/references/:id/analyze', async (req, res) => {
  try {
    const ref = getReferenceById(req.params.id);
    if (!ref) {
      res.status(404).json({ error: 'Reference not found.' });
      return;
    }
    const analysis = await analyzeReferenceWithAI(ref);
    const updated = updateReference(ref.id, { aiAnalysis: analysis });
    res.json({ reference: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'AI analysis failed.' });
  }
});

// Windows Screenshots Folder Inbox
app.get('/api/screenshots', (_req, res) => {
  res.json(scanScreenshotsInbox());
});

app.get('/api/screenshots/preview', (req, res) => {
  const file = typeof req.query.file === 'string' ? req.query.file : '';
  const safePath = resolveSafeScreenshotPath(file);
  if (!safePath || !fs.existsSync(safePath)) {
    res.status(404).json({ error: 'Screenshot file not found.' });
    return;
  }
  res.sendFile(safePath);
});

app.post('/api/screenshots/import', async (req, res) => {
  try {
    const {
      filenames,
      workspaceId: rawWorkspaceId,
      deleteOriginal,
      category,
      tags,
      whatToBorrow,
    } = req.body ?? {};
    const list: string[] = Array.isArray(filenames) ? filenames : [];
    if (list.length === 0) {
      res.status(400).json({ error: 'No screenshot filenames provided.' });
      return;
    }

    const ws =
      (typeof rawWorkspaceId === 'string' && getWorkspaceByIdOrSlug(rawWorkspaceId)) ||
      listWorkspaces()[0];
    const settings = getAppSettings();
    const shouldDelete =
      typeof deleteOriginal === 'boolean' ? deleteOriginal : settings.deleteScreenshotAfterImport;

    const imported = [];
    for (const fname of list) {
      const safePath = resolveSafeScreenshotPath(fname);
      if (!safePath || !fs.existsSync(safePath)) continue;
      const buffer = await fs.promises.readFile(safePath);
      const processed = await processAndStoreImage(buffer, fname);
      const item = insertReference({
        ...processed,
        workspaceId: ws.id,
        title: cleanTitleFromFilename(fname),
        sourcePlatform: 'screenshot',
        sourceUrl: null,
        category: (category as ReferenceCategory) || 'Other',
        tags: parseTags(tags),
        whatToBorrow: typeof whatToBorrow === 'string' ? whatToBorrow.trim() : '',
        whatToAvoid: '',
        aiAnalysis: null,
      });
      markSourceImported(safePath, item.id);
      if (shouldDelete) {
        fs.unlinkSync(safePath);
      }
      imported.push(item);
    }

    res.status(201).json({ imported });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Screenshot import failed.' });
  }
});

// Shareable Workspace Briefs (Token-Smart Markdown & JSON for Claude)
app.get('/api/share/:slug.md', (req, res) => {
  const ws = getWorkspaceByIdOrSlug(req.params.slug);
  if (!ws) {
    res.status(404).type('text/plain').send('Workspace not found');
    return;
  }
  const refs = listReferences({ workspaceId: ws.id });
  const md = generateWorkspaceBriefMarkdown(ws, refs);
  res.type('text/markdown; charset=utf-8').send(md);
});

app.get('/api/share/:slug.json', (req, res) => {
  const ws = getWorkspaceByIdOrSlug(req.params.slug);
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }
  const refs = listReferences({ workspaceId: ws.id });
  res.json({
    workspace: ws,
    references: refs.map((r) => ({
      id: r.id,
      title: r.title,
      sourcePlatform: r.sourcePlatform,
      sourceUrl: r.sourceUrl,
      category: r.category,
      tags: r.tags,
      themeMode: r.themeMode,
      viewportType: r.viewportType,
      dimensions: `${r.width}x${r.height}`,
      colors: r.colors,
      whatToBorrow: r.whatToBorrow,
      whatToAvoid: r.whatToAvoid,
      aiAnalysis: r.aiAnalysis,
      aiPreviewUrl: `/vault/${r.aiPath}`,
    })),
  });
});

app.get('/api/references/:id/brief.md', (req, res) => {
  const ref = getReferenceById(req.params.id);
  if (!ref) {
    res.status(404).type('text/plain').send('Reference not found');
    return;
  }
  res.type('text/markdown; charset=utf-8').send(generateReferenceBriefMarkdown(ref));
});

// Settings
app.get('/api/settings', (_req, res) => {
  res.json({ settings: getAppSettings() });
});

app.patch('/api/settings', (req, res) => {
  const updated = updateAppSettings(req.body ?? {});
  res.json({ settings: updated });
});

// Serve built frontend in production if dist/ exists
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/vault/')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`RefVault API server running at http://localhost:${PORT}`);
  console.log(`Vault storage: ${VAULT_DIR}`);
});
