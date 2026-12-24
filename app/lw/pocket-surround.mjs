// Maps used to be one square with a coast made up around it, which could be seen
// but not touched. This turns that coast into land of the map itself, so an old
// map opens as it looked, with room around it.
//
// Land carries on a little way past the old edge and slopes down to a beach,
// shallows and open sea, but no farther than there is land behind it.
import {SEA_DROP,rise,drop,noise} from './pocket-coast.mjs'
import {CAMERA,N,createWorld} from './pocket-world.mjs'
export const REACH=64 // cells between the old edge and plain open sea
const FARTHEST=42 // the longest any land runs on past the edge
const THIN=6 // land narrower than this along the edge counts partly as the water behind it
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

// Heights on and around a map that is w points wide and h high. Returns a
// function of the place, from -REACH to REACH past the last point.
export function coastAround(ground,{w,h},sea){
 const open=sea-SEA_DROP,m=w+2*REACH,rows=h+2*REACH,right=w-1,low=h-1,round=2*(right+low)
 // Numbers the points along the edge, clockwise from the top left.
 const perimeter=(x,y)=>(y===0?x:x===right?right+y:y===low?2*right+low-x:2*(right+low)-y)%round
 const edge=new Float32Array(round),deep=new Uint8Array(round),passes=new Float32Array(round),run=new Float32Array(round),sums=new Float64Array(3*round+1)
 for(let y=0;y<h;y++)for(let x=0;x<w;x+=y&&y<low?right:1){
  const t=perimeter(x,y),i=y*w+x
  // How much land lies behind the edge, and the height it passes on.
  const inward=(x===0?1:x===right?-1:0)+(y===0?w:y===low?-w:0)
  let cells=0
  while(cells<FARTHEST&&ground[i+cells*inward]>sea)cells++
  const behind=Math.max(open,ground[i+cells*inward])
  edge[t]=ground[i];deep[t]=cells
  passes[t]=cells&&cells<THIN?behind+(edge[t]-behind)*(cells/THIN)**2:edge[t]
  // How far land of ordinary height runs on, varying along the edge.
  const stretch=7+22*noise(x/33+13.3,y/33+27.7)+9*noise(x/14+5.1,y/14+8.6),up=edge[t]-sea
  run[t]=up<=0?0:Math.min(cells,stretch*Math.min(1,up/9)+Math.max(0,up-9)*.2)
 }
 // Taper towards water, so a coast crossing the edge rounds off naturally.
 for(let lap=0;lap<2;lap++){
  for(let t=0;t<round;t++)run[t]=Math.min(run[t],run[(t+round-1)%round]+.8)
  for(let t=round-1;t>=0;t--)run[t]=Math.min(run[t],run[(t+1)%round]+.8)
 }
 for(let t=0;t<3*round;t++)sums[t+1]=sums[t]+passes[t%round]
 const mean=(t,wide)=>{const a=Math.max(0,Math.round(t+round-wide)),b=Math.min(3*round,Math.round(t+round+wide)+1);return(sums[b]-sums[a])/(b-a)}
 // Distance inside the new shoreline: spread outward from the edge, twice over the grid.
 const shore=new Float32Array(m*rows).fill(-1e3),on=(x,y)=>x>=0&&y>=0&&x<=right&&y<=low
 for(let y=0;y<h;y++)for(let x=0;x<w;x+=y&&y<low?right:1){const t=perimeter(x,y);if(edge[t]>sea)shore[(y+REACH)*m+x+REACH]=run[t]}
 const each=(back,near)=>{
  for(let a=0;a<rows;a++)for(let b=0;b<m;b++){
   const j=back?rows-1-a:a,i=back?m-1-b:b,k=j*m+i
   if(on(i-REACH,j-REACH))continue
   for(const [di,dj,far] of near)if(i+di>=0&&j+dj>=0&&i+di<m&&j+dj<rows){const s=shore[k+dj*m+di]-far;if(s>shore[k])shore[k]=s}
  }
 }
 each(false,[[-1,0,1],[0,-1,1],[-1,-1,Math.SQRT2],[1,-1,Math.SQRT2]])
 each(true,[[1,0,1],[0,1,1],[1,1,Math.SQRT2],[-1,1,Math.SQRT2]])
 return (x,y)=>{
  if(on(x,y))return ground[y*w+x]
  const bx=clamp(x,0,right),by=clamp(y,0,low),d=Math.hypot(x-bx,y-by),t=perimeter(bx,by)
  if(x< -REACH||y< -REACH||x>right+REACH||y>low+REACH)return open
  const level=mean(t,Math.min(d*.6,14)),loose=Math.min(1,d/7),rough=noise(x/6,y/6)
  const wander=(noise(x/13+70,y/13)-.5)*12+(noise(x/5.1+40,y/5.1)-.5)*4,s=shore[(y+REACH)*m+x+REACH]+wander*loose*Math.min(1,deep[t]/12)
  let z
  if(level>sea&&s>0){
   const up=level-sea,full=Math.max(8,run[t])
   // Gentle ground to a beach; higher ground falls away over the same distance.
   z=sea+Math.min(up,rise(s))+Math.max(0,up-9)*ease(3,full+1,s+7*(rough-.6)*Math.min(1,d/3))*(1-.35*loose*rough)
   z=Math.min(z,level)
  }else{
   const bed=Math.min(level,sea-.4),deep=bed+(open-bed)*ease(0,42,d*(.75+.9*noise(x/37+21,y/37+3)))
   // Shallows along the new shore, coming up gently out of deep water at the edge.
   const shoal=sea-drop(Math.max(0,-s)/(.75+.75*noise(x/24+9,y/24+5)))
   z=deep+Math.max(0,shoal-deep)*ease(0,Math.min(22,Math.max(1,shoal-deep)),d)
  }
  return z+(open-z)*ease(REACH-14,REACH-2,Math.max(d,-x,-y,x-right,y-low))
 }
}

