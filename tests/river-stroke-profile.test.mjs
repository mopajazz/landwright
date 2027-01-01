import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {instrumentApp, instrumentPicture, instrumentPreview} from '../studies/river-stroke-profile/profile.mjs';

const studio = name => readFileSync(new URL('../app/lw/' + name, import.meta.url), 'utf8');

// The profiler rewrites Studio's modules in memory, so keep it matching the
// source: a refactor that moves a timed call should move the matching rewrite in
// studies/river-stroke-profile/profile.mjs with it.
test('the River stroke profiler still instruments Studio', () => {
  const app = instrumentApp(studio('app.mjs'));
  for (const name of ['erodeField', 'slump', 'buildWoodland', 'writeWater', 'planCourse', 'dabCourse']) assert.match(app, new RegExp(`${name} as ${name}__raw`));
  assert.match(app, /__prof\.add\("water\.step"/);
  assert.match(app, /__prof\.add\("relief\.step"/);
  assert.match(app, /__lwprof\.add\("ground"/);
  assert.match(app, /globalThis\.__lw=/);
  assert.match(instrumentPicture(studio('map-picture.mjs')), /renderEarthen as renderEarthen__raw/);
  assert.match(instrumentPreview(studio('preview3d.mjs')), /function frame__raw\(\)/);
});

test('the profiler refuses a source it no longer matches', () => {
  assert.throws(() => instrumentApp('import{dabCourse}from"./x.mjs";'), /profile rewrite/);
  assert.throws(() => instrumentPicture('export const nothing=1;'), /profile rewrite/);
});
