// Pocket's brushes. Four shapes serve every tool, each of them round or square.
// Studio keeps its own in sculpt.mjs.
import {noise,spikeSlope} from 'lw/sculpt.mjs'

export const BRUSHES=[['soft','Soft'],['sharp','Sharp'],['rough','Rough'],['scattered','Scattered']]

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
const ease=(a,b,v)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v)}

// Smooth random ground, 0 to 1. It is fixed to the map, so strokes that cross
// or repeat agree with each other.
const WRAP=128,lattice=Float32Array.from({length:WRAP*WRAP},(_,i)=>noise(i%WRAP,Math.floor(i/WRAP)))
export function drift(x,y){
 const i=Math.floor(x),j=Math.floor(y)
 let u=x-i,v=y-j
 u*=u*(3-2*u);v*=v*(3-2*v)
 const near=(j&WRAP-1)*WRAP,far=(j+1&WRAP-1)*WRAP,left=i&WRAP-1,right=i+1&WRAP-1
 const a=lattice[near+left],b=lattice[near+right],c=lattice[far+left],d=lattice[far+right]
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v
}

// How strongly each brush acts on map cell (x, y), which lies d of the way from
// its middle (0) to its edge (1). Relief is for Raise and Lower, where the brush
// is a landform. Everywhere else it is a covering.
const shapes={
 soft(r,relief){
  if(relief)return d=>(1-d*d*Math.sqrt(d))**2
  const broad=clamp((r-3)/9)
  return d=>{
   const small=(1-d*d)**2,wide=(1-.10*d*d)*(1-ease(.70,1,d))
   return small+(wide-small)*broad
  }
 },
 // The last cell is partly covered, so the edge is a line and not a staircase.
 sharp:r=>d=>Math.min(1,(1-d)*r),
 rough(r,relief){
  const s=Math.max(2.4,r*.40)
  const uneven=(x,y)=>drift(x/s+31,y/s+7)*.62+drift(x/s*2.3+5,y/s*2.3+61)*.38
  if(!relief)return (d,x,y)=>clamp((.80-d+(uneven(x,y)-.5)*.62)*r/1.3)*Math.min(1,(1-d)*r)
  // Spurs and gullies, finer ones on top of coarser.
  const size=[],share=[],foot=Math.min(.4,2.5/r)
  let sum=0
  for(let t=Math.max(2.2,r*.34),g=1;size.length<4&&(!size.length||t>2);t/=2.15,g*=.52){size.push(t);share.push(g);sum+=g}
  return (d,x,y)=>{
   let spur=0
   for(let k=0;k<size.length;k++)spur+=share[k]/sum*(1-Math.abs(2*drift(x/size[k]+9+k*37,y/size[k]+3+k*11)-1))
   const body=Math.max(0,1-d*(.88+.12*d)*(1+(.5-uneven(x,y))*.7))
   return Math.min(1,body*(.88+.12*body)*(.42+.78*spur))*ease(0,foot,1-d)
  }
 },
 // Few and far between in a wide brush. A small one leaves more, or most taps
 // would fall in the gaps and do nothing.
 scattered(r,relief){
  const s=2.6+r*.03,sparse=.50-.20*clamp((10-r)/8)
  return (d,x,y)=>{
   const n=drift(x/s+17,y/s+40)*.74+drift(x/s*1.85+3,y/s*1.85+90)*.26,bar=sparse+.34*d*d*d
   return relief?.55*ease(bar,bar+.34,n)*Math.min(1,(1-d)*r):ease(bar,bar+.10,n)
  }
 }
}
// Returns how strongly a brush of reach r acts, 0 to 1, on map cell (x, y),
// which lies (dx, dy) from the middle of the brush.
export function brushShape({kind,square=false},r,relief=false){
 const shape=(Object.hasOwn(shapes,kind)?shapes[kind]:shapes.soft)(r,relief)
 return (x,y,dx,dy)=>{
  const d=(square?Math.max(Math.abs(dx),Math.abs(dy)):Math.sqrt(dx*dx+dy*dy))/r
  return d<1?shape(d,x,y):0
 }
}

// What Pocket's seven earlier brushes are called now.
const EARLIER={soft:{kind:'soft'},hard:{kind:'sharp'},'soft-square':{kind:'soft',square:true},'hard-square':{kind:'sharp',square:true},
 grain:{kind:'scattered'},coast:{kind:'rough'},line:{kind:'soft',straight:true}}
// Brings one tool's saved settings up to date, whatever state they are in.
export function carryOver(saved){
 const cfg=saved&&typeof saved==='object'&&!Array.isArray(saved)?saved:{}
 if('tip' in cfg){
  if(Object.hasOwn(EARLIER,cfg.tip))Object.assign(cfg,{square:false,straight:false},EARLIER[cfg.tip])
  delete cfg.tip
 }
 if(!Object.hasOwn(shapes,cfg.kind))cfg.kind='soft'
 return cfg
}

// What the brushes do to the ground: heights a, on a square map n cells wide.
// Push is the strength in percent, times how many dabs' worth to give at once.

// The height one dab adds at full strength. A small brush makes a smaller hill,
// not a fainter one.
const dabHeight=r=>3*Math.min(4,3.5*(r/12)**(r<12?.25:.4))

