// The Land tool: draws or cuts a coastline with a beach and a sloping seabed.
//
// Heights come from the distance to the shoreline, not from adding up dabs, so
// one stroke gives the same coast however fast or often it crosses itself.
import {drift} from 'lw/brush-shapes.mjs'
export const LAND_RISE=9,SEA_DROP=18 // level ground above, and open sea below, sea level
const DEEPEST=42,REACH=52,INLAND=8
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
// Straight lines between [cells from the shore, height above or depth below
// sea level], looked up in quarter-cell steps because every cell asks each frame.
function profile(points){
 const last=points.at(-1),table=new Float32Array(last[0]*4+2).fill(last[1])
 for(let k=1;k<points.length;k++){
  const [x0,y0]=points[k-1],[x1,y1]=points[k]
  for(let q=x0*4;q<=x1*4;q++)table[q]=y0+(y1-y0)*(q/4-x0)/(x1-x0)
 }
 return s=>{
  if(s>=last[0])return last[1]
  const q=Math.max(0,s)*4,k=q|0
  return table[k]+(table[k+1]-table[k])*(q-k)
 }
}
// Both start from nothing, so the waterline runs exactly where the stroke's edge
// does and can lie anywhere between two cells.
export const rise=profile([[0,0],[1,1],[3,1.8],[7,LAND_RISE]])
export const drop=profile([[0,0],[1,1],[2,1.5],[7,4],[12,8],[19,SEA_DROP],[35,DEEPEST]])

function hash(x,y){const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v)}
export function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j
 u*=u*(3-2*u);v*=v*(3-2*v)
 const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1)
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v
}
// Fixed to the map, so strokes meet cleanly: how the shore wanders, and how
// far out the shallows run. Worked out a block at a time, where it is needed.
const BLOCK=32,fields=new Map()
function byBlock(n,fill){
 const across=Math.ceil(n/BLOCK),ready=new Uint8Array(across*across)
 return ({x0,y0,x1,y1})=>{
  for(let v=y0/BLOCK|0;v<=(y1/BLOCK|0);v++)for(let u=x0/BLOCK|0;u<=(x1/BLOCK|0);u++){
   if(ready[v*across+u])continue
   ready[v*across+u]=1
   for(let y=v*BLOCK;y<Math.min(n,v*BLOCK+BLOCK);y++)for(let x=u*BLOCK;x<Math.min(n,u*BLOCK+BLOCK);x++)fill(y*n+x,x,y)
  }
 }
}
function shoreFields(n){
 if(!fields.has(n)){
  const wander=new Float32Array(n*n),width=new Float32Array(n*n)
  fields.set(n,{wander,width,prepare:byBlock(n,(i,x,y)=>{
   wander[i]=(noise(x/9,y/9)-.5)*4+(noise(x/3.7+40,y/3.7)-.5)*1.6
   width[i]=.75+.75*noise(x/24+9,y/24+5)
  })})
 }
 return fields.get(n)
}
// A big brush draws a big coast, so it gets bays and headlands to match. There
// are none for ordinary brushes, whose shore stays close to their outline.
function baysFor(n,r){
 const sizes=[]
 for(let s=r*.9;s>12;s/=2.2)sizes.push(s)
 if(!sizes.length)return null
 const field=new Float32Array(n*n),share=Math.min(1,(r-13)/24)
 return {field,prepare:byBlock(n,(i,x,y)=>{
  let sum=0
  sizes.forEach((s,k)=>{sum+=s*(drift(x/s+k*17+3,y/s+k*29+11)-.5)})
  field[i]=.42*share*sum
 })}
}
// Distance in cells from every cell in the box to the nearest marked cell.
function distances(n,{x0,y0,x1,y1},marked){
 const w=x1-x0+1,h=y1-y0+1,d=new Float32Array(w*h),D=Math.SQRT2
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)d[y*w+x]=marked((y+y0)*n+x+x0)?0:1e4
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x;let v=d[i]
  if(x)v=Math.min(v,d[i-1]+1)
  if(y){v=Math.min(v,d[i-w]+1);if(x)v=Math.min(v,d[i-w-1]+D);if(x<w-1)v=Math.min(v,d[i-w+1]+D)}
  d[i]=v
 }
 for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){
  const i=y*w+x;let v=d[i]
  if(x<w-1)v=Math.min(v,d[i+1]+1)
  if(y<h-1){v=Math.min(v,d[i+w]+1);if(x)v=Math.min(v,d[i+w-1]+D);if(x<w-1)v=Math.min(v,d[i+w+1]+D)}
  d[i]=v
 }
 return d
}

