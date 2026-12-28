import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {createWaterField}=await import('../app/lw/water-field.mjs');
const {erodeField, slump, settleSuspended, talusSlope, EROSION_LEVELS}=await import('../app/lw/erosion.mjs');

// A valley falling east to the sea at the map edge, with water released at its head.
function valley(n, fall) {
  const bed = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) bed[y * n + x] = 120 - x * fall + Math.abs(y - n / 2) * .8;
  return bed;
}
function run(bed, n, {power = 1, steps = 600, inflow = .25} = {}) {
  const field = createWaterField(n, {sea: 40});
  field.fillSea(bed);
  for (let k = 0; k < steps; k++) {
    field.add((n / 2) * n + 4, inflow);
    field.step(bed);
    erodeField(bed, field, n, {power, floor: 20, ceiling: 190});
  }
  return field;
}
const cut = (a, b) => a.reduce((t, v, i) => t + Math.max(0, v - b[i]), 0);

test('fast water on steep ground cuts more than slow water on gentle ground', () => {
  const n = 64;
  const steep = valley(n, 1.2), steepBefore = steep.slice();
  const gentle = valley(n, .15), gentleBefore = gentle.slice();
  run(steep, n); run(gentle, n);
  const s = cut(steepBefore, steep), g = cut(gentleBefore, gentle);
  assert.ok(s > g * 2, `steep ${s.toFixed(2)} vs gentle ${g.toFixed(2)}`);
});

test('the canyon gets deeper with each erosion level, and Off changes nothing', () => {
  // how deep the canyon is along the valley floor (material in suspension or
  // washed off the map does not count against a stronger level)
  const n = 64, amount = level => { const bed = valley(n, .8), before = bed.slice(); run(bed, n, {power: EROSION_LEVELS[level].power}); let d = 0; for (let x = 8; x < 40; x++) d += before[(n / 2) * n + x] - bed[(n / 2) * n + x]; return d; };
  const off = amount('off'), gentle = amount('gentle'), lively = amount('lively'), wild = amount('wild');
  assert.equal(off, 0);
  assert.ok(gentle < lively && lively < wild, `gentle ${gentle.toFixed(2)} < lively ${lively.toFixed(2)} < wild ${wild.toFixed(2)}`);
});

test('carried sediment settles where the water slows, and the water itself is conserved', () => {
  // walled in, so no water or sediment leaves over the map edge
  const n = 64, bed = valley(n, 1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (x < 2 || y < 2 || x > n - 3 || y > n - 3) bed[y * n + x] = 200;
  const before = bed.slice();
  const field = createWaterField(n, {sea: 0});
  field.seaOn = false;
  for (let k = 0; k < 300; k++) { field.add((n / 2) * n + 4, .3); field.step(bed); erodeField(bed, field, n, {floor: 20}); }
  const vol = field.volume(), carried = field.sediment.reduce((a, b) => a + b, 0);
  const removedNow = before.reduce((t, v, i) => t + (v - bed[i]), 0);
  assert.ok(Math.abs(removedNow - carried) < Math.max(1e-2, removedNow * 1e-3), `ground removed (${removedNow.toFixed(3)}) equals sediment carried (${carried.toFixed(3)}), to Float32 rounding`);
  settleSuspended(bed, field);
  assert.equal(field.carrying, false);
  assert.ok(Math.abs(field.volume() - vol) < 1e-6, 'settling does not touch the water');
  assert.ok(Math.abs(before.reduce((t, v, i) => t + (v - bed[i]), 0)) < Math.max(1e-2, removedNow * 1e-3), 'after settling, every grain is back in the bed somewhere');
});

test('erosion never digs below the floor or builds the bed up through the water', () => {
  const n = 32, bed = new Float32Array(n * n);
  for (let i = 0; i < bed.length; i++) bed[i] = 21 + (i % n) * .5;
  const field = createWaterField(n, {sea: 0});
  field.seaOn = false;
  for (let k = 0; k < 400; k++) { field.add(16 * n + 30, 1); field.step(bed); erodeField(bed, field, n, {power: 2.5, floor: 20}); }
  for (const v of bed) assert.ok(v >= 20 - 1e-6);
  const still = createWaterField(n, {sea: 0}), flat = new Float32Array(n * n).fill(50), copy = flat.slice();
  erodeField(flat, still, n, {power: 2.5});
  assert.deepEqual(flat, copy, 'no moving water, no erosion');
});

test('banks steeper than their talus slump; rock holds steeper walls than sand; mass is conserved', () => {
  const n = 32, wall = () => { const b = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) b[y * n + x] = x < 16 ? 90 : 60; return b; };
  const steepest = b => { let m = 0; for (let y = 2; y < n - 2; y++) for (let x = 2; x < n - 3; x++) m = Math.max(m, b[y * n + x] - b[y * n + x + 1]); return m; };
  const sum = b => b.reduce((a, v) => a + v, 0);
  const sand = wall(), rock = wall(), mass = sum(sand), region = {x0: 0, y0: 0, x1: n - 1, y1: n - 1};
  for (let k = 0; k < 400; k++) {
    slump(sand, n, region, {rate: .5, talusAt: () => talusSlope(n, 'sand')});
    slump(rock, n, region, {rate: .5, talusAt: () => talusSlope(n, 'rock')});
  }
  assert.ok(steepest(sand) <= talusSlope(n, 'sand') * 1.05, `sand relaxes to its talus (${steepest(sand).toFixed(2)})`);
  assert.ok(steepest(rock) > steepest(sand) * 1.5, 'rock keeps a steeper wall');
  assert.ok(Math.abs(sum(sand) - mass) < 1e-2, 'nothing is created or lost');
  const calm = wall(); slump(calm, n, region, {rate: 0});
  assert.deepEqual(calm, wall(), 'rate 0 leaves banks alone');
});

