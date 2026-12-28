import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {BIOME_BRUSHES, biomeCell, coveCell, coveSetting}=await import('../app/lw/biome-paint.mjs');

const N = 96;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// A cove draining west along y = 48, rising east to a ridge at x = 80.
function coveTerrain() {
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++)
    h[y * N + x] = 70 + 70 * smooth(0, 80, x) - 26 * Math.exp(-(((y - 48) / 9) ** 2)) * smooth(10, 30, x) * (1 - smooth(64, 80, x));
  return h;
}
// Averages a coveCell response over a block of world cells, to see past the noise.
function block(setting, slope = .06, x0 = 0, y0 = 0, size = 24) {
  let density = 0, rock = 0, open = 0, n = 0;
  for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) {
    const c = coveCell(x, y, 110, slope, setting);
    density += c.density; rock += [3, 8, 12].includes(c.material); open += c.density < .15; n++;
  }
  return {density: density / n, rock: rock / n, open: open / n};
}

test('Appalachian Cove is the fourth biome, with its tooltip', () => {
  assert.deepEqual(BIOME_BRUSHES.map(b => b.key), ['jungle', 'volcanic', 'alpine', 'cove']);
  assert.equal(BIOME_BRUSHES[3].name, 'Appalachian Cove');
  assert.equal(BIOME_BRUSHES[3].description, 'Sheltered hardwood forest, mossy ground, and exposed rock.');
});

test('cove setting finds hollows, ridges and level ground', () => {
  const h = coveTerrain(), dry = () => false;
  assert.ok(coveSetting(h, N, 45, 48, dry).hollow > .2, 'the hollow floor is sheltered');
  assert.ok(coveSetting(h, N, 45, 30, dry).hollow < coveSetting(h, N, 45, 48, dry).hollow - .2, 'its shoulder is less so');
  const plane = Float32Array.from({length: N * N}, (_, i) => 80 + (i % N) * .8);
  assert.ok(Math.abs(coveSetting(plane, N, 48, 48, dry).hollow) < .02, 'an even slope is neither hollow nor ridge');
  const peak = Float32Array.from({length: N * N}, (_, i) => 160 - Math.hypot(i % N - 48, Math.floor(i / N) - 48));
  assert.ok(coveSetting(peak, N, 48, 48, dry).hollow < -.5, 'a summit is exposed');
});

test('a creek channel does not turn its own hollow into a shoulder', () => {
  const h = coveTerrain(), channel = new Set();
  for (let x = 20; x < 70; x++) for (const y of [47, 48, 49]) { h[y * N + x] -= 5; channel.add(y * N + x); }
  const skip = coveSetting(h, N, 45, 51, i => channel.has(i)), naive = coveSetting(h, N, 45, 51, () => false);
  assert.ok(skip.hollow > .15, `bank stays sheltered (${skip.hollow.toFixed(2)})`);
  assert.ok(skip.hollow > naive.hollow, 'ignoring water samples keeps the bank sheltered');
  assert.equal(skip.creek, 2);
  assert.equal(coveSetting(h, N, 45, 20, i => channel.has(i)).creek, 99);
});

test('shelter outweighs slope: a gentle hollow carries far more woodland than an equally gentle shoulder', () => {
  const hollow = block({hollow: .4, creek: 99}), shoulder = block({hollow: -.4, creek: 99}), neutral = block({hollow: 0, creek: 99});
  assert.ok(hollow.density > .7, `hollow canopy ${hollow.density.toFixed(2)}`);
  assert.ok(hollow.density > shoulder.density + .5, 'hollow beats shoulder at the same slope');
  assert.ok(neutral.density < hollow.density - .3 && neutral.density >= shoulder.density, 'canopy tapers from hollow to open ground');
  assert.ok(shoulder.rock > hollow.rock + .3, 'shoulders show rock');
  assert.ok(shoulder.open > .7 && hollow.open < .3, 'shoulders are open, hollows wooded');
});

test('hollow canopy is dense but uneven, with gaps the ground shows through', () => {
  let gaps = 0, dense = 0, materials = new Set();
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const c = coveCell(x, y, 110, .05, {hollow: .4, creek: 99});
    gaps += c.density < .25; dense += c.density > .8; materials.add(c.material);
  }
  assert.ok(gaps / 4096 > .02 && gaps / 4096 < .2, `canopy gaps ${(gaps / 40.96).toFixed(1)}%`);
  assert.ok(dense / 4096 > .5, 'mostly dense');
  assert.ok(materials.has(6) && materials.has(10), 'loam with moss patches');
});

test('steeper ground thins the canopy and shows more rock', () => {
  const gentle = block({hollow: .1, creek: 99}, .06), steep = block({hollow: .1, creek: 99}, .45);
  assert.ok(steep.density < gentle.density - .2);
  assert.ok(steep.rock > gentle.rock + .3);
});

test('creek banks are damp ground with the canopy held back from the channel', () => {
  const bank = block({hollow: .4, creek: 1}), near = block({hollow: .4, creek: 2}), away = block({hollow: .4, creek: 99});
  assert.ok(bank.density < .15, 'the channel edge stays open');
  assert.ok(near.density < away.density && near.density > bank.density);
  for (let x = 0; x < 20; x++) assert.ok([9, 10].includes(coveCell(x, 3, 110, .05, {hollow: .4, creek: 1}).material));
});

test('cove variation is anchored to world cells, so overlapping dabs agree', () => {
  const s = {hollow: .3, creek: 99};
  for (const [x, y] of [[3, 4], [40, 17], [90, 90]]) assert.deepEqual(coveCell(x, y, 110, .1, s), coveCell(x, y, 110, .1, s));
  assert.deepEqual(biomeCell('cove', 12, 9, 110, .1, .5, s), coveCell(12, 9, 110, .1, s));
  const row = Array.from({length: 40}, (_, x) => coveCell(x, 7, 110, .05, s).density);
  assert.ok(new Set(row.map(v => v.toFixed(2))).size > 10, 'it varies across the world');
});
