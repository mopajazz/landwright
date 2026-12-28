import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { contentType, createHandler, resolveRequest } from '../app-protocol.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('maps app URLs to files in the web root and ignores the cache query', () => {
  assert.equal(resolveRequest(root, 'app://landwright/app/lw/app.mjs?v=2.18.7'), path.join(root, 'app/lw/app.mjs'));
  assert.equal(resolveRequest(root, 'app://landwright/app/studio.html?new'), path.join(root, 'app/studio.html'));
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
  const ok = await handler({ url: 'app://landwright/app/studio.html' });
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /"lw\/": ?"\.\/lw\/"/);
  assert.equal((await handler({ url: 'app://landwright/missing.mjs' })).status, 404);
});

// Follows Studio's imports from file to file, the way the browser will.
test('everything Studio loads is in the repository and in the build', async () => {
  const { readFile } = await import('node:fs/promises');
  const { filter } = JSON.parse(await readFile(path.join(root, 'desktop/package.json'), 'utf8')).build.extraResources[0];
  assert.deepEqual(filter, ['app/studio.html', 'app/lw/*.mjs']);
  const main = await readFile(path.join(root, 'desktop/main.mjs'), 'utf8');
  assert.match(main, /START = `\$\{ORIGIN\}\/app\/studio\.html`/);
  const html = await readFile(path.join(root, 'app/studio.html'), 'utf8');
  const files = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1]).filter(url => !/^(https?|data):/.test(url));
  assert.deepEqual(files.filter(file => !/^(\.\/)?lw\/[\w-]+\.mjs$/.test(file)), [], 'the page needs nothing outside app/lw');
  const seen = new Set(), next = [...`${html} ${files.join(' ')}`.matchAll(/lw\/([\w-]+\.mjs)/g)].map(m => m[1]);
  while (next.length) {
    const name = next.pop();
    if (seen.has(name)) continue;
    seen.add(name);
    const source = await readFile(path.join(root, 'app/lw', name), 'utf8');
    for (const [, from] of source.matchAll(/^\s*(?:import|export)\b[^'"\n()=]*['"]([^'"]+)['"]/gm)) {
      assert.match(from, /^(lw|\.)\/[\w-]+\.mjs$/, `${name} loads ${from}`);
      next.push(path.basename(from));
    }
  }
  assert.ok(seen.has('app.mjs') && seen.has('studio-woods.mjs'));
});
