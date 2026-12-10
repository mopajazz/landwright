import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {instrumentApp, instrumentPreview} from '../studies/river-stroke-profile/profile.mjs';

// The visual-pass baseline (docs/release-history.md, "River stroke baseline")
// is rerun on every visual-pass PR. Its profiler rewrites app.mjs in memory, so
// keep it matching the source: a refactor that moves a timed call should move
// the matching rewrite in studies/river-stroke-profile/profile.mjs with it.
test('the River stroke profiler still instruments app.mjs and preview3d.mjs', () => {
  const app = instrumentApp(readFileSync(new URL('../app.mjs', import.meta.url), 'utf8'));
  for (const name of ['renderEarthen', 'erodeField', 'slump', 'renderWoodland', 'writeWater', 'wandDab']) assert.match(app, new RegExp(`${name} as ${name}__raw`));
  assert.match(app, /__prof\.add\("water\.step"/);
  assert.match(app, /__prof\.add\("relief\.step"/);
  assert.match(app, /globalThis\.__lw=/);
  assert.match(instrumentPreview(readFileSync(new URL('../preview3d.mjs', import.meta.url), 'utf8')), /function frame__raw\(\)/);
});

test('the profiler refuses a source it no longer matches', () => {
  assert.throws(() => instrumentApp('import{renderEarthen}from"./x.mjs";'), /profile rewrite/);
});
