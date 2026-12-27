// The open sea around a large map is calm: a wave dies out in deep water
// instead of crossing the whole ocean, so only water near a change has to move.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {createWaterField, seaConnected} = await import('../app/lw/water-field.mjs');
const N = 400, SEA = 62, at = (x, y) => y * N + x;
const run = (field, bed, most = 3000) => { let steps = 0, widest = 0; while (field.awake && steps < most) { const {x0, x1, y0, y1} = field.region(); widest = Math.max(widest, x1 - x0, y1 - y0); field.step(bed); steps++; } return {steps, widest}; };
function sea(change = () => {}) {
  const bed = new Float32Array(N * N).fill(44); change(bed);
  const field = createWaterField(N, {sea: SEA, calmSea: true}); field.fillSea(bed);
  return {bed, field};
}
const disc = (bed, cx, cy, r, f) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) <= r) bed[at(x, y)] = f(bed[at(x, y)], Math.hypot(x - cx, y - cy)); };

test('a sea at rest needs no work', () => {
  const {field, bed} = sea(bed => disc(bed, 200, 200, 40, () => 80));
  assert.equal(field.awake, false); assert.equal(field.depth[at(5, 5)], 18); assert.equal(field.depth[at(200, 200)], 0);
  field.relevel(bed, 70); assert.equal(field.awake, false); assert.equal(field.depth[at(5, 5)], 26);
});

test('an island rising from the sea moves only the water near it', () => {
  const {bed, field} = sea();
  let widest = 0;
  for (let i = 0; i < 40; i++) { disc(bed, 200, 200, 12, (z, d) => z + 1.2 * (1 - d / 12)); field.wake(188, 188, 212, 212); for (let k = 0; k < 8; k++) { field.step(bed); const r = field.region(); widest = Math.max(widest, r.x1 - r.x0, r.y1 - r.y0); } }
  widest = Math.max(widest, run(field, bed).widest);
  assert.ok(widest < 130, `${widest} cells wide`); assert.equal(field.awake, false);
  for (const [x, y] of [[200, 260], [170, 200], [3, 3]]) assert.ok(Math.abs(bed[at(x, y)] + field.depth[at(x, y)] - SEA) < .01);
  assert.ok(bed[at(200, 200)] > SEA && field.depth[at(200, 200)] < .01, 'the island is dry');
});

test('a lake keeps its own level, also where it is deep', () => {
  const {bed, field} = sea(bed => { disc(bed, 200, 200, 60, () => 90); disc(bed, 200, 200, 20, () => 50); });
  for (let y = 185; y <= 215; y++) for (let x = 185; x <= 215; x++) if (Math.hypot(x - 200, y - 200) < 15) field.add(at(x, y), 40);
  const before = field.volume(); run(field, bed);
  assert.ok(Math.abs(field.volume() - before) < before * 1e-4); const level = 50 + field.depth[at(200, 200)]; assert.ok(level > 65, `level ${level}`);
});

test('the sea still floods land that is cut below it, and then counts as sea', () => {
  const {bed, field} = sea(bed => disc(bed, 200, 200, 60, () => 80));
  for (let x = 130; x <= 200; x++) for (let y = 196; y <= 204; y++) bed[at(x, y)] = 45;
  field.wake(130, 196, 200, 204); run(field, bed);
  assert.ok(Math.abs(45 + field.depth[at(198, 200)] - SEA) < .05);
  assert.equal(field.awake, false);
});

test('a lagoon that has been closed off can be filled above the sea', () => {
  const {bed, field} = sea();
  for (let y = 150; y <= 250; y++) for (let x = 150; x <= 250; x++) { const d = Math.hypot(x - 200, y - 200); if (d > 30 && d < 38) bed[at(x, y)] = 90; }
  field.wake(150, 150, 250, 250); run(field, bed);
  for (let y = 190; y <= 210; y++) for (let x = 190; x <= 210; x++) field.add(at(x, y), 30);
  run(field, bed);
  assert.ok(44 + field.depth[at(200, 200)] > SEA + 2);
});

test('finding the sea gives the same answer as walking from cell to cell', () => {
  let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const {w, h} of [{w: 40, h: 31}, {w: 23, h: 60}]) for (const diagonal of [true, false]) {
    const bed = Float32Array.from({length: w * h}, () => 40 + random() * 45), got = seaConnected(bed, {w, h}, SEA, {diagonal});
    const want = new Uint8Array(w * h), stack = [];
    const visit = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h || want[y * w + x] || !(bed[y * w + x] < SEA + .25)) return; want[y * w + x] = 1; stack.push([x, y]); };
    for (let x = 0; x < w; x++) { visit(x, 0); visit(x, h - 1); } for (let y = 0; y < h; y++) { visit(0, y); visit(w - 1, y); }
    while (stack.length) { const [x, y] = stack.pop(); for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (diagonal || !u || !v) visit(x + u, y + v); }
    assert.deepEqual(got, want);
  }
});

