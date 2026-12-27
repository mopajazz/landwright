import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStudio} from './support/studio.mjs';
const {settleRough}=await import('lw/rough-relief.mjs');
const {sculpt}=await import('lw/strokes.mjs');
const {brushPicture}=await import('lw/brush-pictures.mjs');
const s=await openStudio();

test('Rough only works inside the dab, on either side of the bed, on a rectangular map',()=>{
 const w=147,h=95,n={w,h},pre=new Float32Array(w*h).fill(80);
 for(const tool of ['raise','lower']){
  const a=pre.slice(),stroke={pre,tool,brush:{kind:'rough'},r:34,strength:86,floor:20,ceiling:190,touched:new Uint8Array(a.length)};
  sculpt(a,n,stroke,{x:58,y:0},1,{x:0,y:0});
  const dir=tool==='raise'?1:-1;
  a[60*w+10]+=dir*8; // unrelated change in the same rectangle
  const before=a.slice();
  settleRough(a,n,stroke,{x0:0,y0:0,x1:96,y1:65});
  assert.ok(a.some((z,i)=>z!==before[i]));
  for(let i=0;i<a.length;i++){
   if(!stroke.touched[i])assert.equal(a[i],before[i]);
   assert.ok(dir*(a[i]-pre[i])>=0&&dir*(before[i]-a[i])>=0);
  }
 }
});
test('Only Rough Raise and Lower pictures change',()=>{
 for(const kind of ['rough','soft','sharp','scattered'])for(const tool of ['raise','lower','flatten','paint']){
  const args={kind,tool,color:tool==='paint'?[180,92,77]:null};
  const old=brushPicture(124,76,args),now=brushPicture(124,76,{...args,finish:settleRough});
  assert.equal(now.some((v,i)=>v!==old[i]),kind==='rough'&&['raise','lower'].includes(tool));
 }
});
test('Studio commits Rough once, restores it exactly, and keeps the same four choices',async()=>{
 await s.newMap();
 assert.deepEqual([...s.doc.querySelectorAll('[data-brush]')].map(b=>b.dataset.brush),['soft','sharp','rough','scattered']);
 for(const straight of [false,true]){
  s.tool('raise');s.brush('rough',{straight});s.set('size',64);s.set('strength',95);
  const initial=s.state();
  s.press(36,64);s.move([36,64],[91,64],{ms:125});s.turn();
  const live=s.ground();
  s.lift(91,64);s.turn();
  const done=s.state();
  assert.ok(done.heights.some((v,i)=>v<live.heights[i]-.1));
  assert.ok(done.heights.every((v,i)=>v>=80&&(v===80||Math.abs((i>>7)-64)<=32)));
  assert.deepEqual(done.paint,initial.paint);
  s.undo();assert.deepEqual(s.state().heights,initial.heights);
  s.$('redo').click();assert.deepEqual(s.state().heights,done.heights);
  s.undo();
 }
});
test('Paint never steers Rough and a lowered shoreline undoes in one step',async()=>{
 await s.newMap();
 const blank=s.state();
 const cut=()=>{
  s.tool('lower');s.brush('rough');s.set('size',58);s.set('strength',95);
  s.press(36,64);s.move([36,64],[91,64],{ms:140});s.lift(91,64);s.turn();
  return s.state();
 };
 const first=cut();
 assert.ok(first.heights.some(v=>v<62));
 s.undo();assert.deepEqual(s.state().heights,blank.heights);
 s.tool('paint');s.brush('soft');s.set('size',40);
 s.press(65,64);s.lift(65,64);s.turn();
 const painted=s.state();
 assert.notDeepEqual(painted.paintAlpha,blank.paintAlpha);
 const again=cut();
 assert.deepEqual(again.heights,first.heights);
 assert.deepEqual(again.paintAlpha,painted.paintAlpha);
});
