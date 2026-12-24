// The ground of a Pocket map. It is always the same large square of points. What
// nobody has drawn on is open sea, which is neither drawn, worked on nor saved,
// so a map is only as big as the land on it.
import {LAND_RISE,SEA_DROP,coastStroke,drop,noise,rise} from './pocket-coast.mjs'

export const N=769 // points along each side
export const OLD=256,HOME=256 // maps used to be this wide; they now start this far in
export const SEA=62,OPEN=SEA-SEA_DROP,LAND_HEIGHT=SEA+LAND_RISE
// Seen from the middle, with hills as tall as on the smaller map.
export const CAMERA={size:N,middle:HOME+OLD/2,tall:.325}

export const createWorld=()=>({
 bed:new Float32Array(N*N).fill(OPEN),
 // Material, variant, zone and trees of the top coat, how much it covers, the
 // coat below it with its weight, and any others.
 paint:new Float32Array(N*N),cover:new Uint8Array(N*N).fill(255),base:new Uint32Array(N*N),extra:new Map()
})
// An island wide enough to fill the screen, with bays and headlands.
export function startHeights(kind){
 const open=new Float32Array(N*N).fill(OPEN)
 if(kind!=='land')return open
 const out=open.slice(),coast=coastStroke(open,N,SEA),c=CAMERA.middle
 for(const [ax,ay,bx,by] of [[-62,-58,40,-70],[40,-70,72,20],[72,20,30,78],[30,78,-70,52],[-70,52,-62,-58],[-40,0,40,0]])
  coast.add({x:c+ax,y:c+ay},{x:c+bx,y:c+by},86)
 coast.apply(out)
 return out
}

// Near the end of the map land falls away to a shore with bays and headlands, and
// trenches rise to the open sea floor. Nothing has to be cut off, so there are no
// walls. Land in `was`, the ground before the stroke, stays as high as it was.
// Returns whether any land was held back.
const NEAREST=26,BAYS=56,COVES=22,CORNER=250,FARTHEST=NEAREST+BAYS+COVES+11
const most=(s,sea)=>s>0?sea+rise(s)+Math.max(0,s-5)**1.2:sea-Math.min(SEA_DROP,drop(-s))
export function keepShore(a,{x0,y0,x1,y1},sea,was){
 const open=sea-SEA_DROP
 let held=false
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const u=Math.min(x,N-1-x),v=Math.min(y,N-1-y),i=y*N+x
  if(a[i]===open||was&&a[i]===was[i])continue
  const d=u<CORNER&&v<CORNER?CORNER-Math.sqrt((CORNER-u)**2+(CORNER-v)**2):Math.min(u,v)
  // Low enough for the farthest shore there can be: nothing to work out.
  if(d>FARTHEST&&a[i]<=most(d-FARTHEST,sea)&&a[i]>=open-1.5*(d-3))continue
  const shore=NEAREST+BAYS*noise(x/74+31,y/74+7)+COVES*noise(x/29+12,y/29+44)
  const s=d-shore+((noise(x/17+5,y/17+60)-.5)*17+(noise(x/6+80,y/6)-.5)*5)*Math.max(0,Math.min(1,d/NEAREST))
  let top=most(s,sea)
  if(was)top=Math.max(top,Math.min(a[i],was[i]))
  const least=open-1.5*Math.max(0,d-3)
  if(a[i]>top){held||=a[i]>sea;a[i]=d<3?open:top}
  else if(a[i]<least)a[i]=least
 }
 return held
}

