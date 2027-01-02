import {holdAmount,brushDefaults,startStrength} from 'lw/sculpt.mjs'
import {BRUSHES,SOFT,box,carryOver,raiseGround,sweep} from 'lw/brush-shapes.mjs'
import {feathered,keepSculpting,linePass,sculpt,sculptAlong} from 'lw/strokes.mjs'
import {brushPictures} from 'lw/brush-pictures.mjs'
import {terrainScale,pickTerrain,pickAround,projectTerrain,sampleTerrain} from 'lw/pocket-camera.mjs'
import {createShare} from 'lw/share-map.mjs'
const $=s=>document.querySelector(s), canvas=$('canvas'), msg=$('#msg')
let timer
function say(t,ms=2300){msg.textContent=t;msg.style.opacity=1;clearTimeout(timer);timer=setTimeout(()=>msg.style.opacity=0,ms)}
import {fromStudio,toStudio} from 'lw/world-bridge.mjs'
let sea=62,source=null,unsaved=false
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t
import {biomeCell,coveSetting} from 'lw/biome-paint.mjs'
import {coastStroke} from 'lw/pocket-coast.mjs'
import {createMover,PLACES,usualPlace} from 'lw/pocket-tools.mjs'
import {mapOnScreen,wholeMap} from 'lw/pocket-edge.mjs'
import {createLandscape,noise} from 'lw/landscape.mjs'
import {LAND_HEIGHT,mapStore,startHeights} from 'lw/pocket-maps.mjs'
import {bringBack,grownReader} from 'lw/pocket-grown.mjs'
import {firstLand,withoutGraphics} from 'lw/first-land.mjs'
import {CANVASES,canvasShape} from 'lw/grid.mjs'
import {KINDS} from 'lw/world-kinds.mjs'
// On the front page the tools are out of sight, and first-land.mjs has a say in what a
// touch, a key and the wheel do.
let first=document.body.classList.contains('intro')?{}:null,storing=!first
const opening=[] // what each stroke there laid: [from, to, radius] over and over
let viewID=0
// The open map: its shape, cells across and down and in all, and the ground and paint in them.
let shape='',N,M,L,bed,paint,baseCoat,coverage,extraCoats,forestField,landscape
let cam={}
function setShape(next){
 if(next===shape)return
 shape=next;({w:N,h:M}=CANVASES[next]);L=N*M;cam.size=N===M?N:CANVASES[next]
 bed=new Float32Array(L);paint=new Float32Array(L);baseCoat=new Uint32Array(L);coverage=new Uint8Array(L).fill(255)
 extraCoats=new Map();forestField=new Float32Array(L)
 landscape?.resize(cam.size)
}
setShape('square')
// Varied ground for the on-device speed check only.
function testTerrain(){
 const land=new Float32Array(L)
 for(let i=0;i<L;i++){
 let x=i%N,y=i/N|0,u=x+17*(noise(x/22,y/24)-.5)+5*(noise(x/7,y/7)-.5),v=y+20*(noise(y/25,x/28)-.5)
 let lake=(a,b,r,s)=>Math.hypot((u-a)/r,(v-b+.28*(u-a))/s)
 let d=Math.min(lake(93,134,31,19),lake(165,123,32,23),lake(74,148,19,20),lake(181,107,23,15))
 let f=0;for(let r=39;r>1;r*=.49)f+=Math.pow(r/39,.81)*(1-Math.abs(2*noise((u+v*.32)/r,v/r)-1))
 land[i]=clamp(59+20*clamp(d-1,-1,.7)+clamp((d-1.06)*.82)*((f-.55)*66+30*Math.cos((u+v*.72)*.095)+8)-5*noise(x/4,y/4),12,236)
 }
 return land
}

