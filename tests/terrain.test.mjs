import {test} from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {finishSeaCut}=await import('../app/lw/terrain.mjs');
const {flattenGround,raiseGround}=await import('../app/lw/brush-shapes.mjs');

test('finishSeaCut deepens only freshly lowered cells that stopped just above sea level',()=>{
 const pre=Float32Array.from([70,70,70,62.1,62.1,70]),a=Float32Array.from([62.1,62.4,61,62.1,62.05,70]);
 assert.equal(finishSeaCut(a,pre,{sea:62,margin:.25,floor:20}),2);
 assert.deepEqual(Array.from(a,v=>Math.round(v*100)/100),[61.85,62.4,61,62.1,61.85,70]);
 const high=Float32Array.from([62.1]);finishSeaCut(high,Float32Array.from([70]),{sea:62,floor:70});
 assert.equal(high[0],Math.fround(62.1),'the floor wins');
});

test('Square works as strongly as the round brush along its axes, and reaches its corners',()=>{
 const n=32,at=(x,y)=>y*n+x;
 for(const kind of ['soft','sharp'])for(const tool of ['raise','flatten']){
  const [round,square]=[false,true].map(square=>{
   const heights=new Float32Array(n*n).fill(80),brush={kind,square},p={x:16,y:16};
   if(tool==='raise')raiseGround(heights,n,p,8,{brush,push:40,pre:heights.slice(),floor:20,ceiling:190});
   else flattenGround(heights,n,p,8,{brush,push:40,target:120});
   return heights;
  });
  for(let x=8;x<=24;x++)assert.equal(round[at(x,16)],square[at(x,16)],`${kind} ${tool} at ${x}`);
  assert.equal(round[at(22,22)],80,'a round brush leaves the corner alone');
  assert.ok(square[at(22,22)]>80,'a square one does not');
  assert.equal(square[at(24,24)],80,'and stops at its edge');
 }
});