test('water poured into a hollow never digs a pit under itself', () => {
  const n = 32, bed = new Float32Array(n * n).fill(80);
  for (let y = 10; y < 22; y++) for (let x = 10; x < 22; x++) bed[y * n + x] = 70;
  const before = bed.slice(), field = createWaterField(n, {sea: 0});
  field.seaOn = false;
  for (let k = 0; k < 600; k++) { field.add(16 * n + 16, .5); field.step(bed); erodeField(bed, field, n, {power: EROSION_LEVELS.wild.power}); }
  let deepest = 0; for (let i = 0; i < bed.length; i++) deepest = Math.max(deepest, before[i] - bed[i]);
  assert.ok(deepest < .05, `deepest cut in a flat hollow ${deepest}`);
});

test('the sea never picks up its own floor, however the water moves over it', () => {
  const n = 48, bed = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) bed[y * n + x] = 61.5 - x * .02;
  const before = bed.slice(), field = createWaterField(n, {sea: 62});
  field.fillSea(bed);
  for (let k = 0; k < 400; k++) { field.add(24 * n + 24, .5); field.step(bed); erodeField(bed, field, n, {power: EROSION_LEVELS.wild.power, sea: 62}); }
  for (let i = 0; i < bed.length; i++) assert.ok(bed[i] >= before[i] - 1e-6, 'no sea floor is removed');
});

test('ripples lapping on a beach just above sea level never pick it up', () => {
  const n = 48, bed = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) bed[y * n + x] = 60 + x * .01;
  for (let y = 0; y < n; y++) for (let x = 30; x < n; x++) bed[y * n + x] = 62.1 + (x - 30) * .005;
  const before = bed.slice(), field = createWaterField(n, {sea: 62});
  field.fillSea(bed);
  for (let k = 0; k < 300; k++) { if (k < 100) field.add(24 * n + 10, 2); field.step(bed); erodeField(bed, field, n, {power: EROSION_LEVELS.wild.power, sea: 62}); }
  for (let i = 0; i < bed.length; i++) if (before[i] < 62.25) assert.ok(bed[i] >= before[i] - 1e-6, 'beach and shallows are not eroded');
});

test('settling drops the load gradually and picks nothing up', () => {
  const n = 32, bed = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) bed[y * n + x] = 90 - x * .5;
  const field = createWaterField(n, {sea: 0});
  field.seaOn = false;
  for (let k = 0; k < 120; k++) { field.add(16 * n + 3, .4); field.step(bed); erodeField(bed, field, n, {power: 1}); }
  const load = () => field.sediment.reduce((a, b) => a + b, 0), start = load(), floorBefore = bed.slice();
  assert.ok(start > .05, 'there is a load to settle');
  field.step(bed); erodeField(bed, field, n, {power: 1, settling: true});
  assert.ok(load() < start && load() > start * .3, `one step drops part of it, not all (${load().toFixed(3)} of ${start.toFixed(3)})`);
  for (let k = 0; k < 60; k++) { field.add(16 * n + 3, .4); field.step(bed); erodeField(bed, field, n, {power: 1, settling: true}); }
  for (let i = 0; i < bed.length; i++) assert.ok(bed[i] >= floorBefore[i] - 1e-6, 'nothing is picked up while settling');
});