// The map is kept in blocks. The last row and column are always open sea.
export const BLOCK=64,BLOCKS=(N-1)/BLOCK
const CELLS=BLOCK*BLOCK,LAYERS=['bed','paint','cover','base'],EMPTY={bed:OPEN,paint:0,cover:255,base:0}
const cornerOf=b=>(b/BLOCKS|0)*BLOCK*N+b%BLOCKS*BLOCK
export const blockBox=b=>{const x0=b%BLOCKS*BLOCK,y0=(b/BLOCKS|0)*BLOCK;return {x0,y0,x1:x0+BLOCK-1,y1:y0+BLOCK-1}}
export function mark(marks,{x0,y0,x1,y1}){
 const block=v=>Math.max(0,Math.min(BLOCKS-1,v/BLOCK|0))
 for(let v=block(y0);v<=block(y1);v++)for(let u=block(x0);u<=block(x1);u++)marks[v*BLOCKS+u]=1
}
function differs(a,b,corner){
 for(let y=0,i=corner;y<BLOCK;y++,i+=N)for(let k=i;k<i+BLOCK;k++)if(a[k]!==b[k])return true
 return false
}
function lift(a,corner){
 const out=new a.constructor(CELLS)
 for(let y=0;y<BLOCK;y++)out.set(a.subarray(corner+y*N,corner+y*N+BLOCK),y*BLOCK)
 return out
}
function lay(a,corner,from){for(let y=0;y<BLOCK;y++)a.set(from.subarray(y*BLOCK,y*BLOCK+BLOCK),corner+y*N)}
function move(from,to,corner){for(let y=0,i=corner;y<BLOCK;y++,i+=N)to.set(from.subarray(i,i+BLOCK),i)}
const eachCell=(corner,act)=>{for(let y=0;y<BLOCK;y++)for(let x=0;x<BLOCK;x++)act(corner+y*N+x,y*BLOCK+x)}
function extras(world,corner){
 const found=[]
 if(world.extra.size)eachCell(corner,(i,k)=>{const list=world.extra.get(i);if(list)found.push([k,list])})
 return found
}
function setExtras(world,corner,list){
 if(world.extra.size)eachCell(corner,i=>world.extra.delete(i))
 for(const [k,coats] of list)world.extra.set(corner+(k/BLOCK|0)*N+k%BLOCK,coats)
}
const sameExtras=(a,b)=>a.length===b.length&&a.every(([k,list],j)=>k===b[j][0]&&list===b[j][1])

// What changed in the marked blocks since `kept`, as it was before, or null for
// nothing. Afterwards `kept` is up to date and the marks are cleared.
export function takeChanges(now,kept,marks){
 const blocks=[];let size=0
 marks.forEach((marked,b)=>{
  if(!marked)return
  marks[b]=0
  const corner=cornerOf(b),was={b}
  for(const layer of LAYERS)if(differs(now[layer],kept[layer],corner)){
   was[layer]=lift(kept[layer],corner);size+=was[layer].byteLength
   move(now[layer],kept[layer],corner)
  }
  const before=extras(kept,corner),after=extras(now,corner)
  if(!sameExtras(before,after)){was.extra=before;size+=40*before.length;setExtras(kept,corner,after)}
  if(Object.keys(was).length>1)blocks.push(was)
 })
 return blocks.length?{blocks,size}:null
}
// Trades a change for the map as it is: once to undo, once more to redo. Returns
// the blocks it touched.
export function swap(change,now,kept){
 for(const was of change.blocks){
  const corner=cornerOf(was.b)
  for(const layer of LAYERS)if(was[layer]){
   const is=lift(now[layer],corner)
   lay(now[layer],corner,was[layer]);lay(kept[layer],corner,was[layer]);was[layer]=is
  }
  if(was.extra){const is=extras(now,corner);setExtras(now,corner,was.extra);setExtras(kept,corner,was.extra);was.extra=is}
 }
 return change.blocks.map(was=>was.b)
}
export function putBack(now,kept,marks){
 marks.forEach((marked,b)=>{
  if(!marked)return
  const corner=cornerOf(b)
  for(const layer of LAYERS)move(kept[layer],now[layer],corner)
  if(now.extra.size||kept.extra.size)setExtras(now,corner,extras(kept,corner))
 })
}

