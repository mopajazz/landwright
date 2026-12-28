// Studio's trees: where they stand, how they are drawn from above, and that the
// shared forest still grows exactly as it did for Pocket.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {createWoods, createCrownPictures, litCrown} = await import('../app/lw/studio-woods.mjs');
const {buildWoodland} = await import('../app/lw/forests.mjs');
const {createForest, mapBeds, PLANT, DETAIL, TREE, FIR, SHRUB} = await import('../app/lw/pocket-forest.mjs');
const {whole} = await import('../app/lw/windows.mjs');

// A canvas that notes what is drawn on it.
function canvas() {
  const calls = [], context = {calls, createImageData: (w, h) => ({width: w, height: h, data: new Uint8ClampedArray(w * h * 4)}), putImageData() {}, save() {}, restore() {}, beginPath() {}, clip() {},
    rect: (...a) => calls.push(['rect', ...a]), clearRect: (...a) => calls.push(['clear', ...a]), drawImage: (...a) => calls.push(['tree', ...a.slice(1)])};
  return {width: 0, height: 0, getContext: () => context};
}
const pictures = createCrownPictures(canvas);
const SEA = 62;
function map(w = 96, h = 72, density = () => .7, height = () => 90) {
  const count = w * h, s = {n: {w, h}, heights: new Float32Array(count), density: new Float32Array(count), paths: new Uint8Array(count), water: new Float32Array(count).fill(-1), sea: SEA, shade: true};
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { s.heights[y * w + x] = height(x, y); s.density[y * w + x] = density(x, y); }
  s.scene = () => { const {allowed, light} = buildWoodland({n: s.n, heights: s.heights, forest: s.density, sea: s.sea, riverWater: s.water, paths: s.paths, shade: s.shade}); return {heights: s.heights, density: s.density, allowed, light, sea: s.sea}; };
  return s;
}
const planted = s => { const woods = createWoods(s.n, pictures, canvas); woods.update(s.scene(), whole(s.n)); return woods; };
const trees = woods => { const {data, count} = woods.standing(() => 0), look = new Uint8Array(data.buffer); return Array.from({length: count}, (_, p) => ({x: data[p * 6], y: data[p * 6 + 1], size: data[p * 6 + 2], kind: look[p * 24 + 17], day: data[p * 6 + 5]})); };
const drawn = (woods, box, per = 6) => { const c = canvas(); woods.paint(c.getContext('2d'), box, per); return c.getContext('2d').calls; };

test('a map without woodland has no trees, no shade and costs nothing', () => {
  const s = map(96, 72, () => 0), woods = createWoods(s.n, pictures, canvas);
  assert.equal(woods.update(s.scene(), whole(s.n)), null);
  assert.equal(woods.count, 0);
  assert.equal(drawn(woods, whole(s.n)).length, 0);
  assert.equal(woods.standing(() => 0).count, 0);
});

test('trees keep to land where they can grow, on maps of any shape', () => {
  const s = map(110, 60, () => .8, (x, y) => x < 20 ? 50 : x > 80 && x % 2 ? 130 : 90);
  for (let y = 0; y < 60; y++) for (let x = 40; x < 46; x++) s.paths[y * 110 + x] = 1;
  for (let y = 25; y < 32; y++) for (let x = 50; x < 80; x++) s.water[y * 110 + x] = 95;
  const all = trees(planted(s));
  assert.ok(all.length > 300, all.length + ' trees');
  for (const {x, y} of all) {
    const u = Math.floor(x + .5), v = Math.floor(y + .5);
    assert.ok(u >= 20, 'not in the sea'); assert.ok(u <= 80, 'not on cliffs');
    assert.ok(u < 40 || u > 45, 'not on a path'); assert.ok(!(u >= 50 && u < 80 && v >= 25 && v < 32), 'not in a lake');
  }
  assert.ok(all.some(t => t.y > 45) && all.some(t => t.x > 70), 'and reach all over the map');
  assert.ok([TREE, FIR, SHRUB].every(kind => all.some(t => t.kind === kind)), 'of more than one kind');
});

test('density runs from an open glade to a closed canopy', () => {
  const covered = d => trees(planted(map(96, 72, () => d))).filter(t => t.kind !== SHRUB).reduce((sum, t) => sum + Math.PI * (t.size * .4) ** 2, 0) / (92 * 68);
  const [faint, open, usual, closed] = [.03, .25, .65, 1].map(covered);
  assert.equal(faint, 0, 'the faint rim of a soft brush grows nothing');
  assert.ok(open > .05 && open < .5, 'open ' + open); assert.ok(usual > 2 * open, 'usual ' + usual);
  assert.ok(closed >= usual && closed > .95, 'closed ' + closed);
});

