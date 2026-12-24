import {dims} from 'lw/grid.mjs';
import {DEFAULT_FLOOR,DEFAULT_CEILING,validHeightRange} from 'lw/terrain.mjs';
import {MAX_WATER_DROPS} from 'lw/water-dropper.mjs';
import{validateMaterialCoverage}from'lw/material-paint.mjs';
import{decodeCharacter}from'lw/material-character.mjs';
import{validRoute,routeWork,PROJECT_WORK_LIMIT,MAX_ROUTES,MAX_ROUTE_POINTS}from'lw/routes.mjs';
import {LEGACY_MATERIAL_COLORS} from 'lw/brushes.mjs';
import {validShape} from 'lw/shapes.mjs';
export const isWorldSize = size => [128, 192, 256, 512].includes(size);
// Rectangular worlds (schema 11): each side 16..769 cells, all there is.
export const WIDEST = 769;
export const isWorldDims = (w, h) => [w, h].every(v => Number.isInteger(v) && v >= 16 && v <= WIDEST);
export const defaultLayers=()=>({surface:{visible:true,locked:false},landmarks:{visible:true,locked:false},shapes:{visible:true,locked:false},elevation:{visible:true,locked:false},rivers:{visible:true,locked:false},forests:{visible:true,locked:false}});
export function brushDelta(e){if(typeof e.deltaY==='number')return e.shiftKey?(e.deltaY<0?1:e.deltaY>0?-1:0):0;let key=e.key?.toLowerCase();return key==='w'?(e.shiftKey?10:1):key==='s'?-(e.shiftKey?10:1):0;}
export const resizeBrush=(size,delta)=>Math.max(4,Math.min(120,size+delta));
export function normalizeProject(s,n){
 const bad=()=>{throw Error('Invalid project')},finite=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
 if(n===undefined){
  if(s&&(s.width!==undefined||s.height!==undefined)){if(!isWorldDims(s.width,s.height))bad();n={w:s.width,h:s.height};}
  else{n=s?.size??256;if(!isWorldSize(n))bad();}
 }
 const {w:gw,h:gh}=dims(n),cells=gw*gh;
 // Where the file lies in the world, and the part of it that was there first.
 let world;
 if(s?.world!==undefined){
  const p=s.world,box=(x,y,w,h)=>[x,y].every(v=>Number.isInteger(v)&&v>=0)&&isWorldDims(w,h)&&x+w<=WIDEST&&y+h<=WIDEST;
  if(!p||!p.home||!box(p.x,p.y,gw,gh)||!box(p.home.x,p.home.y,p.home.w,p.home.h)||!finite(p.open,0,255))bad();
  world={x:p.x,y:p.y,open:p.open,home:{x:p.home.x,y:p.home.y,w:p.home.w,h:p.home.h}};
 }
 if(!s||![1,2,3,4,5,6,7,8,9,10,11].includes(s.version)||!Array.isArray(s.heights)||s.heights.length!==cells||!s.heights.every(v=>finite(v,0,255))||!Array.isArray(s.paint)||s.paint.length!==cells||!s.paint.every(v=>Number.isInteger(v)&&v>=0&&v<=(s.version>=10?12:s.version>=7?9:6))||!finite(s.sea,10,150))bad();
 let forest=s.version>=5?s.forest:Array(cells).fill(0);if(!Array.isArray(forest)||forest.length!==cells||!forest.every(v=>finite(v,0,1)))bad();
 let marks=s.marks??[],shapes=s.shapes??[];
 if(!Array.isArray(marks)||marks.length>3000||!marks.every(m=>m&&['tree','mountain','town'].includes(m.type)&&finite(m.x,0,gw-Number.EPSILON)&&m.x<gw&&finite(m.y,0,gh)&&m.y<gh&&finite(m.size,2,40)&&(m.opacity===undefined||finite(m.opacity,0,1))))bad();
 if(!Array.isArray(shapes)||shapes.length>500||!shapes.every(x=>validShape(x,n))||shapes.reduce((count,x)=>count+x.points.length,0)>100000)bad();
 let routes=s.routes??[];if(!Array.isArray(routes)||routes.length>MAX_ROUTES||!routes.every(r=>validRoute(r,n))||routes.reduce((sum,r)=>sum+r.points.length,0)>MAX_ROUTE_POINTS||routes.reduce((sum,r)=>sum+routeWork(r),0)>PROJECT_WORK_LIMIT)bad();
 const waterDrops=s.waterDrops??[];
 if(!Array.isArray(waterDrops)||waterDrops.length>MAX_WATER_DROPS||!waterDrops.every(drop=>
  drop&&Number.isInteger(drop.cell)&&drop.cell>=0&&drop.cell<cells&&finite(drop.level,0,255)))bad();
 const pouredWater=s.pouredWater??[];
 if(!Array.isArray(pouredWater)||pouredWater.length>cells||!pouredWater.every((entry,i)=>
  Array.isArray(entry)&&entry.length===2&&Number.isInteger(entry[0])&&entry[0]>=0&&entry[0]<cells&&
  (!i||entry[0]>pouredWater[i-1][0])&&finite(entry[1],.00001,1e8)))bad();
 let layers=defaultLayers();for(let key of Object.keys(layers))if(s.layers?.[key])for(let flag of['visible','locked']){if(typeof s.layers[key][flag]!=='boolean')bad();layers[key][flag]=s.layers[key][flag];}
 let paintColors,paintAlpha;
 if(s.version>=3){if(!Array.isArray(s.paintColors)||s.paintColors.length!==cells*3||!s.paintColors.every(v=>Number.isInteger(v)&&v>=0&&v<=255)||!Array.isArray(s.paintAlpha)||s.paintAlpha.length!==cells||!s.paintAlpha.every(v=>finite(v,0,1)))bad();paintColors=[...s.paintColors];paintAlpha=[...s.paintAlpha];}
 else{paintColors=Array(cells*3).fill(0);paintAlpha=s.paint.map(v=>v?1:0);s.paint.forEach((v,i)=>{if(v)for(let k=0;k<3;k++)paintColors[i*3+k]=LEGACY_MATERIAL_COLORS[v-1][k];});}
 let surfaceMaterials=s.version>=7?s.surfaceMaterials:'';validateMaterialCoverage(surfaceMaterials,n,paintAlpha,s.version);
 // Optional texture-character dial per cell; older files have none (all neutral).
 const surfaceCharacter=s.surfaceCharacter===undefined||s.surfaceCharacter===''?undefined:s.surfaceCharacter;if(surfaceCharacter!==undefined)decodeCharacter(surfaceCharacter,n);
 const floor=s.floor??DEFAULT_FLOOR,ceiling=s.ceiling??DEFAULT_CEILING;if(!validHeightRange(floor,ceiling))bad();
const springs=s.springs??[];if(!Array.isArray(springs)||springs.length>64||!springs.every(e=>Array.isArray(e)&&(e.length===2||e.length===3)&&Number.isInteger(e[0])&&e[0]>=0&&e[0]<cells&&finite(e[1],Number.MIN_VALUE,100)&&(e.length===2||finite(e[2],0,2))))bad();
return{version:gw!==gh||s.version>=11?11:s.version>=10?10:9,floor,ceiling,...(springs.length?{springs:springs.map(e=>e.slice())}:{}),...(pouredWater.length?{pouredWater:pouredWater.map(entry=>entry.slice())}:{}),...(waterDrops.length?{waterDrops:waterDrops.map(({cell,level})=>({cell,level}))}:{}),surfaceMaterials,...(surfaceCharacter?{surfaceCharacter}:{}),forest:[...forest],routes:structuredClone(routes),size:gw===gh?gw:{w:gw,h:gh},width:gw,height:gh,...(world?{world}:{}),...(['a4','a3','letter'].includes(s.paper)?{paper:s.paper}:{}),name:String(s.name||'Untitled world').slice(0,80),heights:[...s.heights],paint:[...s.paint],paintColors,paintAlpha,sea:s.sea,water:s.water!==false,shade:s.shade!==false,marks:marks.filter(m=>m.type!=='town').map(m=>({type:m.type,x:m.x,y:m.y,size:m.size,opacity:m.opacity??1})),shapes:structuredClone(shapes),layers};
}
