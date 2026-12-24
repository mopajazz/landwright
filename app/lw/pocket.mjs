import {holdAmount,brushDefaults} from 'lw/sculpt.mjs'
import {BRUSHES,SOFT,box,brushShape,carryOver,raiseGround,sweep} from 'lw/brush-shapes.mjs'
import {feathered,keepSculpting,linePass,sculpt,sculptAlong} from 'lw/strokes.mjs'
import {brushPictures} from 'lw/brush-pictures.mjs'
import {terrainScale,pickTerrain,pickAround,projectTerrain,sampleTerrain} from 'lw/pocket-camera.mjs'
import {N,HOME,OLD,SEA,OPEN,BLOCKS,CAMERA,createWorld,startHeights,keepShore,mark,takeChanges,putBack,swap,encodeBlock,decodeBlock,usedBlocks,blockBox,landBox,picture} from 'lw/pocket-world.mjs'
import {brushReach,homeView,timesFarther,zoomLimits} from 'lw/pocket-view.mjs'
const $=s=>document.querySelector(s), canvas=$('canvas'), msg=$('#msg')
let timer
function say(t,ms=2300){msg.textContent=t;msg.style.opacity=1;clearTimeout(timer);timer=setTimeout(()=>msg.style.opacity=0,ms)}
import {fromStudio,toStudio} from 'lw/world-bridge.mjs'
const sea=SEA // a file with another sea level is moved to this one
let source=null,unsaved=false
const L=N*N,forestField=new Float32Array(L),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t
let seed=93268
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const field=Float32Array.from({length:65536},rand)
function noise(x,y){let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;u*=u*(3-2*u);v*=v*(3-2*v);let a=(i+j*256)&65535;return mix(mix(field[a],field[a+1&65535],u),mix(field[a+256&65535],field[a+257&65535],u),v)}
import {biomeCell,coveSetting} from 'lw/biome-paint.mjs'
import {coastStroke,SEA_DROP} from 'lw/pocket-coast.mjs'
import {placeMap} from 'lw/pocket-surround.mjs'
import {createCrowns,FIR_FOOT} from 'lw/pocket-crowns.mjs'
import {createForest,mapBeds,PLANT,DETAIL,SUN} from 'lw/pocket-forest.mjs'
import {mapStore} from 'lw/pocket-maps.mjs'
import {openVault} from 'lw/pocket-vault.mjs'
import {readEarlier} from 'lw/pocket-earlier.mjs'
let viewID=0
const STEEPEST=2.5/CAMERA.tall // the most one cell may rise above the next
// The map as it is now, and as the last finished stroke left it.
const now=createWorld(),kept=createWorld(),marks=new Uint8Array(BLOCKS**2)
const {bed,paint,cover:coverage,base:baseCoat,extra:extraCoats}=now
// Varied ground for the on-device speed check only.
function testTerrain(){
 const land=new Float32Array(OLD*OLD)
 for(let i=0;i<land.length;i++){
 let x=i%OLD,y=Math.floor(i/OLD),u=x+17*(noise(x/22,y/24)-.5)+5*(noise(x/7,y/7)-.5),v=y+20*(noise(y/25,x/28)-.5)
 let lake=(a,b,r,s)=>Math.hypot((u-a)/r,(v-b+.28*(u-a))/s)
 let d=Math.min(lake(93,134,31,19),lake(165,123,32,23),lake(74,148,19,20),lake(181,107,23,15))
 let f=0;for(let r=39;r>1;r*=.49)f+=Math.pow(r/39,.81)*(1-Math.abs(2*noise((u+v*.32)/r,v/r)-1))
 land[i]=clamp(59+20*clamp(d-1,-1,.7)+clamp((d-1.06)*.82)*((f-.55)*66+30*Math.cos((u+v*.72)*.095)+8)-5*noise(x/4,y/4),12,236)
 }
 return placeMap(plain(land),{w:OLD,h:OLD},SEA)
}
const plain=h=>({h,p:new Float32Array(h.length),base:new Uint32Array(h.length),alpha:new Uint8Array(h.length).fill(255),extra:new Map()})

