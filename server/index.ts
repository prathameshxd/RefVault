import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import {
  createWorkspace,
  deleteReference,
  deleteWorkspace,
  getAppSettings,
  getRawSettings,
  getReferenceById,
  getWorkspaceByIdOrSlug,
  insertReference,
  listReferences,
  listWorkspaces,
  markSourceImported,
  setSettingValue,
  updateAppSettings,
  updateReference,
  updateReferencePlaceholder,
  updateWorkspace,
} from './db.js';
import { analyzeReferenceWithAI } from './ai-analyzer.js';
import { generateReferenceBriefMarkdown, generateWorkspaceBriefMarkdown } from './brief-generator.js';
import {
  buildPlaceholderData,
  classifyReferenceCategory,
  deleteStoredFiles,
  detectSourcePlatform,
  normalizeCategory,
  processAndStoreImage,
  regenerateThumb800,
  workspaceSlugForCategory,
} from './image-processor.js';
import { originGuard } from './origin-guard.js';
import { ROOT_DIR, VAULT_DIR, ensureVaultDirs } from './paths.js';
import { resolveSafeScreenshotPath, scanScreenshotsInbox } from './screenshots-watcher.js';
import type { ReferenceCategory, SourcePlatform } from './types.js';

ensureVaultDirs();

const app = express();
const PORT = Number(process.env.PORT || 4321);

app.use(originGuard); // only the app, local dev servers and the capture extension may call the API
app.use(express.json({ limit: '25mb' }));

