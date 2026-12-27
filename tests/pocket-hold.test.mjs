import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {holdAmount}=await import('../app/lw/sculpt.mjs');
const {scaledStrength,strengthStroke}=await import('./support/earlier-brushes.mjs');

test('a press that has not moved starts building almost at once',()=>{
  assert.equal(holdAmount({start:0},40,16),0);
  assert.ok(holdAmount({start:0},200,16)>0);
});
test('a moving brush keeps building',()=>{
  assert.ok(holdAmount({start:0,dragged:true,moved:980},1000,16)>0);
});
test('lifting three fingers leaves the button down briefly; that must not build a lump',()=>{
  for(const pause of [150,400,650])assert.equal(holdAmount({start:0,dragged:true,moved:1000},1000+pause,16),0);
  assert.ok(holdAmount({start:0,dragged:true,moved:1000},1800,16)>0,'a real hold after a drag builds');
});
test('a straight line builds up while the pointer rests, never while it is being aimed',()=>{
  const aimed={start:0,dragged:true,moved:1000,line:true};
  assert.equal(holdAmount(aimed,1010,16),0,'still moving');
  for(const pause of [150,400,650])assert.equal(holdAmount(aimed,1000+pause,16),0,'three fingers just lifted from a Mac');
  assert.ok(holdAmount(aimed,1800,16)>0,'at rest');
  assert.ok(holdAmount({start:0,line:true},200,16)>0,'a press that has not moved');
});
test('a stalled frame cannot jump the land',()=>{
  assert.equal(holdAmount({start:0},5000,4000),holdAmount({start:0},5000,250));
});
test('holding Raise at the default makes a hill in a second and stops at the height limit',()=>{
  const n=64,a=new Float32Array(n*n).fill(84),pre=a.slice(),c=32*n+32;
  const run=seconds=>{for(let t=0;t<seconds*60;t++)strengthStroke(a,n,32,32,12,{dir:1,strength:scaledStrength(45,12,holdAmount({start:-1000},0,1000/60)),pre,floor:20,ceiling:190});};
  run(1);const one=a[c]-84;assert.ok(one>18&&one<32,`rose ${one}`);
  run(20);assert.ok(a[c]<=190&&a[c]>180,`top ${a[c]}`);
});
