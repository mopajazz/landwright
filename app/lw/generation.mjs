import {generate,fitHeightRange,startBiomes,BIOME_ZONES} from 'lw/terrain.mjs'
import {startWaters} from 'lw/start-waters.mjs'
import {startBiomeCell} from 'lw/biome-paint.mjs'
import {blendPaint,MATERIALS as materials} from 'lw/brushes.mjs'
import {applyMaterialCoverage,MATERIAL_IDS} from 'lw/material-paint.mjs'
import {dims} from 'lw/grid.mjs'
export const shapes=[['heartland','Breath of the Mild'],['province','Sky Brim'],['tiers','Olden Ring'],['realm','Medium Earth'],['northlands','North-ish Kingdoms'],['wester',"Wester-O's"],['kingdom','Nearly Narnia'],['gulf','Semi-Final Fantasy'],['blank','Open ocean'],['flat','Flat grass']];
export function newTerrain(G,seed,shape,relief){
 const heights=fitHeightRange(generate(G,seed,{shape,relief}))
 const water=startWaters(G,seed,shape,heights)
 return {heights,...water}
}
export function applyStartBiomes(shape,seed,{G,heights,paintColors,paintAlpha,surfaceMaterials,paint,forest}){
 const {w:N,h:H}=dims(G)
 const{zone,weight}=startBiomes(G,seed,shape,heights);
 for(let y=0;y<H;y++)for(let x=0;x<N;x++){
  const i=y*N+x,w=weight[i];if(!zone[i]||w<.02)continue;
  const height=heights[i],left=heights[x?i-1:i],right=heights[x+1<N?i+1:i],up=heights[y?i-N:i],below=heights[y+1<H?i+N:i];
  const slope=Math.min(1,Math.hypot(right-left,below-up)/25),shelter=Math.max(0,Math.min(1,.45+(left+right+up+below-4*height)*.075));
  const sample=startBiomeCell(BIOME_ZONES[zone[i]],x,y,height,slope,shelter);if(!sample)continue;
  blendPaint(paintColors,paintAlpha,i,materials[sample.material-1][2],w);
  applyMaterialCoverage(surfaceMaterials,i,{id:sample.material,amount:w,alpha:paintAlpha[i],channels:MATERIAL_IDS.length});
  paint[i]=sample.material;forest[i]=sample.density*w;
 }
}