// Serve vaulted images (originals, thumbs, ai-optimized webp)
// Serve only the image folders. The rest of the vault (the database with your settings and
// AI key, and anything else stored there) is never served over HTTP.
for (const folder of ['originals', 'thumbs', 'ai']) {
  app.use(`/vault/${folder}`, express.static(path.join(VAULT_DIR, folder), { maxAge: '7d', index: false, dotfiles: 'deny' }));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

// Live Server-Sent Events (SSE) for instant UI updates on extension/external captures
const sseClients = new Set<express.Response>();

function broadcastVaultEvent(reason: string, extra?: Record<string, unknown>): void {
  const payload = JSON.stringify({ reason, at: Date.now(), ...extra });
  for (const client of sseClients) {
    try {
      client.write(`event: vault-updated\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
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

function resolveTargetWorkspaceId(rawWorkspaceId: unknown, category: ReferenceCategory): string {
  if (typeof rawWorkspaceId === 'string' && rawWorkspaceId.trim() && rawWorkspaceId !== 'auto') {
    const explicit = getWorkspaceByIdOrSlug(rawWorkspaceId);
    if (explicit) return explicit.id;
  }
  const autoWs = getWorkspaceByIdOrSlug(workspaceSlugForCategory(category));
  return autoWs?.id || listWorkspaces()[0].id;
}

// Health & MCP integration info
app.get('/api/health', (_req, res) => {
  const mcpScriptPath = path.join(ROOT_DIR, 'server', 'mcp.ts');
  const tsxCliPath = path.join(ROOT_DIR, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const nodeCommand = process.env.ELECTRON_RUN_AS_NODE === '1' ? 'node' : process.execPath;
  res.json({
    ok: true,
    vaultDir: VAULT_DIR,
    port: PORT,
    mcpConfig: {
      mcpServers: {
        refvault: {
          command: nodeCommand,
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
  broadcastVaultEvent('workspace', { id: ws.id });
  res.status(201).json({ workspace: ws });
});

app.patch('/api/workspaces/:id', (req, res) => {
  const ws = updateWorkspace(req.params.id, req.body ?? {});
  if (!ws) {
    res.status(404).json({ error: 'Workspace not found.' });
    return;
  }
  broadcastVaultEvent('workspace', { id: ws.id });
  res.json({ workspace: ws });
});

app.delete('/api/workspaces/:id', (req, res) => {
  try {
    const deleted = deleteWorkspace(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    broadcastVaultEvent('workspace', { id: req.params.id });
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
    const requestedWsId = typeof req.body.workspaceId === 'string' ? req.body.workspaceId : 'auto';
    const sourceUrl = typeof req.body.sourceUrl === 'string' && req.body.sourceUrl.trim() ? req.body.sourceUrl.trim() : null;
    const sourcePlatform =
      (req.body.sourcePlatform as SourcePlatform) || detectSourcePlatform(sourceUrl, 'screenshot');
    const requestedCategory = normalizeCategory(req.body.category);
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
      const category =
        requestedCategory === 'auto'
          ? await classifyReferenceCategory(file.buffer, {
              width: processed.width,
              height: processed.height,
              filename: file.originalname,
              title,
              sourceUrl,
              sourcePlatform,
              tags,
              whatToBorrow,
            })
          : requestedCategory;
      const workspaceId = resolveTargetWorkspaceId(requestedWsId, category);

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

    broadcastVaultEvent('upload', { count: created.length });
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

    const processed = await processAndStoreImage(buffer, filename);
    const platform =
      (rawPlatform as SourcePlatform) || detectSourcePlatform(sourceUrl || imageUrl, 'web');
    const resolvedTitle =
      typeof title === 'string' && title.trim() ? title.trim() : cleanTitleFromFilename(filename);
    const resolvedSourceUrl =
      typeof sourceUrl === 'string' && sourceUrl.trim() ? sourceUrl.trim() : imageUrl || null;
    const parsedTags = parseTags(tags);
    const resolvedBorrow = typeof whatToBorrow === 'string' ? whatToBorrow.trim() : '';
    const requestedCategory = normalizeCategory(category);
    const resolvedCategory =
      requestedCategory === 'auto'
        ? await classifyReferenceCategory(buffer, {
            width: processed.width,
            height: processed.height,
            filename,
            title: resolvedTitle,
            sourceUrl: resolvedSourceUrl,
            sourcePlatform: platform,
            tags: parsedTags,
            whatToBorrow: resolvedBorrow,
          })
        : requestedCategory;
    const workspaceId = resolveTargetWorkspaceId(rawWorkspaceId, resolvedCategory);

    const item = insertReference({
      ...processed,
      workspaceId,
      title: resolvedTitle,
      sourcePlatform: platform,
      sourceUrl: resolvedSourceUrl,
      category: resolvedCategory,
      tags: parsedTags,
      whatToBorrow: resolvedBorrow,
      whatToAvoid: typeof whatToAvoid === 'string' ? whatToAvoid.trim() : '',
      aiAnalysis: null,
    });

    broadcastVaultEvent('capture', { id: item.id, category: item.category });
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
  broadcastVaultEvent('update', { id: updated.id });
  res.json({ reference: updated });
});

app.delete('/api/references/:id', (req, res) => {
  const removed = deleteReference(req.params.id);
  if (!removed) {
    res.status(404).json({ error: 'Reference not found.' });
    return;
  }
  deleteStoredFiles(removed);
  broadcastVaultEvent('delete', { id: req.params.id });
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
    broadcastVaultEvent('analyze', { id: ref.id });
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

    const settings = getAppSettings();
    const shouldDelete =
      typeof deleteOriginal === 'boolean' ? deleteOriginal : settings.deleteScreenshotAfterImport;
    const requestedCategory = normalizeCategory(category);
    const parsedTags = parseTags(tags);
    const resolvedBorrow = typeof whatToBorrow === 'string' ? whatToBorrow.trim() : '';

    const imported = [];
    for (const fname of list) {
      const safePath = resolveSafeScreenshotPath(fname);
      if (!safePath || !fs.existsSync(safePath)) continue;
      const buffer = await fs.promises.readFile(safePath);
      const processed = await processAndStoreImage(buffer, fname);
      const resolvedTitle = cleanTitleFromFilename(fname);
      const resolvedCategory =
        requestedCategory === 'auto'
          ? await classifyReferenceCategory(buffer, {
              width: processed.width,
              height: processed.height,
              filename: fname,
              title: resolvedTitle,
              tags: parsedTags,
              whatToBorrow: resolvedBorrow,
            })
          : requestedCategory;
      const workspaceId = resolveTargetWorkspaceId(rawWorkspaceId, resolvedCategory);
      const item = insertReference({
        ...processed,
        workspaceId,
        title: resolvedTitle,
        sourcePlatform: 'screenshot',
        sourceUrl: null,
        category: resolvedCategory,
        tags: parsedTags,
        whatToBorrow: resolvedBorrow,
        whatToAvoid: '',
        aiAnalysis: null,
      });
      markSourceImported(safePath, item.id);
      if (shouldDelete) {
        fs.unlinkSync(safePath);
      }
      imported.push(item);
    }

    broadcastVaultEvent('import', { count: imported.length });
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

async function autoClassifyVaultReferences(onlyOther = true): Promise<number> {
  const allRefs = listReferences();
  let updatedCount = 0;
  for (const ref of allRefs) {
    if (onlyOther && ref.category !== 'Other') continue;
    const filePath = path.join(VAULT_DIR, ref.originalPath);
    if (!fs.existsSync(filePath)) continue;
    try {
      const buffer = await fs.promises.readFile(filePath);
      const nextCategory = await classifyReferenceCategory(buffer, {
        width: ref.width,
        height: ref.height,
        filename: ref.originalFilename,
        title: ref.title,
        sourceUrl: ref.sourceUrl,
        sourcePlatform: ref.sourcePlatform,
        tags: ref.tags,
        whatToBorrow: ref.whatToBorrow,
      });
      const shouldRouteWs = ref.workspaceId === 'ws-general' && nextCategory !== 'Other';
      const nextWorkspaceId = shouldRouteWs
        ? resolveTargetWorkspaceId('auto', nextCategory)
        : ref.workspaceId;
      if (nextCategory !== ref.category || nextWorkspaceId !== ref.workspaceId) {
        updateReference(ref.id, { category: nextCategory, workspaceId: nextWorkspaceId });
        updatedCount += 1;
      }
    } catch {
      // skip unreadable image files
    }
  }
  return updatedCount;
}

app.post('/api/references/auto-classify', async (req, res) => {
  try {
    const onlyOther = req.body?.all ? false : true;
    const updated = await autoClassifyVaultReferences(onlyOther);
    if (updated > 0) {
      broadcastVaultEvent('auto-classify', { updated });
    }
    res.json({ updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Auto-classify failed.' });
  }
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

// Listen on this computer only (IPv4 and IPv6 loopback), never on the local network.
function listenOn(host: string, onListening?: () => void): void {
  const server = http.createServer(app);
  server.on('error', (err: NodeJS.ErrnoException) => {
    // A machine without IPv6 has no ::1; IPv4 alone is enough.
    if (host === '::1' && (err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT')) return;
    throw err;
  });
  server.listen(PORT, host, onListening);
}

async function backfillImagePipeline(): Promise<void> {
  const all = listReferences();
  for (const ref of all) {
    if (ref.placeholderDataUrl && ref.placeholderColor) continue;
    try {
      const origAbs = path.join(VAULT_DIR, ref.originalPath);
      const srcPath = fs.existsSync(origAbs) ? origAbs : path.join(VAULT_DIR, ref.thumbPath);
      if (!fs.existsSync(srcPath)) continue;
      const buf = await fs.promises.readFile(srcPath);
      if (fs.existsSync(origAbs) && ref.thumbPath) {
        await regenerateThumb800(buf, ref.thumbPath);
      }
      const { placeholderDataUrl, placeholderColor } = await buildPlaceholderData(buf, ref.colors[0]?.hex);
      updateReferencePlaceholder(ref.id, placeholderDataUrl, placeholderColor);
    } catch {
      // skip corrupted file during backfill
    }
  }
}

listenOn('::1');
listenOn('127.0.0.1', () => {
  console.log(`RefVault API server running at http://localhost:${PORT}`);
  console.log(`Vault storage: ${VAULT_DIR}`);
  const rawSettings = getRawSettings();
  if (rawSettings.autoClassifiedV2 !== 'true') {
    autoClassifyVaultReferences(true)
      .then(() => setSettingValue('autoClassifiedV2', 'true'))
      .catch(() => null);
  }
  if (rawSettings.imagePipelineV2 !== 'true') {
    backfillImagePipeline()
      .then(() => setSettingValue('imagePipelineV2', 'true'))
      .catch(() => null);
  }
});
