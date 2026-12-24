// The picture of the map is brought up to date in pieces. However it got there,
// it has to look the same as when it is drawn afresh.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {createMapPicture} = await import('../app/lw/map-picture.mjs');
const {buildWoodland} = await import('../app/lw/forests.mjs');
const {MATERIAL_IDS} = await import('../app/lw/material-paint.mjs');
const K = MATERIAL_IDS.length;

// Just enough of a canvas to hold pixels.
function canvas() {
  let w = 0, h = 0, data = new Uint8ClampedArray(0), puts = 0;
  const wipe = () => { data = new Uint8ClampedArray(w * h * 4); };
  const fill = (x, y, cw, ch, c) => { for (let v = y; v < y + ch; v++) for (let u = x; u < x + cw; u++) data.set(c, (v * w + u) * 4); };
  const context = {fillStyle: '', clearRect: (x, y, cw, ch) => fill(x, y, cw, ch, [0, 0, 0, 0]),
    fillRect(x, y, cw, ch) { fill(x, y, cw, ch, [...this.fillStyle.match(/\d+/g).map(Number), 255]); },
    putImageData(image, x, y) { puts++; for (let v = 0; v < image.height; v++) data.set(image.data.subarray(v * image.width * 4, (v + 1) * image.width * 4), ((y + v) * w + x) * 4); }};
  return {get width() { return w; }, set width(v) { w = v; wipe(); }, get height() { return h; }, set height(v) { h = v; wipe(); },
    getContext: () => context, get data() { return data; }, get puts() { return puts; }};
}
const image = (data, width, height) => ({data, width, height});
function scene(w, h) {
  const count = w * h, s = {n: {w, h}, view: 'terrain', sea: 62, water: true, shade: true, contours: true, surface: true, forests: true, oceanShown: true,
    heights: new Float32Array(count), depth: new Float32Array(count), materials: new Uint8Array(count * K), paintAlpha: new Float32Array(count),
    paintColors: new Uint8ClampedArray(count * 3), character: new Uint8Array(count).fill(128), beds: new Float32Array(count).fill(-1), forest: new Float32Array(count),
    grain: Float32Array.from({length: count}, (_, i) => Math.sin(i * 78.233) * 43758.5453 % 1 * 4)};
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    s.heights[i] = x < 140 ? 80 + 14 * Math.sin(x * .13) * Math.cos(y * .1) : 44;
    if (x > 20 && x < 60 && y > 100 && y < 150) s.forest[i] = .8;
  }
  s.settle = () => { for (let i = 0; i < count; i++) s.depth[i] = Math.max(0, 62 - s.heights[i]); s.woodland = buildWoodland({n: s.n, heights: s.heights, forest: s.forest, sea: 62, riverWater: null, paths: null}); };
  s.settle();
  return s;
}
const fresh = s => { const a = canvas(), b = canvas(); createMapPicture(a, b, image).draw(s); return [a, b]; };
const alike = (ground, woods, s, note) => {
  const [a, b] = fresh(s);
  for (const [x, y, name] of [[ground, a, 'ground'], [woods, b, 'woods']]) { let n = 0; for (let i = 0; i < y.data.length; i++) if (x.data[i] !== y.data[i]) n++; assert.equal(n, 0, note + ' ' + name); }
};

test('a stroke draws only around itself and leaves the same picture as drawing it all', () => {
  const s = scene(260, 200), ground = canvas(), woods = canvas(), picture = createMapPicture(ground, woods, image);
  picture.draw(s);
  const before = ground.puts;
  for (let step = 0; step < 4; step++) {
    const box = {x0: 40 + step * 9, y0: 90, x1: 60 + step * 9, y1: 112};
    for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
      const i = y * 260 + x; s.heights[i] += 12; s.forest[i] = step % 2 ? .9 : 0;
      if (step === 2) { s.materials[i * K + MATERIAL_IDS.indexOf(8)] = 255; s.paintAlpha[i] = 1; }
    }
    s.settle();
    const drawn = picture.draw(s, box);
    assert.ok(drawn.x1 - drawn.x0 <= 62 && drawn.x0 >= box.x0 - 21, JSON.stringify(drawn));
    alike(ground, woods, s, 'step ' + step);
  }
  assert.equal(ground.puts, before + 4);
});

test('asked for the whole map, it draws only tiles that differ', () => {
  const s = scene(260, 200), ground = canvas(), woods = canvas(), picture = createMapPicture(ground, woods, image);
  picture.draw(s);
  assert.equal(picture.draw(s), null, 'nothing changed');
  s.heights[100 * 260 + 100] += 20; s.settle();
  const drawn = picture.draw(s);
  assert.deepEqual(drawn, {x0: 64, y0: 64, x1: 128, y1: 128});
  alike(ground, woods, s, 'one cell');
  s.contours = false; picture.draw(s); alike(ground, woods, s, 'without contours');
  s.view = 'parchment'; picture.draw(s); alike(ground, woods, s, 'parchment');
  s.view = 'biome'; picture.draw(s); alike(ground, woods, s, 'biome');
  s.view = 'terrain'; picture.draw(s); alike(ground, woods, s, 'back again');
});

test('the ground under deep water is drawn once the water is hidden or gone', () => {
  const s = scene(260, 200), ground = canvas(), woods = canvas(), picture = createMapPicture(ground, woods, image);
  picture.draw(s);
  s.oceanShown = s.water = false; picture.draw(s); alike(ground, woods, s, 'water hidden');
  s.oceanShown = s.water = true; picture.draw(s);
  for (let y = 70; y < 90; y++) for (let x = 200; x < 220; x++) s.heights[y * 260 + x] = 75;
  s.settle(); picture.draw(s, {x0: 200, y0: 70, x1: 220, y1: 90});
  const at = (80 * 4 * 1040 + 210 * 4) * 4, [a] = fresh(s);
  assert.deepEqual([...ground.data.subarray(at, at + 4)], [...a.data.subarray(at, at + 4)]);
});