// How far from the shore the ground still depends on it.
const INWARD=9,OUTWARD=32
const wider=({x0,y0,x1,y1},by,n)=>({x0:Math.max(0,x0-by),y0:Math.max(0,y0-by),x1:Math.min(n-1,x1+by),y1:Math.min(n-1,y1+by)})
const union=(a,b)=>a?{x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1)}:b

export function coastStroke(before,n,sea,remove=false){
 const {wander,width,prepare}=shoreFields(n)
 const inside=new Float32Array(n*n).fill(-1e4) // cells inside the drawn shape; negative outside
 let fresh=null,bays,changed=false
 return {
  written:null, // the part of the map the last step wrote
  // Extend the shape by a brush dragged from a to b.
  add(a,b,r){
   if(bays===undefined)bays=baysFor(n,r)
   const reach=r+REACH+(bays?r*.4:0),span=(p,q)=>[Math.max(0,Math.floor(Math.min(p,q)-reach)),Math.min(n-1,Math.ceil(Math.max(p,q)+reach))]
   const [x0,x1]=span(a.x,b.x),[y0,y1]=span(a.y,b.y),box={x0,y0,x1,y1}
   if(x0>x1||y0>y1)return
   fresh=union(fresh,box);prepare(box);bays?.prepare(box)
   const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy,sway=Math.min(1,r/12)
   for(let y=y0;y<=y1;y++)for(let x=x0,i=y*n+x0;x<=x1;x++,i++){
    const t=len?clamp(((x-a.x)*dx+(y-a.y)*dy)/len):0,u=x-a.x-t*dx,v=y-a.y-t*dy
    const s=r-Math.sqrt(u*u+v*v)+wander[i]*sway+(bays?bays.field[i]:0)
    if(s>inside[i])inside[i]=s
   }
  },
  // Write the coast into `out`, always starting from the ground before the
  // stroke. Only what was added since the last time is worked out again. Returns
  // whether anything differs from that ground.
  apply(out){
   this.written=fresh
   if(!fresh)return changed
   const area=wider(fresh,remove?OUTWARD:INWARD,n),w=area.x1-area.x0+1,land=i=>remove?before[i]>sea&&inside[i]<=0:before[i]>sea||inside[i]>0
   // Drawn ground is measured from the water, cut ground from the land that is left.
   const far=distances(n,area,remove?land:i=>!land(i))
   for(let y=fresh.y0;y<=fresh.y1;y++)for(let x=fresh.x0,i=y*n+x,k=(y-area.y0)*w+x-area.x0;x<=fresh.x1;x++,i++,k++){
    const s=inside[i],h=before[i],d=far[k]-1
    if(remove){
     if(s>0)out[i]=Math.min(h,sea-Math.min(SEA_DROP,drop(Math.max(s,d)/width[i])))
     else out[i]=h>sea&&s>-INLAND?Math.min(h,s<=-7?h:sea+rise(-s)):h
    }else if(s>0||h>sea&&s>-INLAND)out[i]=Math.max(h,sea+rise(Math.max(s,d)))
    else out[i]=h>sea?h:Math.max(h,sea-drop(-s/width[i]))
    if(out[i]!==h)changed=true
   }
   fresh=null
   return changed
  }
 }
}
