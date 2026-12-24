// Takes maps to Studio and back. Both have the same large world, so everything
// stays where it is. Studio draws hills higher the larger a map was to begin
// with, its home; heights are set so that they look the same in both.
import {normalizeProject} from 'lw/editor.mjs'
import {MATERIAL_IDS,encodeMaterialCoverage,loadProjectMaterials} from 'lw/material-paint.mjs'
import {encodeCharacter,decodeCharacter} from 'lw/material-character.mjs'
import {EARTHEN_MATERIALS} from 'lw/earthen.mjs'
import {N,HOME,OLD,SEA,OPEN,BLOCKS,createWorld,decodeBlock} from 'lw/pocket-world.mjs'
import {placeMap,placeOf} from 'lw/pocket-surround.mjs'
import {seabed} from 'lw/studio-world.mjs'
const K=MATERIAL_IDS.length
const rgb=Object.fromEntries(EARTHEN_MATERIALS.map(m=>[m.id,m.color]))
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const coats=(world,i)=>[world.paint[i]+world.cover[i]*16777216,world.base[i],...(world.extra.get(i)||[])]
// Studio draws land less than 4 above the sea as sand on maps of every width. So
// only what lies above that is made higher or lower; beaches and depths stay as they are.
const SHORE=4
const rise=(d,k)=>d>SHORE?SHORE+(d-SHORE)*k:d
const toBytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))

// A file as Pocket shows it. `place`, `step` and `k` say where the file's first
// cell lies here, how far apart its cells are, and how much higher heights are;
// `home` is the part of the map that was there to begin with.
export function fromStudio(raw){
 try{return read(raw)}catch{throw Error('That isn’t a Landwright map.')}
}
function read(raw){
 const src=normalizeProject(raw),{width:w,height:h,sea}=src,L=w*h,size={w,h}
 const weights=loadProjectMaterials(src.surfaceMaterials,size,src.version),character=decodeCharacter(src.surfaceCharacter,size)
 const top=src.heights.reduce((a,b)=>Math.max(a,b),0),own=raw.pocket,step=own?own.step:1,grown=src.world
 const home=own?{x:HOME,y:HOME,w:OLD,h:OLD}:grown?.home??{...placeOf(size),...size},natural=own?step*Math.max(w,h)/256:Math.max(home.w,home.h)/256,k=own||top<=sea+SHORE?natural:Math.min(natural,(255-SEA-SHORE)/(top-sea-SHORE))
 const source={src,raw,name:src.name,sea:SEA,weights,character,step,k,home,place:own??grown?{x:(own??grown).x,y:(own??grown).y}:placeOf(size),woods:null,bare:!!own?.bare}
 const here=v=>Math.round(SEA+rise(v-sea,k))
 source.floor=clamp(here(src.floor),0,120);source.ceiling=clamp(here(src.ceiling),Math.max(100,source.floor+30),255)
 source.limits=[source.floor,source.ceiling]
 if(own){
  // Files of very wide maps used to hold a smaller copy for Studio, and the
  // ground itself beside it.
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
 const open=grown?.open??seabed(sea),heights=Float32Array.from(src.heights,v=>v===open?OPEN:clamp(SEA+rise(v-sea,k),0,255)),ground={h:heights,p,base,alpha,extra}
 source.world=grown?lay(ground,size,source.place):placeMap(ground,size,SEA)
 source.woods=new Float32Array(N*N)
 for(let i=0;i<L;i++)source.woods[(source.place.y+(i/w|0))*N+source.place.x+i%w]=src.forest[i]
 return source
}

// A part of the world that has grown, with open sea around it.
function lay({h:heights,p,base,alpha,extra},{w,h},{x:left,y:top}){
 const world=createWorld()
 for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j++){
  const i=(y+top)*N+x+left
  world.bed[i]=heights[j];world.paint[i]=p[j];world.base[i]=base[j];world.cover[i]=alpha[j]
  if(extra.has(j))world.extra.set(i,extra.get(j))
 }
 return world
}

