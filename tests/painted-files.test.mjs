import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {normalizeProject}=await import('../app/lw/editor.mjs');
const {MATERIAL_IDS,encodeProjectMaterials,loadProjectMaterials}=await import('../app/lw/material-paint.mjs');
const zeros=n=>Array(n).fill(0);
// A map as Studio writes it when it is not square: always marked version 11.
function saved(w,h,id){
  const n=w*h,weights=new Uint8Array(n*MATERIAL_IDS.length),paint=zeros(n),paintAlpha=zeros(n);
  weights[7*MATERIAL_IDS.length+MATERIAL_IDS.indexOf(id)]=255;paint[7]=id;paintAlpha[7]=1;
  return {weights,file:{...encodeProjectMaterials(weights,paint),version:11,size:w,width:w,height:h,name:'Painted',sea:62,floor:20,ceiling:190,heights:zeros(n),paint,paintColors:zeros(3*n),paintAlpha,forest:zeros(n)}};
}
for(const [name,id] of [['grass',1],['lava',11]])test(`a map that is not square and painted with ${name} opens again with its paint`,()=>{
  const {weights,file}=saved(200,128,id),opened=normalizeProject(file);
  assert.deepEqual(loadProjectMaterials(opened.surfaceMaterials,{w:200,h:128},opened.version),weights);
});
test('paint of any other length is still refused',()=>{
  const {file}=saved(200,128,1);
  assert.throws(()=>normalizeProject({...file,surfaceMaterials:file.surfaceMaterials.slice(4)}));
  assert.throws(()=>normalizeProject({...file,version:9,width:undefined,height:undefined,size:128,surfaceMaterials:'AAAA'}));
});
