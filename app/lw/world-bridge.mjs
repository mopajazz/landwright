// Takes maps to Studio and back. Studio opens maps up to 512 cells along each
// side, and draws hills higher the wider a map is. So a copy holds the part of
// Pocket's map with land on it, and its heights are set to look the same there.
import {normalizeProject} from 'lw/editor.mjs'
import {MATERIAL_IDS,encodeMaterialCoverage,loadProjectMaterials} from 'lw/material-paint.mjs'
import {encodeCharacter,decodeCharacter} from 'lw/material-character.mjs'
import {EARTHEN_MATERIALS} from 'lw/earthen.mjs'
import {N,HOME,OLD,SEA,BLOCKS,createWorld,encodeBlock,decodeBlock,usedBlocks,landBox} from 'lw/pocket-world.mjs'
import {placeMap,placeOf} from 'lw/pocket-surround.mjs'
const K=MATERIAL_IDS.length,WIDEST=512,MARGIN=12
const rgb=Object.fromEntries(EARTHEN_MATERIALS.map(m=>[m.id,m.color]))
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const coats=(world,i)=>[world.paint[i]+world.cover[i]*16777216,world.base[i],...(world.extra.get(i)||[])]
// Studio draws land less than 4 above the sea as sand on maps of every width. So
// only what lies above that is made higher or lower; a beach stays as it is.
const SHORE=4
const rise=(d,k)=>d>SHORE?SHORE+(d-SHORE)*k:d>0?d:d*k
const toText=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)}
const toBytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))

// A file as Pocket shows it. `place`, `step` and `k` say where the file's first
// cell lies here, how far apart its cells are, and how much higher heights are.
export function fromStudio(raw){
 try{return read(raw)}catch{throw Error('That isn’t a Landwright map.')}
}
function read(raw){
 const src=normalizeProject(raw),{width:w,height:h,sea}=src,L=w*h,size={w,h}
 const weights=loadProjectMaterials(src.surfaceMaterials,size,src.version),character=decodeCharacter(src.surfaceCharacter,size)
 const top=src.heights.reduce((a,b)=>Math.max(a,b),0),own=raw.pocket,step=own?own.step:1
 const natural=step*Math.max(w,h)/256,k=own||top<=sea+SHORE?natural:Math.min(natural,(255-SEA-SHORE)/(top-sea-SHORE))
 const source={src,raw,name:src.name,sea:SEA,weights,character,step,k,place:own?{x:own.x,y:own.y}:placeOf(size),woods:null,bare:!!own?.bare}
 const here=v=>Math.round(SEA+rise(v-sea,k))
 source.floor=clamp(here(src.floor),0,120);source.ceiling=clamp(here(src.ceiling),Math.max(100,source.floor+30),255)
 source.limits=[source.floor,source.ceiling]
 if(own){
  // Pocket's own ground, for a map wider than Studio can open.
  if(!(step>=1&&step<4)||![own.x,own.y].every(v=>Number.isInteger(v)&&v>=0&&v<N))throw Error('Damaged')
  source.world=createWorld()
  for(const [b,text] of own.blocks){
   if(!Number.isInteger(b)||b<0||b>=BLOCKS**2)throw Error('Damaged')
   decodeBlock(source.world,b,toBytes(text))
  }
  return source
 }
 const p=new Float32Array(L),base=new Uint32Array(L),alpha=new Uint8Array(L).fill(255),extra=new Map()
 for(let i=0;i<L;i++){
  if(!src.paintAlpha[i])continue
  const parts=[]
  for(let m=0;m<K;m++){
   const amount=weights[i*K+m]
   if(amount)parts.push(amount*16777216+256*MATERIAL_IDS[m]+character[i])
  }
  if(!parts.length&&rgb[src.paint[i]])parts.push(Math.round(src.paintAlpha[i]*255)*16777216+256*src.paint[i]+character[i])
  if(!parts.length)continue
  parts.sort((a,b)=>b-a)
  p[i]=parts[0]&65535;alpha[i]=parts[0]>>>24;base[i]=parts[1]||0
  if(parts.length>2)extra.set(i,parts.slice(2))
 }
 const heights=Float32Array.from(src.heights,v=>clamp(SEA+rise(v-sea,k),0,255))
 source.world=placeMap({h:heights,p,base,alpha,extra},size,SEA)
 source.woods=new Float32Array(N*N)
 for(let i=0;i<L;i++)source.woods[(source.place.y+(i/w|0))*N+source.place.x+i%w]=src.forest[i]
 return source
}

