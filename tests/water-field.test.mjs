import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {createWaterField, seaConnected, writeWater, WET}=await import('../app/lw/water-field.mjs');

// A sea strip on the west edge, a dry basin below sea level behind a ridge.
function coast(n = 64) {
  const bed = new Float32Array(n * n).fill(80);
  for (let y = 0; y < n; y++) for (let x = 0; x < 4; x++) bed[y * n + x] = 40;
  for (let y = 20; y < 44; y++) for (let x = 30; x < 54; x++) bed[y * n + x] = 40;
  return bed;
}
const run = (field, bed, steps) => { for (let k = 0; k < steps && field.awake; k++) field.step(bed); };
const surface = (field, bed, i) => bed[i] + field.depth[i];

test('a basin below sea level stays dry until a channel opens, then the sea surges in and settles at sea level', () => {
  const n = 64, bed = coast(n), field = createWaterField(n, {sea: 62}), basin = 32 * n + 40;
  field.fillSea(bed);
  run(field, bed, 400);
  assert.equal(field.depth[basin], 0, 'the ridge holds the sea back');
  assert.ok(Math.abs(surface(field, bed, 32 * n + 2) - 62) < 1e-4, 'the sea sits at sea level');
  for (let x = 4; x < 30; x++) for (let y = 30; y <= 34; y++) bed[y * n + x] = 50;
  field.wake(4, 30, 30, 34);
  field.step(bed);
  assert.equal(field.depth[basin], 0, 'not instant: the water has to travel');
  let reached = 0;
  for (let k = 1; k <= 3000 && !reached; k++) { field.step(bed); if (field.depth[basin] > WET) reached = k; }
  assert.ok(reached > 10, `the front takes time to cross the channel (${reached} steps)`);
  run(field, bed, 20000);
  assert.ok(Math.abs(surface(field, bed, basin) - 62) < .05, `and the basin ends at sea level (${surface(field, bed, basin).toFixed(3)})`);
});

test('a deep channel lets the sea in faster than a shallow sill', () => {
  const fill = sill => {
    const n = 64, bed = coast(n), field = createWaterField(n, {sea: 62});
    field.fillSea(bed);
    for (let x = 4; x < 30; x++) for (let y = 30; y <= 34; y++) bed[y * n + x] = sill;
    field.wake();
    let k = 0;
    while (k < 6000 && surface(field, bed, 32 * n + 40) < 55) { field.step(bed); k++; }
    return k;
  };
  const deep = fill(45), shallow = fill(61);
  assert.ok(deep < shallow, `deep ${deep} steps, shallow ${shallow}`);
});

test('high ground with no source stays dry, and the field never edits the bed', () => {
  const n = 48, bed = new Float32Array(n * n).fill(120);
  for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) bed[y * n + x] = 90;
  const before = bed.slice(), field = createWaterField(n, {sea: 62});
  field.fillSea(bed);
  run(field, bed, 200);
  assert.ok(field.depth.every(d => d === 0));
  field.add(20 * n + 20, 5);
  run(field, bed, 500);
  assert.deepEqual(bed, before);
});

test('water is conserved in a closed basin and a dam break settles flat at the expected level', () => {
  const n = 64, bed = new Float32Array(n * n).fill(100);
  for (let y = 4; y < 60; y++) for (let x = 4; x < 60; x++) bed[y * n + x] = 70;
  const field = createWaterField(n, {sea: 62});
  field.seaOn = false;
  for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) field.add(y * n + x, 10);
  run(field, bed, 6000);
  assert.ok(Math.abs(field.volume() - 4000) < .05, `volume ${field.volume()}`);
  const level = 70 + 4000 / (56 * 56);
  for (let y = 4; y < 60; y++) for (let x = 4; x < 60; x++) assert.ok(Math.abs(surface(field, bed, y * n + x) - level) < .01);
  assert.equal(field.awake, false, 'a settled field goes to sleep');
});

