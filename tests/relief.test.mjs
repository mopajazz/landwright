import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelief, TAU} from '../relief.mjs';

const n = 16;
const raise = (target, amount) => { for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) target[y * n + x] += amount; };

test('the bed eases toward what the brush asked for, mostly within three time constants', () => {
  const bed = new Float32Array(n * n).fill(50), relief = createRelief(n);
  const target = relief.begin(bed);
  raise(target, 10); relief.touch(4, 4, 11, 11);
  assert.equal(bed[8 * n + 8], 50, 'nothing jumps');
  relief.step(bed, TAU);
  const after1 = bed[8 * n + 8] - 50;
  assert.ok(after1 > 5 && after1 < 7, `one time constant closes about 63% (${after1.toFixed(2)})`);
  let t = TAU;
  while (relief.active && t < 3 * TAU) { relief.step(bed, 16); t += 16; }
  assert.ok(bed[8 * n + 8] - 50 > 9.4, 'about 95% after three');
  for (let k = 0; k < 200 && relief.active; k++) relief.step(bed, 16);
  assert.equal(relief.active, false);
  assert.equal(bed[8 * n + 8], 60, 'and it arrives exactly');
  assert.equal(bed[0], 50, 'untouched ground never moves');
});

test('flush lands everything at once, and cells that rise are reported', () => {
  const bed = new Float32Array(n * n).fill(50), relief = createRelief(n), rose = new Set();
  const target = relief.begin(bed);
  raise(target, 4); target[2 * n + 2] -= 3; relief.touch(2, 2, 11, 11);
  relief.step(bed, 10, i => rose.add(i));
  assert.ok(rose.has(8 * n + 8) && !rose.has(2 * n + 2), 'only rising cells are reported');
  assert.equal(relief.flush(bed), true);
  assert.equal(bed[8 * n + 8], 54);
  assert.equal(bed[2 * n + 2], 47);
  assert.equal(relief.active, false);
  assert.equal(relief.flush(bed), false, 'nothing left to flush');
});

test('a later stroke keeps building on the target, not on the half-risen bed', () => {
  const bed = new Float32Array(n * n).fill(50), relief = createRelief(n);
  let target = relief.begin(bed);
  raise(target, 5); relief.touch(4, 4, 11, 11);
  relief.step(bed, 30);
  target = relief.begin(bed);
  raise(target, 5);
  relief.flush(bed);
  assert.equal(bed[8 * n + 8], 60, 'two strokes of 5 add up to 10');
});

test('changes made by something else (erosion) are carried into the target', () => {
  const bed = new Float32Array(n * n).fill(50), relief = createRelief(n);
  const target = relief.begin(bed);
  raise(target, 6); relief.touch(4, 4, 11, 11);
  relief.step(bed, 20);
  const box = {x0: 6, y0: 6, x1: 9, y1: 9}, before = new Float32Array(16);
  for (let y = 6; y <= 9; y++) for (let x = 6; x <= 9; x++) before[(y - 6) * 4 + (x - 6)] = bed[y * n + x];
  bed[7 * n + 7] -= 1;
  relief.shift(box, before, bed);
  relief.flush(bed);
  assert.equal(bed[7 * n + 7], 55, 'the cut survives the easing');
  assert.equal(bed[8 * n + 8], 56);
});
