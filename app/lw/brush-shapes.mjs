// The brushes of Pocket and Studio. Four shapes serve every tool, each of them
// round or square. A map n is as many cells wide as high, or {w, h}.
import {dims} from 'lw/grid.mjs'
import {noise,spikeSlope} from 'lw/sculpt.mjs'

export const BRUSHES=[['soft','Soft'],['sharp','Sharp'],['rough','Rough'],['scattered','Scattered']]

// The plain round brush, for tools that need no other.
export const SOFT={kind:'soft'}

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
 scattered(r,relief,grain){
  const s=2.6*grain+r*.03,sparse=.50-.20*clamp((10-r/grain)/8)
  return (d,x,y)=>{
   const n=drift(x/s+17,y/s+40)*.74+drift(x/s*1.85+3,y/s*1.85+90)*.26,bar=sparse+.34*d*d*d
   return relief?.55*ease(bar,bar+.34,n)*Math.min(1,(1-d)*r):ease(bar,bar+.10,n)
  }
 }
}
// Returns how strongly a brush of reach r acts, 0 to 1, on map cell (x, y),
// which lies (dx, dy) from the middle of the brush. In Pocket a brush seen from
// afar covers more ground, and grain says how many times more than up close.
export function brushShape({kind,square=false,grain=1},r,relief=false){
 const shape=(Object.hasOwn(shapes,kind)?shapes[kind]:shapes.soft)(r,relief,grain)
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

// Draws the brush from one point to another in one go. For each cell it touches,
// act gets the cell, how strongly the brush acts there where it comes closest,
// and the cell's place on the map.
export function sweep(n,from,to,r,brush,act,relief=false){
 const shape=brushShape(brush,r,relief),{x:ax,y:ay}=from,dx=to.x-ax,dy=to.y-ay,{w:gw}=dims(n)
 const {x0,y0,x1,y1}=box(n,from,to,r)
 // A square comes closest where it is as far off sideways as it is up or down.
 const [ux,uy]=brush.square?[Math.sign(dx),Math.sign(dy)]:[dx,dy],long=ux*dx+uy*dy
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const u=x-ax,v=y-ay,t=long?clamp((u*ux+v*uy)/long):0,w=shape(x,y,u-t*dx,v-t*dy)
  if(w)act(y*gw+x,w,x,y)
 }
}
// The part of the map that lies within reach of the brush on its way.
export function box(n,a,b,r){
 const {w,h}=dims(n)
 return {x0:Math.max(0,Math.floor(Math.min(a.x,b.x)-r)),x1:Math.min(w-1,Math.ceil(Math.max(a.x,b.x)+r)),
  y0:Math.max(0,Math.floor(Math.min(a.y,b.y)-r)),y1:Math.min(h-1,Math.ceil(Math.max(a.y,b.y)+r))}
}

// How to show a brush whose middle is at (x, y) on the map, before it does
// anything. The outline is a closed line of points {x, y}, seen from the middle.
// Rough is drawn by its own ragged edge.
const RAYS=96,FAINTEST=.08
export function brushOutline(brush,r,relief,x,y){
 const shape=brushShape(brush,r,relief)
 return Array.from({length:RAYS},(_,k)=>{
  const angle=k/RAYS*Math.PI*2,c=Math.cos(angle),s=Math.sin(angle)
  const reach=brush.square?r/Math.max(Math.abs(c),Math.abs(s)):r
  let t=1
  if(brush.kind==='rough')while(t>.25&&shape(x+c*reach*t,y+s*reach*t,c*reach*t,s*reach*t)<FAINTEST)t-=1/64
  return {x:c*reach*t,y:s*reach*t}
 })
}
// The patches that Scattered would fill: closed shapes of points on map n. Between
// the cells they follow the brush as if it were drawn on paper.
export function brushPatches(n,brush,r,relief,x,y){
 const shape=brushShape(brush,r,relief),{x0,y0,x1,y1}=box(n,{x,y},{x,y},r),patches=[]
 // Wide brushes are drawn a little coarser, in steps that stay in place.
 const side=Math.ceil(r/32),grid=(a,b)=>{const at=[a];for(let v=a-a%side+side;v<b;v+=side)at.push(v);at.push(b);return at}
 const xs=grid(x0,x1),ys=grid(y0,y1),row=y1=>xs.map(x1=>shape(x1,y1,x1-x,y1-y)-FAINTEST)
 for(let j=1,above=row(ys[0]);j<ys.length;j++){
  const below=row(ys[j]),t=ys[j-1],b=ys[j]
  let strip=null
  for(let i=1;i<xs.length;i++){
   const l=xs[i-1],r=xs[i],corners=[[l,t,above[i-1]],[r,t,above[i]],[r,b,below[i]],[l,b,below[i-1]]]
   // Cells that are filled all over join up to one strip.
   if(corners.every(c=>c[2]>=0)){
    if(strip)strip[1].x=strip[2].x=r
    else patches.push(strip=corners.map(c=>({x:c[0],y:c[1]})))
    continue
   }
   strip=null
   const patch=[]
   corners.forEach((c,k)=>{
    const d=corners[(k+1)%4]
    if(c[2]>=0)patch.push({x:c[0],y:c[1]})
    if(c[2]>=0!==d[2]>=0){const u=c[2]/(c[2]-d[2]);patch.push({x:c[0]+(d[0]-c[0])*u,y:c[1]+(d[1]-c[1])*u})}
   })
   if(patch.length>2)patches.push(patch)
  }
  above=below
 }
 return patches
}

