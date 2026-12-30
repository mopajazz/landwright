import {dims} from 'lw/grid.mjs';
import{EARTHEN_MATERIALS}from'lw/earthen.mjs';
export const LEGACY_MATERIAL_COLORS=[[111,143,79],[193,173,127],[133,135,124],[53,94,67],[221,226,215],[137,112,79]];
export const MATERIALS=Array.from({length:EARTHEN_MATERIALS.length+1},(_,i)=>{if(i===3)return['Forest','#355e43',[53,94,67]];let m=EARTHEN_MATERIALS.find(m=>m.id===i+1);return[m.name,m.hex,m.color];});
export function noise(x,y){let v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);}
export function blendPaint(rgb,alpha,i,color,amount,erase=false){let a=Math.max(0,Math.min(1,amount));if(!a)return;if(erase){alpha[i]*=1-a;return;}let old=alpha[i],out=a+old*(1-a);for(let k=0;k<3;k++)rgb[i*3+k]=(color[k]*a+rgb[i*3+k]*old*(1-a))/out;alpha[i]=out;}
import {brushWeight} from 'lw/sculpt.mjs'
export {brushWeight} from 'lw/sculpt.mjs'
// A fixed target at each distance keeps repeated dabs from turning the bank
// into a wall. Fade the shoulder inside the old footprint, never beyond it.
export function coastStroke(a,n,cx,cy,r,sea,opacity,erase=false,floor=0,cutCells=null){
 const {w,h}=dims(n)
 if(!(r>0&&opacity>0))return
 // Honor a shallow seabed when one is available. Land can still cut a
 // coast on older maps whose Raise/Lower floor is above sea level.
 const cutDepth=floor>=sea?Math.min(18,sea/2):erase?sea-floor:Math.min(18,sea/2,sea-floor)
 const extent=erase?cutDepth:22,dir=erase?-1:1
 const shoulder=Math.min(5,r*.84)
 for(let y=Math.max(0,Math.floor(cy-r));y<Math.min(h,cy+r);y++){
  for(let x=Math.max(0,Math.floor(cx-r));x<Math.min(w,cx+r);x++){
   const dx=x-cx,dy=y-cy,angle=Math.atan2(dy,dx)
   const edge=.945+Math.min(.055,1.6/r)*(.62*Math.sin(angle*5)+.38*Math.sin(angle*9))
   const inset=r*edge-Math.hypot(dx,dy)
   if(inset<=0)continue
   const t=Math.min(1,inset/shoulder)
   // A short ramp on the dry side, then a longer grade into the stroke.
   const signed=t<.27?-(erase?22:cutDepth)*(1-t/.27)**2:extent*((t-.27)/.73)**1.6
   const target=Math.max(0,Math.min(255,sea+dir*signed))
   const i=y*w+x
   if(erase?a[i]>target:a[i]<target)a[i]+=(target-a[i])*opacity
   if(erase&&signed>0&&a[i]<sea)cutCells?.add(i)
  }
 }
}