test('water keeps moving: it surges past the level it will settle at before coming back', () => {
  const n = 40, bed = new Float32Array(n * n).fill(100);
  for (let y = 4; y < 36; y++) for (let x = 4; x < 36; x++) bed[y * n + x] = 50;
  const field = createWaterField(n, {sea: 0});
  field.seaOn = false;
  for (let y = 4; y < 36; y++) for (let x = 4; x < 12; x++) field.add(y * n + x, 8);
  const far = 20 * n + 34, settled = 50 + 8 * 8 / 32;
  let highest = 0;
  for (let k = 0; k < 2000; k++) { field.step(bed); highest = Math.max(highest, surface(field, bed, far)); }
  assert.ok(highest > settled + .2, `the far wall sees a wave (${highest.toFixed(2)} vs ${settled})`);
});

test('a pour runs downhill and pools in closed ground; water crosses a rim only once the pool reaches it', () => {
  const n = 9, bed = new Float32Array(n * n).fill(90), upper = 4 * n + 3, lower = upper + 1;
  bed[upper] = 20; bed[lower] = 10;
  const field = createWaterField(n, {sea: 0});
  field.add(upper, 5);
  run(field, bed, 400);
  assert.ok(field.depth[upper] < .01, 'it left the higher cell');
  assert.ok(Math.abs(field.depth[lower] - 5) < .01, 'and pooled in the lower one');
  const rim = new Float32Array(n * n).fill(100), pool = 4 * n + 2;
  rim[pool] = 10; rim[pool + 1] = 12; rim[pool + 2] = 9; rim[pool + 3] = 8; rim[pool + 4] = 7; rim[pool + 5] = 6; rim[pool + 6] = 5;
  const over = createWaterField(n, {sea: 0});
  over.add(pool, 1);
  run(over, rim, 50);
  assert.equal(over.depth[pool + 1], 0, 'a low pool stays behind the rim');
  over.add(pool, 10);
  run(over, rim, 2000);
  assert.ok(over.volume() < 3, 'a full pool spills over the rim and runs off the map');
});

test('the sea reaches cuts just above sea level and through corners, but not past a real sill', () => {
  const n = 64, sea = 62;
  const world = channel => { const h = coast(n); channel(h); return h; };
  const wet = (h, options) => !!seaConnected(h, n, sea, options)[32 * n + 40];
  const shallow = world(h => { for (let x = 4; x < 30; x++) h[32 * n + x] = sea + .05; });
  const diagonal = world(h => { for (let k = 0; k < 26; k++) h[(6 + k) * n + 4 + k] = 50; h[31 * n + 29] = 50; });
  const high = world(h => { for (let x = 4; x < 30; x++) h[32 * n + x] = sea + .6; });
  assert.equal(wet(shallow), true);
  assert.equal(wet(diagonal), true);
  assert.equal(wet(high), false);
  assert.equal(wet(shallow, {margin: 0}), false);
  assert.equal(wet(diagonal, {diagonal: false}), false);
  // the moving water also takes the diagonal channel
  const field = createWaterField(n, {sea});
  field.fillSea(world(() => {}));
  const h = diagonal;
  field.wake();
  run(field, h, 6000);
  assert.ok(field.depth[32 * n + 40] > 1, 'water flows through corner-touching cells');
});

test('the sea level moves at once; clearing inland water keeps the sea', () => {
  const n = 48, bed = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) bed[y * n + x] = 40 + x;
  for (let y = 20; y < 28; y++) for (let x = 36; x < 44; x++) bed[y * n + x] = 70;
  const field = createWaterField(n, {sea: 62});
  field.fillSea(bed);
  assert.ok(Math.abs(surface(field, bed, 24 * n + 10) - 62) < 1e-4);
  field.relevel(bed, 66);
  assert.ok(Math.abs(surface(field, bed, 24 * n + 10) - 66) < 1e-4, 'raised at once');
  assert.ok(field.depth[24 * n + 25] > 0, 'newly reached shore is flooded');
  field.relevel(bed, 60);
  assert.ok(Math.abs(surface(field, bed, 24 * n + 10) - 60) < 1e-4, 'lowered at once');
  assert.equal(field.depth[24 * n + 21], 0, 'the old shore is dry again');
  field.add(24 * n + 40, 20);
  field.clearInland(bed);
  assert.equal(field.depth[24 * n + 40], 0, 'the lake is gone');
  assert.ok(field.depth[24 * n + 5] > 0, 'the sea stays');
});

