import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {drawShore,shoreScale}=await import('lw/shorelight.mjs');
const {writeWater}=await import('lw/water-field.mjs');

function lake(w=7,h=4){
 const scale=shoreScale(w,h),array=v=>new Float32Array(w*h).fill(v);
 return {bed:array(58),base:array(58),wet:array(0),sea:62,inland:true,
  field:{depth:array(4),speed:array(0),sediment:array(0)},w,scale,
  box:{x0:0,y0:0,x1:w,y1:h},rgba:new Uint8ClampedArray(4*w*h*scale*scale)};
}
test('Bank coverage respects dry crossings, hidden inland water, damp ground and raised paths',()=>{
 const a=lake();a.inland=false;
 a.field.depth[1]=0;a.bed[2]=70;a.base[3]=65;a.field.depth[4]=0;a.wet[4]=.5;
 const old=new Uint8ClampedArray(4*a.bed.length);
 writeWater(a.bed,a.field,a.base,old,null,a);
 drawShore(a);
 for(let i=0;i<5;i++)assert.equal(a.rgba[8*i+3]>0,old[4*i+3]>0);
 assert.equal(a.rgba[35],60);
 assert.ok(a.rgba[7]<a.rgba[3]);
});
test('Depth, sediment and moving water change colour without changing field or ground',()=>{
 const a=lake();a.field.depth[1]=30;a.field.sediment[2]=1;a.field.speed[3]=1.5;
 const before=structuredClone(a);drawShore(a);
 assert.ok(a.rgba[1]>a.rgba[9]);
 assert.ok(a.rgba[16]>a.rgba[0]);
 assert.ok(a.rgba[24]>a.rgba[0]);
 assert.deepEqual({...a,rgba:before.rgba},before);
});
for(const [w,h,scale] of [[256,256,2],[385,193,1]]){
 test('Local bank edits match full redraw at '+w+' × '+h,()=>{
  const a=lake(w,h);assert.equal(a.scale,scale);drawShore(a);
  for(const [x,y] of [[0,0],[15,18],[w-1,h-1]]){
   a.field.depth[y*w+x]=0;
   drawShore({...a,box:{x0:x,y0:y,x1:x+1,y1:y+1}});
  }
  const rgba=new Uint8ClampedArray(a.rgba.length);drawShore({...a,rgba});
  assert.deepEqual(a.rgba,rgba);
 });
}