// A saved block: a byte saying what it holds, the heights in hundredths, then
// the paint, the coats beneath it and any others, each only if there are some.
const PAINT=1,COATS=2,MORE=4
export function encodeBlock(world,b){
 const corner=cornerOf(b),used={}
 for(const layer of LAYERS){
  const a=world[layer],empty=EMPTY[layer]
  for(let y=0,i=corner;y<BLOCK&&!used[layer];y++,i+=N)for(let k=i;k<i+BLOCK;k++)if(a[k]!==empty){used[layer]=true;break}
 }
 const more=extras(world,corner),coats=used.cover||used.base
 if(!used.bed&&!used.paint&&!coats&&!more.length)return null
 const bytes=new Uint8Array(1+2*CELLS+(used.paint?3*CELLS:0)+(coats?5*CELLS:0)+more.reduce((sum,[,list])=>sum+3+4*list.length,0)),view=new DataView(bytes.buffer)
 bytes[0]=(used.paint?PAINT:0)|(coats?COATS:0)|(more.length?MORE:0)
 let o=1
 eachCell(corner,i=>{view.setUint16(o,Math.round(world.bed[i]*100),true);o+=2})
 if(used.paint)eachCell(corner,i=>{const code=world.paint[i];bytes[o]=code;bytes[o+1]=code>>8;bytes[o+2]=code>>16;o+=3})
 if(coats)eachCell(corner,i=>{bytes[o]=world.cover[i];view.setUint32(o+1,world.base[i],true);o+=5})
 for(const [k,list] of more){view.setUint16(o,k,true);bytes[o+2]=list.length;o+=3;for(const coat of list){view.setUint32(o,coat,true);o+=4}}
 return bytes
}
export function decodeBlock(world,b,bytes){
 const holds=bytes[0],least=1+2*CELLS+(holds&PAINT?3*CELLS:0)+(holds&COATS?5*CELLS:0)
 if(!(holds<=(PAINT|COATS|MORE))||bytes.length<least||!(holds&MORE)&&bytes.length>least)throw Error('Damaged map')
 const corner=cornerOf(b),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 let o=1
 eachCell(corner,i=>{world.bed[i]=view.getUint16(o,true)/100;o+=2})
 if(holds&PAINT)eachCell(corner,i=>{world.paint[i]=bytes[o]|bytes[o+1]<<8|bytes[o+2]<<16;o+=3})
 if(holds&COATS)eachCell(corner,i=>{world.cover[i]=bytes[o];world.base[i]=view.getUint32(o+1,true);o+=5})
 const more=[]
 while(o<bytes.length){
  const k=view.getUint16(o,true),count=bytes[o+2];o+=3
  more.push([k,Array.from({length:count},()=>{const coat=view.getUint32(o,true);o+=4;return coat})])
 }
 if(more.length)setExtras(world,corner,more)
}
export const usedBlocks=world=>Array.from({length:BLOCKS**2},(_,b)=>b).filter(b=>{
 const corner=cornerOf(b)
 for(const layer of LAYERS)for(let y=0,i=corner;y<BLOCK;y++,i+=N)for(let k=i;k<i+BLOCK;k++)if(world[layer][k]!==EMPTY[layer])return true
 return false
})

// The part of the map with land on it, or null if there is none.
export function landBox(bed,sea){
 let x0=N,y0=N,x1=-1,y1=-1
 for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++)if(bed[i]>sea){
  if(x<x0)x0=x
  if(x>x1)x1=x
  if(y<y0)y0=y
  y1=y
 }
 return x1<0?null:{x0,y0,x1,y1}
}
// A small picture of the map for the list: heights, 64 by 64, around its land.
export function picture(bed,sea,side=64){
 const {x0,y0,x1,y1}=landBox(bed,sea)??{x0:HOME,y0:HOME,x1:HOME+OLD-1,y1:HOME+OLD-1}
 const wide=Math.min(N-1,Math.max(OLD,x1-x0+24,y1-y0+24)),from=(a,b)=>Math.max(0,Math.min(N-1-wide,(a+b-wide)/2))
 const left=from(x0,x1),top=from(y0,y1),out=new Uint8Array(side*side)
 for(let y=0;y<side;y++)for(let x=0;x<side;x++)out[y*side+x]=Math.round(bed[Math.round(top+(y+.5)*wide/side)*N+Math.round(left+(x+.5)*wide/side)])
 return out
}
