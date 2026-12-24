// Pocket's brushes. Four shapes serve every tool, each of them round or square.
// Studio keeps its own in sculpt.mjs.
import {noise} from 'lw/sculpt.mjs'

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
  if(relief)return d=>(1-d**2.5)**2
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
   const body=Math.max(0,1-d**1.12*(1+(.5-uneven(x,y))*.7))
   return Math.min(1,body**1.12*(.42+.78*spur))*ease(0,foot,1-d)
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
