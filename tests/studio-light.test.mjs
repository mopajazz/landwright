import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
import {openStudio} from './support/studio.mjs';
const {bakeLight}=await import('lw/ground-light.mjs');

test('Low sun starts off, switches independently of project history, and respects Hill shading',async()=>{
 const studio=await openStudio(),{$,state,turn,settle}=studio;
 await settle();turn(250);
 const original=JSON.stringify(state()),button=$('low-sun');
 assert.equal(button.getAttribute('aria-pressed'),'false');
 button.click();turn(250);
 assert.equal(button.getAttribute('aria-pressed'),'true');
 assert.equal(JSON.stringify(state()),original);
 $('shade').click();turn(250);assert.ok(button.disabled);
 $('shade').click();turn(250);assert.ok(!button.disabled);
 button.click();turn(250);assert.equal(button.getAttribute('aria-pressed'),'false');
 // Replay the same stroke on fresh worlds with the two lighting choices.
 let baseline;
 for(const enabled of [false,true]){
  await studio.newMap({w:256});
  if(enabled)button.click();
  turn(150);studio.tool('raise');studio.press(64,125);
  studio.move([64,125],[184,125],{ms:400});studio.lift(184,125);turn(150);
  const bed=studio.ground().heights;
  assert.ok(bed.some(h=>h>80));
  if(enabled)assert.deepEqual(bed,baseline);
  else baseline=bed;
 }
 button.click();studio.undo();turn(100);
 assert.ok(studio.ground().heights.every(v=>v===80));
});

test('multiple brush edits defer casts and occlusion until settling, including grid edges',()=>{
 const n=256,bed=Float32Array.from({length:n*n},(_,i)=>85+12*Math.sin(i*.019)),cache={};
 bakeLight(bed,n,cache);
 for(const edits of [[0,1,257],[34556,34557,34559],[65535,65534]]){
  const shadows=cache.shadow.slice(),ao=cache.ao.slice();
  for(const i of edits){
   bed[i]+=85;
   const pass=bakeLight(bed,n,cache,undefined,{defer:true});
   assert.ok(pass.deferred);assert.ok(pass.box.x1-pass.box.x0<=2);
   assert.deepEqual(cache.shadow,shadows);assert.deepEqual(cache.ao,ao);
  }
  const before=bed.slice(),pass=bakeLight(bed,n,cache);
  assert.deepEqual(bed,before);
  assert.deepEqual(pass.light,bakeLight(bed,n).light);
  assert.equal(bakeLight(bed,n,cache).box,null);
 }
});
test('a raised ridge shades distant level ground without changing the bed',()=>{
 const n=256,bed=new Float32Array(n*n).fill(80),i=128*n+128;
 const level=bakeLight(bed,n).light[i];
 for(let y=80;y<160;y++)bed[y*n+118]=190;
 const before=bed.slice();
 assert.ok(bakeLight(bed,n).light[i]<level);
 assert.deepEqual(bed,before);
});
