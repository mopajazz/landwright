import test from 'node:test';
import assert from 'node:assert/strict';
import {coastStroke,LAND_RISE,SEA_DROP} from '../app/lw/pocket-coast.mjs';
const N=128,SEA=62,at=(x,y)=>y*N+x;
const flat=h=>new Float32Array(N*N).fill(h);
function draw(before,path,{r=12,remove=false}={}){
  const s=coastStroke(before,N,SEA,remove),out=before.slice();
  for(let i=0;i<path.length;i++)s.add(path[Math.max(0,i-1)],path[i],r);
  s.apply(out);return out;
}
const sea=flat(SEA-SEA_DROP),line=[{x:40,y:64},{x:88,y:64}];

test('drawn land has a level top, a beach and shallows that deepen away from it',()=>{
  const a=draw(sea,line);
  assert.equal(a[at(64,64)],SEA+LAND_RISE);
  const column=Array.from({length:60},(_,i)=>a[at(64,64-i)]);
  for(let i=1;i<60;i++)assert.ok(column[i]<=column[i-1]+1e-4,`no bump at ${i}`);
  const beach=column.filter(h=>h>SEA&&h<SEA+4).length,shallow=column.filter(h=>h<SEA&&h>SEA-8).length;
  assert.ok(beach>=2,`beach ${beach}`);assert.ok(shallow>=5,`shallows ${shallow}`);
  assert.equal(column[59],SEA-SEA_DROP,'open sea is untouched');
  for(let i=1;i<60;i++)assert.ok(column[i-1]-column[i]<3.5,'no cliff');
});
test('scribbling back and forth fills level ground, with no ridges between passes',()=>{
  const path=[];for(let y=40;y<=88;y+=12)path.push({x:36,y},{x:92,y});
  const a=draw(sea,path);
  for(let y=48;y<=80;y++)for(let x=48;x<=80;x++)assert.equal(a[at(x,y)],SEA+LAND_RISE);
});
test('land drawn onto a coast joins without a leftover beach or dip',()=>{
  const first=draw(sea,line),a=draw(first,[{x:40,y:80},{x:88,y:80}]);
  for(let y=60;y<=84;y++)assert.ok(a[at(64,y)]>SEA+LAND_RISE-.5,`row ${y}: ${a[at(64,y)]}`);
});
test('adding land never lowers hills or reefs',()=>{
  const before=sea.slice();before[at(64,64)]=120;before[at(64,30)]=60;
  const a=draw(before,line);
  for(let i=0;i<a.length;i++)assert.ok(a[i]>=before[i]);
});
test('removing land leaves a beach on what remains and open sea in the middle of a wide cut',()=>{
  const land=flat(SEA+LAND_RISE),path=[];for(let y=30;y<=98;y+=10)path.push({x:30,y},{x:98,y});
  const a=draw(land,path,{remove:true});
  assert.equal(a[at(64,64)],SEA-SEA_DROP);
  assert.equal(a[at(64,2)],SEA+LAND_RISE);
  const column=Array.from({length:64},(_,i)=>a[at(64,64-i)]);
  assert.ok(column.filter(h=>h>SEA&&h<SEA+4).length>=2);
  for(let i=1;i<64;i++)assert.ok(column[i]-column[i-1]<3.5&&column[i]>=column[i-1]-1e-4);
});
test('removing never fills a trench, and leaves water outside the brush alone',()=>{
  const before=flat(SEA+LAND_RISE);for(let y=0;y<N;y++)for(let x=60;x<68;x++)before[at(x,y)]=22;
  before[at(64,110)]=58;
  const a=draw(before,line,{remove:true});
  for(let i=0;i<a.length;i++)assert.ok(a[i]<=before[i]);
  assert.equal(a[at(64,64)],22);assert.equal(a[at(64,110)],58);
});
test('the smallest brush still makes dry land, and the map edge is safe',()=>{
  const a=draw(sea,[{x:30,y:30}],{r:2});assert.ok(a[at(30,30)]>SEA);
  const b=draw(sea,[{x:0,y:0},{x:127,y:127}]);assert.ok(b.every(Number.isFinite));
});
test('removing where there is only open sea counts as no change',()=>{
  const s=coastStroke(sea,N,SEA,true),out=sea.slice();s.add(line[0],line[1],12);
  assert.equal(s.apply(out),false);assert.deepEqual(out,sea);
});
