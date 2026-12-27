// Each part of Studio that changes the map says where it did, so that only that
// part has to be drawn again.
import './support/app-modules.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {openStudio} from './support/studio.mjs';
const {createRelief} = await import('../app/lw/relief.mjs');
const {createWaterField, writeWater} = await import('../app/lw/water-field.mjs');
const {settleSuspended} = await import('../app/lw/erosion.mjs');

test('ground in motion reports only the cells still moving', () => {
  const n = {w: 100, h: 60}, bed = new Float32Array(6000).fill(70), relief = createRelief(n);
  const raise = (x0, y0) => { const t = relief.begin(bed); for (let y = y0; y < y0 + 4; y++) for (let x = x0; x < x0 + 4; x++) t[y * 100 + x] = 90; relief.touch(x0, y0, x0 + 3, y0 + 3); };
  raise(10, 10);
  assert.deepEqual(relief.step(bed, 16), {x0: 10, y0: 10, x1: 13, y1: 13});
  for (let k = 0; k < 40; k++) relief.step(bed, 16);
  raise(80, 40);
  relief.step(bed, 16);
  for (let k = 0; k < 40; k++) relief.step(bed, 16);
  assert.equal(relief.active, true);
  const late = relief.step(bed, 16);
  assert.ok(late.x0 >= 80 && late.y0 >= 40, 'the first spot has come to rest: ' + JSON.stringify(late));
  for (let k = 0; k < 80; k++) relief.step(bed, 16);
  assert.equal(relief.active, false);
  assert.equal(bed[10 * 100 + 10], 90); assert.equal(bed[40 * 100 + 80], 90);
});

test('landing the ground at once reports where it lay', () => {
  const n = {w: 100, h: 60}, bed = new Float32Array(6000).fill(70), relief = createRelief(n);
  assert.equal(relief.flush(bed), null);
  relief.begin(bed)[20 * 100 + 30] = 95; relief.touch(30, 20, 30, 20);
  assert.deepEqual(relief.flush(bed), {x0: 30, y0: 20, x1: 30, y1: 20});
  assert.equal(bed[20 * 100 + 30], 95);
});

test('water can be drawn for one box and leaves the rest alone', () => {
  const n = {w: 64, h: 48}, bed = Float32Array.from({length: 64 * 48}, (_, i) => 50 + (i % 64) * .4), field = createWaterField(n, {sea: 62});
  field.fillSea(bed);
  const all = new Uint8ClampedArray(64 * 48 * 4), part = all.slice(), top = new Float32Array(64 * 48), some = top.slice().fill(-1);
  assert.equal(writeWater(bed, field, bed, all, top, {sea: 62}), true);
  const box = {x0: 5, y0: 7, x1: 40, y1: 20};
  assert.equal(writeWater(bed, field, bed, part, some, {sea: 62, w: 64, box}), true);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) {
    const i = y * 64 + x, inside = x >= 5 && x < 40 && y >= 7 && y < 20;
    assert.equal(part[i * 4 + 3], inside ? all[i * 4 + 3] : 0); assert.equal(some[i], inside ? top[i] : -1);
  }
});

test('mud that drops out of the water reports where it landed', () => {
  const bed = new Float32Array(200).fill(50), field = {w: 20, h: 10, sediment: new Float32Array(200), carrying: true};
  assert.equal(settleSuspended(bed, field, {sea: 62}), null);
  field.sediment[3 * 20 + 4] = 1; field.sediment[6 * 20 + 9] = 2;
  assert.deepEqual(settleSuspended(bed, field, {sea: 62}), {x0: 4, y0: 3, x1: 10, y1: 7});
  assert.equal(bed[6 * 20 + 9], 52);
});

test('the map can be made into a picture again when no water has moved since',async()=>{
  const studio=await openStudio();
  await studio.fresh('land');
  const shift={shiftKey:true};
  studio.press(1,64,shift);studio.move([1,64],[60,64],shift);studio.lift(60,64,shift);studio.turn(9000);
  assert.ok(studio.app.waterDepth().some(d=>d>1),'there is sea to draw');
  for(let i=0;i<2;i++)assert.equal(studio.app.mapPicture(200).width,200);
});
