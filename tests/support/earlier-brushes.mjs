// The brushes before Soft, Sharp, Rough and Scattered, kept to check that the new
// ones are no weaker. Neither app uses them any more.
import './app-modules.mjs';
const {dims}=await import('../../app/lw/grid.mjs'),{noise,spikeSlope}=await import('../../app/lw/sculpt.mjs'),{DEFAULT_CEILING,DEFAULT_FLOOR}=await import('../../app/lw/terrain.mjs');
const isSquareBrush=preset=>preset==='hard-square'||preset==='soft-square';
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
function limitSlope(a,n,x0,y0,x1,y1,dir,pre,m){const{w:gw,h:gh}=dims(n);x0=Math.max(0,x0-1);y0=Math.max(0,y0-1);x1=Math.min(gw-1,x1+1);y1=Math.min(gh-1,y1+1);
 for(let pass=0;pass<3;pass++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){let i=y*gw+x,h=a[i];if(dir>0?h<=pre[i]:h>=pre[i])continue;
  let lo=Infinity,hi=-Infinity;if(x>0){lo=Math.min(lo,a[i-1]);hi=Math.max(hi,a[i-1]);}if(x<gw-1){lo=Math.min(lo,a[i+1]);hi=Math.max(hi,a[i+1]);}if(y>0){lo=Math.min(lo,a[i-gw]);hi=Math.max(hi,a[i-gw]);}if(y<gh-1){lo=Math.min(lo,a[i+gw]);hi=Math.max(hi,a[i+gw]);}
  if(dir>0&&h>lo+m)a[i]=Math.max(pre[i],lo+m);else if(dir<0&&h<hi-m)a[i]=Math.min(pre[i],hi-m);}}
// Raise and Lower with a percentage Strength. Each dab adds strength/100 × 3 ×
// footprint weight, eased into the height range. `pre` is the terrain before the
// stroke, so cliffs that already existed are left alone.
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
export const scaledStrength=(strength,r,amount=1)=>strength*Math.max(.5,Math.min(4,r/4))*amount