const benchmark=new URLSearchParams(location.search).has('benchmark')
let storage=null
try{storage=localStorage}catch{}
const store=mapStore(storage)
// The open map: its id once saved, or null for a new map nobody has drawn on.
let labels=[],special="",lastPaint="Grass",textTap=null;let project=null,mapName='',started=false
// New maps begin without trees. Older ones keep the woodland they grew.
let bare=true
function loadWorld(raw){
 const s=JSON.parse(raw)
 if(s?.v!==3)return s
 const {w,h:high}=CANVASES[s.shape||'square'],L=w*high
 const data=atob(s.cells)
 if(data.length!==5*L)throw Error('Incomplete world')
 const h=new Float32Array(L),p=new Float32Array(L)
 for(let i=0,j=0;i<L;i++,j+=5){
  h[i]=(data.charCodeAt(j)+256*data.charCodeAt(j+1))/100
  p[i]=data.charCodeAt(j+2)+256*data.charCodeAt(j+3)+65536*data.charCodeAt(j+4)
 }
 const base=new Uint32Array(L),alpha=new Uint8Array(L).fill(255)
 if(s.coats){
  const extra=atob(s.coats)
  const more=L>65536?1:0
  if(extra.length%(7+more))throw Error('Incomplete paint layers')
  for(let j=0;j<extra.length;j+=7){
   let i=extra.charCodeAt(j)+256*extra.charCodeAt(j+1)
   if(more)i+=65536*extra.charCodeAt(++j+1)
   alpha[i]=extra.charCodeAt(j+2)
   base[i]=extra.charCodeAt(j+3)|extra.charCodeAt(j+4)<<8|extra.charCodeAt(j+5)<<16|extra.charCodeAt(j+6)<<24
  }
 }
 return {v:2,h,p,base,alpha,labels:s.labels,extra:new Map(s.extra||[]),bare:s.bare,shape:s.shape,making:s.making}
}
const ground=()=>({h:bed,p:paint,base:baseCoat,alpha:coverage,extra:extraCoats,bare,shape,making})
// A square map of a region says neither, so it is saved as it always was.
function encodeWorld({h:bed,p:paint,base:baseCoat,alpha:coverage,extra:extraCoats,bare,shape='square',making='region'}=ground()){
 const L=bed.length,bytes=new Uint8Array(L*5)
 for(let i=0,j=0;i<L;i++,j+=5){
  const height=Math.round(bed[i]*100),code=paint[i]
  bytes[j]=height;bytes[j+1]=height>>8;bytes[j+2]=code;bytes[j+3]=code>>8;bytes[j+4]=code>>16
 }
 let data=''
 for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192))
 let extra=''
 for(let i=0;i<L;i++)if(coverage[i]!==255||baseCoat[i]){
  const c=baseCoat[i]
  extra+=String.fromCharCode(i&255,i>>8&255,...(L>65536?[i>>16]:[]),coverage[i],c&255,c>>>8&255,c>>>16&255,c>>>24)
 }
 return JSON.stringify({v:3,bare,labels,cells:btoa(data),coats:btoa(extra),extra:Array.from(extraCoats),...(shape!=='square'&&{shape}),...(making!=='region'&&{making})})
}
function readMap(id){
 try{
  const s=loadWorld(store.data(id)),{w,h}=CANVASES[s.shape||='square']
  if(s.h?.length!==w*h||s.p?.length!==w*h)return null
  if(s.v!==2)s.p=s.p.map(v=>[0,4*256+240,3*256+128,384,256,320,447,511][v]||0)
  s.bare??=id===1||id===2 // the old Flat Land and All Water
  return s
 }catch{return null}
}
function showMap(s){labels=s.labels||[];special="";
 setShape(s.shape);setMaking(s.making)
 bare=s.bare
 bed.set(s.h);paint.set(s.p);baseCoat.fill(0);coverage.fill(255);extraCoats=new Map()
 if(s.base){baseCoat.set(s.base);coverage.set(s.alpha);extraCoats=s.extra}
}
// What is being made (world-kinds.mjs). Each kind has its own brushes, so that the broad ones
// of a valley don't follow into a map of the world.
let making='region',presets
const allBrushes=new Map(),brushKey=()=>'pocketBrushes'+(making==='region'?'':'-'+making)
function setMaking(next='region'){
 making=next in KINDS?next:'region'
 presets=allBrushes.get(making)
 if(presets)return
 allBrushes.set(making,presets={Raise:{kind:'rough',grass:2}})
 try{Object.assign(presets,JSON.parse(localStorage[brushKey()]||'{}'))}catch{}
 if(presets.Level&&!presets.Flatten)presets.Flatten=presets.Level
 if(presets.Channel&&!presets.River)presets.River=presets.Channel
 for(const k in presets)presets[k]=carryOver(presets[k])
}
setMaking()
bed.set(startHeights('water',cam.size))
async function bringOldMaps(){if(store.list().some(m=>m.vault))await bringBack(store,grownReader(globalThis.indexedDB,storage),encodeWorld)}
if(benchmark)started=true
else if(!first){
 await bringOldMaps()
 const id=store.active(),saved=id===null?null:readMap(id)
 if(saved){showMap(saved);project=id;mapName=store.list().find(m=>m.id===id).name;started=true}
}
function save(){
 if(!storing)return true
 if(source){unsaved=true;return true}
 if(benchmark)return false
 if(project===null){
  const map=store.add(encodeWorld(),mapName||undefined)
  if(map){project=map.id;mapName=map.name;titleWorld();return true}
 }else if(store.save(project,encodeWorld()))return true
 say(store.list().length?'No room left · Delete a map to keep this one':'This browser can’t save · Edits last until you close it',4200)
 return false
}
const g=canvas.getContext('webgl2',{alpha:false,antialias:true})
if(!g){if(first)withoutGraphics();say('Enable WebGL 2 to sculpt this landscape',1e8);throw Error('WebGL2 required')}
landscape=createLandscape(g,cam.size)
// The ground at half a cell's spacing: {cols, rows, z}.
const halves=()=>({w:landscape.surface.cols,h:landscape.surface.rows})
let submitted=0,bordered=true,refreshMaterials=true
function refine(){landscape.refine(bed,sea)}
let W,H,D,dirty=true,redraw=true,hover=null
// Is the whole map in view, just as home() leaves it?
function atHome(){const all=wholeMap(W,H,cam.pitch,tools,cam.size);return !cam.yaw&&Object.keys(all).every(key=>cam[key]===all[key])}
function home(){const pitch=viewID?Math.PI/2:W<H?1.05:.88;Object.assign(cam,{yaw:0,pitch,...wholeMap(W,H,pitch,tools,cam.size)});redraw=true}
// Where the toolbar stands: where its owner put it, or the usual place on this screen.
let tools,chosen
try{chosen=PLACES.find(place=>place===localStorage.pocketTools)}catch{}
function stand(){tools=chosen||usualPlace(W,H);document.body.dataset.tools=tools}
const budgets=[640000,1050000,1750000,2600000]
let quality=2,slow=0,fast=0,lastActive=0,step=1
function resolution(dots=Math.min(Math.max(1,devicePixelRatio),2.25,Math.sqrt(budgets[quality]/(W*H)))){
 D=dots
 canvas.width=Math.round(W*D);canvas.height=Math.round(H*D)
 g.viewport(0,0,canvas.width,canvas.height)
}
function resize(){W=innerWidth;H=innerHeight;stand();resolution();home()}
function adapt(t){
 const dt=t-lastActive
 lastActive=t
 if(dt<4||dt>160){slow=fast=0;return}
 slow=dt>36?slow+1:Math.max(0,slow-1)
 fast=dt<22?fast+1:0
 if(slow>=6&&quality>0){quality--;resolution();fast=slow=0}
 if(fast>=100&&quality<3){quality++;resolution();fast=slow=0}
}
// Keep the same surface beneath a stationary brush across pointer-up.
let lockedScale=0,lockedStep=0
function meshStep(){
 const scale=terrainScale(W,H,cam)
 if(lockedScale===scale)return lockedStep
 lockedScale=0
 // Prefer a full-resolution map grid when looking at the whole region.
 // Increase tessellation as the view narrows, earlier on small screens.
 return scale<Math.min([12,10,8,6][quality],Math.max(4.5,Math.max(W,H)/160))?2:1
}
onresize=()=>{mover.close();resize();first?.resized()};resize()
const still=matchMedia('(prefers-reduced-motion: reduce)')
still.addEventListener('change',()=>{redraw=true})
function render(t){
 step=stroke?.mesh??meshStep()
 submitted=landscape.draw({sea,bed,paint,baseCoat,coverage,extraCoats,forestField,bare,source,stroke,cam,W,H,D,viewID,step,hover,radius,mode,choices,special,still,dirty,hand:inHand(),bordered,refreshMaterials},t)
 dirty=refreshMaterials=false
 $('#home svg').style.transform='rotate('+cam.yaw+'rad)'
}
const paths={Settings:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 4v4h4V4ZM13 10v4h4v-4ZM6 16v4h4v-4Z',Text:'M4 8V4H20V8M12 4V20M8 20H16',Path:'M3 21Q24 17 13 13T20 3M6 21Q28 18 16 12T22 4',
 Sculpt:'M2 20 10 5l4 7 3-4 6 12H2ZM7 11l3 2 2-3',
 Paint:'M9 15 19 3q3-2 2 2L12 17M9 15Q5 14 5 18l-3 3q11 1 10-4Z',
 Water:'M2 8q3 3 7 0t7 0 7 0M2 13q3 3 7 0t7 0 7 0M2 18q3 3 7 0t7 0 7 0',
 View:'M2 8 12 3 22 8 12 13ZM2 12l10 5 10-5M2 16l10 5 10-5',
 Raise:'M2 20q10-15 20 0M12 13V2m-5 5 5-5 5 5',
 Lower:'M2 13q10 15 20 0M12 2v12m-5-5 5 5 5-5',
 Smooth:'M2 16q4-7 9-2t11 0M4 6h16m-4-3 4 3-4 3',
 Flatten:'M2 19l5-8h10l5 8M6 6h12',
 Forest:'M12 2 5 12h3l-5 7h18l-5-7h3ZM12 19v3',
 Stone:'M2 18l3-9 7-5 6 3 4 11-8 2ZM5 9l8 2 5-4m-5 4 1 9',
 Grass:'M12 21Q12 10 5 5M12 21Q13 8 20 3M12 21Q8 13 2 13M12 21q4-8 10-8',
 Clear:'M10 21 2 14 13 3l9 8-10 10H10Zm-4-11 9 8m-3 3h10',
 River:'M5 3q12 5 4 9t-3 9M13 3q12 5 4 9t-3 9',
 Lake:'M12 2Q-4 21 12 22 28 21 12 2ZM8 15q0 3 4 3',
 Land:'M3 14q9-14 18 0ZM2 19q3 3 7 0t7 0 6 0',
 Add:'M12 5v14M5 12h14',
 Remove:'M5 12h14',
 undo:'M8 4 2 10l6 6M2 10h12q7 0 7 9',redo:'M16 4l6 6-6 6m6-6H10q-7 0-7 9',
 home:'M12 2 5 21l7-4 7 4ZM12 2v15',
 hide:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5',
 arrow:'M6 15l6-6 6 6'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[k]||paths.Paint)+'"/></svg>'
