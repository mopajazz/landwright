import {noise} from 'lw/pocket-coast.mjs'
import {seabed} from 'lw/studio-world.mjs'
import {generate,fitHeightRange,startBiomes,BIOME_ZONES,DEFAULT_FLOOR,DEFAULT_CEILING} from 'lw/terrain.mjs'
import {startWaters} from 'lw/start-waters.mjs'
import {startBiomeCell} from 'lw/biome-paint.mjs'
import {blendPaint,MATERIALS as materials} from 'lw/brushes.mjs'
import {applyMaterialCoverage,encodeProjectMaterials,MATERIAL_IDS} from 'lw/material-paint.mjs'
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


// A new map, as a file: 256 cells square, a size that suits every start.
const SIZE=256
export function startProject({shape,seed,relief=1,name}){
 const cells=SIZE*SIZE,start=newTerrain(SIZE,seed,shape,relief),K=MATERIAL_IDS.length
 const ground={paintColors:new Uint8ClampedArray(cells*3),paintAlpha:new Float32Array(cells),surfaceMaterials:new Uint8Array(cells*K),paint:new Uint8Array(cells),forest:new Float32Array(cells)}
 if(shape)applyStartBiomes(shape,seed,{G:SIZE,heights:start.heights,...ground})
 // The sea of a new map joins the open sea around it: deep water keeps clear of
 // the edge, at a distance that wanders so that no square can be seen.
 const open=seabed(62)
 for(let y=0,i=0;y<SIZE;y++)for(let x=0;x<SIZE;x++,i++)if(start.heights[i]<open){
  const edge=Math.min(x,y,SIZE-1-x,SIZE-1-y)*(.7+.9*noise(x/31+4,y/31+17)),t=Math.min(1,edge/44)
  start.heights[i]=open-(open-start.heights[i])*t*t*(3-2*t)
 }
 const round=(a,by)=>Array.from(a,v=>Math.round(v*by)/by)
 return {...encodeProjectMaterials(ground.surfaceMaterials,ground.paint),size:SIZE,width:SIZE,height:SIZE,name,
  heights:round(start.heights,1000),paint:Array.from(ground.paint),paintColors:Array.from(ground.paintColors),paintAlpha:round(ground.paintAlpha,1e4),forest:round(ground.forest,1e4),
  routes:start.routes,waterDrops:start.waterDrops,marks:[],shapes:[],sea:62,water:true,shade:true,floor:DEFAULT_FLOOR,ceiling:DEFAULT_CEILING}
}
