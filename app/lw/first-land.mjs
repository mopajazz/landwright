// The front page: open water, with Pocket's tools out of sight. The first drag makes land.
// Pocket draws everything and hands over what this needs; nothing here is stored.
import {terrainScale} from 'lw/pocket-camera.mjs'
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>x<.5?4*x**3:1-(-2*x+2)**3/2
const BRUSH=24,STEEP=1.3 // the size of the Land brush here, and how steeply the sea is seen
export function firstLand(pocket){
 const {cam,size:N,sea}=pocket,page=document.body,$=id=>document.getElementById(id)
 const still=matchMedia('(prefers-reduced-motion: reduce)')
 // So close that the sea runs past every side of the window.
 function near(){
  const W=innerWidth,H=innerHeight,cover=Math.max(W/(N-1),H/((N-1)*Math.sin(STEEP)))*1.08
  return {yaw:0,pitch:STEEP,panX:0,panY:-H*.07,zoom:cover/terrainScale(W,H,{zoom:1,size:N})}
 }
 const landed=()=>pocket.heights().some(h=>h>sea)
 // The hint: a ring presses the water and glides along an open hook, then rests. It never draws.
 const [trail,ring]=$('hint').children
 let from=performance.now()+900,hinting=false
 function hint(t){
  hinting=!page.classList.contains('touched')
  if(!hinting)return
  const s=Math.max(0,t-from)%6000/1000,press=clamp(s/.45),shown=t>from&&s<3.4?press*(1-clamp((s-2.5)/.8)):0
  const u=ease(clamp((s-.5)/1.9)),long=trail.getTotalLength(),at=trail.getPointAtLength(long*u),tail=Math.max(0,u-.62)
  ring.setAttribute('cx',at.x);ring.setAttribute('cy',at.y);ring.setAttribute('r',30-7*press)
  ring.setAttribute('opacity',.85*shown);trail.setAttribute('opacity',u>.002?.4*shown:0)
  trail.style.strokeDasharray=`${long*(u-tail)} ${long*3}`;trail.style.strokeDashoffset=-long*tail
  requestAnimationFrame(hint)
 }
 function startHint(){
  if(still.matches){trail.setAttribute('opacity',.4);trail.style.strokeDasharray='2 11';trail.style.strokeLinecap='round'}
  else if(!hinting){hinting=true;from=performance.now()+900;requestAnimationFrame(hint)}
 }
 pocket.water(BRUSH);pocket.look(near());startHint()
 requestAnimationFrame(()=>requestAnimationFrame(()=>page.classList.add('awake')))
 return {
  // Whether a touch may draw: one finger or the left button, and nothing else.
  down(e){
   if(!e.isPrimary||e.button!==0||e.shiftKey)return false
   page.classList.add('touched')
   return true
  },
  lifted(){if(!landed()){page.classList.remove('touched');startHint()}},
  resized(){pocket.look(near())}
 }
}
