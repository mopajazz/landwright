// Shared Studio brush kernels. Keep weights, clipping and height limits in sync.
import {dims} from 'lw/grid.mjs'
import {verticalScale} from 'lw/terrain3d.mjs'
export function noise(x,y){let v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);}
export const isSquareBrush=preset=>preset==='hard-square'||preset==='soft-square';
export function brushWeight(x,y,cx,cy,r,preset='soft'){
 const dx=(x-cx)/r,dy=(y-cy)/r;
 // The larger axis distance gives square contours with the same falloff.
 const d=isSquareBrush(preset)?Math.max(Math.abs(dx),Math.abs(dy)):Math.hypot(dx,dy);
 const edge=preset==='coast'?.88+.08*Math.sin(Math.atan2(dy,dx)*7)+.06*Math.sin(Math.atan2(dy,dx)*13):1;
 if(d>=edge)return 0;
 if(preset==='hard'||preset==='hard-square')return 1;
 // Broad center with a gentle shoulder. Keep the original small detail tips.
 if(preset==='soft'||preset==='soft-square'){
  const t=Math.max(0,(d-.70)/.30)
  const broad=(1-.10*d*d)*(1-t*t*(3-2*t))
  const detail=(1-d*d)**2
  return detail+(broad-detail)*Math.max(0,Math.min(1,(r-3)/9))
 }
 let w=preset==='coast'?Math.min(1,(edge-d)*8):(1-d*d)**2;
 if(preset==='grain')w*=noise(x,y)>.57?.75:.05;
 return w;
}
export function stroke(a,n,cx,cy,r,p,tool,target=100,{preserveBoundary=true,preset='soft'}={}){const{w:gw,h:gh}=dims(n);let original=tool==='smooth'?a.slice():a;for(let y=Math.max(0,Math.floor(cy-r));y<Math.min(gh,cy+r);y++)for(let x=Math.max(0,Math.floor(cx-r));x<Math.min(gw,cx+r);x++){let w=brushWeight(x,y,cx,cy,r,preset);if(!w)continue;const i=y*gw+x;if(tool==='smooth'){let sum=0,c=0;for(let yy=Math.max(0,y-2);yy<=Math.min(gh-1,y+2);yy++)for(let xx=Math.max(0,x-2);xx<=Math.min(gw-1,x+2);xx++){sum+=original[yy*gw+xx];c++;}a[i]+=(sum/c-a[i])*w*p/15;}else if(tool==='flatten'){if(preserveBoundary)w*=Math.min(1,x/4,y/4,(gw-1-x)/4,(gh-1-y)/4);a[i]+=(target-a[i])*w*p/30;}else a[i]+=w*p*(tool==='lower'?-1:1);a[i]=Math.max(0,Math.min(255,a[i]));}}
export const DEFAULT_FLOOR=20,DEFAULT_CEILING=190,FLOOR_MAX=120,CEILING_MIN=100,MIN_RANGE=30;
export function validHeightRange(floor,ceiling){return Number.isInteger(floor)&&Number.isInteger(ceiling)&&floor>=0&&floor<=FLOOR_MAX&&ceiling>=CEILING_MIN&&ceiling<=255&&ceiling-floor>=MIN_RANGE;}
export const maxSlope=n=>1.2/verticalScale(n);
function limitSlope(a,n,x0,y0,x1,y1,dir,pre,m=maxSlope(n)){const{w:gw,h:gh}=dims(n);x0=Math.max(0,x0-1);y0=Math.max(0,y0-1);x1=Math.min(gw-1,x1+1);y1=Math.min(gh-1,y1+1);
 for(let pass=0;pass<3;pass++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){let i=y*gw+x,h=a[i];if(dir>0?h<=pre[i]:h>=pre[i])continue;
  let lo=Infinity,hi=-Infinity;if(x>0){lo=Math.min(lo,a[i-1]);hi=Math.max(hi,a[i-1]);}if(x<gw-1){lo=Math.min(lo,a[i+1]);hi=Math.max(hi,a[i+1]);}if(y>0){lo=Math.min(lo,a[i-gw]);hi=Math.max(hi,a[i-gw]);}if(y<gh-1){lo=Math.min(lo,a[i+gw]);hi=Math.max(hi,a[i+gw]);}
  if(dir>0&&h>lo+m)a[i]=Math.max(pre[i],lo+m);else if(dir<0&&h<hi-m)a[i]=Math.min(pre[i],hi-m);}}
// Raise/Lower with a percentage Strength (v2.11.1). Each dab adds
// strength/100 × 3 × footprint weight, so repeated strokes keep building, as
// before v2.10. It still eases into the height range and never passes it, and a
// loose spike guard (about 68° in 3D) stops single-cell needles; ordinary
// strokes never reach it. `pre` is the terrain before the stroke, so cliffs
// that already existed are left alone.
export const spikeSlope=n=>2.5/verticalScale(n);
export function strengthStroke(a,n,cx,cy,r,{dir=1,strength=8,pre,floor=DEFAULT_FLOOR,ceiling=DEFAULT_CEILING,preset='soft',from=null}={}){
 const {w:gw,h:gh}=dims(n)
 const ax=from?.x??cx,ay=from?.y??cy,dx=cx-ax,dy=cy-ay,len2=dx*dx+dy*dy
 const x0=Math.max(0,Math.floor(Math.min(ax,cx)-r)),x1=Math.min(gw-1,Math.ceil(Math.max(ax,cx)+r))
 const y0=Math.max(0,Math.floor(Math.min(ay,cy)-r)),y1=Math.min(gh-1,Math.ceil(Math.max(ay,cy)+r))
 const p=strength/100*3,soft=14,square=isSquareBrush(preset)
 // Taper only along the direction of travel, independent of brush width.
 const lead=len2&&(preset==='soft'||preset==='soft-square')?1/(Math.sqrt(len2)*Math.min(r,10)):0
 // Swept strokes take the strongest footprint from the original surface.
 // Repeated samples, pauses and reversals cannot accumulate a summit.
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  let t=0
  if(len2){
   const u=x-ax,v=y-ay
   t=square?(u*Math.sign(dx)+v*Math.sign(dy))/(Math.abs(dx)+Math.abs(dy)):(u*dx+v*dy)/len2
   t=Math.max(0,Math.min(1,t))
  }
  let w=brushWeight(x,y,ax+t*dx,ay+t*dy,r,preset)
  if(lead&&w){
   const ahead=((x-cx)*dx+(y-cy)*dy)*lead
   if(ahead>0)w=Math.min(w,Math.max(0,1-ahead*ahead)**2)
  }
  if(!w)continue
  const i=y*gw+x,h=from&&pre?pre[i]:a[i]
  const room=dir>0?ceiling-h:h-floor
  if(room<=0)continue
  const change=Math.min(room,w*p*Math.max(.08,Math.min(1,room/soft)))
  a[i]=dir>0?Math.max(a[i],h+change):Math.min(a[i],h-change)
 }
 if(pre)limitSlope(a,n,x0,y0,x1,y1,dir,pre,spikeSlope(n))
}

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
export const softTip=key=>key==='soft'||key==='soft-square'
export const scaledStrength=(strength,r,amount=1)=>strength*Math.max(.5,Math.min(4,r/4))*amount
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
