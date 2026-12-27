// Studio's map is one large world. A file holds the part of it that is in use.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {WORLD, placeProject, cutProject, moveSeabed, drawnBeyond, placesBeyond} = await import('../app/lw/studio-world.mjs');
const {createKeeper} = await import('../app/lw/map-history.mjs');
const {normalizeProject} = await import('../app/lw/editor.mjs');
const {MATERIAL_IDS} = await import('../app/lw/material-paint.mjs');
const {verticalScale} = await import('../app/lw/terrain3d.mjs');
const K = MATERIAL_IDS.length;

// An island in a small map, with one of everything that has a place.
function island(w = 100, h = 80, sea = 62) {
  const cells = w * h, at = (x, y) => y * w + x;
  return {version: 11, width: w, height: h, size: w, name: 'Isle', sea, floor: 20, ceiling: 190, water: true, shade: true,
    heights: Array.from({length: cells}, (_, i) => Math.round((sea - 14 + 40 * Math.max(0, 1 - Math.hypot(i % w - w / 2, (i / w | 0) - h / 2) / 30)) * 1000) / 1000),
    paint: Array.from({length: cells}, (_, i) => i === at(50, 40) ? 3 : 0), paintAlpha: Array.from({length: cells}, (_, i) => i === at(50, 40) ? 1 : 0),
    paintColors: Array(cells * 3).fill(0), forest: Array.from({length: cells}, (_, i) => i === at(52, 41) ? .5 : 0), surfaceMaterials: '',
    routes: [{type: 'path', width: 4, opacity: 1, material: 2, points: [{x: 40, y: 40}, {x: 60, y: 41}]}],
    marks: [{type: 'tree', x: 45.5, y: 39, size: 8, opacity: 1}], shapes: [{type: 'line', x1: 30, y1: 30, x2: 50, y2: 44, color: '#aa0000', width: 2, opacity: 1, filled: false, points: []}],
    springs: [[at(48, 38), 20]], waterDrops: [{cell: at(51, 40), level: 90}], pouredWater: [[at(49, 40), .5]]};
}

test('a map goes into the middle of the world and comes out exactly as it was', () => {
  for (const [w, h] of [[100, 80], [256, 256], [128, 200]]) {
    const project = normalizeProject(island(w, h)), placed = placeProject(project);
    assert.equal(placed.heights.length, WORLD * WORLD);
    assert.deepEqual(placed.home, {x: 384 - (w >> 1), y: 384 - (h >> 1), w, h});
    const out = cutProject(placed);
    for (const key of ['width', 'height', 'heights', 'paint', 'paintAlpha', 'paintColors', 'forest', 'routes', 'marks', 'shapes', 'springs', 'waterDrops', 'pouredWater'])
      assert.deepEqual(out[key], project[key], key);
    assert.equal(out.world, undefined, 'nothing new in the file');
    assert.deepEqual(normalizeProject(out).heights, project.heights);
  }
});

test('hills keep the height they were made with, and patterns their place', () => {
  const placed = placeProject(normalizeProject(island(200, 140)));
  assert.equal(verticalScale(placed.grid), verticalScale({w: 200, h: 140}));
  assert.deepEqual([placed.grid.w, placed.grid.h, placed.grid.x, placed.grid.y], [WORLD, WORLD, -284, -314]);
});

test('land that ran into the old edge goes on into a coast, and then open sea', () => {
  const project = island(100, 80); project.heights.fill(75);
  const {heights, home, open} = placeProject(normalizeProject(project)), row = (home.y + 40) * WORLD;
  assert.equal(open, 44);
  assert.ok(heights[row + home.x - 2] > 62, 'still land just outside');
  assert.equal(heights[row + home.x - 70], 44);
  assert.equal(heights[0], 44); assert.equal(heights[WORLD * WORLD - 1], 44);
});

test('once something lies beyond the old edge, all of it is saved with its place', () => {
  const placed = placeProject(normalizeProject(island())), i = 300 * WORLD + 120;
  placed.heights[i] = 80; placed.paint[i] = 5; placed.paintAlpha[i] = 1; placed.surfaceMaterials[i * K + MATERIAL_IDS.indexOf(5)] = 255;
  placed.routes = [...placed.routes, {type: 'path', width: 4, opacity: 1, material: 2, points: [{x: 110, y: 290}, {x: 400, y: 300}]}];
  const file = JSON.parse(JSON.stringify(cutProject({...placed, beyond: true}))), again = placeProject(normalizeProject(file));
  assert.ok(file.width < WORLD && file.heights.length === file.width * file.height);
  for (const key of ['heights', 'paint', 'paintAlpha', 'paintColors', 'forest', 'surfaceMaterials', 'surfaceCharacter', 'routes', 'marks', 'shapes', 'springs', 'waterDrops', 'pouredWater', 'home', 'open', 'grid'])
    assert.deepEqual(again[key], placed[key], key);
  assert.equal(again.beyond, true);
});

