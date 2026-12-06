import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { contentType, createHandler, resolveRequest } from '../app-protocol.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('maps app URLs to files in the web root and ignores the cache query', () => {
  assert.equal(resolveRequest(root, 'app://landwright/app.mjs?v=2.18.7'), path.join(root, 'app.mjs'));
  assert.equal(resolveRequest(root, 'app://landwright/'), path.join(root, 'editor.html'));
  assert.equal(resolveRequest(root, 'app://landwright/index.html'), path.join(root, 'editor.html'));
});

test('refuses other hosts and paths that climb out of the web root', () => {
  assert.equal(resolveRequest(root, 'app://elsewhere/app.mjs'), null);
  assert.equal(resolveRequest(root, 'https://landwright/app.mjs'), null);
  // The URL parser folds encoded dots away, so this one stays inside the root.
  assert.equal(resolveRequest(root, 'app://landwright/%2e%2e/%2e%2e/etc/passwd'), path.join(root, 'etc/passwd'));
  assert.equal(resolveRequest(root, 'app://landwright/..%2F..%2Fetc%2Fpasswd'), null);
});

test('serves modules as JavaScript so the browser will run them', async () => {
  assert.match(contentType('x/app.mjs'), /^text\/javascript/);
  assert.match(contentType('x/theme.css'), /^text\/css/);
  const handler = createHandler(root);
  const ok = await handler({ url: 'app://landwright/editor.html' });
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /app\.mjs\?v=/);
  assert.equal((await handler({ url: 'app://landwright/missing.mjs' })).status, 404);
});

test('every local file the editor loads is bundled by the build filter', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(path.join(root, 'editor.html'), 'utf8');
  const local = [...html.matchAll(/(?:src|href)="([^"#:]+?)(?:\?[^"]*)?"/g)].map(m => m[1]);
  for (const file of local) assert.ok(/\.(mjs|css|svg)$/.test(file) || file === 'editor.html', `${file} is not covered by the build filter`);
});
