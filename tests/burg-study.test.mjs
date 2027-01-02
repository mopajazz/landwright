import test from 'node:test';
import assert from 'node:assert/strict';
import {W, H, burgStroke, settleGround, stampGround, snapPoint, layoutRoofs, wallRidge, makeTerrain} from '../studies/burg/burg.mjs';

const slope = () => { const f = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f[y * W + x] = .05 + x * .002; return f; };

test('a burg gesture blends against its start, so repeated dabs do not pile up', () => {
  const d = new Float32Array(W * H), initial = d.slice(), coverage = new Float32Array(W * H);
  for (let k = 0; k < 10; k++) burgStroke(d, 60, 60, 8, {strength: .5, initial, coverage});
  assert.ok(Math.abs(d[60 * W + 60] - .5) < 1e-6);
  assert.equal(d[60 * W + 80], 0);
});

test('no burg, no change: settling only touches painted ground', () => {
  const base = slope(), out = settleGround(base, new Float32Array(W * H), {settle: 1, terraces: 1});
  assert.deepEqual(out, base);
});

test('terraces turn a painted slope into shelves', () => {
  const base = slope(), d = new Float32Array(W * H).fill(1), out = settleGround(base, d, {settle: 0, terraces: 1});
  const row = Array.from({length: 60}, (_, x) => out[80 * W + 60 + x]);
  const flat = row.slice(1).filter((h, i) => Math.abs(h - row[i]) < 1e-4).length;
  assert.ok(flat > 20, `expected shelves, got ${flat} flat steps`);
});

test('a castle levels its site and the earthwork outlives the castle', () => {
  const base = slope(), stamp = {type: 'castle', x: 100, y: 80};
  stampGround(base, stamp);
  assert.ok(Math.abs(base[80 * W + 98] - base[80 * W + 102]) < 1e-3);
  assert.ok(base[80 * W + 98] < slope()[80 * W + 98] + .03);
});

test('shift snaps wall segments to 45 degrees', () => {
  const p = snapPoint({x: 0, y: 0}, {x: 10, y: 1});
  assert.ok(Math.abs(p.y) < 1e-9 && p.x > 9);
  const q = snapPoint({x: 0, y: 0}, {x: 10, y: 9});
  assert.ok(Math.abs(q.x - q.y) < 1e-9);
});

test('roofs: none without burg, none in the sea, ridges follow the contour', () => {
  const ground = slope();
  assert.equal(layoutRoofs({density: new Float32Array(W * H), ground}).length, 0);
  const sea = new Float32Array(W * H).fill(-.1);
  assert.equal(layoutRoofs({density: new Float32Array(W * H).fill(1), ground: sea}).length, 0);
  const roofs = layoutRoofs({density: new Float32Array(W * H).fill(1), ground});
  assert.ok(roofs.length > 200);
  // the land rises to the east, so contours and ridges run north-south
  for (const r of roofs) assert.ok(Math.abs(Math.cos(r.angle)) < .2, `ridge at ${r.angle}`);
  // the same painting always gives the same village
  assert.deepEqual(layoutRoofs({density: new Float32Array(W * H).fill(1), ground}), roofs);
});

test('walls raise a thin ridge, and the sample land reaches the sea', () => {
  const ridge = wallRidge([{closed: false, points: [{x: 10, y: 10}, {x: 50, y: 10}]}]);
  assert.ok(ridge[10 * W + 30] > 0 && ridge[20 * W + 30] === 0);
  const {base} = makeTerrain();
  assert.ok(base.some(h => h < 0) && base.some(h => h > .1));
});