// Whether anything was drawn outside the part that came from the file.
function drawnBeside(world,{place,src,world:was}){
 for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++){
  if(x>=place.x&&y>=place.y&&x<place.x+src.width&&y<place.y+src.height)continue
  if(world.bed[i]!==was.bed[i]||world.paint[i]!==was.paint[i]||world.cover[i]!==was.cover[i]||world.base[i]!==was.base[i])return true
 }
 return false
}
// The part of the map to save: first cell, cells each way, and their distance.
function frame(world,source){
 if(source&&!source.raw.pocket&&!drawnBeside(world,source))return {...source.place,w:source.src.width,h:source.src.height,step:1,k:source.k}
 const land=landBox(world.bed,SEA),last=HOME+OLD-1
 let x0=HOME,y0=HOME,x1=last,y1=last
 if(source||land&&(land.x0<x0||land.y0<y0||land.x1>x1||land.y1>y1)){
  x0=y0=N;x1=y1=0
  if(land){x0=land.x0-MARGIN;y0=land.y0-MARGIN;x1=land.x1+MARGIN;y1=land.y1+MARGIN}
  if(source){
   const {place,step,src}=source
   x0=Math.min(x0,place.x);y0=Math.min(y0,place.y)
   x1=Math.max(x1,Math.ceil(place.x+(src.width-1)*step));y1=Math.max(y1,Math.ceil(place.y+(src.height-1)*step))
  }
  // Never narrower than maps used to be, and always within the map.
  const fit=(a,b)=>{const wide=Math.min(N,Math.max(OLD,b-a+1)),from=clamp(Math.floor((a+b+1-wide)/2),0,N-wide);return [from,from+wide-1]}
  ;[x0,x1]=fit(x0,x1);[y0,y1]=fit(y0,y1)
 }
 const step=Math.max(1,(Math.max(x1-x0,y1-y0))/(WIDEST-1)),w=Math.floor((x1-x0)/step+1e-9)+1,h=Math.floor((y1-y0)/step+1e-9)+1
 return {x:x0,y:y0,w,h,step,k:step*Math.max(w,h)/256}
}
// Everything a Studio file holds besides the ground, moved to where it now lies.
function carry({raw,src,place,step,k},to){
 const far=step/to.step,X=x=>(place.x+x*step-to.x)/to.step,Y=y=>(place.y+y*step-to.y)/to.step
 const spot=p=>({...p,x:X(p.x),y:Y(p.y)}),level=v=>clamp(src.sea+rise(rise(v-src.sea,k),1/to.k),0,255),wide=(v,a,b)=>far===1?v:clamp(v*far,a,b)
 const cell=i=>Math.min(to.h-1,Math.floor(Y(i/src.width|0)+1e-9))*to.w+Math.min(to.w-1,Math.floor(X(i%src.width)+1e-9))
 const out={},poured=new Map()
 if(raw.routes)out.routes=raw.routes.map(r=>({...r,width:wide(r.width,2,32),points:r.points.map(p=>p.level===undefined?spot(p):{...spot(p),level:level(p.level)})}))
 if(raw.marks)out.marks=raw.marks.map(m=>({...spot(m),size:wide(m.size,2,40)}))
 if(raw.shapes)out.shapes=raw.shapes.map(s=>({...s,width:wide(s.width,.25,12),x1:X(s.x1),y1:Y(s.y1),x2:X(s.x2),y2:Y(s.y2),points:s.points.map(spot)}))
 if(raw.springs)out.springs=raw.springs.map(([i,...rest])=>[cell(i),...rest])
 if(raw.waterDrops)out.waterDrops=raw.waterDrops.map(d=>({...d,cell:cell(d.cell),level:level(d.level)}))
 for(const [i,amount] of raw.pouredWater??[])poured.set(cell(i),(poured.get(cell(i))??0)+amount*k/to.k)
 if(raw.pouredWater)out.pouredWater=[...poured].sort((a,b)=>a[0]-b[0])
 return out
}
export function toStudio({name,world,forest,source}){
 const to=frame(world,source),{w,h,step,k}=to,L=w*h,size={w,h},old=source?.src,sea=old?.sea??SEA
 const same=source&&to.x===source.place.x&&to.y===source.place.y&&w===old.width&&h===old.height&&step===source.step&&k===source.k
 // Surface bytes of cells nobody touched are kept as they are in the file.
 const kept=source&&step===1&&source.step===1&&!source.raw.pocket
 const out={...source?.raw,...(source&&!same?carry(source,to):{}),version:11,width:w,height:h,size:w,name,sea,
  heights:Array(L),paint:Array(L).fill(0),paintColors:Array(L*3).fill(0),paintAlpha:Array(L).fill(0),forest:Array(L).fill(0)}
 delete out.pocket
 if(!same)delete out.paper
 out.floor=old?.floor??20;out.ceiling=old?.ceiling??190
 if(source&&!(same&&source.floor===source.limits[0]&&source.ceiling===source.limits[1])){
  const there=v=>Math.round(sea+rise(v-SEA,1/k))
  out.floor=clamp(there(source.floor),0,120);out.ceiling=clamp(there(source.ceiling),Math.max(100,out.floor+30),255)
 }
 const weights=new Uint8Array(L*K),character=new Uint8Array(L).fill(128),{bed}=world
 for(let v=0,i=0;v<h;v++)for(let u=0;u<w;u++,i++){
  const x=to.x+u*step,y=to.y+v*step,j=Math.round(y)*N+Math.round(x)
  const cx=x-(source?.place.x??0),cy=y-(source?.place.y??0),c=kept&&cx>=0&&cy>=0&&cx<old.width&&cy<old.height?cy*old.width+cx:-1
  if(c>=0&&same&&bed[j]===source.world.bed[j])out.heights[i]=old.heights[c]
  else{
   const x0=Math.min(N-2,Math.floor(x)),y0=Math.min(N-2,Math.floor(y)),a=x-x0,b=y-y0,o=y0*N+x0
   const high=(bed[o]*(1-a)+bed[o+1]*a)*(1-b)+(bed[o+N]*(1-a)+bed[o+N+1]*a)*b
   out.heights[i]=Math.round(clamp(sea+rise(high-SEA,1/k),0,255)*1e4)/1e4
  }
  if(c>=0&&['paint','base','cover'].every(layer=>world[layer][j]===source.world[layer][j])&&world.extra.get(j)===source.world.extra.get(j)){
   out.paint[i]=old.paint[c];out.paintAlpha[i]=old.paintAlpha[c];out.forest[i]=old.forest[c]
   for(let m=0;m<3;m++)out.paintColors[3*i+m]=old.paintColors[3*c+m]
   for(let m=0;m<K;m++)weights[i*K+m]=source.weights[c*K+m]
   character[i]=source.character[c]
   continue
  }
  const color=[0,0,0]
  let sum=0,id=0
  for(const coat of coats(world,j)){
   const m=(coat>>>8)&255,amount=Math.min(255-sum,coat>>>24)
   if(!rgb[m]||!amount)continue
   if(!id){id=m;character[i]=coat&255}
   weights[i*K+MATERIAL_IDS.indexOf(m)]+=amount
   for(let n=0;n<3;n++)color[n]+=amount*rgb[m][n]
   sum+=amount
  }
  out.paint[i]=id;out.paintAlpha[i]=sum/255
  for(let n=0;n<3;n++)out.paintColors[3*i+n]=Math.round(color[n]/(sum||1))
  out.forest[i]=clamp(forest[j],0,1)
 }
 out.surfaceMaterials=encodeMaterialCoverage(weights)
 out.surfaceCharacter=encodeCharacter(character)
 // Studio gets a smaller copy of a very wide map; Pocket's own ground goes along.
 if(step>1)out.pocket={x:to.x,y:to.y,step,bare:source?source.bare:true,blocks:usedBlocks(world).map(b=>[b,toText(encodeBlock(world,b))])}
 normalizeProject(out)
 return out
}