// What the brushes do to the ground: heights a, on map n, at p or all the way
// there from another point. Push is the strength in percent, times how many dabs'
// worth to give at once.

// The height one dab adds at full strength. A small brush makes a smaller hill,
// not a fainter one. Soft and Rough are only at their full height in places, so
// they get more to build as fast as a solid brush.
const LIFT={soft:1.35,rough:1.5}
const dabHeight=(kind,r)=>15.7*r/(r+4)*(LIFT[kind]||1)

// How far the front of a moving Soft brush takes to fade. Seen from afar it is as
// long on screen as close by.
export const tipOf=(brush,r)=>Math.min(r,10*(brush?.grain||1))

// Raises (dir 1) or lowers (dir -1) the ground. It ends up at least so far from
// pre, the ground before the stroke, and going over it again adds nothing. With
// from null, the dab adds to what is there. A taper eases the front of a moving
// brush. Nothing a stroke builds is steeper than so many steps per cell, by
// default about 68 degrees, so it makes cliffs and not needles.
export function raiseGround(a,n,p,r,{brush,dir=1,push,pre,floor,ceiling,from=p,taper=false,steepest=spikeSlope(n)}){
 const start=from||p,tall=push/100*dabHeight(brush.kind,r),base=from?pre:a
 const dx=p.x-start.x,dy=p.y-start.y,long=Math.hypot(dx,dy),front=taper&&long?1/(long*tipOf(brush,r)):0
 sweep(n,start,p,r,brush,(i,w,x,y)=>{
  if(front){
   const ahead=((x-p.x)*dx+(y-p.y)*dy)*front
   if(ahead>0)w=Math.min(w,Math.max(0,1-ahead*ahead)**2)
  }
  // The last steps before a height limit come slowly.
  const h=base[i],room=dir>0?ceiling-h:h-floor
  if(room<=0)return
  const change=Math.min(room,w*tall*clamp(room/14,.08,1))
  a[i]=dir>0?Math.max(a[i],h+change):Math.min(a[i],h-change)
 },true)
 easeSlopes(a,n,box(n,start,p,r),dir,pre,steepest)
}
// Ground that was steeper before is left alone. One pass only carries the limit
// one way across, so passes alternate until all is settled.
function easeSlopes(a,n,{x0,y0,x1,y1},dir,pre,steepest){
 const {w,h:high}=dims(n)
 for(let pass=0,settled=false;!settled&&pass<12;pass++){
  settled=true
  for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
   const x=pass&1?x0+x1-k:k,y=pass&1?y0+y1-j:j,i=y*w+x,h=dir*a[i],was=dir*pre[i]
   if(h<=was)continue
   let low=Infinity
   if(x>0)low=dir*a[i-1]
   if(x<w-1)low=Math.min(low,dir*a[i+1])
   if(y>0)low=Math.min(low,dir*a[i-w])
   if(y<high-1)low=Math.min(low,dir*a[i+w])
   if(h<=low+steepest)continue
   a[i]=dir*Math.max(was,low+steepest)
   if(h>low+steepest+.01)settled=false
  }
 }
}

// A small brush passes over a spot sooner, so each of its dabs counts for more.
const dabShare=(r,push)=>push*Math.max(1,12/r)**.6

// Moves the ground towards the average of its surroundings, which reach further
// for a bigger brush. A running total makes that quick at any size. One step can
// only go as far as that average, so a strong push takes several.
let total=new Float64Array(0)
export function smoothGround(a,n,p,r,{push,from=p,grain=1}){
 const share=dabShare(r,push)/500,steps=clamp(Math.ceil(share),1,8),reach=clamp(Math.round(r*.36),2,Math.round(9*grain))
 const {x0,y0,x1,y1}=box(n,from,p,r),{w:gw,h:gh}=dims(n)
 if(x1<x0||y1<y0)return
 const left=Math.max(0,x0-reach),top=Math.max(0,y0-reach),wide=Math.min(gw-1,x1+reach)-left+2,high=Math.min(gh-1,y1+reach)-top+2
 if(total.length<wide*high)total=new Float64Array(wide*high)
 total.fill(0,0,wide)
 for(let step=0;step<steps;step++){
  for(let y=1;y<high;y++){
   let line=0
   total[y*wide]=0
   for(let x=1;x<wide;x++){line+=a[(y+top-1)*gw+x+left-1];total[y*wide+x]=total[(y-1)*wide+x]+line}
  }
  sweep(n,from,p,r,SOFT,(i,w,x,y)=>{
   const l=Math.max(0,x-reach)-left,m=Math.min(gw-1,x+reach)-left+1,t=Math.max(0,y-reach)-top,b=Math.min(gh-1,y+reach)-top+1
   const mean=(total[b*wide+m]-total[t*wide+m]-total[b*wide+l]+total[t*wide+l])/((m-l)*(b-t))
   a[i]+=(mean-a[i])*w*Math.min(1,share/steps)
  })
 }
}
// Moves the ground towards one height. With edges, the rim of the map is kept.
export function flattenGround(a,n,p,r,{brush,push,target,edges=false,from=p}){
 const share=dabShare(r,push)/1000,{w:gw,h:gh}=dims(n)
 sweep(n,from,p,r,brush,(i,w,x,y)=>{
  if(edges)w*=Math.min(1,x/4,y/4,(gw-1-x)/4,(gh-1-y)/4)
  a[i]+=(target-a[i])*(1-Math.exp(-w*share))
 })
}
