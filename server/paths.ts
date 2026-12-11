import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const VAULT_DIR = process.env.REFVAULT_DATA_DIR || path.join(ROOT_DIR, 'vault');
export const ORIGINALS_DIR = path.join(VAULT_DIR, 'originals');
export const THUMBS_DIR = path.join(VAULT_DIR, 'thumbs');
export const AI_DIR = path.join(VAULT_DIR, 'ai');
export const DB_PATH = path.join(VAULT_DIR, 'refvault.sqlite');

export function ensureVaultDirs(): void {
  for (const dir of [VAULT_DIR, ORIGINALS_DIR, THUMBS_DIR, AI_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function detectDefaultScreenshotsDir(): string {
  const home = os.homedir();
  const candidates = [
    path.join(home, 'OneDrive', 'Pictures', 'Screenshots'),
    path.join(home, 'Pictures', 'Screenshots'),
    path.join(home, 'Desktop'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return path.join(home, 'Pictures', 'Screenshots');
}