// Whether anything was drawn outside the part that came from the file.
function drawnBeside(world,{place,src,world:was}){
 for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++){
  if(x>=place.x&&y>=place.y&&x<place.x+src.width&&y<place.y+src.height)continue
  if(world.bed[i]!==was.bed[i]||world.paint[i]!==was.paint[i]||world.cover[i]!==was.cover[i]||world.base[i]!==was.base[i])return true
 }
 return false
}
// The part of the map to save: first cell, cells each way, and whether that is
// more than the map was to begin with. Then it is everything but open sea.
function frame(world,source){
 if(source&&!source.raw.pocket&&!drawnBeside(world,source))return {...source.place,w:source.src.width,h:source.src.height,k:source.k,home:source.home,beyond:!!source.src.world}
 const home=source?.home??{x:HOME,y:HOME,w:OLD,h:OLD}
 let x0=home.x,y0=home.y,x1=home.x+home.w-1,y1=home.y+home.h-1
 if(source){
  // Whatever lies on the file's part of the map has to fit too.
  const {place,step,src}=source
  x0=Math.min(x0,place.x);y0=Math.min(y0,place.y);x1=Math.max(x1,Math.min(N-1,Math.ceil(place.x+src.width*step)-1));y1=Math.max(y1,Math.min(N-1,Math.ceil(place.y+src.height*step)-1))
 }
 for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++)if(world.bed[i]!==OPEN||world.paint[i]||world.base[i]){
  if(x<x0)x0=x;else if(x>x1)x1=x
  if(y<y0)y0=y;else if(y>y1)y1=y
 }
 const w=x1-x0+1,h=y1-y0+1
 return {x:x0,y:y0,w,h,k:source&&!source.raw.pocket?source.k:1,home,beyond:x0!==home.x||y0!==home.y||w!==home.w||h!==home.h}
}
// Everything a Studio file holds besides the ground, moved to where it now lies.
function carry({raw,src,place,step,k},to){
 const X=x=>place.x+x*step-to.x,Y=y=>place.y+y*step-to.y
 const spot=p=>({...p,x:X(p.x),y:Y(p.y)}),level=v=>k===to.k?v:clamp(src.sea+rise(rise(v-src.sea,k),1/to.k),0,255),wide=(v,a,b)=>step===1?v:clamp(v*step,a,b)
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
 const to=frame(world,source),{w,h,k,home,beyond}=to,L=w*h,size={w,h},old=source?.src,sea=old?.sea??SEA
 const same=source&&to.x===source.place.x&&to.y===source.place.y&&w===old.width&&h===old.height&&!source.raw.pocket
 // Surface bytes of cells nobody touched are kept as they are in the file.
 const kept=source&&!source.raw.pocket,open=seabed(sea)
 const out={...source?.raw,...(source&&!same?carry(source,to):{}),version:11,width:w,height:h,size:w,name,sea,
  heights:Array(L),paint:Array(L).fill(0),paintColors:Array(L*3).fill(0),paintAlpha:Array(L).fill(0),forest:Array(L).fill(0)}
 delete out.pocket;delete out.world
 if(beyond)out.world={x:to.x,y:to.y,open,home:{...home}}
 if(!same)delete out.paper
 out.floor=old?.floor??20;out.ceiling=old?.ceiling??190
 if(source&&!(same&&source.floor===source.limits[0]&&source.ceiling===source.limits[1])){
  const there=v=>Math.round(sea+rise(v-SEA,1/k))
  out.floor=clamp(there(source.floor),0,120);out.ceiling=clamp(there(source.ceiling),Math.max(100,out.floor+30),255)
 }
 const weights=new Uint8Array(L*K),character=new Uint8Array(L).fill(128),{bed}=world
 for(let v=0,i=0;v<h;v++)for(let u=0;u<w;u++,i++){
  const x=to.x+u,y=to.y+v,j=y*N+x
  const cx=x-(source?.place.x??0),cy=y-(source?.place.y??0),c=kept&&cx>=0&&cy>=0&&cx<old.width&&cy<old.height?cy*old.width+cx:-1
  if(c>=0&&bed[j]===source.world.bed[j])out.heights[i]=old.heights[c]
  else out.heights[i]=beyond&&bed[j]===OPEN?open:Math.round(clamp(sea+rise(bed[j]-SEA,1/k),0,255)*1e4)/1e4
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
 normalizeProject(out)
 return out
}