const groups={Land:['Add','Remove'],Sculpt:['Raise','Lower','Smooth','Flatten'],Paint:[],Water:['River','Lake']}
let mode='Land',choices={Land:'Add',Sculpt:'Raise',Paint:'Grass',Water:'River'},radius=12
const menu=$('aside'),bar=$('#bar'),nav=$('nav')
const names=['Short','Trimmed','Meadow','Tall','Wild']
const specs={variant:['Variant',0,100,50],size:['Size',4,120,24],strength:['Strength',1,100,45],opacity:['Opacity',0,100,100],target:['Target',0,255,80],floor:['Floor',0,120,20],ceiling:['Ceiling',100,255,190],density:['Density',0,100,65]}
const controls=[...Object.keys(specs),'grass']
// Add and Remove are one tool, so they share a size.
const current=()=>special==='Path'?(presets.Path??=carryOver({kind:'soft',size:4,opacity:100,grass:2})):presets[mode==='Land'?'Land':choices[mode]]??=carryOver({grass:2})
// Land, Water and Smooth always work with the plain round brush.
const inHand=()=>['Land','Water'].includes(mode)||choices[mode]==='Smooth'?SOFT:current()
function remember(){try{localStorage[brushKey()]=JSON.stringify(presets)}catch{}}
let pinned=false,sampling=false
for(const [key,[label,min,max]] of Object.entries(specs)){
 const unit=['strength','opacity','density','variant'].includes(key)?'%':''
 const row=document.createElement('div');row.className='control'
 row.innerHTML='<label for="'+key+'">'+label+'</label><input id="'+key+'" type="range" min="'+min+'" max="'+max+'"><span class="value"><input aria-label="'+label+' value" type="number" inputmode="numeric" min="'+min+'" max="'+max+'">'+unit+'</span>'
 $(['floor','ceiling'].includes(key)?'#bounds':'#meters').append(row)
 const number=row.querySelector('input[type=number]'),input=$('#'+key)
 number.onfocus=()=>number.select()
 number.onkeydown=e=>{if(e.key==='Enter')number.blur()}
 number.onchange=()=>{if(number.value!==''){input.value=Math.round(+number.value);input.oninput();remember()}number.value=input.value}
}
function setting(key){
 const input=$('#'+key),value=+input.value
 const label=key==='grass'?names[value]:value+(['opacity','strength','density','variant'].includes(key)?'%':'')
 input.setAttribute('aria-valuetext',label)
 input.style.setProperty('--fill',100*(value-input.min)/(input.max-input.min)+'%')
 if(key==='grass')$('output[for=grass]').textContent=label
 else input.parentNode.querySelector('input[type=number]').value=value
 if(key==='size'){
  radius=value/2
  const quick=$('#quickSize');quick.value=value;quick.setAttribute('aria-valuetext',label)
  quick.style.setProperty('--fill',input.style.getPropertyValue('--fill'))
 }
 if(key==='grass')Array.from($('#tufts').children).forEach((b,i)=>{b.classList.toggle('current',i===value);b.setAttribute('aria-pressed',i===value)})
 redraw=true
}
for(const key of controls){
 let input=$('#'+key)
 input.oninput=()=>{
 const cfg=current()
 if(key==='floor')input.value=Math.min(+input.value,cfg.ceiling-30)
 if(key==='ceiling')input.value=Math.max(+input.value,cfg.floor+30)
 cfg[key]=+input.value
 if(source&&mode==="Sculpt"&&(key==="floor"||key==="ceiling"))source.src[key]=cfg[key]
 if(['target','floor','ceiling'].includes(key)){
  cfg.target=clamp(cfg.target,cfg.floor,cfg.ceiling)
  $('#target').value=cfg.target;setting('target')
 }
 setting(key)
 if(key==='size'&&!points.size)hover=pick({x:W*.5,y:H*.4})
 }
 input.onchange=()=>{remember();hover=null;redraw=true}
}
names.forEach((name,index)=>{
 let b=document.createElement('button'),paths=''
 b.setAttribute('aria-label',name+' grass')
 for(let i=-2-index;i<=2+index;i++){
  let x=16+i*1.55,h=(6+index*5)*(.68+.32*Math.cos(i*4)),tip=x+i*.83+index*.8
  paths+='M'+x+' 29 Q'+x+' '+(29-h*.67)+' '+tip+' '+(29-h)
  if(index>=3&&i%3===0)paths+='l1 -2'
 }
 b.innerHTML='<svg viewBox="0 0 32 32"><path d="'+paths+'"/></svg>'
 b.onclick=()=>{let el=$('#grass');el.value=index;el.oninput();el.onchange()}
 $('#tufts').append(b)
})
for(const type of ['input','change'])$('#quickSize')['on'+type]=e=>{
 const size=$('#size');size.value=e.target.value;size['on'+type]()
}
function panel(open){
 const visible=open
 bar.classList.toggle('open',visible);bar.inert=!visible;drawPictures()
 $('#adjust').setAttribute('aria-expanded',visible)
}
function cancelPick(){sampling=false;$('#sample').setAttribute('aria-pressed',false);msg.style.opacity=0}
const ids={Clear:0,Grass:1,Sand:2,Bedrock:3,Forest:4,Snow:5,Loam:6,Clay:7,Scree:8,Mud:9,Moss:10,Lava:11,Meta:12,Jungle:13,Volcanic:14,Alpine:15,Cove:16}
const longName={Meta:'Metamorphic Rock',Volcanic:'Volcanic Field',Alpine:'Alpine Tundra',Cove:'Appalachian Cove'}
const variants={2:['Ripples','Flat','Rippled'],3:['Fractures','Smooth','Shattered'],5:['Depth','Thin dusting','Deep drift'],6:['Clods','Fine tilth','Clodded'],7:['Drying','Wet & smooth','Cracked'],8:['Busyness','Sparse','Busy'],9:['Wetness','Firm','Puddled'],10:['Cover','Patchy','Lush'],11:['Heat','Cooling crust','Molten'],12:['Foliation','Massive','Veined']}
const colors=['transparent','#98ab56','#dec18d','#aba99e','#427754','#e0e8ed','#926444','#c27751','#a59983','#6d5846','#7d963b','#ec6125','#988ba7','#12825d','#ba4633','#a8cddd','#659a7b']
const families={Cover:['Grass','Moss','Snow','Forest'],Earth:['Loam','Clay','Mud','Sand'],Rock:['Bedrock','Meta','Scree','Lava'],Biomes:['Jungle','Volcanic','Alpine','Cove']}
let family='Cover'
function palette(){
 menu.innerHTML='<div class="tabs"></div><div class="colors"></div>'
 for(const k of [...Object.keys(families),'Clear']){
  const b=document.createElement('button')
  b.textContent=k;b.setAttribute('aria-pressed',choices.Paint==='Clear'?k==='Clear':family===k)
  b.onclick=()=>{if(k!=='Clear')family=k;choices.Paint=k==='Clear'?k:families[k][0];ui(true)}
  $('.tabs').append(b)
 }
 for(const k of families[family]){
  const b=document.createElement('button')
  b.innerHTML='<i style="--sw:'+colors[ids[k]]+'"></i>'+k
  b.title=longName[k]||k;b.setAttribute('aria-label',b.title)
  b.classList.toggle('sel',k===choices.Paint);b.setAttribute('aria-pressed',k===choices.Paint)
  b.onclick=()=>{choices.Paint=k;ui(true)}
  $('.colors').append(b)
 }
}

