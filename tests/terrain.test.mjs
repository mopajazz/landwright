import {test} from 'node:test';
import assert from 'node:assert/strict';
const {generate,stroke,strengthStroke}=await import('../terrain.mjs');
test('generation is deterministic and contains land and sea',()=>{let a=generate(128,42),b=generate(128,42);assert.deepEqual(a,b);assert.ok(a.some(h=>h<62));assert.ok(a.some(h=>h>140));});
test('brush raises locally and respects map bounds',()=>{let a=new Float32Array(64*64).fill(100);stroke(a,64,32,32,8,10,'raise');assert.ok(a[32*64+32]>100);assert.equal(a[0],100);stroke(a,64,0,0,8,10,'lower');assert.ok(a[0]<100);assert.ok(a.every(Number.isFinite));});
test('smoothing reduces a spike without touching distant cells',()=>{let a=new Float32Array(32*32).fill(80);a[16*32+16]=200;stroke(a,32,16,16,5,5,'smooth');assert.ok(a[16*32+16]<200);assert.equal(a[0],80);});
test('flatten converges toward the target and elevation clamps',()=>{let a=new Float32Array(32*32).fill(100);stroke(a,32,16,16,5,10,'flatten',150);assert.ok(a[16*32+16]>100&&a[16*32+16]<150);for(let i=0;i<30;i++)stroke(a,32,0,0,8,30,'lower');assert.equal(a[0],0);});
test('Flatten preserves the outer map rim by default while grading nearby land',()=>{let n=64,a=new Float32Array(n*n).fill(20);for(let j=0;j<30;j++)stroke(a,n,2,32,15,3,'flatten',120);assert.equal(a[32*n],20);assert.ok(a[32*n+4]>20);assert.ok(a.slice(0,n).every(v=>v===20));});
test('boundary protection can be disabled for deliberate edge edits',()=>{let n=64,a=new Float32Array(n*n).fill(20);stroke(a,n,0,32,15,3,'flatten',120,{preserveBoundary:false});assert.ok(a[32*n]>20);});
test('flat grass starts perfectly level above water at every size',()=>{for(let n of[128,192,256]){let a=generate(n,12,{shape:'flat',relief:1.4});assert.equal(a.length,n*n);assert.ok(a.every(h=>h===80));}});
test('sculpting uses the selected brush footprint instead of always Soft Round',()=>{let soft=new Float32Array(32*32).fill(80),hard=soft.slice(),coast=soft.slice();stroke(soft,32,16,16,10,1,'raise');stroke(hard,32,16,16,10,1,'raise',100,{preset:'hard'});stroke(coast,32,16,16,10,1,'raise',100,{preset:'coast'});assert.equal(hard[16*32+24],81);assert.ok(soft[16*32+24]<hard[16*32+24]);assert.notDeepEqual(coast,soft);assert.equal(hard[0],80);});
test('finishSeaCut deepens only freshly lowered cells that stopped just above sea level',async()=>{const {finishSeaCut}=await import('../terrain.mjs');const pre=Float32Array.from([70,70,70,62.1,62.1,70]),a=Float32Array.from([62.1,62.4,61,62.1,62.05,70]);assert.equal(finishSeaCut(a,pre,{sea:62,margin:.25,floor:20}),2);assert.deepEqual(Array.from(a,v=>Math.round(v*100)/100),[61.85,62.4,61,62.1,61.85,70]);let high=Float32Array.from([62.1]);finishSeaCut(high,Float32Array.from([70]),{sea:62,floor:70});assert.equal(high[0],Math.fround(62.1),'the floor wins');});

test('square footprints preserve round Raise and Flatten response while reaching square corners',()=>{
 const n=32, at=(x,y)=>y*n+x;
 for(const [round,square] of [['hard','hard-square'],['soft','soft-square']]){
  for(const tool of ['raise','flatten']){
   const results=[round,square].map(preset=>{
    const heights=new Float32Array(n*n).fill(80);
    if(tool==='raise')strengthStroke(heights,n,16,16,8,{strength:40,preset});
    else stroke(heights,n,16,16,8,1.2,tool,120,{preset});
    return heights;
   });
   for(let x=8;x<=24;x++) assert.equal(results[0][at(x,16)],results[1][at(x,16)]);
   assert.equal(results[0][at(22,22)],80);
   assert.equal(results[1][at(22,22)],results[1][at(22,16)]);
   assert.ok(results[1][at(22,22)]>80);
   assert.equal(results[1][at(24,24)],80);
  }
 }
});
