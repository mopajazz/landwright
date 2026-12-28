import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {createRelief, OVERSHOOT}=await import('../app/lw/relief.mjs');

const n = 16;
const raise = (target, amount) => { for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) target[y * n + x] += amount; };

test('the ground heaves: it starts gently, surges past its height by about the overshoot, and settles exactly', () => {
  const bed = new Float32Array(n * n).fill(50), relief = createRelief(n), c = 8 * n + 8;
  const target = relief.begin(bed);
  raise(target, 10); relief.touch(4, 4, 11, 11);
  assert.equal(bed[c], 50, 'nothing jumps');
  const track = [];
  for (let t = 0; t < 3000 && relief.active; t += 16) { relief.step(bed, 16); track.push([t + 16, bed[c] - 50]); }
  const at = ms => track.find(([t]) => t >= ms)[1];
  assert.ok(at(48) < 2.5, `a gentle start (${at(48).toFixed(2)} after 48 ms)`);
  const [peakT, peak] = track.reduce((a, b) => b[1] > a[1] ? b : a);
  assert.ok(peak > 10.2 && peak < 10 + 10 * (OVERSHOOT + .03), `it surges past the target (${peak.toFixed(2)})`);
  assert.ok(peakT > 250 && peakT < 500, `peaking after about 0.37 s (${peakT} ms)`);
  assert.ok(Math.abs(at(800) - 10) < .15, 'settled by about 0.8 s');
  assert.equal(relief.active, false);
  assert.equal(bed[c], 60, 'and it arrives exactly');
  assert.equal(bed[0], 50, 'untouched ground never moves');
});

test('sinking ground dips past its depth and rebounds', () => {
  const bed = new Float32Array(n * n).fill(50), relief = createRelief(n), c = 8 * n + 8;
  const target = relief.begin(bed);
  raise(target, -6); relief.touch(4, 4, 11, 11);
  let lowest = 50;
  for (let k = 0; k < 200 && relief.active; k++) { relief.step(bed, 16); lowest = Math.min(lowest, bed[c]); }
  assert.ok(lowest < 44 - .15, `dips below the target (${lowest.toFixed(2)})`);
  assert.equal(bed[c], 44);
});

test('flush lands everything at once, and cells that rise are reported', () => {
  const bed = new Float32Array(n * n).fill(50), relief = createRelief(n), rose = new Set();
  const target = relief.begin(bed);
  raise(target, 4); target[2 * n + 2] -= 3; relief.touch(2, 2, 11, 11);
  relief.step(bed, 10, i => rose.add(i));
  assert.ok(rose.has(8 * n + 8) && !rose.has(2 * n + 2), 'only rising cells are reported');
  assert.deepEqual(relief.flush(bed), {x0: 2, y0: 2, x1: 11, y1: 11}, 'and where it was still moving');
  assert.equal(bed[8 * n + 8], 54);
  assert.equal(bed[2 * n + 2], 47);
  assert.equal(relief.active, false);
  assert.equal(relief.flush(bed), null, 'nothing left to flush');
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
