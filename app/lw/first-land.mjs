// The front page: open water, with Pocket's tools out of sight. The first drag makes land,
// the view pulls back to show the whole block, and Keep shaping asks what this is going to be
// before the visitor carries on in Pocket.
// Pocket draws everything and hands over what this needs. Nothing is stored before that choice.
import {createNewWorld} from 'lw/new-world-dialog.mjs'
import {projectTerrain,terrainScale} from 'lw/pocket-camera.mjs'
const clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t,ease=x=>x<.5?4*x**3:1-(-2*x+2)**3/2
const BRUSH=24,STEEP=1.3 // the size of the Land brush here, and how steeply the sea is seen
const REAL=2.2*Math.PI*(BRUSH/2)**2 // a real piece of land, in cells: more than a tap or two
const SOON=1100,LATER=4500,AWAY=2300,HOME=1000 // the waits after a lift, and the two flights, in ms
// Pocket needs WebGL 2. Studio doesn't.
export function withoutGraphics(){
 const link=document.createElement('a')
 link.href='studio.html';link.textContent='Continue in Studio'
 document.getElementById('onward').replaceChildren(link)
 document.body.classList.add('plain')
 offerWaysBack(false)
}
// Links to what someone kept on earlier visits. The page doesn't wait for them.
const offerWaysBack=hasMaps=>import('lw/kept.mjs').then(({waysBack})=>waysBack(document.getElementById('back'),hasMaps)).catch(()=>{})
export function firstLand(pocket){
 const {cam,size:N,sea}=pocket,page=document.body,$=id=>document.getElementById(id)
 const still=matchMedia('(prefers-reduced-motion: reduce)')
 // So close that the sea runs past every side of the window.
 function near(){
  const W=innerWidth,H=innerHeight,cover=Math.max(W/(N-1),H/((N-1)*Math.sin(STEEP)))*1.08
  return {yaw:0,pitch:STEEP,panX:0,panY:-H*.07,zoom:cover/terrainScale(W,H,{zoom:1,size:N})}
 }
 function island(){
  let n=0,x=0,y=0
  pocket.heights().forEach((h,i)=>{if(h>sea){n++;x+=i%N;y+=i/N|0}})
  return {n,x:n?x/n:N/2,y:n?y/n:N/2}
 }
 // The whole block, turned, leaning towards the island. On a phone its corners run off the sides.
 function far(){
  const W=innerWidth,H=innerHeight,view={size:N,yaw:-.5,pitch:.62,panX:0,panY:0}
  view.zoom=Math.min(.56*H/215,1.45*W/347)/terrainScale(W,H,{zoom:1,size:N})
  const land=island(),middle=projectTerrain(mix(N/2,land.x,.6),mix(N/2,land.y,.6),sea,W,H,view)
  return {...view,panX:W/2-middle.x,panY:H*.37-middle.y}
 }
 // One thing happens at a time: a wait or a flight, and starting another ends it. They run on
 // the frame clock, so nothing plays out in a tab nobody is looking at.
 let phase='water',run=0,raise=()=>{}
 function wait(ms,then){
  const mine=++run,until=performance.now()+ms
  const look=()=>{if(mine===run)performance.now()<until?requestAnimationFrame(look):then()}
  requestAnimationFrame(look)
 }
 function fly(to,ms,then,each=()=>{}){
  const mine=++run,from={...cam},began=performance.now()
  if(still.matches)ms=0
  const move=()=>{
   if(mine!==run)return
   const u=ms?clamp((performance.now()-began)/ms):1,e=ease(u),view={zoom:from.zoom*(to.zoom/from.zoom)**e}
   for(const key of ['yaw','pitch','panX','panY'])view[key]=mix(from[key],to[key],e)
   pocket.look(view);each(e)
   if(u<1)requestAnimationFrame(move);else then()
  }
  move()
 }
 // The wordmark leaves its corner and settles under the block.
 function settleName(ms){
  const mark=$('wordmark'),W=innerWidth,scale=Math.min(2.15,(W-48)/mark.offsetWidth)
  mark.style.transition=ms&&!still.matches?`transform ${ms}ms cubic-bezier(.6,0,.2,1) ${ms*.45}ms`:'none'
  mark.style.transform=`translate(${(W-mark.offsetWidth*scale)/2}px,${innerHeight*.73-mark.offsetHeight*scale/2}px) scale(${scale})`
 }
 function onBlock(){phase='block';page.classList.add('revealed')}
 function pullBack(){phase='flying';settleName(1500);fly(far(),AWAY,onBlock)}
 function arrive(){
  raise(1)
  $('first').remove();page.classList.remove('arriving','touched','revealed','awake');pocket.done()
 }
 function intoPocket(world){
  phase='arriving';raise=pocket.begin(world);raise(still.matches?1:0)
  const here={...cam};pocket.home();const whole={...cam};pocket.look(here)
  page.classList.add('arriving');page.classList.remove('intro')
  // From here on this is Pocket, and a reload opens the island.
  window.history.replaceState(null,'','pocket.html')
  fly(whole,HOME,arrive,raise)
 }
 // The window opens over the block, which stays as it is until a start is chosen.
 const ask=createNewWorld($('newworld'),world=>{if(phase==='block')intoPocket(world)})
 $('inPocket').onclick=e=>{e.preventDefault();if(phase==='block'&&!pocket.touching())ask()}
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
 pocket.water(BRUSH);pocket.look(near());startHint();offerWaysBack(pocket.hasMaps())
 requestAnimationFrame(()=>requestAnimationFrame(()=>page.classList.add('awake')))
 return {
  // Whether a touch may draw: one finger or the left button, and nothing else. A pen and a
  // resting palm both say they are the first, so what is already down counts too.
  down(e){
   if(pocket.touching()||!e.isPrimary||e.button!==0||e.shiftKey||!['water','block'].includes(phase))return false
   if(phase==='water')run++
   page.classList.add('touched')
   return true
  },
  lifted(){
   if(phase!=='water')return
   const {n}=island()
   if(n)wait(n>REAL?SOON:LATER,pullBack)
   else{page.classList.remove('touched');startHint()}
  },
  // Pocket has just centred the map for the new window.
  resized(){
   if(phase==='water')return pocket.look(near())
   run++
   if(phase==='arriving')return arrive()
   pocket.look(far());settleName(0);onBlock()
  }
 }
}