function configure(){
 const name=choices[mode],cfg=current()
 const sculpting=mode==='Sculpt'
 if(mode!=='Paint')delete cfg.opacity
 if(source&&sculpting){cfg.floor=source.src.floor;cfg.ceiling=source.src.ceiling}
 for(const key of controls){
  if(key==='opacity'&&mode!=='Paint')continue
  const el=$('#'+key)
  el.value=cfg[key]??(key==='grass'?2:key==='strength'?startStrength(name.toLowerCase()):KINDS[making][key]??brushDefaults[key]??specs[key][3]);cfg[key]=+el.value;setting(key)
 }
 $('#strength').parentNode.hidden=!sculpting
 $('#opacity').parentNode.hidden=mode!=='Paint'
 $('#density').parentNode.hidden=name!=='Forest'
 $('#target').parentNode.hidden=$('#flatten').hidden=name!=='Flatten'
 $('#limits').hidden=!sculpting||name==='Smooth'
 $('#growth').hidden=name!=='Grass'
 $('#tips').hidden=$('#square').hidden=inHand()===SOFT;$('#ways').hidden=!['Sculpt','Paint'].includes(mode)
 const range=variants[ids[name]]
 const row=$('#variant').parentNode
 row.hidden=$('#range').hidden=!range
 if(range){
  row.querySelector('label').textContent=range[0]
  row.querySelector('input[type=number]').setAttribute('aria-label',range[0]+' value')
  $('#range').innerHTML='<span>'+range[1]+'</span><span>'+range[2]+'</span>'
 }
 $('#meters').append(row,$('#range'))
 $('#brush').textContent=special||longName[name]||name
 for(const b of $('#tips').children){const on=b.value===cfg.kind;b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on)}
 for(const way of ['square','straight'])$('#'+way).setAttribute('aria-pressed',!!cfg[way])
 drawPictures()
}
for(const [kind,label] of BRUSHES){
 const b=document.createElement('button')
 b.value=kind;b.innerHTML='<canvas aria-hidden="true"></canvas>'+label
 b.onclick=()=>{current().kind=kind;remember();configure()}
 $('#tips').append(b)
}
for(const way of ['square','straight'])$('#'+way).onclick=()=>{
 const cfg=current(),on=cfg[way]=!cfg[way]
 remember();configure()
 if(on&&way==='straight')say(mode==='Paint'?'Drag to aim, lift to finish':'Drag to aim, hold still for more')
}
// A picture on each button shows what the brush does with the tool in hand.
const picture=brushPictures([...$('#tips').children].map(b=>b.firstChild))
function drawPictures(){
 if($('#tips').hidden||!bar.classList.contains('open'))return
 const hex=mode==='Paint'&&colors[ids[choices[mode]]],color=hex&&hex[0]==='#'?[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16)):null
 picture({tool:choices[mode].toLowerCase(),square:!!current().square,color})
}
$('#sample').onclick=()=>{
 if(sampling){cancelPick();return}
 sampling=true;$('#sample').setAttribute('aria-pressed',true);panel(false);say('Tap terrain to sample its height',3500)
}
$('#pin').onclick=()=>{$('#pin').setAttribute('aria-pressed',pinned=!pinned)}
$('#pin').setAttribute('aria-pressed',false)
$('#close').onclick=()=>panel(false)
$('#adjust').onclick=()=>{cancelPick();panel(!bar.classList.contains('open'))}
function buttons(el,list,active,select){el.replaceChildren(...list.map(k=>{let b=document.createElement('button');b.innerHTML=icon(k)+k;b.className=k===active?'sel':'';b.setAttribute('aria-pressed',k===active);b.onclick=()=>select(k);return b}))}
function ui(open=false){document.body.classList.toggle('labeling',special==='Text');
 cancelPick()

 const active=special||(mode==='Land'||mode==='Paint'?mode:choices[mode])
 buttons(nav,['Land','Text','Raise','Lower','Smooth','Flatten','River','Path','Paint','Lake'],active,k=>{
  if(mode==='Paint'&&!special)lastPaint=choices.Paint
  if(special==='Path')choices.Paint=lastPaint
  special=''
  if(k==='Text'){special=k;ui();say('Tap the map to name a place or edit a label');return}
  if(k==='Path'){special=k;mode='Paint';choices.Paint='Loam'}
  else if(k==='Land'||k==='Paint')mode=k
  else if(groups.Sculpt.includes(k)){mode='Sculpt';choices.Sculpt=k}
  else {mode='Water';choices.Water=k}
  ui((k===active&&!bar.classList.contains('open'))||k==='Paint')
 })

 const picker=$('#viewPicker')
 picker.innerHTML=icon('View')
 picker.title='Map view · '+views[viewID]
 picker.setAttribute('aria-label',picker.title)
 picker.classList.toggle('active',viewID!==0)
 picker.onclick=()=>openMaps('views')
 menu.classList.toggle('palette',mode==='Paint')
 menu.hidden=!!special||mode!=='Paint';if(mode==='Paint'&&!special)palette()
 else buttons(menu,groups[mode],choices[mode],k=>{choices[mode]=k;ui(true)})
 const land=mode==='Land'&&!special
 $('#quick').hidden=!land;$('#adjust').hidden=land||special==='Text'
 if(land)buttons($('#quickModes'),groups.Land,choices.Land,k=>{choices.Land=k;ui()})
 $('#adjust').innerHTML=icon('Settings')+'Adjust'
 configure()
 panel(open&&!land&&special!=='Text');hover=null;redraw=true
}
for(let key of ['home','undo','redo','hide'])$('#'+key).innerHTML=icon(key)
const mover=createMover({
 toolbar:$('section'),grip:$('#grip'),spots:$('#spots'),fixed:bar,place:()=>tools,ready:()=>!points.size,calm:()=>still.matches,
 move(to){
  const whole=atHome()
  chosen=to;try{localStorage.pocketTools=to}catch{}
  stand();if(whole)home()
 },
 lift(){
  const open=bar.classList.contains('open')
  cancelPick();panel(false);return()=>{if(open)panel(true)}
 }
})
$('#home').onclick=home
const views=['3D','2D','Heightmap','Parchment','Biome']
const maps=$('#maps')
function titleWorld(){
 const name=mapName||'New map'
 document.title=name+' · Landwright Pocket';canvas.setAttribute('aria-label',name+' terrain')
}
function heading(title,close=true){
 maps.innerHTML='<div class="heading"><strong></strong>'+(close?'<button aria-label="Close menu">×</button>':'')+'</div><div class="choices"></div>'
 maps.querySelector('strong').textContent=title
 if(close)maps.querySelector('button').onclick=()=>maps.close()
}
function choice(label,click,active){
 const b=document.createElement('button');b.textContent=label;b.onclick=click
 if(active!==undefined)b.setAttribute('aria-pressed',active)
 maps.querySelector('.choices').append(b)
 return b
}
const note=text=>{const el=document.createElement('small');el.textContent=text;maps.append(el)}
function show(){
 maps.scrollTop=0;if(!maps.open)maps.showModal()
 // Start on the title, so no choice looks already picked.
 const title=maps.querySelector('strong');title.tabIndex=-1;title.focus()
}
function ask(question,yes,go,back=()=>maps.close()){
 heading(question);choice('Cancel',back);choice(yes,go);show()
}
// Ask first only when something would really be lost.
function leave(go){
 if(source&&unsaved)return ask('Leave without saving a copy?','Leave',go)
 if(!source&&past.length&&!save())return ask('This map isn’t saved. Leave it?','Leave',go)
 go()
}
function arrive(name){
 source=null;unsaved=false;sea=62;started=true;document.body.classList.remove('fresh');mapName=name
 past.length=future.length=0;history();home();refreshMaterials=dirty=true
 maps.close();titleWorld()
}
function newMap(kind){labels=[];special="";
 setShape('square');setMaking()
 bed.set(startHeights(kind,cam.size));paint.fill(0);baseCoat.fill(0);coverage.fill(255);extraCoats=new Map()
 // Nothing is saved until the first stroke, so a change of mind leaves no empty map.
 project=null;bare=true;arrive('')
 mode='Land';choices.Land=kind==='land'?'Remove':'Add';ui()
}
function openMap({id,name}){
 const saved=readMap(id)
 if(!saved){maps.close();say('That map couldn’t be opened',3500);return}
 showMap(saved);project=id;arrive(name);store.open(id);ui()
}
function startScreen(){
 document.body.classList.toggle('fresh',!started)
 heading('Start with',started)
 choice('Land',()=>newMap('land')).className='preview p1'
 choice('Water',()=>newMap('water')).className='preview p2'
 show()
}
function thumbnail(id){
 const c=document.createElement('canvas'),saved=readMap(id),{w,h:high}=CANVASES[saved?.shape||'square'],wide=c.width=w>>2,tall=c.height=high>>2
 if(!saved)return c
 const ctx=c.getContext('2d'),im=ctx.createImageData(wide,tall)
 for(let i=0;i<wide*tall;i++){
  const j=(i%wide)*4+(i/wide|0)*4*w,h=saved.h[j],light=clamp(1+(h-(saved.h[j+3]??h))*.03,.6,1.35)
  const color=h<sea?[43,116,138]:h<sea+3?[206,190,142]:h>150?[190,190,176]:[116,146,82]
  for(let k=0;k<3;k++)im.data[4*i+k]=color[k]*(h<sea?1:light)
  im.data[4*i+3]=255
 }
 ctx.putImageData(im,0,0)
 if(high>w)c.style.objectFit='contain' // the list crops to a low strip, which would hide most of a tall map
 return c
}
function openMaps(tab){
 if(points.size)return
 cancelPick();panel(false)
 if(tab==='views'){
  heading('Map view')
  views.forEach((name,i)=>{choice(name,()=>{
   const pivot=anchor({x:W/2,y:H/2}),whole=atHome()
   if(!viewID)lastPitch=cam.pitch
   viewID=i;cam.pitch=i?Math.PI/2:lastPitch
   if(whole)home();else align(pivot,{x:W/2,y:H/2})
   document.body.classList.toggle('gray',i===2)
   maps.close();ui()
  },i===viewID).className='preview p'+(i+5)})
  note('Pinch to zoom, twist to turn, drag with two fingers to move.')
  show();return
 }
 heading('Maps')
 choice('New map',()=>leave(startScreen)).classList.add('wide')
 for(const map of store.list()){
  const b=choice(map.name,()=>{if(map.id===project)maps.close();else leave(()=>openMap(map))},map.id===project)
  b.prepend(thumbnail(map.id))
 }
 if(project!==null){
  const label=document.createElement('label');label.className='name';label.textContent='Name'
  const input=document.createElement('input');input.id='mapName';input.maxLength=60;input.value=mapName
  input.onchange=()=>{mapName=input.value=store.rename(project,input.value)||mapName;titleWorld();const b=maps.querySelector('.choices [aria-pressed=true]');if(b)b.lastChild.textContent=mapName}
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
  label.append(input);maps.append(label)
 }
 const more=document.createElement('div');more.className='choices more'
 maps.append(more)
 const extra=(text,click)=>{const b=document.createElement('button');b.textContent=text;b.onclick=click;more.append(b)}
 extra('Save a copy',exportFile);extra('Open a file',openFile)
 if(project!==null)extra('Delete this map',()=>ask('Delete “'+mapName+'”?','Delete',()=>{
  store.remove(project);project=null;past.length=0
  const next=store.list()[0]
  if(next)openMap(next)
  else{started=false;startScreen()}
 },()=>openMaps('maps')))
 note(source?'This map came from a file. Save a copy to keep your changes.':'Maps are kept on this device.')
 show()
}
let lastPitch=cam.pitch
maps.oncancel=e=>{if(!started)e.preventDefault()}
// Only the backdrop closes a window. A button tap can resize the panel first.
const sharing=$('#sharedialog')
for(const box of [maps,sharing])box.onclick=e=>{if(!started||e.target!==box)return;const r=box.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close()}
$('#logo').onclick=()=>openMaps('maps')
titleWorld()
// The map as it stands on screen, without the brush, the border or the black around it,
// drawn once more at the size of a picture. The screen is drawn again before anyone
// sees it. No larger than Pocket ever draws.
async function drawPicture(longest){
 const t=await new Promise(requestAnimationFrame),picture=document.createElement('canvas')
 const screen=[W,H,{...cam},lockedScale,lockedStep],part=mapOnScreen(W,H,cam,bed,sea,!!viewID)
 hover=null;bordered=false
 // Look at that part alone, as if it were the whole screen.
 Object.assign(cam,{zoom:terrainScale(W,H,cam)/terrainScale(part.w,part.h,{zoom:1,size:cam.size}),panX:cam.panX+(W-part.w)/2-part.x,panY:cam.panY+.57*(H-part.h)-part.y})
 W=part.w;H=part.h
 resolution(Math.min(longest/Math.max(W,H),Math.sqrt(budgets.at(-1)/(W*H))));render(t)
 picture.width=canvas.width;picture.height=canvas.height
 picture.getContext('2d').drawImage(canvas,0,0)
 bordered=true;Object.assign(cam,screen[2]);[W,H,,lockedScale,lockedStep]=screen
 resolution();render(t)
 return picture
}
const fileName=name=>name.replace(/[^a-z0-9 -]/gi,'').trim()||'Landwright'
function download(blob,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
const openShare=createShare(document,{draw:drawPicture,fileName:()=>fileName(mapName||'New map')+(viewID?'-map.png':'-3d.png'),save:download})
$('#share').onclick=()=>{if(points.size)return;cancelPick();panel(false);openShare()}
function hide(){maps.close();mover.close();lastTap=null;ui();let off=document.body.classList.toggle('clean');if(off)say('Double-tap to restore tools',1350)}
$('#hide').onclick=hide
const past=[],future=[],snap=()=>[bed.slice(),paint.slice(),baseCoat.slice(),coverage.slice(),new Map(extraCoats),labels.slice()]
function history(){ $('#undo').disabled=!past.length;$('#redo').disabled=!future.length }
function restore(s){[bed,paint,baseCoat,coverage,extraCoats,labels]=s;refreshMaterials=true;dirty=true;history()}
function travel(a,b){if(a.length&&!points.size){b.push(snap());restore(a.pop());save()}}
$('#undo').onclick=()=>travel(past,future);$('#redo').onclick=()=>travel(future,past)
onkeydown=e=>{if(first)return;if(e.target.tagName==='INPUT'||sharing.open||$('#labeler').open)return;if(e.key==='Tab'&&!e.repeat){e.preventDefault();hide()}if(e.key==='Escape'){mover.close();ui()}if(e.key.toLowerCase()==='c'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!maps.open){special='';mode='Land';choices.Land=e.shiftKey?'Remove':'Add';ui()}if(e.key==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.shiftKey?$('#redo').click():$('#undo').click()}}
ui();history()
let pendingTap=null,points=new Map(),stroke,gesture,orbit,lastTap,previous=0,lastFrame=0
const pick=p=>{
 if((dirty||landscape.reliefPending)&&meshStep()===1)refine()
 return pickTerrain(p.x,p.y,W,H,cam,bed,sea,true,meshStep()===1?landscape.surface:null)
}
// Past the edge of the map, a touch lands as if the ground went on level, so a
// brush can slide off the side without a jump.
const level=(q,heights=bed)=>sampleTerrain(q.x,q.y,heights,sea,true,cam.size)
const around=(p,heights)=>pickAround(p.x,p.y,W,H,cam,(x,y)=>level({x,y},heights),255,sea)
const onMap=q=>q.x>=0&&q.y>=0&&q.x<=N-1&&q.y<=M-1
// A brush may hang over the edge, as long as part of it still reaches the map.
function reaching(q){
 return q&&Math.hypot(q.x-clamp(q.x,0,N-1),q.y-clamp(q.y,0,M-1))<radius?q:null
}
const touch=p=>pick(p)||reaching(around(p))
// Keep common one- and two-material cells compact. Additional coats are
// immutable lists shared across history snapshots until that cell is edited.
function blendCell(i,code,alpha,before){
 const first=before[1][i],under=before[2][i],keep=1-alpha/255
 const parts=[]
 let incoming=alpha,weightedVariant=(code&255)*alpha
 function retain(c,w){
  if(!c||!w||!keep)return
  if(code&&(c>>>8)===(code>>>8)){
   incoming+=w*keep;weightedVariant+=(c&255)*w*keep
  }else parts.push([c,w*keep])
 }
 retain(first,before[3][i])
 retain(under&0xffffff,under>>>24)
 const old=before[4].get(i)
 if(old)for(const item of old)retain(item&0xffffff,item>>>24)
 if(code)parts.push([(code&0xffff00)|Math.round(weightedVariant/incoming),incoming])
 parts.sort((a,b)=>b[1]-a[1])
 let total=0,assigned=0
 const packed=[]
 for(const [material,weight] of parts){
  total+=weight
  const amount=Math.round(total)-assigned
  if(amount>0){packed.push(material+amount*16777216);assigned+=amount}
 }
 const top=packed[0]||0,second=packed[1]||0
 const changed=paint[i]!== (top&0xffffff)||coverage[i]!==((top>>>24)||255)||baseCoat[i]!==second||extraCoats.has(i)||packed.length>2
 paint[i]=top&0xffffff;coverage[i]=(top>>>24)||255;baseCoat[i]=second
 if(packed.length>2)extraCoats.set(i,packed.slice(2))
 else extraCoats.delete(i)
 return changed
}
function stamp(p,amount=1,from=p){
 const {k,r,opacity,grass,layer,config,brush}=stroke
 if(layer==='Paint'&&!opacity)return
 if(layer==='Land'){stroke.coast.add(from,p,r);if(first)(stroke.laid??=[]).push([from,p,r]);stroke.drawn=true;redraw=true;return}
 let applied=false
 if(layer==='Sculpt'){
  const surface=stroke.preview,{x0,y0,x1,y1}=box(cam.size,from||p,p,r)
  sculpt(surface,cam.size,stroke,p,amount,from)
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   let i=x+y*N,old=bed[i]
   bed[i]=surface[i]
   if(old!==bed[i])applied=true
  }
 }else sweep(cam.size,from,p,r,brush,(i,w,x,y)=>{
  if(layer==='Paint'){
   // Resolve overlapping dabs once per stroke, independent of event rate.
   const alpha=Math.round(255*w*opacity)
   if(alpha<=stroke.mask[i])return
   stroke.mask[i]=alpha
   let m=ids[k],zone=Math.max(0,m-12),trees=0
   let variant=Math.round(255*(k==='Grass'?grass/4:k==='Forest'?config.density/100:config.variant/100))
   if(zone){
    const h=bed[i],l=bed[i-(x?1:0)],r=bed[i+(x<N-1?1:0)],u=bed[i-(y?N:0)],d=bed[i+(y<M-1?N:0)]
    const slope=clamp(Math.hypot(l-r,u-d)*.09),shelter=clamp(.52+((l+r+u+d)/4-h)*.1)
    const setting=zone===4?coveSetting(bed,cam.size,x,y,j=>bed[j]<sea):null
    const cell=biomeCell(['','jungle','volcanic','alpine','cove'][zone],x,y,h,slope,shelter,setting)
    m=cell.material;trees=Math.round(15*cell.density)
    variant=128
   }
   const code=m?m*256+variant+zone*65536+trees*1048576:0
   if(blendCell(i,code,alpha,stroke.before))applied=true
  }else{
   const h=bed[i]
   bed[i]=Math.min(h,mix(h,Math.max(0,sea-(k==='Lake'?30:14)),clamp(w*amount*(k==='Lake'?.52:.72))))
   if(h!==bed[i])applied=true
  }
 })
 if(applied){if(layer==='Paint')refreshMaterials=true;dirty=true;stroke.changed=true}
}
// Land is worked out once per frame from the whole stroke, not dab by dab.
function drawCoast(){
 if(!stroke?.drawn)return
 stroke.drawn=false
 if(!stroke.coast.apply(bed))return
 dirty=stroke.changed=true
}
// A straight line is laid afresh from the untouched ground whenever it is aimed
// or grows.
function drawLine(){
 const q=stroke?.aimed
 if(!q)return
 const {before,origin,layer}=stroke
 stroke.aimed=null;stroke.changed=false;dirty=true
 if(layer==='Paint'){
  paint.set(before[1]);baseCoat.set(before[2]);coverage.set(before[3]);extraCoats=new Map(before[4]);stroke.mask.fill(0);refreshMaterials=true
 }else{bed.set(before[0]);stroke.preview.set(bed)}
 stamp(q,layer==='Paint'?1:(1+stroke.grown)*linePass(stroke),origin)
 readPoint(q)
}
// The height under the brush, for the tools that raise or dig.
const heightBox=$('#height')
function readPoint(q){
 heightBox.classList.remove('gone')
 heightBox.hidden=!q||!onMap(q)||!['Sculpt','Water'].includes(stroke?.layer)
 if(heightBox.hidden)return
 const h=Math.round(sampleTerrain(q.x,q.y,bed,sea,false,cam.size)),off=h-Math.round(stroke.target),note=heightBox.querySelector('span')
 heightBox.querySelector('b').textContent=h
 note.hidden=stroke.k!=='Flatten'
 note.textContent=note.hidden?'':off?Math.abs(off)+(off>0?' above target':' below target'):'at target'
}
function anchor(p){
 let q=pick(p)
 if(!q){q=around(p);return{...q,z:level(q)}}
 return {...q,z:meshStep()===1?sampleTerrain(q.x*2,q.y*2,landscape.surface.z,sea,true,halves()):sampleTerrain(q.x,q.y,bed,sea,true,cam.size)}
}
function align(a,p){if(a){let q=projectTerrain(a.x,a.y,a.z,W,H,cam);cam.panX+=p.x-q.x;cam.panY+=p.y-q.y}stayNear();redraw=true}
// Never let the map drift out of reach.
function stayNear(){
 const c=pickAround(W/2,H/2,W,H,cam,()=>sea,sea,sea),x=clamp(c.x,0,N-1),y=clamp(c.y,0,M-1)
 if(x===c.x&&y===c.y)return
 const q=projectTerrain(x,y,sea,W,H,cam)
 cam.panX+=W/2-q.x;cam.panY+=H/2-q.y
}
function pair(){let [a,b]=points.values();return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(4,Math.hypot(a.x-b.x,a.y-b.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)}}
function zoom(v){cam.zoom=clamp(v,.5,36)}
function pos(e){return{x:e.clientX,y:e.clientY}}
canvas.onpointerdown=e=>{
 if(first&&!first.down(e))return
 if(!pinned)panel(false);canvas.setPointerCapture(e.pointerId);let p=pos(e);points.set(e.pointerId,p)
 if(points.size>=2){textTap=null;
 if(stroke?.changed)restore(stroke.before)
 readPoint(null);stroke=orbit=hover=null;let a=pair();gesture={a,base:{...cam},target:anchor(a)};redraw=true;return
 }
 if(document.body.classList.contains('clean')){
 if(lastTap&&performance.now()-lastTap.time<340&&Math.hypot(lastTap.x-p.x,lastTap.y-p.y)<28){if(pendingTap&&past.at(-1)===pendingTap){restore(past.pop());save()}pendingTap=null;hide();return}
 lastTap={...p,time:performance.now()}
 }
 if(e.button!==0||e.shiftKey){orbit={p,target:anchor(p),base:{...cam},pan:e.button===1};return}
 // The brush lands exactly where the finger does, never above it.
 if(special==='Text'){textTap=p;return}
 const inside=pick(p),q=inside||!sampling&&reaching(around(p))
 if(!q)return // on the black
 if(sampling){
  const el=$('#target');el.value=Math.round(meshStep()===1?sampleTerrain(q.x*2,q.y*2,landscape.fine,sea,false,halves()):sampleTerrain(q.x,q.y,bed,sea,false,cam.size));el.oninput();remember();cancelPick();panel(true);say('Target height · '+el.value,900);return
 }
 if(source){
  const keys=mode==='Paint'?['forests','surface']:['elevation']
  if(keys.some(k=>source.src.layers[k].locked||!source.src.layers[k].visible)){
   say('Show and unlock the affected layers in Studio first.');return
  }
 }
 const cfg={...current()},sculpting=mode==='Sculpt'
 if(source){cfg.floor=source.src.floor;cfg.ceiling=source.src.ceiling}
 hover=q;stroke={before:snap(),mesh:meshStep(),surface:meshStep()===1?{...landscape.surface,z:landscape.surface.z.slice()}:null,mask:mode==='Paint'?new Uint8Array(L):null,config:cfg,layer:mode,r:radius,grass:cfg.grass,
 tool:choices[mode].toLowerCase(),strength:cfg.strength,floor:cfg.floor,ceiling:cfg.ceiling,target:cfg.target,opacity:mode==='Paint'?cfg.opacity/100:undefined,
 preview:sculpting?bed.slice():null,k:choices[mode],q,start:performance.now(),p,origin:q,last:q,
 brush:{...inHand()},line:!!cfg.straight&&(sculpting||mode==='Paint'),grown:0,still:p}
 stroke.pre=stroke.before[0]
 if(mode==='Land')stroke.coast=coastStroke(stroke.pre,cam.size,sea,choices.Land==='Remove')
 lockedScale=terrainScale(W,H,cam);lockedStep=stroke.mesh
 if(stroke.line){stroke.aimed=q;drawLine()}
 else if(!feathered(stroke))stamp(q,mode==='Water'?6:1)
 readPoint(q)
 redraw=true
}
canvas.onpointermove=e=>{
 let p=pos(e)
 if(!points.has(e.pointerId)){if(!points.size){hover=touch(p);redraw=true}return}
 points.set(e.pointerId,p)
 if(gesture){
 if(points.size!==2)return
 let m=pair(),{a,base,target}=gesture;Object.assign(cam,base);zoom(base.zoom*m.d/a.d);cam.yaw+=m.angle-a.angle
 cam.panX+=m.x-a.x;cam.panY+=m.y-a.y;align(target,m);return
 }
 if(orbit){let {base,p:a,target,pan}=orbit;Object.assign(cam,base)
 if(pan){cam.panX+=p.x-a.x;cam.panY+=p.y-a.y;stayNear();redraw=true}
 else{cam.yaw+=(p.x-a.x)*.009;cam.pitch=viewID?Math.PI/2:clamp(base.pitch+(p.y-a.y)*.007,.26,1.53);align(target,a)}return}
 if(!stroke)return
 let q=pickTerrain(p.x,p.y,W,H,cam,stroke.before[0],sea,true,stroke.surface)||reaching(around(p,stroke.before[0]));hover=q;redraw=true
 if(!q){stroke.q=null;stroke.path=null;return}
 if(!stroke.dragged){
  const small=Math.hypot(p.x-stroke.p.x,p.y-stroke.p.y)<3
  if(small&&feathered(stroke))return
  if(!small)stroke.dragged=true
 }
 if(stroke.line)stroke.aimed=q
 else if(!stroke.q){if(!feathered(stroke))stamp(q);stroke.last=q}
 else{
  const a=stroke.last,d=Math.hypot(a.x-q.x,a.y-q.y)
  if(stroke.layer==='Water'){
   const n=Math.ceil(d/(stroke.r*.22))
   if(d>.01)for(let j=1;j<=n;j++)stamp({x:mix(a.x,q.x,j/n),y:mix(a.y,q.y,j/n)},d*21/(stroke.r*n))
   stroke.last=q
  }else{
   // Deposit the entire travelled distance while the pointer is down.
   if(stroke.layer==='Sculpt')sculptAlong(stroke,a,q,stamp)
   else stamp(q,1,a)
   stroke.last=q
  }
 }
 readPoint(q)
 stroke.q=q
 // A line only builds at rest, and even a finger at rest trembles.
 if(stroke.line&&Math.hypot(p.x-stroke.still.x,p.y-stroke.still.y)<5)return
 stroke.still=p;stroke.moved=performance.now()
}
function end(e){
 if(!points.has(e.pointerId))return
 drawCoast();drawLine()
 // The result stays up for a moment once the finger is out of the way.
 if(stroke&&e.type==='pointerup')heightBox.classList.add('gone')
 else readPoint(null)
 points.delete(e.pointerId)
 if(gesture){if(!points.size)gesture=null;return}
 if(textTap){let a=textTap;textTap=null;if(e.type==='pointerup'&&Math.hypot(a.x-e.clientX,a.y-e.clientY)<12)placeName(a);return}
 if(stroke){
 if(e.type==='pointercancel')restore(stroke.before)
 else{
 // Release only commits history. Never apply another dab here.
 if(stroke.changed){pendingTap=document.body.classList.contains("clean")&&performance.now()-stroke.start<250&&Math.hypot(e.clientX-stroke.p.x,e.clientY-stroke.p.y)<6?stroke.before:null;past.push(stroke.before);if(past.length>28)past.shift();future.length=0;history();if(first)opening.push(stroke.laid);save()}
 }
 }
 const keep=e.type==='pointerup'&&e.pointerType!=='touch'&&stroke
 stroke=orbit=null
 hover=keep?keep.q:null
 redraw=true
 first?.lifted()
}
canvas.onpointerup=canvas.onpointercancel=end
canvas.onlostpointercapture=e=>{if(points.has(e.pointerId))end({type:'pointercancel',pointerId:e.pointerId})}
canvas.onpointerleave=()=>{if(!points.size){hover=null;redraw=true}}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onwheel=e=>{e.preventDefault();if(first)return;let p=pos(e),a=anchor(p);zoom(cam.zoom*Math.exp(-e.deltaY*.0013));align(a,p)}
// Optional on-device check. Uses a temporary world and never saves it.
async function runBenchmark(){
 document.body.classList.add('clean');onkeydown=null
 for(const el of document.querySelectorAll('header,section,canvas'))el.inert=true
 const log=document.createElement('div')
 log.style.cssText='position:fixed;left:4%;top:5%;max-height:88dvh;overflow:auto;white-space:pre-wrap;background:#101a1eef;color:#f9f2df;font:14px/1.6 system-ui;padding:16px;border-radius:14px;max-width:92%'
 document.body.append(log)
 const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 const timer=g.getExtension('EXT_disjoint_timer_query_webgl2')
 const rows=[]
 const title='Landwright Pocket · Device check\n'+W+' × '+H+' viewport · '+g.getParameter(g.SAMPLES)+'× samples\n'
 const middle=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)]
 let stage=0
 const ground=testTerrain()
 for(const name of ['Overview','Raise ridge','Close orbit']){
  log.textContent=title+rows.join('\n')+'\nTesting '+name.toLowerCase()+'…'
  home();bed.set(ground);dirty=true
  if(stage===2)cam.zoom*=3
  const times=[],gpu=[],queries=[],counts=[],cpu=[]
  let prev=0,begin=performance.now()
  lastActive=0
  for(let i=0;i<60;i++){
   const t=await tick()
   if(i>=12)times.push(t-prev)
   prev=t
   if(stage===1){
    raiseGround(bed,N,{x:90+i,y:101},12,{brush:SOFT,push:45,pre:ground,floor:20,ceiling:190})
    dirty=true
   }else cam.yaw=.21*Math.sin(i*.06)
   adapt(t)
   let q
   if(timer&&i>=12&&i%4===0){
    q=g.createQuery();g.beginQuery(timer.TIME_ELAPSED_EXT,q)
   }
   const start=performance.now()
   render(t)
   if(q){g.endQuery(timer.TIME_ELAPSED_EXT);queries.push(q)}
   if(i>=12){counts.push(submitted);cpu.push(performance.now()-start)}
   if(i>20&&performance.now()-begin>4800)break
  }
  await tick()
  const reliable=timer&&!g.getParameter(timer.GPU_DISJOINT_EXT)
  for(const q of queries){
   if(reliable&&g.getQueryParameter(q,g.QUERY_RESULT_AVAILABLE))gpu.push(g.getQueryParameter(q,g.QUERY_RESULT)/1e6)
   g.deleteQuery(q)
  }
  const fps=1000*times.length/times.reduce((x,y)=>x+y,0)
  rows.push(name+' · '+fps.toFixed(1)+' fps · '+Math.round(middle(counts)/1000)+'k triangles\n'+canvas.width+' × '+canvas.height+' · '+middle(cpu).toFixed(1)+' ms CPU submission'+(gpu.length?' · '+middle(gpu).toFixed(2)+' ms GPU':' · GPU timer unavailable'))
  stage++
 }
 if(g.getError()!==g.NO_ERROR)throw Error('Graphics error')
 log.textContent=title+rows.join('\n\n')+'\n\nDone · Temporary map only. Target 30 fps or higher.\n'
 const link=document.createElement('a')
 link.href=location.pathname;link.style.color='#ffd188';link.textContent='Open editor';log.append(link)
}