test('the whole map is searched for the sea only when land may have closed it off', () => {
  const {bed, field} = sea(bed => disc(bed, 200, 200, 60, () => 80));
  let reads = 0;
  const counted = new Proxy(bed, {get(target, key) { if (key === '0') reads++; const v = target[key]; return typeof v === 'function' ? v.bind(target) : v; }});
  for (let k = 0; k < 6; k++) { disc(bed, 200, 200, 10, z => z + 3); field.wake(190, 190, 210, 210); for (let i = 0; i < 4; i++) field.step(counted); }
  assert.equal(reads, 0, 'raising dry land');
});

test('nor while a creek runs on land and new land rises from the sea', () => {
  const {bed, field} = sea(bed => disc(bed, 200, 200, 60, (z, d) => 80 - d / 10));
  let reads = 0;
  const counted = new Proxy(bed, {get(target, key) { if (key === '0') reads++; const v = target[key]; return typeof v === 'function' ? v.bind(target) : v; }});
  for (let k = 0; k < 10; k++) { disc(bed, 60, 60, 10, z => z + 3); field.wake(50, 50, 70, 70); for (let i = 0; i < 4; i++) { field.add(at(200, 200), .5); field.step(counted); } }
  assert.equal(reads, 0);
});

test('for people who prefer less motion the sea settles at once, near the change only', () => {
  const {bed, field} = sea(bed => disc(bed, 200, 200, 60, () => 80)), full = createWaterField(N, {sea: SEA, calmSea: true});
  let reads = 0;
  const counted = new Proxy(bed, {get(target, key) { if (key === '0') reads++; const v = target[key]; return typeof v === 'function' ? v.bind(target) : v; }});
  // A bay cut into the land, a hollow that opens into it, and an island.
  for (let y = 190; y < 210; y++) for (let x = 130; x < 190; x++) bed[at(x, y)] = 50;
  for (let y = 150; y < 190; y++) for (let x = 170; x < 180; x++) bed[at(x, y)] = 55;
  for (let y = 300; y < 320; y++) for (let x = 130; x < 160; x++) bed[at(x, y)] = 75;
  field.wake(130, 150, 190, 320); field.settleSea(counted); assert.equal(reads, 0);
  full.fillSea(bed);
  for (let i = 0; i < N * N; i++) if (bed[i] < SEA && Math.abs(field.depth[i] - full.depth[i]) > 1e-3) assert.fail(`${i % N},${i / N | 0}: ${field.depth[i]} for ${full.depth[i]}`);
  assert.equal(field.depth[at(175, 160)], 7); assert.ok(field.isSea(at(175, 160)) && !field.isSea(at(140, 310)));
});

// A brush from afar lifts a wide piece of the sea floor out of the water.
function lift(field, bed, w, to, box) {
  for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) bed[y * w + x] = to;
  field.wake(box.x0, box.y0, box.x1 - 1, box.y1 - 1);
}
const PLATEAU = {x0: 30, y0: 30, x1: 90, y1: 90};
const over = (field, w, {x0, y0, x1, y1}, test) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (test(field.depth[y * w + x])) n++; return n; };

test('wide land that rises out of the sea pushes the water aside', () => {
  const w = 120, bed = new Float32Array(w * w).fill(44), field = createWaterField(w, {sea: 62, calmSea: true});
  field.fillSea(bed); lift(field, bed, w, 66, PLATEAU);
  for (let k = 0; k < 3; k++) field.step(bed);
  const inner = {x0: 34, y0: 34, x1: 86, y1: 86};
  assert.equal(over(field, w, inner, d => d > .02), 0, 'no lake is left on top');
  assert.ok(!field.isSea(60 * w + 60));
});

test('ground that rises to just below the surface has the sea at its level, not above', () => {
  const w = 120, bed = new Float32Array(w * w).fill(44), field = createWaterField(w, {sea: 62, calmSea: true});
  field.fillSea(bed); lift(field, bed, w, 60, PLATEAU);
  for (let k = 0; k < 3; k++) field.step(bed);
  assert.equal(over(field, w, PLATEAU, d => d > 3.01), 0, 'at most a low swell');
  assert.equal(over(field, w, PLATEAU, d => d < .5), 0, 'and it stays under water');
});

test('water of rivers and lakes still rises with its ground', () => {
  const w = 60, bed = new Float32Array(w * w).fill(70), field = createWaterField(w, {sea: 62, calmSea: true});
  for (let y = 28; y < 33; y++) for (let x = 28; x < 33; x++) bed[y * w + x] = 66;
  field.fillSea(bed); for (let y = 28; y < 33; y++) for (let x = 28; x < 33; x++) field.add(y * w + x, 3);
  lift(field, bed, w, 68, {x0: 28, y0: 28, x1: 33, y1: 33}); field.step(bed);
  assert.ok(field.volume() > 60, 'none of it is lost');
});

test('without waves, new land is dry at once', () => {
  const w = 120, bed = new Float32Array(w * w).fill(44), field = createWaterField(w, {sea: 62, calmSea: true});
  field.fillSea(bed); lift(field, bed, w, 66, PLATEAU); field.settleSea(bed);
  assert.equal(over(field, w, PLATEAU, d => d > 0), 0);
});
