import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { isNewer, updateMode, versionFromTag } from '../update-version.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

test('reads versions only from desktop release tags', () => {
  assert.equal(versionFromTag('desktop-v2.18.7'), '2.18.7');
  assert.equal(versionFromTag('v2.18.7'), null);
  assert.equal(versionFromTag('desktop-v2.18.7-beta'), null);
  assert.equal(versionFromTag(undefined), null);
});

test('compares dotted versions numerically', () => {
  assert.equal(isNewer('2.18.10', '2.18.9'), true);
  assert.equal(isNewer('2.19', '2.18.9'), true);
  assert.equal(isNewer('2.18.7', '2.18.7'), false);
  assert.equal(isNewer('2.18.6', '2.18.7'), false);
  assert.equal(isNewer('2.18.7.0', '2.18.7'), false);
  assert.equal(isNewer('nonsense', '2.18.7'), false);
});

test('Windows installs update themselves; macOS and the portable exe are told; source runs never check', () => {
  assert.equal(updateMode({ platform: 'win32', env: {}, packaged: true }), 'install');
  assert.equal(updateMode({ platform: 'win32', env: { PORTABLE_EXECUTABLE_DIR: 'C:\\x' }, packaged: true }), 'notify');
  assert.equal(updateMode({ platform: 'darwin', env: {}, packaged: true }), 'notify');
  assert.equal(updateMode({ platform: 'win32', env: {}, packaged: false }), 'none');
});

test('the app version matches the one Studio shows, and builds publish to this repository', async () => {
  const pkg = JSON.parse(await readFile(path.join(here, '../package.json'), 'utf8'));
  const html = await readFile(path.join(here, '../../app/studio.html'), 'utf8');
  assert.equal(pkg.version, html.match(/Browser edition <b>v([\d.]+)<\/b>/)[1]);
  assert.ok(pkg.dependencies['electron-updater'], 'electron-updater ships with the app');
  assert.deepEqual(pkg.build.publish[0], { provider: 'github', owner: 'mopajazz', repo: 'landwright', releaseType: 'release' });
  for (const file of ['updater.mjs', 'update-version.mjs']) assert.ok(pkg.build.files.includes(file), `${file} is packaged`);
});