const overlay=$('#placenames'),dialog=$('#labeler'),input=dialog.querySelector('input')
function projectName(o){return projectTerrain(o.x,o.y,sampleTerrain(o.x,o.y,bed,sea,true,cam.size),W,H,cam)}
function showNames(){
 while(overlay.childElementCount>labels.length)overlay.lastChild.remove()
 labels.forEach((o,i)=>{let p=projectName(o),el=overlay.children[i]||overlay.appendChild(document.createElement('span'));if(el.textContent!==o.name)el.textContent=o.name;el.style.left=p.x+'px';el.style.top=p.y+'px'})
}
function placeName(p){
 let i=Array.from(overlay.children).findIndex(el=>{let b=el.getBoundingClientRect();return p.x>b.left-5&&p.x<b.right+5&&p.y>b.top-5&&p.y<b.bottom+5})
 let q=i<0?pick(p):labels[i]
 if(!q||!onMap(q))return say('Tap inside the map')
 if(source)return say('Text is available on local Pocket maps only')
 input.value=labels[i]?.name||''
 $('#deleteName').hidden=i<0
 function commit(del){
  let name=input.value.trim();if(!del&&!name)return
  past.push(snap());if(past.length>28)past.shift();future.length=0
  if(del)labels.splice(i,1);else labels[i<0?labels.length:i]={x:q.x,y:q.y,name}
  dialog.close();history();save();redraw=true
 }
 $('#deleteName').onclick=()=>commit(true);$('#cancelName').onclick=()=>dialog.close()
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();commit(false)}
 dialog.showModal();input.focus();input.select()
}
function frame(t){
 if(stroke?.line&&stroke.q&&stroke.layer==='Sculpt'){
  const more=holdAmount(stroke,t,t-previous)
  if(more){stroke.grown+=more;stroke.aimed=stroke.q}
 }
 drawCoast();drawLine()
 if(stroke&&!stroke.q)readPoint(null) // off the map
 if(stroke&&!stroke.line&&t-stroke.start>80){
  if(stroke.layer==='Sculpt'){
   keepSculpting(stroke,t,t-previous,stamp)
   if(stroke.q)readPoint(stroke.q)
  }else if(stroke.layer==='Water'&&stroke.q){stamp(stroke.q,clamp(t-previous,0,50)*.081);readPoint(stroke.q)}
 }
 previous=t
 if(redraw||dirty)adapt(t)
 else if(t-lastActive>100)lastActive=0
 if(redraw||dirty||landscape.touched||(viewID<2&&!still.matches&&!document.hidden&&t-lastFrame>=1000/24-1)){render(t);showNames();lastFrame=t;redraw=false}
 requestAnimationFrame(frame)
}
if(benchmark)runBenchmark().catch(err=>{document.body.textContent='Test stopped · '+err.message})
else {
 requestAnimationFrame(frame)
 const ownBrush=presets.Land
 // The opening draws on a square. On a larger map its strokes are drawn again, in the middle
 // and under the same place on screen, so land that ran off the square goes on.
 const enlarge=next=>{
  const across=N,down=M,scale=terrainScale(W,H,cam),from=projectTerrain(N/2,M/2,sea,W,H,cam)
  setShape(next)
  const x=N-across>>1,y=M-down>>1,at=q=>({x:q.x+x,y:q.y+y})
  bed.set(startHeights('water',cam.size));past.length=0
  for(const laid of opening){
   past.push(snap());if(past.length>28)past.shift()
   const coast=coastStroke(past.at(-1)[0],{w:N,h:M,x:-x,y:-y},sea)
   for(const [a,b,r] of laid)coast.add(at(a),at(b),r)
   coast.apply(bed)
  }
  cam.zoom*=scale/terrainScale(W,H,cam)
  const to=projectTerrain(across/2+x,down/2+y,sea,W,H,cam)
  cam.panX+=from.x-to.x;cam.panY+=from.y-to.y
  refreshMaterials=dirty=true
 }
 if(first)first=firstLand({cam,size:N,sea,home,heights:()=>bed,touching:()=>points.size>0,hasMaps:()=>store.list().length>0,
  look(view){Object.assign(cam,view);hover=null;redraw=true},
  // A new map of open water, with the Land brush at a set size.
  water(size){presets.Land={...ownBrush||carryOver({grass:2}),size};newMap('water')},
  // The visitor's world, as the New world window describes it, becomes a map like any other.
  // Water keeps the island. Land is level ground, and comes with a way to show it rising
  // out of the sea, from 0 to 1. What is saved is the finished ground.
  begin({name,shape,kind,start}){
   if(ownBrush)presets.Land=ownBrush;else delete presets.Land
   setMaking(kind);mapName=name||store.freshName('Untitled world')
   if(shape!=='square')enlarge(shape)
   const sunk=start==='land'?bed.slice():null
   if(sunk){bed.fill(LAND_HEIGHT);past.length=0;choices.Land='Remove';dirty=true}
   storing=true;history();ui();titleWorld();save();bringOldMaps()
   return u=>{
    if(!sunk)return
    for(let i=0;i<L;i++)bed[i]=u<1?mix(sunk[i],LAND_HEIGHT,u):LAND_HEIGHT
    dirty=true
   }
  },
  done(){first=null;ui()}
 })
 else if(!started)startScreen()
 if(new URLSearchParams(location.search).has('feather'))say('Soft sculpt · Drag to shape',2500)
}