test('the water layer shows thin sheets faintly, deep water fully, foam on fast water, and never sinks the 3D surface', () => {
  const n = 8, bed = new Float32Array(n * n).fill(70), field = createWaterField(n, {sea: 0});
  field.depth[9] = .01; field.depth[10] = .5; field.depth[11] = .001;
  const base = bed.slice(); base[12] = 75; field.depth[12] = 1;
  const rgba = new Uint8ClampedArray(n * n * 4), top = new Float32Array(n * n);
  assert.equal(writeWater(bed, field, base, rgba, top), true);
  assert.ok(rgba[9 * 4 + 3] > 0 && rgba[9 * 4 + 3] < 128, 'a 0.01 sheet is a faint sheen');
  assert.equal(rgba[10 * 4 + 3], 255);
  assert.equal(rgba[11 * 4 + 3], 0, 'below WET is dry');
  assert.equal(top[12], 75, 'water under an authored creek surface does not lower it');
  field.speed[10] = 3;
  writeWater(bed, field, base, rgba, top);
  assert.ok(rgba[10 * 4] > 100, 'fast water foams white');
});

test('hiding inland water keeps the sea but hides lakes and rivers on higher ground', () => {
  const n = 6, bed = new Float32Array(n * n).fill(70), field = createWaterField(n, {sea: 62});
  bed[7] = 50; field.depth[7] = 12; field.depth[8] = 1;
  const rgba = new Uint8ClampedArray(n * n * 4);
  writeWater(bed, field, bed.slice(), rgba, null, {inland: false, sea: 62});
  assert.equal(rgba[7 * 4 + 3], 255, 'the sea still shows');
  assert.equal(rgba[8 * 4 + 3], 0, 'water above sea level is hidden');
});

test('sediment rides with the water, is conserved, and tints it', () => {
  const n = 40, bed = new Float32Array(n * n).fill(100);
  for (let y = 4; y < 36; y++) for (let x = 4; x < 36; x++) bed[y * n + x] = 50 - x * .05;
  const field = createWaterField(n, {sea: 0});
  field.seaOn = false;
  for (let y = 4; y < 36; y++) field.add(y * n + 6, 4);
  for (let y = 4; y < 36; y++) field.sediment[y * n + 6] = .4;
  field.carrying = true;
  const total = () => field.sediment.reduce((a, b) => a + b, 0);
  const before = total();
  for (let k = 0; k < 400; k++) field.step(bed);
  assert.ok(Math.abs(total() - before) < 1e-3, `sediment conserved (${total()} vs ${before})`);
  let moved = 0;
  for (let y = 4; y < 36; y++) for (let x = 20; x < 36; x++) moved += field.sediment[y * n + x];
  assert.ok(moved > .5, 'and carried downstream with the water');
  const rgba = new Uint8ClampedArray(n * n * 4), muddy = new Uint8ClampedArray(n * n * 4), i = 20 * n + 30;
  writeWater(bed, field, bed.slice(), muddy, null);
  field.sediment.fill(0);
  writeWater(bed, field, bed.slice(), rgba, null);
  assert.ok(muddy[i * 4] > rgba[i * 4] + 10, 'water carrying sediment is browner');
});

test('freshly risen ground shows a fading wet sheen; water and dry ground are unaffected', () => {
  const n = 6, bed = new Float32Array(n * n).fill(70), field = createWaterField(n, {sea: 0});
  field.depth[7] = 1;
  const wet = new Float32Array(n * n); wet[8] = 1; wet[9] = .25;
  const rgba = new Uint8ClampedArray(n * n * 4);
  writeWater(bed, field, bed.slice(), rgba, null, {wet});
  assert.ok(rgba[8 * 4 + 3] > rgba[9 * 4 + 3] && rgba[9 * 4 + 3] > 0, 'wetter ground is darker');
  assert.ok(rgba[8 * 4] < 40, 'and dark');
  assert.equal(rgba[10 * 4 + 3], 0, 'dry ground has no sheen');
  assert.equal(rgba[7 * 4 + 3], 255, 'water draws as water');
});
