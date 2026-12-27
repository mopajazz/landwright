import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {buildWoodland,renderWoodland}=await import('lw/forests.mjs');
const {renderEarthen}=await import('lw/earthen.mjs');
const {MATERIAL_IDS}=await import('lw/material-paint.mjs');

const n=80,cells=n*n,area={x0:25,x1:68,y0:13,y1:66};
const heights=Float32Array.from({length:cells},(_,i)=>110+12*Math.sin((i%n)/6)+Math.cos(i/n*.3)*5);
function compareCrop(full,crop){
 for(let y=0;y<crop.height;y++){
  const i=(full.width*(area.y0*4+y)+area.x0*4)*4;
  assert.deepEqual(crop.data.subarray(y*crop.width*4,(y+1)*crop.width*4),full.data.subarray(i,i+crop.width*4));
 }
}
test('Studio woodland preserves paths, water and clearings across tile boundaries',()=>{
 const forest=new Float32Array(cells).fill(1),paths=new Uint8Array(cells),riverWater=new Float32Array(cells);
 for(let y=0;y<n;y++){
  paths[y*n+16]=1;riverWater[y*n+65]=200;
  forest.fill(0,y*n+30,y*n+39);
 }
 const scene={n,heights,forest,paths,riverWater,sea:62},input=structuredClone(scene);
 const wood=buildWoodland(scene),unchanged=structuredClone(wood);
 const full=renderWoodland(wood);
 compareCrop(full,renderWoodland(wood,area));
 assert.deepEqual(wood,unchanged);
 assert.deepEqual(scene,input);
 for(const x of [16,34,65])for(let y=0;y<full.height;y++)
  assert.equal(full.data[(y*full.width+4*x+2)*4+3],0);
 assert.ok(full.data.some((v,i)=>i%4===3&&v>200));
});
test('Studio materials redraw consistently across seams and preserve the painted map',()=>{
 const weights=new Uint8Array(cells*MATERIAL_IDS.length);
 for(let i=0;i<cells;i++)weights[i*MATERIAL_IDS.length+MATERIAL_IDS.indexOf([1,3,6,10][i%4])]=255;
 const scene={n,heights,weights,sea:62,scale:4,paintAlpha:new Float32Array(cells).fill(1),baseColors:new Uint8ClampedArray(4*cells).fill(135)};
 const input=structuredClone(scene),full=renderEarthen(scene);
 compareCrop(full,renderEarthen({...scene,area}));
 assert.deepEqual(input,scene);
 assert.ok(full.data.every((v,i)=>i%4!==3||v===135));
});
