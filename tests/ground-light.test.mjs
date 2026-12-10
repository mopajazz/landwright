import test from 'node:test';
import assert from 'node:assert/strict';
import {bakeLight, shadeCell, shadowReach, GROUND_LIGHT} from '../ground-light.mjs';
import {generate, fitHeightRange} from '../terrain.mjs';
import {verticalScale} from '../terrain3d.mjs';

// A steep cone in the middle of flat ground at 80.
function cone(n = 96, peak = 200, radius = 14) {
  const h = new Float32Array(n * n).fill(80), c = n / 2;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 80 + Math.max(0, peak - 80) * Math.max(0, 1 - Math.hypot(x - c, y - c) / radius);
  return h;
}

test('a cone is lit on its sun side, dark on the far side, and casts a shadow down-sun', () => {
  const n = 96, c = n / 2, cache = {}, {light} = bakeLight(cone(n), n, cache);
  const at = (x, y) => light[y * n + x];
  // The sun is in the north-west, so the up-sun flank faces it and the down-sun flank faces away.
  assert.ok(at(c - 6, c - 6) > at(c, c - 20), 'sun-facing flank brighter than flat ground');
  assert.ok(at(c + 6, c + 6) < at(c - 6, c - 6) - .3, 'down-sun flank darker than up-sun flank');
  // Flat ground just past the foot of the cone, down-sun, is in its shadow; up-sun it is not.
  const foot = Math.ceil(14 / Math.SQRT2) + 2;
  assert.ok(cache.shadow[(c + foot) * n + c + foot] < 64, 'cast shadow on the flat beyond the cone');
  assert.equal(cache.shadow[(c - foot) * n + c - foot], 255);
  assert.ok(at(c + foot, c + foot) < at(c - foot, c - foot) - .2);
  // Far from the cone the ground is open and evenly lit.
  assert.equal(at(4, 4), at(n - 5, 4));
});

test('flat open ground gets the calibrated full light and no shadow or occlusion', () => {
  const n = 32, {light} = bakeLight(new Float32Array(n * n).fill(100), n, {});
  const flat = GROUND_LIGHT.sunStrength * Math.sin(GROUND_LIGHT.elevation * Math.PI / 180) + GROUND_LIGHT.skyStrength;
  for (const v of light) assert.ok(Math.abs(v - flat) < 1e-6);
  assert.ok(flat > .98 && flat < 1.08, 'flat ground stays about as bright as before');
});

test('a local edit re-bakes only nearby ground, including shadows it casts on untouched cells, and matches a full bake', () => {
  const n = 128, heights = fitHeightRange(generate(n, 7)), cache = {};
  bakeLight(heights, n, cache);
  // a tall wall up-sun of untouched ground
  for (let y = 50; y < 54; y++) for (let x = 50; x < 54; x++) heights[y * n + x] = 240;
  const {box} = bakeLight(heights, n, cache);
  assert.ok(box.x1 - box.x0 < n - 1 || box.y1 - box.y0 < n - 1, 'not a full re-bake');
  assert.ok(box.x1 >= 54 + shadowReach(n) * .6 && box.y1 >= 54 + shadowReach(n) * .5, 'reaches down-sun');
  const full = bakeLight(heights, n, {}).light;
  assert.deepEqual(Array.from(cache.light), Array.from(full));
  // nothing changed: nothing re-baked
  assert.equal(bakeLight(heights, n, cache).box, null);
});

test('open slopes keep the brightness of the old slope term (median within 5%)', () => {
  const n = 256, heights = fitHeightRange(generate(n, 42)), cache = {}, {light} = bakeLight(heights, n, cache), ratios = [];
  for (let y = 2; y < n - 2; y++) for (let x = 2; x < n - 2; x += 3) {
    const i = y * n + x;
    if (heights[i] < 62 || cache.shadow[i] < 250 || cache.ao[i] < 245) continue;
    const k = heights[i + 1] - heights[i - 1] + heights[i + n] - heights[i - n];
    if (Math.abs(k) < 1 || Math.abs(k) > 10) continue;
    ratios.push(light[i] / Math.max(.47, Math.min(1.4, 1 + k * .055)));
  }
  ratios.sort((a, b) => a - b);
  assert.ok(ratios.length > 500);
  assert.ok(Math.abs(ratios[ratios.length >> 1] - 1) < .05, `median ${ratios[ratios.length >> 1]}`);
});

test('the same shape lights the same at 256 and 512', () => {
  // A ramp rising 0.5 units per block at 256 rises 0.25 per block at 512: the same real slope.
  const a = shadeCell(100, 101, 100, 100, 1, 1, verticalScale(256)), b = shadeCell(100, 100.5, 100, 100, 1, 1, verticalScale(512));
  assert.ok(Math.abs(a - b) < 1e-9);
});

test('during a stroke only the slope term follows; shadows catch up when it ends', () => {
  const n = 96, heights = new Float32Array(n * n).fill(80), cache = {};
  bakeLight(heights, n, cache);
  for (let y = 40; y < 46; y++) for (let x = 40; x < 46; x++) heights[y * n + x] = 220;
  const during = bakeLight(heights, n, cache, undefined, {defer: true});
  assert.ok(during.deferred && during.box.x1 <= 46 && during.box.y1 <= 46, 'only the changed box and its neighbours');
  assert.equal(cache.shadow[52 * n + 52], 255, 'no new shadow yet');
  // more of the stroke, still deferred, then release
  heights[30 * n + 30] = 90;
  bakeLight(heights, n, cache, undefined, {defer: true});
  const after = bakeLight(heights, n, cache);
  assert.ok(after.box.x1 > 52 && after.box.x0 <= 30, 'the whole stroke is baked on release');
  assert.ok(cache.shadow[50 * n + 50] < 64, 'the new block casts its shadow');
  assert.deepEqual(Array.from(cache.light), Array.from(bakeLight(heights, n, {}).light));
});
