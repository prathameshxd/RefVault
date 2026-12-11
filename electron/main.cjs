const { app, BrowserWindow, Menu, Tray, nativeImage, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4321);
const IS_DEV = process.argv.includes('--dev') || process.env.REFVAULT_DEV === '1';
const APP_URL = IS_DEV ? 'http://localhost:5173' : `http://localhost:${PORT}`;
const HEALTH_URL = `http://127.0.0.1:${PORT}/api/health`;
const ICON_PATH = path.join(__dirname, 'icon.png');

let mainWindow = null;
let tray = null;
let serverProc = null;
let startedServer = false;

// Ensure only one RefVault desktop window runs at a time
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

async function isServerHealthy() {
  try {
    const res = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForUrl(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return true;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function ensureServerRunning() {
  if (await isServerHealthy()) {
    return;
  }

  const tsxCli = path.join(ROOT_DIR, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const serverEntry = path.join(ROOT_DIR, 'server', 'index.ts');

  if (!fs.existsSync(tsxCli) || !fs.existsSync(serverEntry)) {
    throw new Error('RefVault server files not found.');
  }

  // Prefer system node if present; fall back to Electron binary with ELECTRON_RUN_AS_NODE
  const env = {
    ...process.env,
    PORT: String(PORT),
    ELECTRON_RUN_AS_NODE: '1',
  };

  serverProc = spawn(process.execPath, [tsxCli, serverEntry], {
    cwd: ROOT_DIR,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  startedServer = true;

  serverProc.stderr?.on('data', (chunk) => {
    const msg = String(chunk).trim();
    if (msg && !msg.includes('ExperimentalWarning')) {
      console.error('[RefVault Server]', msg);
    }
  });

  const ready = await waitForUrl(HEALTH_URL, 15000);
  if (!ready) {
    throw new Error(`RefVault server did not start on port ${PORT}.`);
  }
}

function createWindow() {
  const icon = fs.existsSync(ICON_PATH) ? nativeImage.createFromPath(ICON_PATH) : undefined;

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 900,
    minHeight: 620,
    title: 'RefVault',
    icon,
    backgroundColor: '#0b0a09',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  // Restrict navigation to local RefVault origins
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      const isLocal =
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
        (parsed.port === String(PORT) || parsed.port === '5173');
      if (!isLocal) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });

  // Open external reference URLs safely in the default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.toString());
      }
    } catch {
      // ignore invalid URL
    }
    return { action: 'deny' };
  });

  mainWindow.loadURL(APP_URL);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  if (!fs.existsSync(ICON_PATH)) return;
  const icon = nativeImage.createFromPath(ICON_PATH).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip('RefVault');
  const menu = Menu.buildFromTemplate([
    {
      label: 'Show RefVault',
      click: () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        } else {
          createWindow();
        }
      },
    },
    {
      label: 'Open in Browser',
      click: () => {
        shell.openExternal(`http://localhost:${PORT}`);
      },
    },
    { type: 'separator' },
    {
      label: 'Quit RefVault',
      click: () => {
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
});

app.whenReady().then(async () => {
  try {
    await ensureServerRunning();
    if (IS_DEV) {
      await waitForUrl(APP_URL, 15000);
    }
    createWindow();
    createTray();
  } catch (err) {
    console.error('Failed to start RefVault desktop app:', err);
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (startedServer && serverProc && !serverProc.killed) {
    serverProc.kill();
    serverProc = null;
  }
  if (tray) {
    tray.destroy();
    tray = null;
  }
});
