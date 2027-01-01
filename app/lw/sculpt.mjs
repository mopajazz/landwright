// What the brushes of Pocket and Studio share: a stroke's timing and how it follows
// the pointer.
import {verticalScale} from 'lw/terrain3d.mjs'
export function noise(x,y){let v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);}
// The round footprint of River, soft from middle to edge.
function round(d,r){
 // Broad center with a gentle shoulder. Keep the original small detail tips.
 const t=Math.max(0,(d-.70)/.30)
 const broad=(1-.10*d*d)*(1-t*t*(3-2*t))
 const detail=(1-d*d)**2
 return detail+(broad-detail)*Math.max(0,Math.min(1,(r-3)/9))
}
// How strongly River ('soft') and Land ('coast') act on a cell. All other tools
// use the brushes in brush-shapes.mjs.
export function brushWeight(x,y,cx,cy,r,preset='soft'){
 const dx=(x-cx)/r,dy=(y-cy)/r,d=Math.hypot(dx,dy);
 if(preset!=='coast')return d<1?round(d,r):0;
 const edge=.88+.08*Math.sin(Math.atan2(dy,dx)*7)+.06*Math.sin(Math.atan2(dy,dx)*13);
 return d<edge?Math.min(1,(edge-d)*8):0;
}
// A loose guard, about 68° in 3D, that stops single-cell needles.
export const spikeSlope=n=>2.5/verticalScale(n);
const mix=(a,b,t)=>a+(b-a)*t
export function sweepRidge(stroke,a,b,stamp){
 const d=Math.hypot(b.x-a.x,b.y-a.y)
 if(d<1e-6)return
 const r=stroke.r
 // A large brush should reach full strength even on a short drag.
 const taper=Math.min(r,10)
 const path=stroke.path??=[{...a,s:0}]
 const end=path.at(-1).s+d
 path.push({...b,s:end})
 const at=s=>{
  let j=1
  while(j<path.length-1&&path[j].s<s)j++
  const u=path[j-1],v=path[j],t=(s-u.s)/(v.s-u.s)
  return {x:mix(u.x,v.x,t),y:mix(u.y,v.y,t)}
 }
 // Use the strongest contribution at each cell, never the sum.
 for(const [lag,gain] of [[0,.12],[.28,.34],[.55,.64],[.86,1]]){
  const hi=end-lag*taper,lo=Math.max(0,hi-d)
  if(hi<=lo)continue
  let p=at(lo)
  for(const q of path)if(q.s>lo&&q.s<hi){stamp(q,gain,p);p=q}
  stamp(at(hi),gain,p)
 }
 while(path.length>2&&path[1].s<=end-taper)path.shift()
}

export const brushDefaults={size:24,strength:45,target:80}
// Raise and Lower start gentler than Smooth and Flatten: at 45% one quick stroke is a hill.
export const startStrength=tool=>tool==='raise'||tool==='lower'?25:brushDefaults.strength
export function sampleBlend(a,b,r,stamp){
 const d=Math.hypot(a.x-b.x,a.y-b.y),spacing=Math.min(3,r*.6)
 if(d<=1e-5)return
 const count=Math.ceil(d/spacing)
 for(let j=1;j<=count;j++)stamp({x:mix(a.x,b.x,j/count),y:mix(a.y,b.y,j/count)},d/(spacing*count))
}

// Raise and Lower keep building while the button or finger is down, as in
// WorldPainter. Returns how much to add this frame (0 = nothing).
// A Mac's three-finger drag holds the button for a moment after the fingers
// lift, so stillness after a drag only counts once it is clearly a hold.
// A straight line only builds at rest, or aiming it slowly would make it taller.
const HOLD_RATE=6,PRESS_DELAY=80,MOVING=100,REST_DELAY=700
// A slow computer builds as much in the same time. Only a real stall counts less.
export const LONGEST_FRAME=250
export function holdAmount({start,moved,dragged,line},now,dt){
 const moving=dragged&&!line&&now-moved<MOVING
 const holding=dragged?now-moved>REST_DELAY:now-start>PRESS_DELAY
 return moving||holding?HOLD_RATE*Math.min(dt,LONGEST_FRAME)/1000:0
}
