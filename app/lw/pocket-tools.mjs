// The toolbar stands at the left, along the bottom or at the right, wherever its owner
// puts it. Drag it by the grip or by any tool: the three places show, the nearest one
// lights up, and it settles there. Or tap the grip, then a place.
export const PLACES=['left','bottom','right']
// Until it is moved it stands where the whole map comes out largest.
export const usualPlace=(w,h)=>w<h?'bottom':'left'
// The side nearest to a finger, measured in shares of the screen, so that the bottom of
// a tall phone is as easy to reach as its sides.
export function sideOf(x,y,w,h){
 const far={left:x/w,bottom:1-y/h,right:1-x/w}
 return PLACES.reduce((a,b)=>far[b]<far[a]?b:a)
}
// Where the toolbar goes while a finger holds it: `hold` says how far along it, and how
// far across, the finger is, whichever way it lies. All of it stays on screen.
export function carried(finger,hold,box,w,h){
 const flat=box.width>box.height,within=(v,most)=>Math.max(0,Math.min(most,v))
 return{
  x:within(finger.x-(flat?hold.along:hold.across)*box.width,w-box.width),
  y:within(finger.y-(flat?hold.across:hold.along)*box.height,h-box.height)
 }
}
const SLIP=10 // a finger that moves less than this has tapped

// `place` says where the toolbar stands, `move` puts it somewhere else. `ready` says
// whether it may be picked up now, and `lift` is told when it is and gives back what to
// do once it is down again. `calm` is for people who asked for less movement.
export function createMover({toolbar,grip,spots,fixed,place,move,ready,lift,calm}){
 const page=toolbar.ownerDocument.body
 let held=null,dropped=false
 const box={} // the room it takes in each place
 for(const name of PLACES){
  const spot=toolbar.ownerDocument.createElement('button')
  spot.dataset.place=name;spot.textContent=name[0].toUpperCase()+name.slice(1)
  spot.onclick=()=>settle(name);spots.append(spot)
 }
 // Stand the toolbar in each place for a moment, unseen, to learn how much room it takes.
 function show(){
  const now=place()
  toolbar.style.transition='none'
  for(const spot of spots.children){
   page.dataset.tools=spot.dataset.place
   const r=box[spot.dataset.place]=toolbar.getBoundingClientRect()
   Object.assign(spot.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})
   spot.hidden=false
  }
  page.dataset.tools=now
  toolbar.getBoundingClientRect();toolbar.style.transition=''
  spots.hidden=false
 }
 function close(){
  spots.hidden=true;spots.classList.remove('choosing');page.classList.remove('moving')
  for(const spot of spots.children)spot.classList.remove('near')
 }
 // Put the toolbar down, gliding from where it is now.
 function settle(to){
  const middle=()=>{const r=toolbar.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}}
  const from=middle(),done=held?.done
  held=null;close()
  toolbar.style.transition='none';toolbar.style.translate='';page.dataset.tools=place()
  if(to!==place())move(to)
  const at=middle();toolbar.style.transition=''
  if(!calm())toolbar.animate([{translate:from.x-at.x+'px '+(from.y-at.y)+'px'},{translate:'0 0'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'})
  done?.()
 }
 toolbar.addEventListener('pointerdown',e=>{
  dropped=false
  if(held||e.button||fixed.contains(e.target)||!ready())return
  held={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
 })
 const view=toolbar.ownerDocument.defaultView
 view.addEventListener('pointermove',e=>{
  if(held?.id!==e.pointerId)return
  if(!held.moved){
   if(Math.hypot(e.clientX-held.x,e.clientY-held.y)<SLIP)return
   held.moved=true;held.done=lift();toolbar.setPointerCapture(e.pointerId)
   show();page.classList.add('moving')
   const r=box[place()],x=(held.x-r.left)/r.width||0,y=(held.y-r.top)/r.height||0
   held.hold=r.width>r.height?{along:x,across:y}:{along:y,across:x}
  }
  held.side=page.dataset.tools=sideOf(e.clientX,e.clientY,innerWidth,innerHeight)
  const r=box[held.side],at=carried({x:e.clientX,y:e.clientY},held.hold,r,innerWidth,innerHeight)
  toolbar.style.translate=at.x-r.left+'px '+(at.y-r.top)+'px'
  for(const spot of spots.children)spot.classList.toggle('near',spot.dataset.place===held.side)
 })
 view.addEventListener('pointerup',e=>{
  if(held?.id!==e.pointerId)return
  if(held.moved){dropped=true;settle(held.side)}else held=null
 })
 view.addEventListener('pointercancel',e=>{
  if(held?.id!==e.pointerId)return
  if(held.moved)settle(place());else held=null
 })
 // The tool that the toolbar was dragged by has not been tapped.
 toolbar.addEventListener('click',e=>{if(dropped){dropped=false;e.stopPropagation();e.preventDefault()}},true)
 grip.onclick=()=>{
  if(!ready())return
  show();spots.classList.add('choosing')
  for(const spot of spots.children)spot.hidden=spot.dataset.place===place()
 }
 spots.onclick=e=>{if(e.target===spots)close()}
 return{close}
}
