import test from 'node:test';
import assert from 'node:assert/strict';
import * as water from '../water-dropper.mjs';

test('a drop fills connected low ground at one surface level without carving',()=>{
  const n=8, bed=new Float32Array(n*n).fill(80), seed=3*n+3;
  bed[seed]=40;bed[seed+1]=42;bed[seed+n]=30;bed[seed+2]=44;
  const before=bed.slice(), field=new Float32Array(n*n).fill(-1);
  const fill=water.createBasinFill(n);
  assert.ok(fill(bed,seed,44,field));
  assert.equal(field[seed],44);
  assert.equal(field[seed+1],44);
  assert.equal(field[seed+n],44);
  assert.equal(field[seed+2],-1);
  assert.deepEqual(bed,before);
});

test('a drop in an open drainage path leaves the water field untouched',()=>{
  const n=8, bed=new Float32Array(n*n).fill(80), field=new Float32Array(n*n).fill(-1);
  for(let x=0;x<5;x++)bed[3*n+x]=40;
  assert.equal(water.createBasinFill(n)(bed,3*n+4,45,field),false);
  assert.ok(field.every(v=>v===-1));
});

test('a fill tells which cells it reached, and stops where the basin opens to the sea', async () => {
  await import('./support/app-modules.mjs');
  const {createBasinFill: create} = await import('../app/lw/water-dropper.mjs');
  const size = 40, bed = new Float32Array(size * size).fill(80), at = (x, y) => y * size + x;
  for (let y = 10; y < 15; y++) for (let x = 10; x < 15; x++) bed[at(x, y)] = 60;
  const fill = create(size);
  assert.equal(fill(bed, at(12, 12), 70), true);
  assert.deepEqual([...fill.reached()].sort((a, b) => a - b), Array.from({length: 25}, (_, k) => at(10 + k % 5, 10 + (k / 5 | 0))));
  for (let x = 15; x < 30; x++) bed[at(x, 12)] = 60;
  let asked = 0;
  assert.equal(fill(bed, at(12, 12), 70, null, at(12, 12), i => { asked++; return i % size === 20; }), false);
  assert.ok(fill.reached().every(i => i % size <= 21) && asked > 0);
});
