// Studio's map has no edge: it grows as you draw, and the brush follows the zoom.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openStudio} from './support/studio.mjs';
const {WORLD} = await import('../app/lw/studio-world.mjs');
const studio = await openStudio(), {$, app, doc, fresh, height, lift, open, press, set, state, tool, turn, undo} = studio;
const dab = (x, y, more) => { press(x, y, more); turn(300); lift(x, y, more); turn(200); };
const beds = () => app.liveBed().slice(), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

test('land can be raised beyond the old edge', async () => {
  await fresh('raise');
  const before = height(-20, 64);
  dab(-20, 64);
  assert.ok(height(-20, 64) > before + 3);
  const file = state();
  assert.ok(file.width > 128); assert.deepEqual(file.world.home, {x: 320, y: 320, w: 128, h: 128});
});

test('until then the file stays as it was', async () => {
  await fresh('raise'); dab(64, 64);
  const file = state();
  assert.equal(file.world, undefined); assert.equal(file.width, 128); assert.equal(file.heights.length, 128 * 128);
});

test('undo takes back what was drawn beyond the edge, and redo returns it', async () => {
  await fresh('raise');
  const start = beds(), file = state(); dab(-20, 64);
  const after = beds(); undo(); turn(200);
  assert.ok(same(beds(), start)); assert.deepEqual(state(), file);
  $('redo').click(); turn(200);
  assert.ok(same(beds(), after)); assert.ok(state().world);
});

test('undo brings back paint, roads and settings along with the ground', async () => {
  await fresh('path'); dab(40, 40); tool('raise'); dab(80, 80); $('shade').click();
  const all = []; for (let i = 0; i < 3; i++) { all.push(state()); undo(); turn(100); }
  assert.ok(state().paint.every(v => !v)); assert.equal(state().shade, true);
  for (const file of all.reverse()) { $('redo').click(); turn(100); assert.deepEqual(state(), file); }
});

test('a map that grew opens again just as it was', async () => {
  await fresh('raise'); dab(-20, 64); tool('land'); dab(150, 30);
  const file = state(), ground = beds();
  await open(file);
  assert.deepEqual(state(), file); assert.ok(beds().every((v, i) => Math.abs(v - ground[i]) < .0006));
});

test('the brush keeps its size on screen when you zoom', async () => {
  const wide = async clicks => {
    await fresh('flatten'); set('target', 120); set('strength', 100); studio.brush('sharp');
    for (let i = 0; i < Math.abs(clicks); i++) $(clicks < 0 ? 'minus' : 'plus').click();
    // The middle of the window stays the middle of the map.
    const y = 64 + 4 / ((768 - 96) / 128); press(64, y); turn(50); lift(64, y); turn(100);
    const bed = beds(); let cells = 0; for (let x = 0; x < WORLD; x++) if (bed[384 * WORLD + x] > 81) cells++;
    return cells;
  };
  const usual = await wide(0), far = await wide(-3), near = await wide(3);
  assert.ok(Math.abs(usual - 24) <= 2, `${usual} cells at first`);
  assert.ok(Math.abs(far - 24 * 1.728) <= 3, `${far} cells from afar`);
  assert.ok(Math.abs(near - 24 / 1.728) <= 2, `${near} cells from close by`);
});

test('the map ends in a natural coast, and says so', async () => {
  await fresh('raise'); set('strength', 100); set('size', 120);
  // Zoomed out as far as it goes, the left edge of the world is in view.
  for (let i = 0; i < 20; i++) $('minus').click();
  const m = $('map'), scale = (768 - 96) / WORLD, x = 512 - 384.5 * scale + 6 * scale, y = 384 - 4;
  const point = type => m['on' + type](Object.assign(new studio.w.MouseEvent(type, {button: 0, clientX: x, clientY: y}), {pointerId: 1, pointerType: 'mouse'}));
  point('pointerdown'); turn(3000); point('pointerup'); turn(300);
  const bed = beds(); for (let row = 0; row < WORLD; row++) assert.ok(bed[row * WORLD] <= 44, 'the rim is open sea');
  assert.equal($('toast').textContent, 'That’s as far as this map goes');
});

test('the bottom of the sea moves with the sea', async () => {
  await fresh('raise');
  const start = beds(), corner = 0;
  assert.equal(start[corner], 44);
  $('sea').onpointerdown(); set('sea', 90); $('sea').dispatchEvent(new studio.w.Event('change')); turn(100);
  assert.equal(beds()[corner], 72); assert.ok(app.waterDepth()[corner] > 17);
  undo(); turn(100); assert.ok(same(beds(), start)); assert.equal($('sea').value, '62');
});

test('a picture shows the map as it was made, or all the land once it grew', async () => {
  await fresh('raise', {size: 128, shape: 'wide'});
  const plain = app.mapPicture(200); assert.equal(plain.width, 200); assert.equal(plain.height, Math.round(200 * 91 / 128));
  dab(60, 110);
  const grown = app.mapPicture(200); assert.ok(grown.height / grown.width > 91 / 128 + .02);
});

test('a new world asks for no size and no frame', async () => {
  $('new').click();
  assert.equal(doc.querySelector('[data-detail],[data-frame],#world-size'), null);
  assert.doesNotMatch($('newdialog').textContent, /\d+ × \d+|pixel|blocks/);
  doc.querySelector('[data-shape="flat"]').click(); $('newname').value = 'Mine'; $('newdialog').close('generate');
  await studio.settle(); turn(200);
  const file = state(); assert.equal(file.name, 'Mine'); assert.equal(file.width, 256); assert.ok(file.heights.every(z => z === 80));
  assert.doesNotMatch(doc.querySelector('main').textContent + doc.querySelector('footer').textContent, /\d+ × \d+/);
});

test('places are counted from where the map began', async () => {
  await fresh('raise'); studio.pointer('pointermove', 10.5, 20.5);
  assert.match($('coords').textContent, /X: 10\s+Z: 20/);
});
