// Studio draws only the part of the map that changed. That part must come out
// exactly as it does when the whole map is drawn.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {cutOut, putBack, grow, join, gridOf, tiles, whole} = await import('../app/lw/windows.mjs');
const {renderEarthen} = await import('../app/lw/earthen.mjs');
const {buildWoodland, renderWoodland} = await import('../app/lw/forests.mjs');
const {renderParchment, parchmentRelief} = await import('../app/lw/parchment.mjs');
const {packTerrainDetail} = await import('../app/lw/terrain-detail.mjs');
const {MATERIAL_IDS} = await import('../app/lw/material-paint.mjs');

const K = MATERIAL_IDS.length;
// Hills and hollows with some of every material, woods, a pond and a coast.
function landscape(w, h, dx = 0, dy = 0) {
  const count = w * h, s = {w, h, sea: 62, heights: new Float32Array(count), weights: new Uint8Array(count * K),
    paintAlpha: new Float32Array(count), character: new Uint8Array(count).fill(128), forest: new Float32Array(count),
    baseColors: new Uint8ClampedArray(count * 4), riverWater: new Float32Array(count).fill(-1), ocean: new Uint8Array(count)};
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, X = x - dx, Y = y - dy;
    s.heights[i] = 78 + 22 * Math.sin(X * .11) * Math.cos(Y * .09) + 6 * Math.sin(X * .7 + Y * .5) - (X > 84 ? (X - 84) * 3 : 0);
    s.ocean[i] = s.heights[i] < 62 ? 1 : 0;
    const k = (Math.floor(X / 9) + Math.floor(Y / 11) * 3 + 60) % (K + 2);
    if (k < K) { s.weights[i * K + k] = 200; s.paintAlpha[i] = 200 / 255; s.character[i] = 128 + 90 * Math.sin(X * .2); }
    if ((Math.floor(X / 14) + Math.floor(Y / 13)) % 3 === 0) s.forest[i] = .8;
    if (Math.hypot(X - 40, Y - 50) < 5) s.riverWater[i] = s.heights[i] + 2;
    s.baseColors.set([90 + X % 7, 120 + Y % 5, 70, 255], i * 4);
  }
  return s;
}
const ground = (s, n, area) => renderEarthen({n, area, scale: 4, sea: s.sea, heights: s.heights, baseColors: s.baseColors, riverWater: s.riverWater,
  paintAlpha: s.paintAlpha, weights: s.weights, character: s.character, oceanOpaque: s.ocean, view: 'terrain'});