function openFile(){
 const input=document.createElement('input')
 input.type='file';input.accept='.json,application/json'
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return
  try{
   if(file.size>32000000)throw Error('Choose a file smaller than 32 MB.')
   const next=fromStudio(JSON.parse(await file.text()))
   leave(()=>enterCopy(next))
  }catch(e){maps.close();say(e instanceof SyntaxError?'That isn’t a Landwright map.':e.message,4200);if(!started)startScreen()}
 }
 input.click()
}
// The open map as Studio keeps them.
function asWorld(){
 if(dirty)render(performance.now())
 return toStudio({name:mapName||'New map',bed,paint,base:baseCoat,alpha:coverage,extra:extraCoats,forest:forestField,source,size:cam.size,sea,floor:source?.src.floor,ceiling:source?.src.ceiling??KINDS[making].ceiling})
}
async function openInStudio(){
 const sent=await import('lw/to-studio.mjs').then(m=>m.sendToStudio(asWorld(),labels,{idb:globalThis.indexedDB,storage})).catch(()=>null)
 if(sent){unsaved=false;location.href='studio.html'}
 else say('This browser can’t keep worlds · Save a copy, then open it in Studio',4200)
 return !!sent
}
$('#studio').onclick=async()=>{
 if(first||points.size)return
 cancelPick();panel(false);$('#studio').disabled=true
 await openInStudio()
 $('#studio').disabled=false
}
function exportFile(){
 try{
  const world=asWorld()
  download(new Blob([JSON.stringify(world)],{type:'application/json'}),fileName(world.name)+'.world.json')
  unsaved=false;maps.close();say('Copy saved · It opens in Studio or Pocket')
 }catch(e){maps.close();say('The copy couldn’t be saved. '+e.message,4200)}
}
window.addEventListener('beforeunload',e=>{if(source&&unsaved){e.preventDefault();e.returnValue=''}})

function enterCopy(next){labels=[];special="";
 setShape(canvasShape({w:next.src.width,h:next.src.height}));setMaking()
 bed.set(next.h);paint.set(next.p);baseCoat.set(next.base);coverage.set(next.alpha);extraCoats=new Map(next.extra)
 project=null;bare=false;arrive(next.src.name)
 source=next;sea=next.src.sea;dirty=true;ui()
 say('Save a copy to keep your changes',4200)
}
