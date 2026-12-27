
// ---- THROWAWAY STUDY. build.mjs adds this to the end of a copy of pocket.mjs, so it
// works on Pocket's own camera, brush and map. See studies/first-land/README.md.
{
const page=document.body,first=$('#first'),forge=$('#forge'),wordmark=$('#wordmark'),onDesk=matchMedia('(hover:hover) and (pointer:fine)').matches&&innerWidth>=900
const ease=x=>x<.5?4*x**3:1-(-2*x+2)**3/2,saveMap=save,resizeMap=onresize,landBrush=presets.Land
const NEAR=1.3,TAP=12
let phase='water',idle=0,moving=0

// Pocket's own new map, with its brush at a set size. Nothing is stored before Forge ahead.
save=()=>true
presets.Land={...(landBrush||carryOver({grass:2})),size:2*TAP}
labels=[];newMap('water')

const unit=()=>terrainScale(W,H,{zoom:1,size:N})
// So close that the sea runs past every side of the window.
const near=()=>({yaw:0,pitch:NEAR,panX:0,panY:-H*.07,zoom:Math.max(W/(N-1),H/((N-1)*Math.sin(NEAR)))*1.08/unit()})
function island(){
 let n=0,x=0,y=0
 for(let i=0;i<L;i++)if(bed[i]>sea){n++;x+=i%N;y+=i>>8}
 return{n,x:n?x/n:N/2,y:n?y/n:N/2}
}
// The whole block, turned, leaning towards the island. On a phone its corners run off the sides.
function far(){
 const view={size:N,yaw:-.5,pitch:.62,panX:0,panY:0},scale=Math.min(.56*H/215,1.45*W/347)
 view.zoom=scale/unit()
 const land=island(),middle=projectTerrain(mix(N/2,land.x,.6),mix(N/2,land.y,.6),sea,W,H,view)
 return{...view,panX:W/2-middle.x,panY:H*.37-middle.y}
}
function look(view){Object.assign(cam,view);redraw=true}
function fly(to,ms,then){
 const from={...cam},began=performance.now(),run=++moving
 if(still.matches)ms=0
 const move=()=>{
  if(run!==moving)return
  const u=ms?clamp((performance.now()-began)/ms):1,e=ease(u),view={}
  for(const k of ['yaw','pitch','panX','panY'])view[k]=mix(from[k],to[k],e)
  view.zoom=from.zoom*(to.zoom/from.zoom)**e
  hover=null;look(view)
  if(u<1)requestAnimationFrame(move);else then?.()
 }
 move()
}
function title(ms){
 const scale=Math.min(2.15,(W-48)/wordmark.offsetWidth),x=(W-wordmark.offsetWidth*scale)/2,y=H*.73-wordmark.offsetHeight*scale/2
 wordmark.style.transition=ms&&!still.matches?`transform ${ms}ms cubic-bezier(.6,0,.2,1) ${ms*.45}ms`:'none'
 wordmark.style.transform=`translate(${x}px,${y}px) scale(${scale})`
}
onresize=e=>{
 resizeMap.call(window,e);moving++
 if(phase==='water')look(near());else{look(far());title(0);phase='block';page.classList.add('revealed')}
}
look(near())

// The hint: a ring presses the water, then glides along an open hook. It never draws.
const [trail,ring]=$('#hint').children,long=trail.getTotalLength(),born=performance.now()
function hint(t){
 if(page.classList.contains('touched')||phase!=='water')return
 const s=((t-born-900)%6000)/1000,show=t-born>900&&s<3.4,gone=1-clamp((s-2.5)/.8),u=ease(clamp((s-.5)/1.9)),p=trail.getPointAtLength(long*u),tail=Math.max(0,u-.62)
 ring.setAttribute('cx',p.x);ring.setAttribute('cy',p.y);ring.setAttribute('r',30-7*clamp(s/.45))
 ring.setAttribute('opacity',show?.85*clamp(s/.45)*gone:0)
 trail.style.strokeDasharray=`${long*(u-tail)} ${long*3}`;trail.style.strokeDashoffset=-long*tail
 trail.setAttribute('opacity',show&&u>.002?.4*gone:0)
 requestAnimationFrame(hint)
}
if(still.matches){trail.setAttribute('opacity',.4);trail.style.strokeDasharray='2 11';trail.style.strokeLinecap='round'}
else requestAnimationFrame(hint)

function reveal(){
 hover=null;phase='flying';title(1500)
 fly(far(),2300,()=>{phase='block';page.classList.add('revealed')})
}
// After a lift: a real piece of land and a pause, or a small one and a longer pause.
function settleDown(){
 clearTimeout(idle)
 const {n}=island()
 if(!n){page.classList.remove('touched');if(!still.matches)requestAnimationFrame(hint);return}
 idle=setTimeout(reveal,n>2.2*Math.PI*TAP*TAP?1100:4500)
}
const inOpening=()=>phase!=='done',stop=e=>{e.stopImmediatePropagation();e.preventDefault()}
addEventListener('pointerdown',e=>{
 if(!inOpening()||e.target!==canvas)return
 // One finger, one brush: no pinching, turning or drawing while the view moves.
 if(!e.isPrimary||e.button!==0||e.shiftKey||phase==='flying')return stop(e)
 clearTimeout(idle);page.classList.add('touched')
},true)
for(const type of ['pointerup','pointercancel'])addEventListener(type,()=>{if(phase==='water'&&page.classList.contains('touched'))setTimeout(()=>{if(!points.size)settleDown()})})
addEventListener('wheel',e=>{if(inOpening())stop(e)},{capture:true,passive:false})
addEventListener('keydown',e=>{if(inOpening())e.stopImmediatePropagation()},true)

async function toDesk(){
 const {openLibrary,worldMeta}=await import('lw/library.mjs'),library=await openLibrary()
 if(!library.persistent)return false
 if(dirty)render(performance.now())
 const world=toStudio({name:'Untitled world',bed,paint,base:baseCoat,alpha:coverage,extra:extraCoats,forest:forestField,source:null,sea}),meta=worldMeta(world)
 await library.save(meta,world)
 localStorage.setItem('landwright-current',meta.id)
 location.href='studio.html'
 return true
}
function toPocket(){
 phase='done';save=saveMap;onresize=resizeMap;presets.Land=landBrush;if(!landBrush)delete presets.Land
 save()
 const here={...cam};home();const whole={...cam};look(here)
 page.classList.add('arriving');first.classList.add('gone');page.classList.remove('intro');ui()
 fly(whole,1000,()=>{first.remove();page.classList.remove('arriving','touched','revealed','awake')})
 globalThis.history.replaceState(null,'','pocket.html');document.title='Landwright Pocket'
}
forge.onclick=async()=>{
 if(phase!=='block')return
 forge.disabled=true
 if(onDesk)try{if(await toDesk())return}catch{}
 toPocket()
}

let known=false
try{known=!!(store.list().length||localStorage.getItem('landwright-current'))}catch{}
$('#yours').hidden=!known
if(onDesk)$('#yours').href=$('#skip').href='studio.html'

// Add ?speed to the address to see how long each frame took during the last drag.
if(new URLSearchParams(location.search).has('speed')){
 const out=$('#speed');out.hidden=false;out.textContent='speed: drag to measure'
 let last=0,times=[]
 const tick=t=>{
  if(points.size){if(last)times.push(t-last);last=t}
  else if(last){const sorted=times.sort((a,b)=>a-b),at=q=>Math.round(sorted[Math.min(sorted.length-1,Math.floor(sorted.length*q))]||0);out.textContent=`${sorted.length} frames, typical ${at(.5)} ms, slow ${at(.95)} ms, worst ${at(1)} ms`;last=0;times=[]}
  requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}
requestAnimationFrame(()=>requestAnimationFrame(()=>page.classList.add('awake')))
}