test('however a wood was painted, it looks the same as when it is grown at once', () => {
  const s = map(110, 80, (x, y) => Math.hypot(x - 40, y - 40) < 22 ? .8 : 0), woods = planted(s);
  for (const box of [{x0: 50, y0: 30, x1: 75, y1: 52}, {x0: 20, y0: 20, x1: 34, y1: 34}]) {
    for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) { s.density[y * 110 + x] = box.x0 === 50 ? .9 : 0; s.heights[y * 110 + x] += box.x0 === 50 ? 2 : 0; }
    const before = woods.stamp, area = woods.update(s.scene(), {x0: box.x0 - 1, y0: box.y0 - 1, x1: box.x1 + 1, y1: box.y1 + 1});
    assert.ok(area.x0 <= box.x0 && area.y0 <= box.y0 && area.x1 >= box.x1 && area.y1 >= box.y1);
    assert.ok(woods.stamp > before);
    const fresh = planted(s);
    assert.deepEqual(trees(woods), trees(fresh));
    assert.deepEqual(woods.shade(whole(s.n)), fresh.shade(whole(s.n)));
  }
  const stamp = woods.stamp;
  assert.equal(woods.update(s.scene(), whole(s.n)), null, 'nothing changed');
  assert.equal(woods.stamp, stamp);
});

test('part of the picture shows every tree the whole picture shows there', () => {
  const s = map(), woods = planted(s), all = drawn(woods, whole(s.n)), box = {x0: 30, y0: 20, x1: 52, y1: 41};
  const inside = ([, , , , , x, y, w, h]) => x < box.x1 * 6 && x + w > box.x0 * 6 && y < box.y1 * 6 && y + h > box.y0 * 6;
  assert.deepEqual(drawn(woods, box).filter(inside), all.filter(inside), 'the same trees in the same order');
  assert.ok(all.filter(inside).length > 40);
});

test('hill shading reaches the trees, and only they are drawn again', () => {
  const s = map(96, 72, () => .7, x => 80 + 3 * Math.abs((x % 24) - 12)), woods = planted(s), days = () => new Set(trees(woods).map(t => t.day.toFixed(2)));
  assert.ok(days().size > 1);
  const stamp = woods.stamp; s.shade = false;
  assert.equal(woods.update(s.scene(), whole(s.n)), null, 'their shade on the ground stays');
  assert.ok(woods.stamp > stamp); assert.deepEqual([...days()], ['1.00']);
});

test('crowns are lit from the upper left, clear outside, and do not glare on level ground', () => {
  const side = pictures.side, pixels = pictures.pixels;
  for (const picture of [0, 5, 13]) {
    const one = litCrown(pixels.subarray(picture * side * side * 4, (picture + 1) * side * side * 4), side, picture < 12 ? TREE : FIR, 1, .92);
    assert.equal(one[3], 0, 'the corner is clear');
    let left = 0, right = 0, glare = 0, dots = 0;
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const i = (y * side + x) * 4; if (one[i + 3] < 200) continue; if (x < side / 2) left += one[i + 1]; else right += one[i + 1]; dots++; if (Math.max(one[i], one[i + 1]) > 235) glare++; }
    assert.ok(left > right * 1.1, 'brighter toward the sun'); assert.ok(glare < dots * .01, glare + ' of ' + dots);
  }
});

test('the shared forest grows on a square map as it always has, and fits other shapes', () => {
  assert.deepEqual(mapBeds(256), mapBeds({w: 256, h: 256}));
  for (const n of [256, {w: 192, h: 136}, {w: 181, h: 256}, 16, 769]) {
    const {w, h} = typeof n === 'number' ? {w: n, h: n} : n, seen = new Uint8Array(w * h);
    for (const b of mapBeds(n)) for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) seen[y * w + x]++;
    assert.ok(seen.every(v => v === 1), 'every cell once at ' + w + 'x' + h);
  }
  const forest = createForest(mapBeds({w: 60, h: 40}), {w: 60, h: 40}), ground = new Float32Array(9600), cover = new Uint8Array(9600).fill(150);
  for (let i = 0; i < 2400; i++) { ground[4 * i] = 90; ground[4 * i + 2] = .8; cover[4 * i + 2] = 0; }
  forest.grow(ground, cover, SEA, {x0: 0, y0: 0, x1: 59, y1: 39});
  assert.ok(forest.count > 500); assert.equal(forest.shade.length, 60 * 40 * DETAIL * DETAIL * 2);
  for (let p = 0; p < forest.count; p++) assert.ok(forest.data[p * PLANT] < 60 && forest.data[p * PLANT + 1] < 40);
});