// Where the first point of a map of this size goes.
export const placeOf=({w,h})=>({x:CAMERA.middle-(w>>1),y:CAMERA.middle-(h>>1)})
// Puts an old map in the middle of the large one. Paint that reached its edge
// carries on over the new coast as a mirror image, and gives way to the beach.
export function placeMap({h:heights,p,base,alpha,extra},size,sea){
 const {w,h}=size,world=createWorld(),height=coastAround(heights,size,sea),{x:left,y:top}=placeOf(size)
 const fold=(v,n)=>v<0?-v:v>n-1?2*(n-1)-v:v
 const share=(coat,keep)=>{const weight=Math.round((coat>>>24)*keep);return weight?(coat&0xffffff)+weight*16777216:0}
 for(let y=-REACH;y<h+REACH;y++)for(let x=-REACH;x<w+REACH;x++){
  const i=(y+top)*N+x+left,z=world.bed[i]=height(x,y)
  if(x>=0&&y>=0&&x<w&&y<h){
   const j=y*w+x
   world.paint[i]=p[j];world.base[i]=base[j];world.cover[i]=alpha[j]
   if(extra.has(j))world.extra.set(i,extra.get(j))
   continue
  }
  const bx=clamp(x,0,w-1),by=clamp(y,0,h-1),e=by*w+bx,past=Math.max(Math.abs(x-bx),Math.abs(y-by))
  const painted=Math.min(1,((p[e]?alpha[e]:0)+(base[e]>>>24)+(extra.get(e)??[]).reduce((sum,coat)=>sum+(coat>>>24),0))/255)
  const keep=painted*ease(1.5,6,z-sea)*(1-ease(9,30,past)),j=fold(y,h)*w+fold(x,w)
  if(!keep||!p[j]||!Math.round(alpha[j]*keep))continue
  world.paint[i]=p[j];world.cover[i]=Math.round(alpha[j]*keep);world.base[i]=share(base[j],keep)
  const more=(extra.get(j)??[]).map(coat=>share(coat,keep)).filter(Boolean)
  if(more.length)world.extra.set(i,more)
 }
 return world
}
