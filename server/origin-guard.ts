import cors from 'cors';
import type { RequestHandler } from 'express';

// Only RefVault's own callers may use the local API. Without this, any website open in your
// browser could read your vault or add and delete references through http://localhost:4321.
//
// Allowed:
// - no Origin header: the app itself, Electron, curl, the MCP server
// - http://localhost, http://127.0.0.1 or http://[::1] on any port (the app and Vite dev server)
// - chrome-extension:// (the RefVault Capture extension in Chrome, Brave and Edge)

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** True when a Host header names this computer (any port). */
export function isLocalHost(host: string | undefined): boolean {
  if (!host) return true;
  try {
    return LOCAL_HOSTS.has(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}

/**
 * Blocks DNS rebinding: a website that points its own domain at 127.0.0.1 makes the browser
 * treat this server as same-origin, but the Host header still carries that domain.
 */
const blockForeignHosts: RequestHandler = (req, res, next) => {
  if (!isLocalHost(req.get('host'))) {
    res.status(403).json({ error: 'Host not allowed.' });
    return;
  }
  next();
};

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  if (origin.startsWith('chrome-extension://')) return true;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

const WRITE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/**
 * Chrome's Private Network Access preflight: only allowed origins are told they may reach
 * this local server.
 */
const privateNetworkAccess: RequestHandler = (req, res, next) => {
  if (req.headers['access-control-request-private-network'] && isAllowedOrigin(req.get('origin'))) {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  next();
};

/** CORS headers only for allowed origins; others get none, so the browser hides the reply. */
const corsForAllowed = cors({
  origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
});

/** CORS alone doesn't stop a write from running, so writes from other origins are refused. */
const blockForeignWrites: RequestHandler = (req, res, next) => {
  if (WRITE_METHODS.has(req.method) && !isAllowedOrigin(req.get('origin'))) {
    res.status(403).json({ error: 'Origin not allowed.' });
    return;
  }
  next();
};

export const originGuard: RequestHandler[] = [blockForeignHosts, privateNetworkAccess, corsForAllowed, blockForeignWrites];