function part(s, box, margin) {
  const n = {w: s.w, h: s.h}, win = grow(box, margin, n), cut = (a, per) => cutOut(a, n, win, per);
  return {n: gridOf(n, win), area: {x0: box.x0 - win.x0, y0: box.y0 - win.y0, x1: box.x1 - win.x0, y1: box.y1 - win.y0},
    s: {...s, heights: cut(s.heights), weights: cut(s.weights, K), paintAlpha: cut(s.paintAlpha), character: cut(s.character), forest: cut(s.forest),
      baseColors: cut(s.baseColors, 4), riverWater: cut(s.riverWater), ocean: cut(s.ocean)}};
}
// The pixels of a box, taken from a picture of the whole map.
function pixels(image, box, scale = 4) {
  const w = (box.x1 - box.x0) * scale, h = (box.y1 - box.y0) * scale, out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const from = ((box.y0 * scale + y) * image.width + box.x0 * scale) * 4;
    out.set(image.data.subarray(from, from + w * 4), y * w * 4);
  }
  return out;
}
const different = (a, b) => { assert.equal(a.length, b.length); let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
const boxes = [{x0: 30, y0: 24, x1: 61, y1: 58}, {x0: 0, y0: 0, x1: 20, y1: 17}, {x0: 80, y0: 70, x1: 112, y1: 96}];

test('a cut-out goes back where it came from and touches nothing else', () => {
  const n = {w: 7, h: 5}, a = Float32Array.from({length: 70}, (_, i) => i), win = {x0: 2, y0: 1, x1: 6, y1: 4};
  const piece = cutOut(a, n, win, 2);
  assert.deepEqual([...piece.subarray(0, 8)], [18, 19, 20, 21, 22, 23, 24, 25]);
  const b = new Float32Array(70).fill(-1);
  putBack(b, n, win, piece, {x0: 3, y0: 2, x1: 5, y1: 3}, 2);
  assert.deepEqual([...b].filter(v => v >= 0), [34, 35, 36, 37]);
  assert.equal(b[34], 34);
});

test('boxes join, grow up to the edge of the map, and split into tiles that cover them once', () => {
  assert.deepEqual(join(null, boxes[0]), boxes[0]);
  assert.deepEqual(join(boxes[0], boxes[1]), {x0: 0, y0: 0, x1: 61, y1: 58});
  assert.deepEqual(grow(boxes[1], 5, {w: 22, h: 100}), {x0: 0, y0: 0, x1: 22, y1: 22});
  const n = {w: 150, h: 70}, seen = new Uint8Array(150 * 70);
  for (const t of tiles(whole(n), 64)) for (let y = t.y0; y < t.y1; y++) for (let x = t.x0; x < t.x1; x++) seen[y * 150 + x]++;
  assert.ok(seen.every(v => v === 1));
});

test('ground drawn in a window is the same as in a drawing of the whole map', () => {
  const s = landscape(112, 96), all = ground(s, {w: 112, h: 96});
  assert.equal(all.width, 448);
  for (const box of boxes) {
    const p = part(s, box, 20), piece = ground(p.s, p.n, p.area);
    assert.equal(piece.width, (box.x1 - box.x0) * 4);
    assert.equal(different(piece.data, pixels(all, box)), 0, JSON.stringify(box));
  }
});

test('grass, rock and rubble keep their pattern when a map lies elsewhere in a larger one', () => {
  const s = landscape(112, 96), box = boxes[0], all = ground(s, {w: 112, h: 96});
  const far = landscape(180, 170, 50, 60), there = {x0: box.x0 + 50, y0: box.y0 + 60, x1: box.x1 + 50, y1: box.y1 + 60};
  assert.equal(different(ground(far, {w: 180, h: 170, x: -50, y: -60}, there).data, pixels(all, box)), 0);
  assert.ok(different(ground(far, {w: 180, h: 170}, there).data, pixels(all, box)) > 1000, 'the pattern does depend on the place');
});

test('woods drawn in a window are the same, also when the map lies elsewhere', () => {
  const s = landscape(112, 96), n = {w: 112, h: 96}, woods = (s, n) => buildWoodland({n, heights: s.heights, forest: s.forest, sea: 62, riverWater: s.riverWater, paths: null});
  const all = woods(s, n), image = renderWoodland(all, whole(n));
  assert.ok(image.data.some(v => v), 'there are trees');
  for (const box of boxes) {
    assert.equal(different(renderWoodland(all, box).data, pixels(image, box)), 0);
    const p = part(s, box, 6), made = woods(p.s, p.n), near = grow(box, 1, n), win = grow(box, 6, n);
    const back = new Float32Array(112 * 96), want = new Float32Array(112 * 96);
    for (const key of ['coverage', 'height', 'light', 'allowed']) {
      putBack(back, n, win, made[key], near); putBack(want, n, win, cutOut(all[key], n, win), near);
      assert.equal(different(back, want), 0, key);
    }
  }
  const box = boxes[0], far = landscape(180, 170, 50, 60), there = {x0: box.x0 + 50, y0: box.y0 + 60, x1: box.x1 + 50, y1: box.y1 + 60};
  assert.equal(different(renderWoodland(woods(far, {w: 180, h: 170, x: -50, y: -60}), there).data, pixels(image, box)), 0);
});

test('parchment drawn in a window is the same, also when the map lies elsewhere', () => {
  const s = landscape(112, 96), draw = (s, n, area) => renderParchment({n, area, heights: s.heights, sea: 62, water: true, ocean: s.ocean, river: s.riverWater,
    canopy: s.forest, weights: s.weights, paintAlpha: s.paintAlpha, shade: true, contours: true});
  const all = draw(s, {w: 112, h: 96}, whole({w: 112, h: 96}));
  for (const box of boxes) { const p = part(s, box, 20); assert.equal(different(draw(p.s, p.n, p.area).data, pixels(all, box)), 0); }
  const box = boxes[0], far = landscape(180, 170, 50, 60), there = {x0: box.x0 + 50, y0: box.y0 + 60, x1: box.x1 + 50, y1: box.y1 + 60};
  assert.equal(different(draw(far, {w: 180, h: 170, x: -50, y: -60}, there).data, pixels(all, box)), 0);
  const relief = parchmentRelief(s.heights, {w: 112, h: 96}, 62, true, s.ocean, s.riverWater), p = part(s, box, 1);
  const piece = parchmentRelief(p.s.heights, p.n, 62, true, p.s.ocean, p.s.riverWater), n = {w: 112, h: 96}, win = grow(box, 1, n), back = relief.slice();
  putBack(back, n, win, piece, box);
  assert.equal(different(back, relief), 0);
});

test('close-up detail can be brought up to date for one box', () => {
  const s = landscape(112, 96), before = packTerrainDetail(s.heights, s.forest, s.riverWater, true);
  const after = s.heights.slice(); for (let y = 40; y < 50; y++) for (let x = 40; x < 55; x++) after[y * 112 + x] += 9;
  packTerrainDetail(after, s.forest, s.riverWater, true, {pixels: before, w: 112, box: {x0: 40, y0: 40, x1: 55, y1: 50}});
  assert.equal(different(before, packTerrainDetail(after, s.forest, s.riverWater, true)), 0);
});