const benchmark=new URLSearchParams(location.search).has('benchmark')
let storage=null,database
try{storage=localStorage}catch{}
try{database=indexedDB}catch{}
const store=mapStore(storage),vault=await openVault(database,storage)
// The open map: its id once saved, or null for a new map nobody has drawn on.
let project=null,mapName='',started=false
// New maps begin without trees. Older ones keep the woodland they grew.
let bare=true
// The ground of a saved map, or null if it can't be read. A map from before is
// put in the middle of a larger one; its own text is left as it is.
async function readMap(map){
 try{
  const saved=map.vault?await vault.read(map.id):null
  if(saved){
   const world=createWorld()
   for(const [b,bytes] of saved.blocks)decodeBlock(world,b,bytes)
   return {world,bare:saved.bare,inVault:true}
  }
  const old=readEarlier(store.data(map.id),map.id)
  return old&&{world:placeMap(old,{w:OLD,h:OLD},SEA),bare:old.bare}
 }catch{return null}
}
const every=Array.from({length:BLOCKS**2},(_,b)=>b)
// Puts another map on screen. Open sea that stays open sea costs nothing.
function showMap(s){
 const before=usedBlocks(now)
 bare=s.bare
 for(const layer of ['bed','paint','cover','base'])now[layer].set(s.world[layer])
 extraCoats.clear();for(const [i,coats] of s.world.extra)extraCoats.set(i,coats)
 marks.fill(1);takeChanges(now,kept,marks)
 refresh([...new Set([...before,...usedBlocks(now)])])
}
// Blocks still to be written. They are written one lot at a time, in order.
const pending=new Set()
let saving=null,warned=false,inVault=false
function save(blocks){
 if(source){unsaved=true;return}
 if(benchmark)return
 for(const b of blocks)pending.add(b)
 if(pending.size)saving??=write().finally(()=>{saving=null})
}
async function write(){
 while(pending.size){
  const map=project===null?store.add(mapName||undefined):null,id=map?.id??project,whole=!inVault
  const blocks=whole?usedBlocks(now):[...pending],changes=new Map(blocks.map(b=>[b,encodeBlock(now,b)])),about={picture:picture(bed,sea),bare}
  pending.clear()
  try{
   if(id===null)throw Error('No list of maps')
   if(whole)await vault.remove(id)
   await vault.write(id,changes,about)
  }catch{
   if(map)store.remove(map.id)
   for(const b of blocks)pending.add(b)
   if(!warned)say(store.list().length?'No room left · Delete a map to keep this one':'This browser can’t save · Edits last until you close it',4200)
   warned=true
   return
  }
  warned=false
  if(map){project=map.id;mapName=map.name;titleWorld()}
  if(whole){inVault=true;store.moved(id)}
 }
}
// Whether everything is written, after one more try if it is not.
async function isSaved(){
 await saving
 if(pending.size){save([]);await saving}
 return !pending.size
}
const g=canvas.getContext('webgl2',{alpha:false,antialias:true})
if(!g){say('Enable WebGL 2 to sculpt this landscape',1e8);throw Error('WebGL2 required')}
// Shared by the ground and the plants.
const noiseCode=`
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}`
const brushCode=`
uniform vec3 brush;
uniform ivec2 brushLook;
uniform sampler2D mark;
// The brush's outline, and what it will act on, over whatever stands at p.
vec3 marked(vec3 col,vec2 p){
 if(brush.z<=0.)return col;
 vec2 at=(p-brush.xy)/brush.z;
 float d=(brushLook.x==1?max(abs(at.x),abs(at.y)):length(at))-1.;
 float w=max(.02/brush.z,fwidth(d));
 float acts=texture(mark,.5+.5*at).r*(1.-smoothstep(-w,w,d));
 float line=1.-smoothstep(.45*w,1.6*w,abs(d)),fill=.15;
 // Rough is drawn by its own ragged edge, Scattered by its patches.
 if(brushLook.y==1){float e=max(.004,fwidth(acts));line=1.-smoothstep(.45*e,1.6*e,abs(acts-.08));}
 if(brushLook.y==2){line*=.45;fill=.34;acts=smoothstep(0.,.25,acts);}
 return mix(col,vec3(1.,.91,.65),fill*acts+.85*line);
}`
const END=(N-1)/2 // how far the map reaches from its middle
const TILE=16 // cells along each side of the pieces the ground is drawn in
const CALM=.46+.76*.6 // how bright level ground is
const vs=`#version 300 es
precision highp float;
layout(location=0) in vec2 corner; // the first cell of this piece of ground
uniform highp sampler2D map;
uniform highp sampler2D relief;
uniform vec4 view;
uniform vec4 screen;
uniform float scale;
uniform float tall; // how high a hill stands, in cells for each unit of height
uniform float haze;
uniform int stride;
uniform bool open; // the open sea, wherever nothing else is drawn
uniform float seaLevel;
out vec3 pt; // places count from the first cell of maps as they used to be
out vec3 data;
out float fog;
// Height, light, growth and slope at half a cell's precision.
vec4 onMap(ivec2 grid){
 if(stride>1)return texelFetch(map,grid/2,0);
 ivec2 lo=grid/2,hi=min(lo+1,ivec2(${N-1}));
 vec2 f=fract(vec2(grid)*.5);
 vec4 a=mix(mix(texelFetch(map,lo,0),texelFetch(map,ivec2(hi.x,lo.y),0),f.x),
            mix(texelFetch(map,ivec2(lo.x,hi.y),0),texelFetch(map,hi,0),f.x),f.y);
 a.x=texelFetch(relief,grid,0).x;
 return a;
}
// It is hazier towards the far side of what is in view.
float hazeAt(float y){return .045-(y+screen.w/(scale*view.z))*haze;}
void main(){
 int i=gl_VertexID;
 mat2 turn=mat2(view.x,view.y,-view.y,view.x);
 if(open){
  // One triangle covers the whole screen and lies flat on the water.
  vec2 s=vec2(i==1?3.:-1.,i==2?3.:-1.);
  vec2 q=(s*screen.xy*vec2(.5,-.5)-screen.zw)/scale;
  q.y=(q.y+(seaLevel-62.)*tall*view.w)/view.z;
  pt=vec3(q*turn+128.,seaLevel-${SEA_DROP.toFixed(1)});data=vec3(${CALM.toFixed(3)},0.,0.);
  fog=hazeAt(q.y);
  gl_Position=vec4(s,.99999,1.);
  return;
 }
 ivec2 grid=ivec2(corner)*2+ivec2(i%${2*TILE+1},i/${2*TILE+1});
 vec2 p=vec2(grid)*.5-${HOME}.;
 vec4 a=onMap(grid);
 float z=(max(seaLevel,a.x)-62.)*tall;
 pt=vec3(p,a.x);data=a.yzw;
 vec2 q=turn*(p-128.);
 vec2 xy=vec2(q.x,q.y*view.z-z*view.w)*scale+screen.zw;
 gl_Position=vec4(xy/screen.xy*vec2(2,-2),-(q.y*view.w+z*view.z)/900.,1);
 fog=hazeAt(q.y);
}`
const fs=`#version 300 es
precision highp float;
in vec3 pt;
in vec3 data;
in float fog;
uniform int styleID;
uniform highp sampler2DArray layers;
uniform highp sampler2D cover;
uniform highp sampler2D shade; // beneath plants: sunlight lost, forest floor
uniform bool wooded;
uniform float canopy; // from afar single trees give way to woods as a whole
uniform float rim; // how strongly to show the end of the map
uniform float clock;
uniform float seaLevel;
out vec4 color;
${noiseCode}
${brushCode}
// One layer of waves: returns its height and adds its slope to tilt.
float wave(vec2 p,mat2 m,vec2 drift,float amount,inout vec2 tilt){
 vec2 q=m*p+drift*clock,i=floor(q),f=fract(q),u=f*f*(3.-2.*f);
 float a=hash(i),b=hash(i+vec2(1,0)),c=hash(i+vec2(0,1)),d=hash(i+1.);
 vec2 slope=6.*f*(1.-f)*vec2(b-a+(a-b-c+d)*u.y,c-a+(a-b-c+d)*u.x);
 tilt+=amount*(slope*m)/length(m[0]);
 return a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y;
}
vec3 region(ivec2 cell,float h){
  vec4 ink=texelFetch(cover,cell,0);
  int mat=int(round(ink.r*255.)),zone=int(round(ink.b*255.));
  vec3 col=mix(vec3(.69,.76,.42),vec3(.19,.45,.32),smoothstep(.27,.45,data.y));
  if(mat==10||mat==4)col=vec3(.19,.45,.32);
  if(mat==2||mat==7||mat==6)col=vec3(.86,.67,.42);
  if(mat==9)col=vec3(.36,.56,.52);
  if(mat==3||mat==8||mat==12)col=vec3(.57,.54,.52);
  if(mat==5||zone==3)col=vec3(.8,.87,.91);
  if(zone==1)col=vec3(.06,.37,.24);
  if(zone==2||mat==11)col=vec3(.75,.34,.22);
  if(zone==4)col=vec3(.29,.57,.41);
  if(mat==0){
   col=mix(col,vec3(.57,.54,.52),smoothstep(.78,1.,data.z));
   col=mix(col,vec3(.8,.87,.91),smoothstep(92.,100.,h));
  }
  return col;
}
void main(){
 vec2 p=pt.xy;
 float h=pt.z-seaLevel;
 float pixel=max(.001,fwidth(h));
 float footprint=length(fwidth(p));
 // Skip any detail too fine to see at this zoom.
 float a=n(p*1.7),b=styleID>2||footprint<.34?n(p*5.):.5,c=styleID>2||footprint<.11?n(p*16.):.5;
 float gr=(a-.5)*.18*(1.-smoothstep(.3,.9,footprint))+(b-.5)*.14*(1.-smoothstep(.1,.34,footprint))+(c-.5)*.1*(1.-smoothstep(.03,.11,footprint));
 vec3 col;
 float shore=max(.42,pixel*.85);
 float wetted=h+(abs(h)<shore+2.?(n(p*1.17)-.5)*.52:0.)+gr*.7;
 vec3 water=vec3(0.);
 if(wetted<shore){
 // Waves of several sizes, each drifting its own way, lit by their slope.
 // Nothing repeats and nothing shares one direction. Some water stays calm.
 vec2 w=p+(vec2(n(p*.045+3.),n(p*.045+vec2(41.,17.)))-.5)*9.;
 float weather=smoothstep(.3,.72,.62*n(p*.027+vec2(clock*.011,7.))+.38*n(mat2(.6,.8,-.8,.6)*p*.066-clock*.017));
 vec2 tilt=vec2(0.);
 float large=1.-smoothstep(1.,2.8,footprint),less=1.-smoothstep(.5,1.4,footprint);
 float swell=mix(.5,wave(w,mat2(.8,-.6,.6,.8)*.17,vec2(-.13,-.05),large,tilt),large);
 float crest=.5*swell+.5*mix(.5,wave(w,mat2(.34,.94,-.94,.34)*.41,vec2(.17,-.14),.62*less,tilt),less);
 float mid=1.-smoothstep(.35,1.1,footprint),small=1.-smoothstep(.14,.5,footprint);
 vec2 sun=vec2(-.74,-.67),chop=vec2(0.);
 float face=dot(tilt,sun);
 wave(w,mat2(.96,.28,-.28,.96)*1.03,vec2(-.31,.2),.5*mid,chop);
 if(small>0.)wave(w,mat2(.55,-.83,.83,.55)*2.3,vec2(.4,.47),.42*small,chop);
 float ripple=dot(chop,sun);
 float facing=.8*face+(.25+.55*weather)*ripple;
 // Sparkle only on small wavelets that sit on the sunny side of a larger wave.
 float glint=smoothstep(.34,.85,ripple)*smoothstep(.0,.75,face)*(.15+.85*weather);
 // The seabed shows through: clear over shallows, then only as soft relief,
 // so reefs, ridges and trenches can be read from above.
 float deep=max(0.,-h);
 float relief=data.x-.916;
 water=mix(vec3(.022,.15,.225),vec3(.25,.67,.65),exp(-deep*.095));
 water*=1.+1.15*relief*exp(-deep*.018);
 vec3 bottom=mix(vec3(.83,.76,.54),vec3(.35,.42,.37),smoothstep(.3,.95,data.z+gr))*(.35+.7*data.x)+gr*.35;
 water=mix(water,bottom*vec3(.66,.98,.92),.6*exp(-deep*.2));
 glint*=.25+.75*smoothstep(3.,14.,deep);
 water*=1.+.27*clamp(facing,-1.,1.)+.22*(swell-.5);
 // From afar, where waves are too fine to see, broad currents show instead.
 if(less<1.)water*=1.+(1.-less)*(.34*(n(w*.021+vec2(clock*.006,3.))-.5)+.20*(n(mat2(.6,.8,-.8,.6)*w*.057-clock*.011)-.5));
 water=mix(water,vec3(.70,.90,.90),.42*glint);
 float wash=.65+.55*sin(h*2.1+clock*1.85+swell*3.)+.4*crest;
 water=mix(water,vec3(.87,.96,.85),.68*smoothstep(-1.9,.24,h+wash));
 }
 if(wetted<=-shore)col=water;
 else{
 float rock=smoothstep(.44,1.12,data.z+gr+h*.0016);

 // Off rock, drop any grain finer than a few pixels: it only reads as static.
 float softA=1.-smoothstep(.10,.26,footprint),softB=1.-smoothstep(.035,.09,footprint),softC=1.-smoothstep(.011,.03,footprint);
 gr=mix((a-.5)*.09*softA+(b-.5)*.09*softB+(c-.5)*.08*softC,gr,rock);
 // Meadow: quiet drifts of lusher and drier grass at several sizes, each
 // turned a different way so no grid shows, over small clumps and dips that
 // catch the light. Each layer fades out before it gets too fine to draw.
 vec2 lie=p+(n(p*.11+13.)-.5)*vec2(5.,-3.5);
 vec2 lean=vec2(0.);
 float drift=.34*n(mat2(.86,.51,-.51,.86)*lie*.041)+.26*n(mat2(.42,-.91,.91,.42)*lie*.097+7.);
 drift+=.20*wave(lie,mat2(.97,-.24,.24,.97)*.23,vec2(0.),.30,lean);
 drift+=.12*wave(lie+40.,mat2(.6,.8,-.8,.6)*.56,vec2(0.),.42,lean);
 drift+=.08*wave(p+90.,mat2(.28,-.96,.96,.28)*1.27,vec2(0.),.46*(1.-smoothstep(.16,.42,footprint)),lean);
 if(footprint<.19)wave(p+17.,mat2(.81,.59,-.59,.81)*2.9,vec2(0.),.40*(1.-smoothstep(.07,.19,footprint)),lean);
 if(footprint<.075)wave(p+63.,mat2(.45,-.89,.89,.45)*7.1,vec2(0.),.34*(1.-smoothstep(.028,.075,footprint)),lean);
 float lush=smoothstep(.22,.80,drift);
 vec3 grass=mix(vec3(.345,.455,.225),vec3(.525,.58,.30),lush);
 grass*=1.+.20*clamp(dot(lean,vec2(-.74,-.67)),-1.,1.);
 col=mix(grass,vec3(.56,.51,.43)+gr+(rock>0.?.12*n(vec2(p.x*.6,pt.z*.32)):0.),rock);
 col=mix(col,vec3(.92,.91,.82),smoothstep(85.,115.,h+gr*80.-data.z*11.));
 col=mix(vec3(.84,.76,.55),col,smoothstep(.2,5.,h+gr*8.));
 // Perturb sample positions in world space. Fine detail follows the rock
 // strata even where the heightfield is stretched over a steep cliff.
 vec2 face=p+vec2(.053,-.123)*pt.z;
 vec2 shift=vec2(n(face*1.08),n(face*1.13+23.))-.5;
 vec2 uv=(p+${HOME+.5}+shift*.47+vec2(b-.5,c-.5)*.14)/${N}.;
 vec4 w=texture(layers,vec3(uv,0.)),e=texture(layers,vec3(uv,1.)),r=texture(layers,vec3(uv,2.));
 float amount=dot(w+e+r,vec4(1.));
 if(amount>.001){
  vec4 g1=texture(layers,vec3(uv,3.))/max(w,vec4(.00392));
  vec4 g2=texture(layers,vec3(uv,4.))/max(e,vec4(.00392));
  vec4 g3=texture(layers,vec3(uv,5.))/max(r,vec4(.00392));
  float patchiness=clamp(.15+.7*lush+.22*dot(lean,vec2(-.74,-.67)),0.,1.);
  vec3 clipped=vec3(.42,.66,.28)+.09*patchiness;
  vec3 wild=mix(vec3(.18,.36,.12),vec3(.94,.73,.32),smoothstep(.22,.85,patchiness+gr));
  vec3 meadow=mix(vec3(.21,.5,.14),vec3(.66,.76,.25),patchiness);
  vec3 turf=mix(mix(clipped,meadow,min(1.,g1.x*2.)),wild,max(0.,g1.x*2.-1.));
  float fold=n(face*.48);
  float line=abs(sin(p.x*1.21+p.y*.68+4.*fold+pt.z*.38+gr*.7));
  float fissure=abs(n(face*1.27+shift*.24)-.5);
  float crack=1.-smoothstep(.012,.072,fissure);
  float grit=n(face*3.4);
  vec3 sand=vec3(.84,.73,.51)+g1.y*(.09*sin(p.x*5.+n(p*.6)*5.)+.04*b);
  vec3 stone=mix(vec3(.46,.44,.41),vec3(.69,.68,.6),fold)+.07*line-.34*g1.z*crack;
  vec3 snow=mix(col,vec3(.95,.98,1.)-.08*a,smoothstep(.0,.65,g2.x+.3-grit*.46));
  vec3 loam=vec3(.46,.33,.21)+g2.y*((grit-.6)*.26+.11*step(.55,a));
  vec3 clay=mix(vec3(.44,.26,.17),vec3(.86,.55,.34),g2.z)-.31*g2.z*crack;
  vec3 scree=mix(vec3(.39,.35,.31),vec3(.69,.65,.58)+.32*(b-.5),smoothstep(.85,.96,grit*.6+.4*a+.78*g2.w));
  vec3 mud=mix(vec3(.4,.31,.22),vec3(.15,.22,.23)+.16*b,smoothstep(.72,.91,a*.53+.77*g3.x));
  vec3 moss=mix(vec3(.34,.34,.23),vec3(.38,.55,.16)+.11*b,smoothstep(.4,.8,g3.y+a*.67));
  vec3 lava=mix(vec3(.16,.12,.13),vec3(1.,.25+.54*g3.z,.04),g3.z*(1.-smoothstep(.0,.02+.21*g3.z,fissure)));
  vec3 vein=mix(vec3(.34,.32,.35),vec3(.59,.56,.53),fold)+g3.w*(.34*pow(line,9.)-.15*(1.-line))-.08*crack;
  col=col*(1.-amount+w.w)+turf*w.x+sand*w.y+stone*w.z
      +snow*e.x+loam*e.y+clay*e.z+scree*e.w
      +mud*r.x+moss*r.y+lava*r.z+vein*r.w;
 }
 // Reveal small embedded grains only when their footprint is resolvable.
 if(footprint<.13){
  float detail=1.-smoothstep(.035,.13,footprint);
  float speck=n(face*10.7+shift*.62);
  float veinlet=1.-smoothstep(.0,.07,abs(speck-.5));
  col+=detail*((speck-.5)*.085+.045*(.18-veinlet)*rock);
 }
 float light=data.x;
 if(wooded&&styleID<2){
  // Beneath trees the ground is darker, and leaves break up the sunlight.
  vec2 under=texture(shade,(p+${HOME+.5})/${N}.).rg;
  if(under.r+under.g>.004){
   // Low plants grow there in clumps, lit from the side like the crowns above.
   // Towards open ground they get sparser, so a wood has no outline.
   vec2 tilt=vec2(0.);
   float big=wave(p+5.,mat2(.79,-.61,.61,.79)*1.7,vec2(0.),.30,tilt),mid=.5,fine=.5;
   if(footprint<.26)mid=wave(p+37.,mat2(.42,.91,-.91,.42)*4.7,vec2(0.),.42*(1.-smoothstep(.09,.26,footprint)),tilt);
   if(footprint<.11)fine=wave(p+11.,mat2(.93,.37,-.37,.93)*11.3,vec2(0.),.42*(1.-smoothstep(.035,.11,footprint)),tilt);
   float sunny=clamp(dot(tilt,vec2(-.74,-.67)),-1.,1.);
   float low=smoothstep(0.,.62,1.55*under.g-.26*big-.36*mid-.38*fine);
   vec3 leafy=mix(vec3(.86,.92,.76),vec3(.54,.64,.48),smoothstep(.25,.95,under.g));
   col=mix(col,col*leafy*(1.+.62*sunny+.35*(mid-.5)+.3*(fine-.5)),low);
   light*=1.-.40*under.r*(1.-canopy)*(1.-.55*smoothstep(.42,.66,.5*big+.5*mid));
   if(canopy>0.){
    // Crowns too small to draw: a rough green roof, darker where firs stand.
    vec2 rough=vec2(0.);
    float crowns=wave(p+21.,mat2(.87,.49,-.49,.87)*.37,vec2(0.),.7*(1.-smoothstep(.7,1.9,footprint)),rough);
    wave(p+71.,mat2(.31,-.95,.95,.31)*.83,vec2(0.),.8*(1.-smoothstep(.3,.9,footprint)),rough);
    float firs=smoothstep(.3,.75,.55*n(p*.048+9.)+clamp((h-20.)/90.,0.,.5));
    vec3 roof=mix(vec3(.305,.38,.21),vec3(.225,.315,.205),firs)*(1.+.85*clamp(dot(rough,vec2(-.74,-.67)),-1.,1.)+.5*(crowns-.5));
    col=mix(col,roof,canopy*smoothstep(.10,.46,under.g+.16*(n(p*.31)-.5)));
   }
  }
 }
 col=(col+gr)*vec3(1.05,1.,.91)*light+vec3(.04,.08,.115)*(1.-light);
 col=mix(water,col,smoothstep(-shore,shore,wetted));
 }
 if(styleID==0)col=mix(col,vec3(.72,.82,.86),clamp(fog,0.,.46));
 if(styleID==2)col=vec3(pt.z/255.);
 if(styleID==3){
  float grain=.08*(c-.5)+.045*(a-.5)+.06*(n(p*.08)-.5);
  vec3 paper=vec3(.91,.82,.64)+grain;
  vec3 pen=vec3(.27,.19,.12);
  float contour=abs(fract(h/12.+.5)-.5);
  float bands=(1.-smoothstep(.01,.055+pixel/18.,contour))*(1.-smoothstep(3.,10.,pixel));
  float hatch=smoothstep(.55,.9,sin((p.x+p.y*.63)*7.+a))*clamp(1.15-data.x,0.,1.)*(1.-smoothstep(.15,.5,footprint));
  float edge=1.-smoothstep(.25,1.5+pixel,abs(h));
  vec3 paperSea=mix(vec3(.45,.60,.57)+grain,paper,.63*exp(min(0.,h)*.08));
  col=mix(paperSea,mix(paper,pen,.42*hatch+.17*bands+.22*max(0.,1.-data.x)+.22*max(0.,data.y)),smoothstep(-pixel,pixel,h));
  col=mix(col,pen,.8*edge);
 }
 if(styleID==4){
  vec2 q=clamp(p+${HOME}.+vec2(a-.5,b-.5)*.21,vec2(0.),vec2(${N-1}.-.0001));
  ivec2 k=ivec2(q);
  vec2 f=smoothstep(vec2(0.),vec2(1.),fract(q));
  col=mix(mix(region(k,h),region(k+ivec2(1,0),h),f.x),
          mix(region(k+ivec2(0,1),h),region(k+ivec2(1),h),f.x),f.y);
  col=mix(vec3(.15,.41,.57),col,smoothstep(-pixel,pixel,h));
  col*=.84+.16*data.x;
 }

 col=marked(col,p);
 if(rim>0.){
  // Dim what lies past the end, and draw a line along it.
  float e=max(abs(p.x-128.),abs(p.y-128.))-${END}.,w=max(.001,fwidth(e));
  col*=1.-.5*rim*smoothstep(-w,w,e);
  col=mix(col,vec3(1.,.94,.74),rim*(1.-smoothstep(1.,2.4,abs(e)/w)));
 }
 color=vec4(col,1.);
}`
// Every plant is a small picture that faces the camera and is rooted in the
// ground: what shows of it follows from how steeply the camera looks down.
const plantVs=`#version 300 es
precision highp float;
layout(location=0) in vec4 spot;  // x, y, size
layout(location=1) in uvec4 look; // picture, kind, tint, how deep in the wood
uniform highp sampler2D map;
uniform highp sampler2D relief;
uniform vec4 view;
uniform vec4 screen;
uniform float scale;
uniform float tall;
uniform float haze;
uniform float canopy;
uniform int stride;
uniform float clock;
out vec2 at;
out vec2 over; // the point on the map behind this part of the plant
flat out vec2 root;
flat out vec4 looks;
flat out vec2 air; // light on the ground here, haze
flat out int kind;
float ground(ivec2 p){return stride>1?texelFetch(map,p/2,0).x:texelFetch(relief,p,0).x;}
void main(){
 vec2 place=spot.xy,p=place-${HOME}.;
 // From afar trees give way one by one.
 float size=hash(p)<canopy?0.:spot.z;
 // Interpolate the same diagonal as the two mesh triangles in each cell.
 ivec2 cell=ivec2(place*(2./float(stride)))*stride;
 vec2 f=fract(place*(2./float(stride)));
 float lo=ground(cell),hi=ground(cell+ivec2(stride));
 float mid=ground(cell+(f.x>=f.y?ivec2(stride,0):ivec2(0,stride)));
 float h=lo*(1.-max(f.x,f.y))+mid*abs(f.x-f.y)+hi*min(f.x,f.y);
 float light=texelFetch(map,ivec2(place+.5),0).y;
 mat2 turn=mat2(view.x,view.y,-view.y,view.x);
 kind=int(look.y);root=p;at=vec2(gl_VertexID&1,gl_VertexID>>1);
 // Leave out the empty margins of tree pictures.
 if(kind==1)at.x=mix(.15,.85,at.x);
 else if(kind<3)at=mix(vec2(.03,.04),vec2(.97,.92),at);
 looks=vec4(float(look.x&127u),float(look.x>>7u),vec2(look.zw)/255.);
 vec2 o=at-.5;
 // How far the picture stands above its root on screen, and how far its face
 // is in front of it.
 float up=.221*view.w,front=.221*view.z;
 if(kind==0){up=.47*view.w;front=.47*view.z;}
 if(kind==1){
  // Looking down shortens a fir; its lowest branches spread around the root.
  float tall=max(.62,(.98*view.w+.28*view.z)/.857);
  o.y*=tall;up=${(FIR_FOOT-.5).toFixed(3)}*tall;front=max(.40*view.z,.30*view.w);
 }
 if(kind==2){
  // Undergrowth is a dome sunk in the ground.
  o*=vec2(1.2,.9);
  if(o.y>0.)o.y*=view.z;
  up=.02*view.w;front=.45;
 }
 vec2 d=vec2(o.x,o.y-up);
 if(kind<2){
  // Wind moves across the map. Each tree answers a little late.
  float along=dot(p,vec2(.91,.414)),phase=hash(p)*6.283;
  float gust=sin(along*.175-clock*1.24+.55*sin(p.y*.21-clock*.49));
  float sway=.019+.054*gust+.022*sin(along*.31-clock*2.15+phase*.4)+.009*sin(phase+clock*3.4);
  vec2 wind=turn*vec2(.91,.414);
  d+=vec2(wind.x,wind.y*view.z*.64)*sway*(kind==0?.62-.5*o.y:clamp(.55-o.y,0.,1.));
 }
 float z=(h-62.)*tall;
 vec2 q=turn*(p-128.);
 vec2 xy=(vec2(q.x,q.y*view.z-z*view.w)+size*d)*scale+screen.zw;
 gl_Position=vec4(xy/screen.xy*vec2(2,-2),-(q.y*view.w+z*view.z+size*front)/900.,1);
 float middle=kind==1?.35:kind==0?.47:0.;
 over=p+size*vec2(d.x,(d.y+middle*view.w)/view.z)*turn;
 air=vec2(light,clamp(.045-(q.y+screen.w/(scale*view.z))*haze,0.,.46));
}`.replace('void main',noiseCode+'\nvoid main')
const plantFs=`#version 300 es
precision highp float;
in vec2 at;
in vec2 over;
flat in vec2 root;
flat in vec4 looks;
flat in vec2 air;
flat in int kind;
uniform highp sampler2DArray crowns;
uniform vec4 view;
uniform vec3 sun; // towards the sun, as the camera sees it
uniform float clock;
uniform int styleID;
uniform bool msaa;
out vec4 color;
${noiseCode}
${brushCode}
void main(){
 vec3 col;
 float alpha,tint=looks.z,deep=looks.w;
 if(kind==3){
  // Painted grass: a fan of blades, taller the more it is grown.
  float lean=.13*sin(clock*1.8+root.x*.29+root.y*.23)*deep;
  float blade=(at.x-.5+lean*(1.-at.y))/(.85-.55*at.y)*7.;
  float tip=.12+.44*hash(floor(blade)+root);
  float edge=min(min(at.y-tip,.92-at.y),(.08+.4*(at.y-tip)-abs(fract(blade)-.5))*.1);
  float width=max(.001,fwidth(at.y)*.55);
  alpha=smoothstep(-width,width,edge);
  col=mix(vec3(.74,.79,.34),vec3(.95,.76,.34),deep*hash(root))*max(.55,air.x)*(1.13-.67*at.y);
 }else{
  // Once a picture is larger on screen than it was drawn, add the single
  // leaves it has no room for: they break up every edge and catch the light.
  float near=1.-smoothstep(.30,1.,fwidth(at.y)*128.);
  vec3 bits=vec3(0.);
  if(near>0.){
   vec2 g=at*58.+fract(root)*90.;
   bits=near*(vec3(n(g),n(g+31.),n(at*131.+root))-.5);
  }
  vec2 uv=at+bits.xy*(kind==1?.012:.030);
  vec4 leaf=texture(crowns,vec3(looks.y>.5?1.-uv.x:uv.x,uv.y,looks.x));
  alpha=smoothstep(.18,.72,leaf.a+.7*bits.z*leaf.a);
  vec3 shape=leaf.rgb/max(.004,leaf.a);
  vec2 face=shape.rg*2.-1.;
  if(looks.y>.5)face.x=-face.x;
  float facing=dot(vec3(face,sqrt(max(0.,1.-dot(face,face)))),sun);
  float lit=max(0.,(facing+.32)/1.32)*(1.+.7*bits.x+.95*bits.z);
  // Low branches stand in the shade of the wood around them.
  float low=smoothstep(.30,.95,at.y);
  vec3 leaves=kind==1?mix(vec3(.17,.27,.19),vec3(.26,.35,.20),tint):mix(vec3(.23,.34,.17),vec3(.42,.45,.21),tint);
  if(kind==2)leaves=mix(leaves,vec3(.33,.40,.19),.6);
  col=leaves*(.30+.85*shape.b)*(.50+1.25*lit)*(1.-low*(.18+.26*deep))*(.24+.86*air.x);
  col+=vec3(.018,.034,.036)*(1.-lit);
 }
 if(alpha<(msaa?.01:.5))discard;
 if(styleID==0)col=mix(col,vec3(.72,.82,.86),air.y);
 color=vec4(marked(col,over),msaa?alpha:1.);
}`
function compile(...sources){
 const made=g.createProgram()
 sources.forEach((source,k)=>{
  const shader=g.createShader(k?g.FRAGMENT_SHADER:g.VERTEX_SHADER);g.shaderSource(shader,source);g.compileShader(shader)
  if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader))
  g.attachShader(made,shader)
 })
 g.linkProgram(made);if(!g.getProgramParameter(made,g.LINK_STATUS))throw Error(g.getProgramInfoLog(made))
 const places={}
 return {use:()=>g.useProgram(made),at:name=>places[name]??=g.getUniformLocation(made,name)}
}
const land=compile(vs,fs),plants=compile(plantVs,plantFs),U=land.at,V=plants.at
// Bounded cubic subdivision, shared by the renderer and pointer picking.
const side=2*N-1
const fine=new Float32Array(side*side).fill(OPEN),surface={level:2,x:0,y:0,cols:side,rows:side,z:fine}
function midpoint(a,b,c,d){
 return Math.max(Math.min(b,c),Math.min(Math.max(b,c),(9*(b+c)-a-d)/16))
}
// Work goes by parts of 32 by 32 cells, so its cost follows from what changes.
const PART=32,PARTS=Math.ceil(N/PART),partBox=k=>{const x0=k%PARTS*PART,y0=(k/PARTS|0)*PART;return {x0,y0,x1:Math.min(N-1,x0+PART-1),y1:Math.min(N-1,y0+PART-1)}}
const partsOf=({x0,y0,x1,y1})=>{const list=[];for(let v=y0/PART|0;v<=(y1/PART|0);v++)for(let u=x0/PART|0;u<=(x1/PART|0);u++)list.push(v*PARTS+u);return list}
const wider=({x0,y0,x1,y1},left,top=left,right=left,bottom=top)=>({x0:Math.max(0,x0-left),y0:Math.max(0,y0-top),x1:Math.min(N-1,x1+right),y1:Math.min(N-1,y1+bottom)})
function refine({x0,y0,x1,y1}){
 const left=2*x0,right=Math.min(side-1,2*x1+1)
 for(let y=Math.max(0,y0-1);y<=Math.min(N-1,y1+2);y++)for(let x=x0,i=y*N+x,j=2*y*side+2*x;x<=x1;x++,i++,j+=2){
  fine[j]=bed[i]
  if(x<N-1)fine[j+1]=midpoint(bed[x?i-1:i],bed[i],bed[i+1],bed[x<N-2?i+2:i+1])
 }
 for(let y=2*y0+1;y<=Math.min(side-2,2*y1+1);y+=2){
  const a=Math.max(0,y-3)*side,d=Math.min(side-1,y+3)*side
  for(let x=left,i=y*side+x;x<=right;x++,i++)fine[i]=midpoint(fine[a+x],fine[i-side],fine[i+side],fine[d+x])
 }
 g.activeTexture(g.TEXTURE4);g.pixelStorei(g.UNPACK_ROW_LENGTH,side)
 g.texSubImage2D(g.TEXTURE_2D,0,left,2*y0,right-left+1,Math.min(side-1,2*y1+1)-2*y0+1,g.RED,g.FLOAT,fine,2*y0*side+left)
 g.pixelStorei(g.UNPACK_ROW_LENGTH,0);g.activeTexture(g.TEXTURE0)
}
// The finer ground is only needed up close. Parts in view are brought up to date
// at once, the others whenever there is time.
const held=new Float32Array(side*side) // as it was when the stroke in hand began
const coarse=new Set()
function refineView(){
 if(!coarse.size)return
 const scale=terrainScale(W,H,cam)
 for(const k of coarse){
  const {x0,y0,x1,y1}=partBox(k)
  if(inView({x:x0,y:y0,w:x1-x0+1,h:y1-y0+1,lo:sea,hi:255},scale)){coarse.delete(k);refine(partBox(k))}
 }
}
function refineSome(most){for(const k of coarse){if(most--<=0)return;coarse.delete(k);refine(partBox(k))}}
// Every piece of ground has the same triangles, at three sizes: half cells for a
// close look, whole cells, and two cells wide from afar.
const row=2*TILE+1,indices=[],mesh={}
for(const step of [1,2,4]){
 const start=indices.length
 for(let y=0;y<2*TILE;y+=step)for(let x=0;x<2*TILE;x+=step){
  const i=y*row+x,j=i+step*row
  indices.push(i,i+step,j+step,i,j+step,j)
 }
 mesh[step]={start,count:indices.length-start}
}
const beds=mapBeds(N,TILE),forest=createForest(beds,N,HOME)
const tiles=beds.map(b=>({x:b.x0,y:b.y0,w:TILE,h:TILE,lo:OPEN,hi:OPEN,open:true})),ACROSS=(N-1)/TILE
// How high and low each piece of ground lies, and whether it is all open sea.
function elevations({x0,y0,x1,y1}){
 const tile=v=>clamp(v/TILE|0,0,ACROSS-1),deep=sea-SEA_DROP
 for(let v=tile(y0-18);v<=tile(y1+2);v++)for(let u=tile(x0-18);u<=tile(x1+2);u++){
  const t=tiles[v*ACROSS+u];let low=255,high=0,open=true
  for(let y=Math.max(0,t.y-2);y<=Math.min(N-1,t.y+TILE+2);y++)for(let x=Math.max(0,t.x-2),i=y*N+x;x<=Math.min(N-1,t.x+TILE+2);x++,i++){
   const h=bed[i]
   if(h<low)low=h
   if(h>high)high=h
  }
  t.lo=Math.max(low,sea);t.hi=Math.max(high,sea);t.open=low===deep&&high===deep
 }
}
let submitted=0
// Which pieces of ground are on screen.
function inView(piece,scale){
 const cos=Math.cos(cam.yaw),sin=Math.sin(cam.yaw),sp=Math.sin(cam.pitch),cp=Math.cos(cam.pitch)
 const u=piece.x+piece.w/2-cam.middle,v=piece.y+piece.h/2-cam.middle
 const wide=.5*(piece.w*Math.abs(cos)+piece.h*Math.abs(sin)),deep=.5*(piece.w*Math.abs(sin)+piece.h*Math.abs(cos))
 const x=u*cos-v*sin+cam.panX/scale,y=(u*sin+v*cos)*sp+(cam.panY+H*.07)/scale
 // Include displaced roots, crowns, grass and the full local height range.
 return Math.abs(x)<=W*.5/scale+wide+6&&y-deep*sp-(piece.hi-62)*cam.tall*cp<=H*.5/scale+7&&y+deep*sp-(piece.lo-62)*cam.tall*cp>= -H*.5/scale-7
}
// Nearest first, so that what they hide is never shaded.
function visible(scale){
 const cos=Math.cos(cam.yaw),sin=Math.sin(cam.yaw),seen=[]
 tiles.forEach((t,k)=>{if(!t.open&&inView(t,scale))seen.push(k)})
 const near=k=>tiles[k].x*sin+tiles[k].y*cos
 return seen.sort((a,b)=>near(b)-near(a))
}
const corners=new Float32Array(2*tiles.length),cornerData=g.createBuffer(),groundState=g.createVertexArray()
g.bindVertexArray(groundState)
g.bindBuffer(g.ARRAY_BUFFER,cornerData);g.bufferData(g.ARRAY_BUFFER,corners.byteLength,g.DYNAMIC_DRAW)
g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);g.vertexAttribDivisor(0,1)
g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,Uint16Array.from(indices),g.STATIC_DRAW)
g.bindVertexArray(null)
g.enable(g.DEPTH_TEST);g.bindTexture(g.TEXTURE_2D,g.createTexture())
for(let a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.NEAREST)
// Height, light, growth and slope of every cell, as the shaders read them.
const tex=new Float32Array(L*4)
for(let i=0;i<L;i++){tex[4*i]=OPEN;tex[4*i+1]=CALM}
land.use()
g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,g.createTexture())
g.texStorage2D(g.TEXTURE_2D,1,g.R32F,side,side)
for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.NEAREST)
g.texSubImage2D(g.TEXTURE_2D,0,0,0,side,side,g.RED,g.FLOAT,fine)
g.uniform1i(U('relief'),4)
const multisample=g.getParameter(g.SAMPLES)>1
const cover=new Uint8Array(L*4)
g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,g.createTexture())
for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.NEAREST)
g.uniform1i(U('cover'),1);g.activeTexture(g.TEXTURE0)
// Beneath the plants: how much sunlight they take, and the forest floor.
g.activeTexture(g.TEXTURE5);g.bindTexture(g.TEXTURE_2D,g.createTexture())
g.texStorage2D(g.TEXTURE_2D,1,g.RG8,forest.wide,forest.wide)
for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.LINEAR)
for(const a of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,a,g.CLAMP_TO_EDGE)
g.uniform1i(U('shade'),5)
// What the brush in hand does around the pointer.
const MARK=128,markMap=new Uint8Array(MARK*MARK)
g.activeTexture(g.TEXTURE7);g.bindTexture(g.TEXTURE_2D,g.createTexture())
g.texStorage2D(g.TEXTURE_2D,1,g.R8,MARK,MARK)
for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.LINEAR)
for(const a of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,a,g.CLAMP_TO_EDGE)
g.uniform1i(U('mark'),7);g.activeTexture(g.TEXTURE0)
plants.use();g.uniform1i(V('relief'),4);g.uniform1i(V('mark'),7);g.uniform1i(V('crowns'),2);g.uniform1i(V('msaa'),multisample?1:0);land.use()
const plantData=g.createBuffer(),plantState=g.createVertexArray()
let planted=false
g.bindVertexArray(plantState)
for(const k of [0,1]){g.enableVertexAttribArray(k);g.vertexAttribDivisor(k,1)}
g.bindVertexArray(null)
function drawPlants(from,to){
 if(to<=from)return
 g.vertexAttribPointer(0,4,g.FLOAT,false,4*PLANT,4*PLANT*from)
 g.vertexAttribIPointer(1,4,g.UNSIGNED_BYTE,4*PLANT,4*PLANT*from+16)
 g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,to-from)
}
// Tree pictures are drawn one by one once the page is up, so opening it stays
// quick. If there are trees to show sooner, the rest are drawn at once.
const crowns=createCrowns()
let crownsDrawn=0
function prepareCrowns(all){
 if(crownsDrawn===crowns.count)return
 do crowns.draw(crownsDrawn++);while(all===true&&crownsDrawn<crowns.count)
 if(crownsDrawn<crowns.count){setTimeout(prepareCrowns,12);return}
 g.activeTexture(g.TEXTURE2)
 g.bindTexture(g.TEXTURE_2D_ARRAY,g.createTexture())
 g.texImage3D(g.TEXTURE_2D_ARRAY,0,g.RGBA8,crowns.side,crowns.side,crowns.count,0,g.RGBA,g.UNSIGNED_BYTE,crowns.pixels)
 g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
 for(const a of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D_ARRAY,a,g.CLAMP_TO_EDGE)
 g.generateMipmap(g.TEXTURE_2D_ARRAY)
 g.activeTexture(g.TEXTURE0)
}
setTimeout(prepareCrowns,300)
// Three RGBA planes hold twelve weights. Three more hold premultiplied
// variant values. Hardware filtering blends weights, never material IDs.
g.activeTexture(g.TEXTURE3)
g.bindTexture(g.TEXTURE_2D_ARRAY,g.createTexture())
g.texStorage3D(g.TEXTURE_2D_ARRAY,1,g.RGBA8,N,N,6)
for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D_ARRAY,axis,g.CLAMP_TO_EDGE)
g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_MIN_FILTER,g.LINEAR)
g.uniform1i(U('layers'),3)
g.activeTexture(g.TEXTURE0)
function pigment(layers,k,cells,code,weight){
 const id=((code>>8)&255)-1
 if(id<0||!weight)return
 const j=4*k+(id&3)+(id>>2)*4*cells
 layers[j]+=weight
 layers[j+12*cells]=Math.min(255,layers[j+12*cells]+Math.round((code&255)*weight/255))
}
// Where woods grow by themselves, worked out for each part when it is needed.
const woods=new Float32Array(L),wooded=new Uint8Array(PARTS**2)
function growWoods(part){
 if(wooded[part])return
 wooded[part]=1
 const {x0,y0,x1,y1}=partBox(part)
 for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
  const x=i-HOME,y=j-HOME,u=x*.8+y*.6,v=y*.8-x*.6
  woods[j*N+i]=.54*noise(u/15+20,v/10+25)+.31*noise(x/5,y/4)+.15*noise(u/2+90,v/2+120)
 }
}
g.activeTexture(g.TEXTURE1)
g.texStorage2D(g.TEXTURE_2D,1,g.RGBA8,N,N)
g.activeTexture(g.TEXTURE0)
g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,N,N)
g.texSubImage2D(g.TEXTURE_2D,0,0,0,N,N,g.RGBA,g.FLOAT,tex)
// Ground that changed and has yet to be drawn anew: for each part the cells, and
// whether their paint changed too.
const stale=new Map()
function disturb(box,ink=false){
 // Light and shade follow from the ground up to 46 cells away, woods from 6.
 const reach=wider(box,6,6,46,23)
 for(const k of partsOf(reach)){
  const part=partBox(k),old=stale.get(k),x0=Math.max(part.x0,reach.x0),y0=Math.max(part.y0,reach.y0),x1=Math.min(part.x1,reach.x1),y1=Math.min(part.y1,reach.y1)
  stale.set(k,old?{x0:Math.min(x0,old.x0),y0:Math.min(y0,old.y0),x1:Math.max(x1,old.x1),y1:Math.max(y1,old.y1),ink:ink||old.ink}:{x0,y0,x1,y1,ink})
 }
 for(const k of partsOf(wider(box,2)))coarse.add(k)
 elevations(box);dirty=true
}
function refresh(blocks){for(const b of blocks)disturb(blockBox(b),true)}
// Plants and their shade follow the ground. While a brush is down they may trail
// it by a moment, so that the brush stays quick.
let restUntil=0
function settle(){
 const begin=performance.now()
 if(!forest.waiting||stroke&&begin<restUntil)return
 do{
  const changed=forest.grow(tex,cover,sea,null,1)
  if(!changed)continue
  g.bindBuffer(g.ARRAY_BUFFER,plantData)
  if(!planted){planted=true;g.bufferData(g.ARRAY_BUFFER,forest.data.byteLength,g.DYNAMIC_DRAW)}
  g.activeTexture(g.TEXTURE5);g.pixelStorei(g.UNPACK_ROW_LENGTH,forest.wide)
  for(const area of changed){
   for(const b of area.beds)if(forest.end[b]>forest.start[b])g.bufferSubData(g.ARRAY_BUFFER,4*PLANT*forest.start[b],forest.data,PLANT*forest.start[b],PLANT*(forest.end[b]-forest.start[b]))
   const x=area.x0*DETAIL,y=area.y0*DETAIL
   g.texSubImage2D(g.TEXTURE_2D,0,x,y,(area.x1-area.x0+1)*DETAIL,(area.y1-area.y0+1)*DETAIL,g.RG,g.UNSIGNED_BYTE,forest.shade,2*(y*forest.wide+x))
  }
  g.pixelStorei(g.UNPACK_ROW_LENGTH,0);g.activeTexture(g.TEXTURE0)
 }while(forest.waiting&&performance.now()-begin<(stroke?4:22))
 const end=performance.now()
 restUntil=end+3*(end-begin);redraw=true
}
// Draws what changed anew: all of it, or while a brush is down as much as fits
// in a frame.
function upload(){
 const begin=performance.now()
 for(const [part,area] of stale){
  stale.delete(part);renew(part,area)
  if(stroke&&performance.now()-begin>11)break
 }
}
function renew(part,{x0,y0,x1,y1,ink}){
 growWoods(part)
 const wide=x1-x0+1,high=y1-y0+1,layers=ink?new Uint8Array(24*wide*high):null,half=cam.tall/2
 let touched=null
 for(let y=y0,k=0;y<=y1;y++)for(let x=x0,i=y*N+x;x<=x1;x++,i++,k++){
 let h=bed[i],dx=(bed[i+(x<N-1?1:0)]-bed[i-(x?1:0)])*half,dy=(bed[i+(y<N-1?N:0)]-bed[i-(y?N:0)])*half
 let slope=Math.sqrt(dx*dx+dy*dy),light=.46+.76*Math.max(0,(.74*dx+.32*dy+.6)/Math.sqrt(1+slope*slope))
 let shade=0
 for(let k=2,j=i-N-2;k<=Math.min(x,y*2,46);k+=2,j-=N+2)shade=Math.max(shade,(bed[j]-h)*cam.tall/k-.72)
 const before=[tex[i*4],tex[i*4+2],cover[i*4+2],cover[i*4+3]]
 tex[i*4]=h;tex[i*4+1]=light*(1-.46*clamp(shade*3))
 const code=paint[i],m=(code>>8)&255,v=(code&255)/255,zone=(code>>16)&15
 const under=baseCoat[i],lower=under&0xffffff,top=code?coverage[i]:0,bottom=under>>>24
 if(ink){pigment(layers,k,wide*high,code,top);pigment(layers,k,wide*high,lower,bottom)}
 cover[i*4]=m;cover[i*4+1]=code&255;cover[i*4+2]=zone
 // Stable woodland patches. Compare local relief to the surrounding slopes.
 const r=Math.min(6,x,N-1-x,y,N-1-y)
 const hollow=clamp(.5+((bed[i-r]+bed[i+r]+bed[i-r*N]+bed[i+r*N])*.25-h)*.049)
 const grove=woods[i]
 const habitat=clamp(.4+.55*hollow+.34*grove-.32*slope)
 cover[i*4+3]=Math.round(255*habitat)
 const natural=clamp((grove-.29)*2.05+.39*(hollow-.5))*clamp((154-h)/27)*clamp((h-63)/5)
 const naturalTrees=source?.woods?source.woods[i]:bare?0:natural
 const canopy=zone?(code>>>20)/15:m===4?v:0
 const lowTrees=lower>>16?(lower>>>20)/15:(lower>>8)===4?(lower&255)/255:0
 let rest=255-top-bottom,trees=canopy*top+lowTrees*bottom
 const extra=extraCoats.size&&extraCoats.get(i)
 if(extra)for(const item of extra){
  const material=item&0xffffff,weight=item>>>24
  if(ink)pigment(layers,k,wide*high,material,weight)
  rest-=weight
  trees+=weight*(material>>16?(material>>>20)/15:(material>>8)===4?(material&255)/255:0)
 }
 const density=forestField[i]=source&&!trees&&m!==4?naturalTrees:(trees+naturalTrees*rest)/255
 const spacing=clamp(.48+.76*grove+.22*hollow)*clamp(1.21-.65*slope)
 tex[i*4+2]=h<sea?0:density>.01?density*spacing:m===1?-1-v*top/255:0
 tex[i*4+3]=slope
 if(tex[i*4]!==before[0]||tex[i*4+2]!==before[1]||cover[i*4+2]!==before[2]||cover[i*4+3]!==before[3]){
  touched??={x0:N,y0:N,x1:0,y1:0}
  if(x<touched.x0)touched.x0=x
  if(x>touched.x1)touched.x1=x
  if(y<touched.y0)touched.y0=y
  if(y>touched.y1)touched.y1=y
 }
 }
 if(ink){
  g.activeTexture(g.TEXTURE3)
  g.texSubImage3D(g.TEXTURE_2D_ARRAY,0,x0,y0,0,wide,high,6,g.RGBA,g.UNSIGNED_BYTE,layers)
 }
 g.pixelStorei(g.UNPACK_ROW_LENGTH,N)
 g.activeTexture(g.TEXTURE1)
 g.texSubImage2D(g.TEXTURE_2D,0,x0,y0,wide,high,g.RGBA,g.UNSIGNED_BYTE,cover,4*(y0*N+x0))
 g.activeTexture(g.TEXTURE0)
 g.texSubImage2D(g.TEXTURE_2D,0,x0,y0,wide,high,g.RGBA,g.FLOAT,tex,4*(y0*N+x0))
 g.pixelStorei(g.UNPACK_ROW_LENGTH,0)
 if(touched)forest.disturb(touched)
}
const cam={...CAMERA,yaw:0,pitch:.88,panX:0,panY:0,zoom:1}
let W,H,D,dirty=true,redraw=true,hover=null
// The brush keeps its size on screen, so from afar it reaches farther on the map.
let brushSize=24,radius=12,farther=1
function fit(){const scale=terrainScale(W,H,cam);radius=brushReach(brushSize,scale,W,H);farther=timesFarther(scale,W,H);redraw=true}
function home(){
 const pitch=viewID?Math.PI/2:W<H?1.05:.88
 Object.assign(cam,{yaw:0,pitch,...homeView(landBox(bed,sea),W,H,pitch)});fit()
}
const budgets=[640000,1050000,1750000,2600000]
let quality=2,slow=0,fast=0,lastActive=0,step=1
function resolution(){
 D=Math.min(Math.max(1,devicePixelRatio),2.25,Math.sqrt(budgets[quality]/(W*H)))
 canvas.width=Math.round(W*D);canvas.height=Math.round(H*D)
 g.viewport(0,0,canvas.width,canvas.height)
}
// Turning a phone keeps the same place in the middle, at the same size.
function resize(){
 const scale=W&&terrainScale(W,H,cam),middle=W&&beyond({x:W/2,y:H/2})
 W=innerWidth;H=innerHeight;resolution()
 if(!scale)return home()
 zoom(cam.zoom*scale/terrainScale(W,H,cam));align({...middle,z:sea},{x:W/2,y:H/2})
}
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
let lockedScale=0,lockedStep=0,rimUntil=0
function meshStep(){
 const scale=terrainScale(W,H,cam)
 if(lockedScale===scale)return lockedStep
 lockedScale=0
 // Prefer a full-resolution map grid when looking at the whole region.
 // Increase tessellation as the view narrows, earlier on small screens.
 if(scale<2.2)return 4
 return scale<Math.min([12,10,8,6][quality],Math.max(4.5,Math.max(W,H)/160))?2:1
}
onresize=resize;resize()
const still=matchMedia('(prefers-reduced-motion: reduce)')
still.addEventListener('change',()=>{redraw=true})
// The camera and brush, which the ground and the plants share.
function aimAt(place,t){
 const {yaw,pitch,panX,panY}=cam
 g.uniform4f(place('view'),Math.cos(yaw),Math.sin(yaw),Math.sin(pitch),Math.cos(pitch))
 g.uniform4f(place('screen'),W*D,H*D,panX*D,(panY+H*.07)*D)
 g.uniform1f(place('tall'),cam.tall);g.uniform1f(place('haze'),.0024/farther)
 g.uniform1f(place('scale'),terrainScale(W,H,cam)*D);g.uniform1f(place('clock'),still.matches?0:t/1000)
 g.uniform1i(place('stride'),step);g.uniform1i(place('styleID'),viewID)
 const {kind,square}=inHand()
 g.uniform2i(place('brushLook'),square?1:0,{rough:1,scattered:2}[kind]||0)
 g.uniform1f(place('rim'),clamp((rimUntil-t)/500))
 g.uniform3f(place('brush'),(hover?.x||0)-HOME,(hover?.y||0)-HOME,hover?radius:0)
}
// Rough and Scattered follow the ground, so their mark changes as they move.
let marking=''
function drawMark(){
 const brush={...inHand(),grain:farther},relief=mode==='Sculpt'&&['Raise','Lower'].includes(choices.Sculpt),moves=['rough','scattered'].includes(brush.kind)
 const {x,y}=moves?hover:{x:0,y:0},now=[brush.kind,!!brush.square,relief,radius,farther,x,y].join()
 if(now===marking)return
 marking=now
 const acts=brushShape(brush,radius,relief),s=2*radius/MARK
 for(let i=0;i<markMap.length;i++){
  const dx=(i%MARK+.5)*s-radius,dy=(Math.floor(i/MARK)+.5)*s-radius
  markMap[i]=255*acts(x+dx,y+dy,dx,dy)
 }
 g.activeTexture(g.TEXTURE7);g.texSubImage2D(g.TEXTURE_2D,0,0,0,MARK,MARK,g.RED,g.UNSIGNED_BYTE,markMap);g.activeTexture(g.TEXTURE0)
}
// At how many pixels per cell single trees begin to give way, and are all gone.
const TREES=2.7,WOODS=1.7
function drawGround(seen){
 if(!seen.length)return
 seen.forEach((k,i)=>{corners[2*i]=tiles[k].x;corners[2*i+1]=tiles[k].y})
 const {start,count}=mesh[step]
 g.bindVertexArray(groundState);g.bindBuffer(g.ARRAY_BUFFER,cornerData);g.bufferSubData(g.ARRAY_BUFFER,0,corners,0,2*seen.length)
 g.drawElementsInstanced(g.TRIANGLES,count,g.UNSIGNED_SHORT,2*start,seen.length);submitted+=count/3*seen.length
 g.bindVertexArray(null)
}
function render(t){
 step=stroke?.mesh??meshStep()
 followUp();upload();dirty=stale.size>0
 settle()
 if(step===1)refineView()
 if(forest.count)prepareCrowns(true)
 if(hover)drawMark()
 g.clearColor(.64,.77,.79,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT)
 submitted=0
 const scale=terrainScale(W,H,cam),seen=visible(scale),canopy=clamp((TREES-scale)/(TREES-WOODS))
 // Plants come first: ground hidden beneath a canopy is then never shaded.
 if(viewID<2&&forest.count&&canopy<1){
  const [x,y,z]=SUN,{yaw,pitch}=cam,u=x*Math.cos(yaw)-y*Math.sin(yaw),v=x*Math.sin(yaw)+y*Math.cos(yaw),long=Math.hypot(x,y,z)
  plants.use();aimAt(V,t);g.uniform1f(V('canopy'),canopy)
  g.uniform3f(V('sun'),u/long,(z*Math.cos(pitch)-v*Math.sin(pitch))/long,(v*Math.cos(pitch)+z*Math.sin(pitch))/long)
  g.bindVertexArray(plantState);g.bindBuffer(g.ARRAY_BUFFER,plantData)
  if(multisample)g.enable(g.SAMPLE_ALPHA_TO_COVERAGE)
  for(const k of seen)drawPlants(forest.start[k],forest.end[k])
  if(multisample)g.disable(g.SAMPLE_ALPHA_TO_COVERAGE)
  g.bindVertexArray(null)
 }
 land.use();aimAt(U,t)
 g.uniform1f(U('seaLevel'),sea);g.uniform1i(U('wooded'),forest.count?1:0);g.uniform1f(U('canopy'),canopy)
 g.uniform1i(U('open'),0);drawGround(seen)
 // Then the open sea, wherever nothing is drawn yet.
 g.depthFunc(g.LEQUAL);g.uniform1i(U('open'),1);g.drawArrays(g.TRIANGLES,0,3);g.depthFunc(g.LESS)
 $('#home svg').style.transform='rotate('+cam.yaw+'rad)'
}
const paths={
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
let mode='Land',choices={Land:'Add',Sculpt:'Raise',Paint:'Grass',Water:'River'}
const menu=$('aside'),bar=$('#bar'),nav=$('nav')
const names=['Short','Trimmed','Meadow','Tall','Wild']
const specs={variant:['Variant',0,100,50],size:['Size',4,120,24],strength:['Strength',1,100,45],opacity:['Opacity',0,100,100],target:['Target',0,255,80],floor:['Floor',0,120,20],ceiling:['Ceiling',100,255,190],density:['Density',0,100,65]}
const controls=[...Object.keys(specs),'grass']
const presets={}
try{Object.assign(presets,JSON.parse(localStorage.pocketBrushes||'{}'))}catch{}
if(presets.Level&&!presets.Flatten)presets.Flatten=presets.Level
if(presets.Channel&&!presets.River)presets.River=presets.Channel
for(const k in presets)presets[k]=carryOver(presets[k])
// Add and Remove are one tool, so they share a size.
const current=()=>presets[mode==='Land'?'Land':choices[mode]]??=carryOver({grass:2})
// Land, Water and Smooth always work with the plain round brush.
const inHand=()=>['Land','Water'].includes(mode)||choices[mode]==='Smooth'?SOFT:current()
function remember(){try{localStorage.pocketBrushes=JSON.stringify(presets)}catch{}}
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
  brushSize=value;fit()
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
 if(source&&mode==="Sculpt"&&(key==="floor"||key==="ceiling"))source[key]=cfg[key]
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
 if(source&&sculpting){cfg.floor=source.floor;cfg.ceiling=source.ceiling}
 for(const key of controls){
  if(key==='opacity'&&mode!=='Paint')continue
  const el=$('#'+key)
  el.value=cfg[key]??(key==='grass'?2:brushDefaults[key]??specs[key][3]);cfg[key]=+el.value;setting(key)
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
 $('#brush').textContent=longName[name]||name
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
const drawBrushes=brushPictures([...$('#tips').children].map(b=>b.firstChild))
function drawPictures(){
 if($('#tips').hidden||!bar.classList.contains('open'))return
 const hex=mode==='Paint'&&colors[ids[choices[mode]]],color=hex&&hex[0]==='#'?[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16)):null
 drawBrushes({tool:choices[mode].toLowerCase(),square:!!current().square,color})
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
function ui(open=false){
 cancelPick()
 buttons(nav,Object.keys(groups),mode,k=>{
  const show=k!==mode||!bar.classList.contains('open');mode=k;ui(show)
 })
 const picker=$('#viewPicker')
 picker.innerHTML=icon('View')
 picker.title='Map view · '+views[viewID]
 picker.setAttribute('aria-label',picker.title)
 picker.classList.toggle('active',viewID!==0)
 picker.onclick=()=>openMaps('views')
 menu.classList.toggle('palette',mode==='Paint')
 if(mode==='Paint')palette()
 else buttons(menu,groups[mode],choices[mode],k=>{choices[mode]=k;ui(true)})
 const land=mode==='Land'
 $('#quick').hidden=!land;$('#adjust').hidden=land
 if(land)buttons($('#quickModes'),groups.Land,choices.Land,k=>{choices.Land=k;ui()})
 $('#adjust').innerHTML=icon(choices[mode])+choices[mode]
 configure()
 panel(open&&!land);hover=null;redraw=true
}
for(let key of ['home','undo','redo','hide'])$('#'+key).innerHTML=icon(key)
$('#home').onclick=home
const views=['3D','2D','Heightmap','Parchment','Biome']
const maps=$('#maps')
let hinting=false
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
async function leave(go){
 if(source?unsaved:!await isSaved())return ask(source?'Leave without saving a copy?':'This map isn’t saved. Leave it?','Leave',go)
 go()
}
function arrive(name,map){
 source=map.source??null;unsaved=false;started=true;document.body.classList.remove('fresh');mapName=name
 past.length=future.length=0;pending.clear();history()
 showMap(map);home();maps.close();titleWorld()
}
function newMap(kind){
 const first=!store.list().length
 // Nothing is saved until the first stroke, so a change of mind leaves no empty map.
 project=null;inVault=false;arrive('',{world:{...createWorld(),bed:startHeights(kind)},bare:true})
 mode='Land';choices.Land=kind==='land'?'Remove':'Add';ui()
 if(first){say(kind==='land'?'Drag to carve out the sea':'Drag to draw land',12000);hinting=true}
}
async function openMap(map){
 const saved=await readMap(map)
 if(!saved){maps.close();say('That map couldn’t be opened',3500);return}
 project=map.id;inVault=!!saved.inVault;arrive(map.name,saved);store.open(map.id);ui()
}
function startScreen(){
 document.body.classList.toggle('fresh',!started)
 heading('Start with',started)
 choice('Land',()=>newMap('land')).className='preview p1'
 choice('Water',()=>newMap('water')).className='preview p2'
 show()
}
// Fills in as soon as the picture is read.
function thumbnail(map){
 const c=document.createElement('canvas'),size=64;c.width=c.height=size
 vault.picture(map.id).catch(()=>null).then(high=>{
  if(!high||!map.vault){
   const old=readEarlier(store.data(map.id),map.id)
   if(!old)return
   high=Float32Array.from({length:size*size},(_,i)=>old.h[(i%size)*4+(i/size|0)*4*OLD])
  }
  const ctx=c.getContext('2d'),im=ctx.createImageData(size,size)
  for(let i=0;i<size*size;i++){
   const h=high[i],light=clamp(1+(h-(i%size<size-1?high[i+1]:h))*.03,.6,1.35)
   const color=h<SEA?[43,116,138]:h<SEA+3?[206,190,142]:h>150?[190,190,176]:[116,146,82]
   for(let k=0;k<3;k++)im.data[4*i+k]=color[k]*(h<SEA?1:light)
   im.data[4*i+3]=255
  }
  ctx.putImageData(im,0,0)
 })
 return c
}
function openMaps(tab){
 if(points.size)return
 cancelPick();panel(false)
 if(tab==='views'){
  heading('Map view')
  views.forEach((name,i)=>{choice(name,()=>{
   const pivot=anchor({x:W/2,y:H/2})
   if(!viewID)lastPitch=cam.pitch
   viewID=i;cam.pitch=i?Math.PI/2:lastPitch
   align(pivot,{x:W/2,y:H/2})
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
  b.prepend(thumbnail(map))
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
 if(project!==null)extra('Delete this map',()=>ask('Delete “'+mapName+'”?','Delete',async()=>{
  const gone=project
  await saving;pending.clear();store.remove(gone);project=null;past.length=0
  await vault.remove(gone).catch(()=>{})
  const next=store.list()[0]
  if(next)openMap(next)
  else{started=false;startScreen()}
 },()=>openMaps('maps')))
 note(source?'This map came from a file. Save a copy to keep your changes.':'Maps are kept on this device.')
 show()
}
let lastPitch=cam.pitch
maps.oncancel=e=>{if(!started)e.preventDefault()}
// Only the backdrop closes the menu. A button tap can resize the panel first.
maps.onclick=e=>{if(!started||e.target!==maps)return;const r=maps.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)maps.close()}
$('#logo').onclick=()=>openMaps('maps')
titleWorld()
function hide(){maps.close();lastTap=null;ui();let off=document.body.classList.toggle('clean');if(off)say('Double-tap to restore tools',1350)}
$('#hide').onclick=hide
// Each step back keeps only the blocks of the map that changed.
const past=[],future=[]
function history(){ $('#undo').disabled=!past.length;$('#redo').disabled=!future.length }
function keep(change){
 past.push(change);future.length=0
 let size=past.reduce((sum,c)=>sum+c.size,0)
 while(past.length>28||past.length>1&&size>6.4e7)size-=past.shift().size
 history();save(change.blocks.map(was=>was.b))
}
function travel(a,b){
 if(!a.length||points.size)return
 const change=a.pop(),blocks=swap(change,now,kept)
 b?.push(change);refresh(blocks);history();save(blocks)
}
$('#undo').onclick=()=>travel(past,future);$('#redo').onclick=()=>travel(future,past)
onkeydown=e=>{if(e.target.tagName==='INPUT')return;if(e.key==='Tab'&&!e.repeat){e.preventDefault();hide()}if(e.key==='Escape')ui();if(e.key.toLowerCase()==='c'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!maps.open){mode='Land';choices.Land=e.shiftKey?'Remove':'Add';ui()}if(e.key==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.shiftKey?$('#redo').click():$('#undo').click()}}
ui();history()
let pendingTap=null,points=new Map(),stroke,gesture,orbit,lastTap,previous=0,lastFrame=0
const pick=p=>{
 const close=meshStep()===1
 if(close)refineView()
 return pickTerrain(p.x,p.y,W,H,cam,bed,sea,true,close?surface:null)
}
// Past the end of the map there is only sea.
function beyond(p){return pickAround(p.x,p.y,W,H,cam,()=>sea,sea,sea)}
function atTheEnd(){say('That’s as far as this map goes');rimUntil=performance.now()+1900}
const onMap=q=>q.x>=0&&q.y>=0&&q.x<=N-1&&q.y<=N-1
// A brush may hang over the end, as long as part of it still reaches the map.
function reaching(q){
 return q&&Math.hypot(q.x-clamp(q.x,0,N-1),q.y-clamp(q.y,0,N-1))<radius?q:null
}
const touch=p=>pick(p)||reaching(beyond(p))
// Keep common one- and two-material cells compact. Additional coats are
// immutable lists shared across history snapshots until that cell is edited.
function blendCell(i,code,alpha){
 const first=kept.paint[i],under=kept.base[i],keep=1-alpha/255
 const parts=[]
 let incoming=alpha,weightedVariant=(code&255)*alpha
 function retain(c,w){
  if(!c||!w||!keep)return
  if(code&&(c>>>8)===(code>>>8)){
   incoming+=w*keep;weightedVariant+=(c&255)*w*keep
  }else parts.push([c,w*keep])
 }
 retain(first,kept.cover[i])
 retain(under&0xffffff,under>>>24)
 const old=kept.extra.get(i)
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
// Notes where the stroke in hand changed the map. A move can take many dabs, so
// what follows from them is worked out once, before the next picture.
function changed(area){
 const old=stroke.fresh
 stroke.fresh=old?{x0:Math.min(old.x0,area.x0),y0:Math.min(old.y0,area.y0),x1:Math.max(old.x1,area.x1),y1:Math.max(old.y1,area.y1)}:area
 stroke.changed=dirty=true
 if(hinting){hinting=false;msg.style.opacity=0}
}
function followUp(){
 if(!stroke?.fresh)return
 const ink=stroke.layer==='Paint',area=wider(stroke.fresh,2)
 stroke.fresh=null
 if(!ink&&keepShore(bed,area,sea,kept.bed))stroke.held=true
 mark(marks,area);disturb(area,ink);stroke.laid=area
}
function stamp(p,amount=1,from=p){
 const {k,r,opacity,grass,layer,config,brush}=stroke
 if(layer==='Paint'&&!opacity)return
 if(layer==='Land'){stroke.coast.add(from,p,r);stroke.drawn=true;redraw=true;return}
 let applied=false
 if(layer==='Sculpt'){sculpt(bed,N,stroke,p,amount,from);applied=true}
 else sweep(N,from,p,r,brush,(i,w,x,y)=>{
  if(layer==='Paint'){
   // The outermost cells are always open sea.
   if(x>=N-1||y>=N-1)return
   // Resolve overlapping dabs once per stroke, independent of event rate.
   const alpha=Math.round(255*w*opacity)
   if(alpha<=stroke.mask[i])return
   stroke.mask[i]=alpha
   let m=ids[k],zone=Math.max(0,m-12),trees=0
   let variant=Math.round(255*(k==='Grass'?grass/4:k==='Forest'?config.density/100:config.variant/100))
   if(zone){
    const h=bed[i],l=bed[i-(x?1:0)],r=bed[i+1],u=bed[i-(y?N:0)],d=bed[i+N]
    const slope=clamp(Math.hypot(l-r,u-d)*.09),shelter=clamp(.52+((l+r+u+d)/4-h)*.1)
    const setting=zone===4?coveSetting(bed,N,x,y,j=>bed[j]<sea,1):null
    const cell=biomeCell(['','jungle','volcanic','alpine','cove'][zone],x-HOME,y-HOME,h,slope,shelter,setting)
    m=cell.material;trees=Math.round(15*cell.density)
    variant=128
   }
   const code=m?m*256+variant+zone*65536+trees*1048576:0
   if(blendCell(i,code,alpha))applied=true
  }else{
   const h=bed[i]
   bed[i]=Math.min(h,mix(h,Math.max(0,sea-(k==='Lake'?30:14)),clamp(w*amount*(k==='Lake'?.52:.72))))
   if(h!==bed[i])applied=true
  }
 })
 if(applied)changed(box(N,from||p,p,r))
}
// Land is worked out once per frame from the whole stroke, not dab by dab.
function drawCoast(){
 if(!stroke?.drawn)return
 stroke.drawn=false
 if(stroke.coast.apply(bed))changed(stroke.coast.written)
}
// A straight line is laid afresh from the untouched ground whenever it is aimed
// or grows.
function drawLine(){
 const q=stroke?.aimed
 if(!q)return
 stroke.aimed=null;followUp()
 if(stroke.laid){putBack(now,kept,marks);marks.fill(0);disturb(stroke.laid,stroke.layer==='Paint');stroke.laid=null;stroke.changed=false}
 stroke.mask?.fill(0)
 stamp(q,stroke.layer==='Paint'?1:(1+stroke.grown)*linePass(stroke),stroke.origin)
 readPoint(q)
}
// Puts the map back as it was before the stroke in hand.
function cancel(){
 followUp()
 const blocks=every.filter(b=>marks[b])
 if(!blocks.length)return
 putBack(now,kept,marks);marks.fill(0);refresh(blocks)
}
function readPoint(q){
 const el=$('#readout')
 if(q&&!onMap(q))q=null
 el.hidden=!q||mode==='Land'
 if(q)el.textContent='Height '+Math.round(sampleTerrain(q.x,q.y,bed,sea,false,N))
}
function anchor(p){
 let q=pick(p)
 if(!q)return{...beyond(p),z:sea}
 return {...q,z:meshStep()===1?sampleTerrain(q.x*2,q.y*2,surface.z,sea,true,side):sampleTerrain(q.x,q.y,bed,sea,true,N)}
}
function align(a,p){if(a){let q=projectTerrain(a.x,a.y,a.z,W,H,cam);cam.panX+=p.x-q.x;cam.panY+=p.y-q.y}stayNear();redraw=true}
// The sea has no end, so the middle of the screen always stays on the map.
function stayNear(){
 const c=pickAround(W/2,H/2,W,H,cam,()=>sea,sea,sea),x=clamp(c.x,0,N-1),y=clamp(c.y,0,N-1)
 if(x===c.x&&y===c.y)return
 const q=projectTerrain(x,y,sea,W,H,cam)
 cam.panX+=W/2-q.x;cam.panY+=H/2-q.y
}
function pair(){let [a,b]=points.values();return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(4,Math.hypot(a.x-b.x,a.y-b.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)}}
function zoom(v){const {least,most}=zoomLimits(W,H);cam.zoom=clamp(v,least,most);fit()}
function pos(e){return{x:e.clientX,y:e.clientY}}
canvas.onpointerdown=e=>{
 if(!pinned)panel(false);canvas.setPointerCapture(e.pointerId);let p=pos(e);points.set(e.pointerId,p)
 if(points.size>=2){
 cancel()
 readPoint(null);stroke=orbit=hover=null;let a=pair();gesture={a,base:{...cam},target:anchor(a)};redraw=true;return
 }
 if(document.body.classList.contains('clean')){
 if(lastTap&&performance.now()-lastTap.time<340&&Math.hypot(lastTap.x-p.x,lastTap.y-p.y)<28){if(pendingTap&&past.at(-1)===pendingTap)travel(past);pendingTap=null;hide();return}
 lastTap={...p,time:performance.now()}
 }
 if(e.button!==0||e.shiftKey){orbit={p,target:anchor(p),base:{...cam},pan:e.button===1};return}
 // The brush lands exactly where the finger does, never above it.
 const inside=pick(p),q=inside||!sampling&&reaching(beyond(p))
 if(!q){atTheEnd();return}
 if(sampling){
  const el=$('#target');el.value=Math.round(meshStep()===1?sampleTerrain(q.x*2,q.y*2,fine,sea,false,side):sampleTerrain(q.x,q.y,bed,sea,false,N));el.oninput();remember();cancelPick();panel(true);say('Target height · '+el.value,900);return
 }
 if(source){
  const keys=mode==='Paint'?['forests','surface']:['elevation']
  if(keys.some(k=>source.src.layers[k].locked||!source.src.layers[k].visible)){
   say('Show and unlock the affected layers in Studio first.');return
  }
 }
 const cfg={...current()},sculpting=mode==='Sculpt'
 if(source){cfg.floor=source.floor;cfg.ceiling=source.ceiling}
 const close=meshStep()===1
 if(close)held.set(fine)
 hover=q;stroke={mesh:meshStep(),surface:close?{...surface,z:held}:null,mask:mode==='Paint'?new Uint8Array(L):null,config:cfg,layer:mode,r:radius,grass:cfg.grass,
 tool:choices[mode].toLowerCase(),strength:cfg.strength*farther**.4,floor:cfg.floor,ceiling:cfg.ceiling,target:cfg.target,opacity:mode==='Paint'?cfg.opacity/100:undefined,
 pre:kept.bed,steepest:STEEPEST,k:choices[mode],q,start:performance.now(),p,origin:q,last:q,
 brush:{...inHand(),grain:farther},line:!!cfg.straight&&(sculpting||mode==='Paint'),grown:0,still:p}
 if(mode==='Land')stroke.coast=coastStroke(stroke.pre,N,sea,choices.Land==='Remove')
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
 let q=pickTerrain(p.x,p.y,W,H,cam,kept.bed,sea,true,stroke.surface)||reaching(beyond(p));hover=q;redraw=true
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
 readPoint(null)
 points.delete(e.pointerId)
 if(gesture){if(!points.size)gesture=null;return}
 if(stroke){
 if(e.type==='pointercancel')cancel()
 else{
  // Release only commits history. Never apply another dab here.
  followUp()
  const change=stroke.changed?takeChanges(now,kept,marks):null
  if(change){
   pendingTap=document.body.classList.contains("clean")&&performance.now()-stroke.start<250&&Math.hypot(e.clientX-stroke.p.x,e.clientY-stroke.p.y)<6?change:null
   keep(change)
  }else if(stroke.held)atTheEnd()
 }
 }
 const stay=e.type==='pointerup'&&e.pointerType!=='touch'&&stroke
 stroke=orbit=null
 hover=stay?stay.q:null
 redraw=true
}
canvas.onpointerup=canvas.onpointercancel=end
canvas.onlostpointercapture=e=>{if(points.has(e.pointerId))end({type:'pointercancel',pointerId:e.pointerId})}
canvas.onpointerleave=()=>{if(!points.size){hover=null;redraw=true}}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onwheel=e=>{e.preventDefault();let p=pos(e),a=anchor(p);zoom(cam.zoom*Math.exp(-e.deltaY*.0013));align(a,p)}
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
  showMap({world:ground,bare:false});home()
  if(stage===2)cam.zoom*=3
  const times=[],gpu=[],queries=[],counts=[],cpu=[]
  let prev=0,begin=performance.now()
  lastActive=0
  for(let i=0;i<60;i++){
   const t=await tick()
   if(i>=12)times.push(t-prev)
   prev=t
   if(stage===1){
    const p={x:HOME+90+i,y:HOME+101}
    raiseGround(bed,N,p,12,{brush:SOFT,push:45,pre:ground.bed,floor:20,ceiling:190,steepest:STEEPEST})
    disturb(box(N,p,p,12))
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

function frame(t){
 if(stroke?.line&&stroke.q&&stroke.layer==='Sculpt'){
  const more=holdAmount(stroke,t,t-previous)
  if(more){stroke.grown+=more;stroke.aimed=stroke.q}
 }
 drawCoast();drawLine()
 if(stroke&&!stroke.line&&t-stroke.start>80){
  if(stroke.layer==='Sculpt'){
   keepSculpting(stroke,t,t-previous,stamp)
   if(stroke.q)readPoint(stroke.q)
  }else if(stroke.layer==='Water'&&stroke.q)stamp(stroke.q,clamp(t-previous,0,50)*.081)
 }
 previous=t
 if(redraw||dirty)adapt(t)
 else if(t-lastActive>100)lastActive=0
 if(redraw||dirty||forest.waiting||t<rimUntil+60||(viewID<2&&!still.matches&&!document.hidden&&t-lastFrame>=1000/24-1)){render(t);lastFrame=t;redraw=false}
 else if(!stroke)refineSome(2)
 requestAnimationFrame(frame)
}
if(benchmark)runBenchmark().catch(err=>{document.body.textContent='Test stopped · '+err.message})
else {
 const last=store.list().find(map=>map.id===store.active())
 if(last)await openMap(last)
 requestAnimationFrame(frame)
 if(!started)startScreen()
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
function exportFile(){
 try{
  upload()
  const world=toStudio({name:mapName||'New map',world:now,forest:forestField,source})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(world)],{type:'application/json'}))
  a.download=(world.name.replace(/[^a-z0-9 -]/gi,'').trim()||'Landwright')+'.world.json'
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  unsaved=false;maps.close();say('Copy saved · It opens in Studio or Pocket')
 }catch(e){maps.close();say('The copy couldn’t be saved. '+e.message,4200)}
}
window.addEventListener('beforeunload',e=>{if(source&&unsaved){e.preventDefault();e.returnValue=''}})

function enterCopy(next){
 project=null;inVault=false;arrive(next.name,{world:next.world,bare:next.bare,source:next});ui()
 say('Save a copy to keep your changes',4200)
}
