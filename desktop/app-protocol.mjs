// Serves the Landwright web files from a fixed origin, app://landwright/.
// A stable origin keeps IndexedDB worlds and settings across launches, and a
// real scheme (unlike file://) lets the browser load ES modules.
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const SCHEME = 'app';
export const HOST = 'landwright';
export const ORIGIN = `${SCHEME}://${HOST}`;

export const PRIVILEGES = {
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.json': 'application/json',
};

// Map a request URL to a file inside root, or null when it is outside root
// or not on our host. Query strings (the ?v= cache revision) are ignored.
export function resolveRequest(root, url) {
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== `${SCHEME}:` || parsed.host !== HOST) return null;
  let rel = decodeURIComponent(parsed.pathname);
  // The website's homepage is not part of the app; the editor is its home.
  if (rel === '/' || rel === '' || rel === '/index.html') rel = '/editor.html';
  const file = path.resolve(root, '.' + rel);
  const base = path.resolve(root) + path.sep;
  return file.startsWith(base) ? file : null;
}

export function contentType(file) {
  return TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

export function createHandler(root) {
  return async request => {
    const file = resolveRequest(root, request.url);
    if (!file) return new Response('Not found', { status: 404 });
    try {
      const body = await readFile(file);
      return new Response(body, { headers: { 'content-type': contentType(file), 'cache-control': 'no-cache' } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  };
}