test('a map that fills the whole world can be saved and opened', () => {
  const placed = placeProject(normalizeProject(island()));
  for (const i of [5 * WORLD + 5, 760 * WORLD + 762]) placed.heights[i] = 70;
  const file = cutProject({...placed, beyond: true});
  assert.deepEqual(placeProject(normalizeProject(file)).heights, placed.heights);
});

test('a file with a wrong place in the world is refused', () => {
  const placed = placeProject(normalizeProject(island())); placed.heights[100 * WORLD + 100] = 70;
  const file = cutProject({...placed, beyond: true});
  for (const world of [{...file.world, x: 700}, {...file.world, open: 900}, {...file.world, home: {x: 0, y: 0, w: 9000, h: 2}}, {...file.world, y: .5}, 7])
    assert.throws(() => normalizeProject({...file, world}), /Invalid project/);
  assert.throws(() => normalizeProject({...island(), width: 800, size: 800}), /Invalid project/);
});

test('the bottom of the sea moves with the sea, and back', () => {
  const placed = placeProject(normalizeProject(island())), was = placed.heights.slice();
  for (const to of [40, 100]) {
    const moved = moveSeabed(was, 62, to);
    assert.equal(moved[0], to - 18);
    let high = 0, most = 0;
    for (let i = 0; i < was.length; i++) { if (was[i] > Math.max(44, to - 18) + 10) { high++; assert.equal(moved[i], was[i]); } }
    const back = moveSeabed(moved, to, 62);
    for (let i = 0; i < was.length; i++) most = Math.max(most, Math.abs(back[i] - was[i]));
    assert.ok(most < .001, 'comes back: ' + most); assert.equal(back[0], 44);
  }
});

test('undo keeps blocks that did not change only once and puts back exactly what was there', () => {
  const n = {w: 200, h: 130}, a = {heights: new Float32Array(26000).fill(44), paint: new Uint8Array(26000), colours: new Uint8ClampedArray(78000)};
  const keeper = createKeeper(n, {heights: 1, paint: 1, colours: 3}), first = keeper.keep(a);
  assert.equal(keeper.restore(first, a), null, 'nothing to put back');
  a.heights[70 * 200 + 140] = 90; a.colours[3 * (129 * 200 + 199) + 2] = 7;
  const second = keeper.keep(a);
  assert.equal(first.heights.filter((b, i) => b !== second.heights[i]).length, 1);
  assert.equal(first.paint, second.paint);
  const now = {heights: a.heights.slice(), colours: a.colours.slice()};
  assert.deepEqual(keeper.restore(first, a), {x0: 128, y0: 64, x1: 200, y1: 130});
  assert.ok(a.heights.every(v => v === 44) && a.colours.every(v => v === 0));
  keeper.restore(second, a);
  assert.deepEqual(a.heights, now.heights); assert.deepEqual(a.colours, now.colours);
});

test('drawing beyond the old edge is noticed, drawing within it is not', () => {
  const placed = placeProject(normalizeProject(island())), layers = {heights: 1, paint: 1}, keeper = createKeeper(placed.grid, layers), start = keeper.keep(placed);
  const {home} = placed, changed = () => drawnBeyond(start, placed, home, layers);
  assert.equal(changed(), false);
  placed.heights[home.y * WORLD + home.x] = 80; assert.equal(changed(), false);
  placed.heights[home.y * WORLD + home.x - 1] = 80; assert.equal(changed(), true);
  placed.heights[home.y * WORLD + home.x - 1] = start.heights[Math.floor(home.y / 64) * 13 + Math.floor((home.x - 1) / 64)][(home.y % 64) * 64 + (home.x - 1) % 64];
  assert.equal(changed(), false);
  placed.paint[10] = 1; assert.equal(changed(), true);
});

test('roads and other things beyond the old edge count too', () => {
  const placed = placeProject(normalizeProject(island())), spot = 10 * WORLD + 10;
  assert.equal(placesBeyond(placed, placed.home), false);
  const more = {routes: {type: 'path', points: [{x: 5, y: 5}]}, marks: {x: 5, y: 400}, shapes: {x1: 390, y1: 390, x2: 700, y2: 390, points: []}, springs: [spot, 1], waterDrops: {cell: spot}, pouredWater: [spot, 1]};
  for (const key in more) assert.equal(placesBeyond({...placed, [key]: [...placed[key], more[key]]}, placed.home), true, key);
});
