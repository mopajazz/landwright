// The pictures on the brush buttons: a small piece of ground, worked by the
// real brush, in the light and from the side the map is seen from. So a picture
// never promises something its brush doesn't do.
import {BRUSHES,brushShape,drift,flattenGround,raiseGround} from 'lw/brush-shapes.mjs'
import {spikeSlope} from 'lw/sculpt.mjs'

const N=128,CENTER={x:64,y:66},REACH=28
// How the ground is tilted, and how high one height step stands, in cells.
const SIN=.6,COS=.8,STEP=.325
const LAND=89,SEA=62
const GRASS=[132,146,66],SNOW=[224,232,237],LOAM=[104,82,60],DUST=[206,186,146],ROCK=[172,157,136],SAND=[206,178,122],WATER=[52,132,140]
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
const ease=(a,b,v)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v)}

// How many cells wide the picture is, and how far down it the ground lies.
const VIEWS={raise:[84,.68],lower:[74,.48],flatten:[84,.48]},PAINTED=[72,.48]

// Paint is shown on grass. Green paint would not stand out there, so that lies on
// bare ground: dark under a light green, pale under a dark one. Clear takes snow
// off the grass.
function painted(tool,color){
 if(tool==='clear')return [SNOW,GRASS]
 if(!color)return [GRASS]
 const green=color[1]>Math.max(color[0],color[2]*1.15)
 return [green?color[1]>140?LOAM:DUST:GRASS,color]
}
// Heights once the tool has been at work, in the units of the map.
function worked(brush,tool,finish){
 const a=new Float32Array(N*N).fill(LAND)
 if(tool==='flatten')for(let i=0;i<a.length;i++){
  const x=i%N,y=Math.floor(i/N)
  a[i]+=42*(drift(x/11.6+3,y/11.6)-.5)+15*(drift(x/5+50,y/5)-.5)
 }
 const pre=a.slice()
 for(let k=0;k<6;k++){
  if(tool==='raise'||tool==='lower')raiseGround(a,N,CENTER,REACH,{brush,dir:tool==='raise'?1:-1,push:64,pre,floor:0,ceiling:255,from:null,steepest:spikeSlope(256)})
  if(tool==='flatten')flattenGround(a,N,CENTER,REACH,{brush,push:900,target:LAND})
 }
 if(finish)finish(a,N,{brush,tool,pre,r:REACH},{x0:0,y0:0,x1:N,y1:N})
 return a
}
// Returns wide × high pixels as RGBA. Color is the paint in hand, if any.
export function brushPicture(wide,high,{kind,square=false,tool,color,finish}){
 const brush={kind,square},ground=worked(brush,tool,finish),weigh=brushShape(brush,REACH),hilly=tool in VIEWS
 const [base,paint]=painted(tool,color),[across,low]=VIEWS[tool]||PAINTED,s=wide/across,level=high*low
 // Only as much ground as can come into view.
 const x0=Math.max(2,Math.floor(CENTER.x-across/2)-1),x1=N-x0,back=Math.min(62,Math.ceil(level/s/SIN)+1),front=Math.min(58,Math.ceil((high-level)/s/SIN)+(tool==='raise'?22:1))
 const z=new Float32Array(N*N),looks=new Float32Array(3*N*N)
 for(let i=0;i<z.length;i++)z[i]=(Math.max(ground[i],tool==='lower'?SEA:0)-LAND)*STEP
 for(let y=CENTER.y-back-1;y<=CENTER.y+front+1;y++)for(let x=x0;x<=x1;x++){
  const i=y*N+x,dx=(z[i+1]-z[i-1])/2,dy=(z[i+N]-z[i-N])/2,slope=Math.sqrt(dx*dx+dy*dy)
  let light=(.46+.70*Math.max(0,(.58*dx+.34*dy+.74)/Math.sqrt(1+slope*slope)))*(.86+.16*drift(x*.85+90,y*.85+90)+.14*drift(x*.25+40,y*.25+20))
  if(hilly){
   // Shade falls away from the sun, which stands behind and to the left.
   let shade=0
   for(let k=2;k<=Math.min(x,2*y,30);k+=2)shade=Math.max(shade,z[i-k-(k>>1)*N]-z[i]-.95*k)
   light*=1-.42*clamp(shade)
  }
  const deep=tool==='lower'&&ground[i]<SEA?clamp((SEA-ground[i])/12):-1
  const rock=paint?0:ease(.62,1.15,slope),beach=tool==='lower'?ease(16,2,ground[i]-SEA)*(1-.6*rock):0,cover=paint?weigh(x,y,x-CENTER.x,y-CENTER.y):0
  for(let c=0;c<3;c++){
   let v=base[c]
   v+=(ROCK[c]-v)*rock;v+=(SAND[c]-v)*beach
   if(cover)v+=(paint[c]-v)*cover
   looks[3*i+c]=deep<0?v*light:WATER[c]*(1.02-.25*deep)
  }
 }
 // Each column is drawn from the back to the front, nearer ground over farther.
 const out=new Uint8ClampedArray(4*wide*high).fill(255)
 for(let i=0;i<wide;i++){
  const at=CENTER.x+(i+.5)/s-across/2,x=Math.floor(at),u=at-x
  let last=0
  for(let far=-back;far<=front;far+=.5){
   const y=Math.floor(CENTER.y+far),v=CENTER.y+far-y,p=y*N+x,q=p+N
   const a=(1-u)*(1-v),b=u*(1-v),c=(1-u)*v,d=u*v
   const row=Math.round(level+(far*SIN-(a*z[p]+b*z[p+1]+c*z[q]+d*z[q+1])*COS)*s)
   const from=clamp(Math.min(row,last),0,high),to=far+.5>front?high:clamp(Math.max(row,last)+1,0,high)
   last=row
   for(let k=0;k<3&&from<to;k++){
    const color=a*looks[3*p+k]+b*looks[3*p+3+k]+c*looks[3*q+k]+d*looks[3*q+3+k]
    for(let j=from;j<to;j++)out[4*(j*wide+i)+k]=color
   }
  }
 }
 return out
}
// Puts these pictures on the canvases of the brush buttons. One is drawn per
// frame, so that a panel opens at once, and all are kept.
export function brushPictures(canvases,wide=62,high=38){
 const kept=new Map
 let waiting=0
 // look says what is in hand: {tool, square, color}
 return function show(look,i=0){
  cancelAnimationFrame(waiting)
  if(i===canvases.length)return
  const canvas=canvases[i],kind=BRUSHES[i][0],key=[kind,look.tool,!!look.square,look.color].join(),known=kept.has(key)
  const fine=clamp(Math.ceil(devicePixelRatio),2,3),context=canvas.getContext('2d')
  canvas.width=wide*fine;canvas.height=high*fine
  if(!known){
   const image=context.createImageData(wide*fine,high*fine)
   image.data.set(brushPicture(image.width,image.height,{...look,kind}))
   if(kept.size>=64)kept.delete(kept.keys().next().value)
   kept.set(key,image)
  }
  context.putImageData(kept.get(key),0,0)
  if(known)show(look,i+1);else waiting=requestAnimationFrame(()=>show(look,i+1))
 }
}