// Raises (dir 1) or lowers (dir -1) the ground at p. Drawn there from another
// point in one sweep, the ground ends up at least so far from pre, the ground
// before the stroke, and going over it again adds nothing. With from null, the
// dab adds to what is there. A taper eases the front of a moving brush.
export function raiseGround(a,n,p,r,{brush,dir=1,push,pre,floor,ceiling,from=p,taper=false}){
 const shape=brushShape(brush,r,true),tall=push/100*dabHeight(r),base=from&&pre?pre:a
 const ax=from?.x??p.x,ay=from?.y??p.y,dx=p.x-ax,dy=p.y-ay,long=dx*dx+dy*dy
 const x0=Math.max(0,Math.floor(Math.min(ax,p.x)-r)),x1=Math.min(n-1,Math.ceil(Math.max(ax,p.x)+r))
 const y0=Math.max(0,Math.floor(Math.min(ay,p.y)-r)),y1=Math.min(n-1,Math.ceil(Math.max(ay,p.y)+r))
 const front=taper&&long?1/(Math.sqrt(long)*Math.min(r,10)):0
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  // Where along the way the brush comes closest to this cell.
  let t=0
  if(long){
   const u=x-ax,v=y-ay
   t=clamp(brush.square?(u*Math.sign(dx)+v*Math.sign(dy))/(Math.abs(dx)+Math.abs(dy)):(u*dx+v*dy)/long)
  }
  let w=shape(x,y,x-ax-t*dx,y-ay-t*dy)
  if(!w)continue
  if(front){
   const ahead=((x-p.x)*dx+(y-p.y)*dy)*front
   if(ahead>0)w=Math.min(w,Math.max(0,1-ahead*ahead)**2)
  }
  // The last steps before a height limit come slowly.
  const i=y*n+x,h=base[i],room=dir>0?ceiling-h:h-floor
  if(room<=0)continue
  const change=Math.min(room,w*tall*clamp(room/14,.08,1))
  a[i]=dir>0?Math.max(a[i],h+change):Math.min(a[i],h-change)
 }
 if(pre)easeSlopes(a,n,x0,y0,x1,y1,dir,pre)
}
// Nothing a stroke builds is steeper than about 68 degrees, so it makes cliffs
// and not needles. Ground that was steeper before is left alone. One pass only
// carries the limit one way across, so passes alternate until all is settled.
function easeSlopes(a,n,x0,y0,x1,y1,dir,pre){
 const most=spikeSlope(n)
 for(let pass=0,settled=false;!settled&&pass<12;pass++){
  settled=true
  for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
   const x=pass&1?x0+x1-k:k,y=pass&1?y0+y1-j:j,i=y*n+x,h=dir*a[i],was=dir*pre[i]
   if(h<=was)continue
   let low=Infinity
   if(x>0)low=dir*a[i-1]
   if(x<n-1)low=Math.min(low,dir*a[i+1])
   if(y>0)low=Math.min(low,dir*a[i-n])
   if(y<n-1)low=Math.min(low,dir*a[i+n])
   if(h<=low+most)continue
   a[i]=dir*Math.max(was,low+most)
   if(h>low+most+.01)settled=false
  }
 }
}

// A small brush passes over a spot sooner, so each of its dabs counts for more.
const dabShare=(r,push)=>push*Math.max(1,12/r)**.6

// Moves the ground towards the average of its surroundings, which reach further
// for a bigger brush. A running total makes that quick at any size.
let total=new Float64Array(0)
export function smoothGround(a,n,p,r,{push}){
 const shape=brushShape({kind:'soft'},r),share=dabShare(r,push)/500,reach=clamp(Math.round(r*.36),2,9)
 const x0=Math.max(0,Math.floor(p.x-r)),x1=Math.min(n-1,Math.ceil(p.x+r)),y0=Math.max(0,Math.floor(p.y-r)),y1=Math.min(n-1,Math.ceil(p.y+r))
 const left=Math.max(0,x0-reach),top=Math.max(0,y0-reach),wide=Math.min(n-1,x1+reach)-left+2,high=Math.min(n-1,y1+reach)-top+2
 if(x1<x0||y1<y0)return
 if(total.length<wide*high)total=new Float64Array(wide*high)
 total.fill(0,0,wide)
 for(let y=1;y<high;y++){
  let line=0
  total[y*wide]=0
  for(let x=1;x<wide;x++){line+=a[(y+top-1)*n+x+left-1];total[y*wide+x]=total[(y-1)*wide+x]+line}
 }
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const w=shape(x,y,x-p.x,y-p.y)
  if(!w)continue
  const l=Math.max(0,x-reach)-left,m=Math.min(n-1,x+reach)-left+1,t=Math.max(0,y-reach)-top,b=Math.min(n-1,y+reach)-top+1
  const mean=(total[b*wide+m]-total[t*wide+m]-total[b*wide+l]+total[t*wide+l])/((m-l)*(b-t)),i=y*n+x
  a[i]+=(mean-a[i])*Math.min(1,w*share)
 }
}
// Moves the ground towards one height. With edges, the rim of the map is kept.
export function flattenGround(a,n,p,r,{brush,push,target,edges=false}){
 const shape=brushShape(brush,r),share=dabShare(r,push)/1000
 const x0=Math.max(0,Math.floor(p.x-r)),x1=Math.min(n-1,Math.ceil(p.x+r)),y0=Math.max(0,Math.floor(p.y-r)),y1=Math.min(n-1,Math.ceil(p.y+r))
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  let w=shape(x,y,x-p.x,y-p.y)
  if(edges)w*=Math.min(1,x/4,y/4,(n-1-x)/4,(n-1-y)/4)
  if(w)a[y*n+x]+=(target-a[y*n+x])*Math.min(1,w*share)
 }
}
