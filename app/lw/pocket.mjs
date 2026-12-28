import {holdAmount,brushDefaults} from 'lw/sculpt.mjs'
import {BRUSHES,SOFT,box,brushShape,carryOver,raiseGround,sweep} from 'lw/brush-shapes.mjs'
import {feathered,keepSculpting,linePass,sculpt,sculptAlong} from 'lw/strokes.mjs'
import {brushPictures} from 'lw/brush-pictures.mjs'
import {terrainScale,pickTerrain,pickAround,projectTerrain,sampleTerrain} from 'lw/pocket-camera.mjs'
import {createShare} from 'lw/share-map.mjs'
const $=s=>document.querySelector(s), canvas=$('canvas'), msg=$('#msg')
let timer
function say(t,ms=2300){msg.textContent=t;msg.style.opacity=1;clearTimeout(timer);timer=setTimeout(()=>msg.style.opacity=0,ms)}
import {fromStudio,toStudio} from 'lw/world-bridge.mjs'
let sea=62,source=null,unsaved=false
const N=256,L=N*N,forestField=new Float32Array(L),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t
let seed=93268
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const field=Float32Array.from({length:65536},rand)
function noise(x,y){let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;u*=u*(3-2*u);v*=v*(3-2*v);let a=(i+j*256)&65535;return mix(mix(field[a],field[a+1&65535],u),mix(field[a+256&65535],field[a+257&65535],u),v)}
import {biomeCell,coveSetting} from 'lw/biome-paint.mjs'
import {coastStroke} from 'lw/pocket-coast.mjs'
import {createMover,PLACES,usualPlace} from 'lw/pocket-tools.mjs'
import {BACKDROP,edgeFs,edgeVs,mapOnScreen,wholeMap} from 'lw/pocket-edge.mjs'
import {createCrowns,FIR_FOOT} from 'lw/pocket-crowns.mjs'
import {createForest,mapBeds,PLANT,DETAIL,SUN} from 'lw/pocket-forest.mjs'
import {mapStore,startHeights} from 'lw/pocket-maps.mjs'
import {bringBack,grownReader} from 'lw/pocket-grown.mjs'
import {firstLand,withoutGraphics} from 'lw/first-land.mjs'
// On the front page the tools are out of sight, and first-land.mjs has a say in what a
// touch, a key and the wheel do.
let first=document.body.classList.contains('intro')?{}:null,storing=!first
let viewID=0
let extraCoats=new Map()
let bed=new Float32Array(L),paint=new Float32Array(L),baseCoat=new Uint32Array(L),coverage=new Uint8Array(L).fill(255)
// Varied ground for the on-device speed check only.
function testTerrain(){
 const land=new Float32Array(L)
 for(let i=0;i<L;i++){
 let x=i%N,y=i>>8,u=x+17*(noise(x/22,y/24)-.5)+5*(noise(x/7,y/7)-.5),v=y+20*(noise(y/25,x/28)-.5)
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
  if(extra.length%7)throw Error('Incomplete paint layers')
  for(let j=0;j<extra.length;j+=7){
   const i=extra.charCodeAt(j)+256*extra.charCodeAt(j+1)
   alpha[i]=extra.charCodeAt(j+2)
   base[i]=extra.charCodeAt(j+3)|extra.charCodeAt(j+4)<<8|extra.charCodeAt(j+5)<<16|extra.charCodeAt(j+6)<<24
  }
 }
 return {v:2,h,p,base,alpha,labels:s.labels,extra:new Map(s.extra||[]),bare:s.bare}
}
const ground=()=>({h:bed,p:paint,base:baseCoat,alpha:coverage,extra:extraCoats,bare})
function encodeWorld({h:bed,p:paint,base:baseCoat,alpha:coverage,extra:extraCoats,bare}=ground()){
 const bytes=new Uint8Array(L*5)
 for(let i=0,j=0;i<L;i++,j+=5){
  const height=Math.round(bed[i]*100),code=paint[i]
  bytes[j]=height;bytes[j+1]=height>>8;bytes[j+2]=code;bytes[j+3]=code>>8;bytes[j+4]=code>>16
 }
 let data=''
 for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192))
 let extra=''
 for(let i=0;i<L;i++)if(coverage[i]!==255||baseCoat[i]){
  const c=baseCoat[i]
  extra+=String.fromCharCode(i&255,i>>8,coverage[i],c&255,c>>>8&255,c>>>16&255,c>>>24)
 }
 return JSON.stringify({v:3,bare,labels,cells:btoa(data),coats:btoa(extra),extra:Array.from(extraCoats)})
}
function readMap(id){
 try{
  const s=loadWorld(store.data(id))
  if(s?.h?.length!==L||s.p?.length!==L)return null
  if(s.v!==2)s.p=s.p.map(v=>[0,4*256+240,3*256+128,384,256,320,447,511][v]||0)
  s.bare??=id===1||id===2 // the old Flat Land and All Water
  return s
 }catch{return null}
}
function showMap(s){labels=s.labels||[];special="";
 bare=s.bare
 bed.set(s.h);paint.set(s.p);baseCoat.fill(0);coverage.fill(255);extraCoats=new Map()
 if(s.base){baseCoat.set(s.base);coverage.set(s.alpha);extraCoats=s.extra}
}
bed.set(startHeights('water',N))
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
const vs=`#version 300 es
precision highp float;
uniform highp sampler2D map;
uniform highp sampler2D relief;
uniform vec4 view;
uniform vec4 screen;
uniform float scale;
uniform int stride;
uniform float seaLevel;
out vec3 pt;
out vec3 data;
invariant gl_Position; // the cut sides of the map meet these points exactly
// Height, light, growth and slope at half a cell's precision.
vec4 onMap(ivec2 grid){
 if(stride==2)return texelFetch(map,grid/2,0);
 ivec2 lo=grid/2,hi=min(lo+1,ivec2(255));
 vec2 f=fract(vec2(grid)*.5);
 vec4 a=mix(mix(texelFetch(map,lo,0),texelFetch(map,ivec2(hi.x,lo.y),0),f.x),
            mix(texelFetch(map,ivec2(lo.x,hi.y),0),texelFetch(map,hi,0),f.x),f.y);
 a.x=texelFetch(relief,grid,0).x;
 return a;
}
void main(){
 int i=gl_VertexID;
 mat2 turn=mat2(view.x,view.y,-view.y,view.x);
 ivec2 grid=ivec2(i%511,i/511);
 vec2 p=vec2(grid)*.5;
 vec4 a=onMap(grid);
 float z=(max(seaLevel,a.x)-62.)*.325;
 pt=vec3(p,a.x);data=a.yzw;
 vec2 q=turn*(p-128.);
 vec2 xy=vec2(q.x,q.y*view.z-z*view.w)*scale+screen.zw;
 gl_Position=vec4(xy/screen.xy*vec2(2,-2),-(q.y*view.w+z*view.z)/400.,1);
}`
const fs=`#version 300 es
precision highp float;
in vec3 pt;
in vec3 data;
uniform int styleID;
uniform highp sampler2DArray layers;
uniform highp sampler2D cover;
uniform highp sampler2D shade; // beneath plants: sunlight lost, forest floor
uniform bool wooded;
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
 float swell=wave(w,mat2(.8,-.6,.6,.8)*.17,vec2(-.13,-.05),1.,tilt);
 float crest=.5*swell+.5*wave(w,mat2(.34,.94,-.94,.34)*.41,vec2(.17,-.14),.62,tilt);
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
 vec2 uv=(p+.5+shift*.47+vec2(b-.5,c-.5)*.14)/256.;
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
  vec2 under=texture(shade,(p+.5)/256.).rg;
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
   light*=1.-.40*under.r*(1.-.55*smoothstep(.42,.66,.5*big+.5*mid));
  }
 }
 col=(col+gr)*vec3(1.05,1.,.91)*light+vec3(.04,.08,.115)*(1.-light);
 col=mix(water,col,smoothstep(-shore,shore,wetted));
 }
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
  vec2 q=clamp(p+vec2(a-.5,b-.5)*.21,vec2(0.),vec2(254.9999));
  ivec2 k=ivec2(q);
  vec2 f=smoothstep(vec2(0.),vec2(1.),fract(q));
  col=mix(mix(region(k,h),region(k+ivec2(1,0),h),f.x),
          mix(region(k+ivec2(0,1),h),region(k+ivec2(1),h),f.x),f.y);
  col=mix(vec3(.15,.41,.57),col,smoothstep(-pixel,pixel,h));
  col*=.84+.16*data.x;
 }

 col=marked(col,p);
 color=vec4(col,1.);
}`
// Every plant is a small picture that faces the camera and is rooted in the
// ground: what shows of it follows from how steeply the camera looks down.
const plantVs=`#version 300 es
precision highp float;
layout(location=0) in vec3 spot;  // x, y, size
layout(location=1) in uvec4 look; // picture, kind, tint, how deep in the wood
uniform highp sampler2D map;
uniform highp sampler2D relief;
uniform vec4 view;
uniform vec4 screen;
uniform float scale;
uniform int stride;
uniform float clock;
out vec2 at;
out vec2 over; // the point on the map behind this part of the plant
flat out vec2 root;
flat out vec4 looks;
flat out float day; // light on the ground here
flat out int kind;
float ground(ivec2 p){return stride==2?texelFetch(map,p/2,0).x:texelFetch(relief,p,0).x;}
void main(){
 vec2 p=spot.xy;
 float size=spot.z;
 // Interpolate the same diagonal as the two mesh triangles in each cell.
 ivec2 cell=ivec2(p*(2./float(stride)))*stride;
 vec2 f=fract(p*(2./float(stride)));
 float lo=ground(cell),hi=ground(cell+ivec2(stride));
 float mid=ground(cell+(f.x>=f.y?ivec2(stride,0):ivec2(0,stride)));
 float h=lo*(1.-max(f.x,f.y))+mid*abs(f.x-f.y)+hi*min(f.x,f.y);
 float light=texelFetch(map,ivec2(p+.5),0).y;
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
 float z=(h-62.)*.325;
 vec2 q=turn*(p-128.);
 vec2 xy=(vec2(q.x,q.y*view.z-z*view.w)+size*d)*scale+screen.zw;
 gl_Position=vec4(xy/screen.xy*vec2(2,-2),-(q.y*view.w+z*view.z+size*front)/400.,1);
 float middle=kind==1?.35:kind==0?.47:0.;
 over=p+size*vec2(d.x,(d.y+middle*view.w)/view.z)*turn;
 day=light;
}`.replace('void main',noiseCode+'\nvoid main')
const plantFs=`#version 300 es
precision highp float;
in vec2 at;
in vec2 over;
flat in vec2 root;
flat in vec4 looks;
flat in float day;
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
  col=mix(vec3(.74,.79,.34),vec3(.95,.76,.34),deep*hash(root))*max(.55,day)*(1.13-.67*at.y);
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
  col=leaves*(.30+.85*shape.b)*(.50+1.25*lit)*(1.-low*(.18+.26*deep))*(.24+.86*day);
  col+=vec3(.018,.034,.036)*(1.-lit);
 }
 if(alpha<(msaa?.01:.5))discard;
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
const land=compile(vs,fs),plants=compile(plantVs,plantFs),edge=compile(edgeVs,edgeFs(noiseCode)),U=land.at,V=plants.at
// Bounded cubic subdivision, shared by the renderer and pointer picking.
const side=2*N-1
const fine=new Float32Array(side*side),surface={level:2,x:0,y:0,cols:side,rows:side,z:new Float32Array(side*side)}
function midpoint(a,b,c,d){
 return Math.max(Math.min(b,c),Math.min(Math.max(b,c),(9*(b+c)-a-d)/16))
}
function refine(){
 for(let y=0;y<N;y++){
  const row=2*y*side
  for(let x=0;x<N;x++){
   const i=y*N+x
   fine[row+2*x]=bed[i]
   if(x<N-1)fine[row+2*x+1]=midpoint(bed[x?i-1:i],bed[i],bed[i+1],bed[x<N-2?i+2:i+1])
  }
 }
 for(let y=1;y<side;y+=2){
  const a=Math.max(0,y-3)*side,d=Math.min(side-1,y+3)*side
  for(let x=0;x<side;x++){
   const i=y*side+x
   fine[i]=midpoint(fine[a+x],fine[i-side],fine[i+side],fine[d+x])
  }
 }
 for(let i=0;i<fine.length;i++)surface.z[i]=Math.max(sea,fine[i])
}
// Group each resolution by tile, so one indexed call draws a visible run.
// Both meshes reference the same height samples at integer coordinates.
const indices=new Uint32Array((N-1)**2*30)
const tiles=[]
let cursor=0
for(let y=0;y<255;y+=17)for(let x=0;x<255;x+=17)tiles.push({x,y,w:17,h:17,lo:sea,hi:255})
for(const step of [1,2])for(const tile of tiles){
 tile[step]=cursor
 for(let y=tile.y*2;y<(tile.y+17)*2;y+=step)for(let x=tile.x*2;x<(tile.x+17)*2;x+=step){
  const i=y*side+x,j=i+step*side
  indices[cursor++]=i;indices[cursor++]=i+step;indices[cursor++]=j+step
  indices[cursor++]=i;indices[cursor++]=j+step;indices[cursor++]=j
 }
}
const forest=createForest(mapBeds(N))
function elevations(){
 for(const t of tiles){
  let low=255,high=sea
  for(let y=Math.max(0,t.y-2);y<=Math.min(255,t.y+20);y++)
   for(let x=Math.max(0,t.x-2);x<=Math.min(255,t.x+20);x++){
    const h=bed[y*N+x]
    if(h<low)low=h
    if(h>high)high=h
   }
  t.lo=Math.max(low,sea);t.hi=high
 }
}
let submitted=0
// Which pieces of ground are on screen. Neighbours are merged, so that one call
// draws each run of them.
function visibleRuns(pieces,scale){
 const cos=Math.cos(cam.yaw),sin=Math.sin(cam.yaw),sp=Math.sin(cam.pitch),cp=Math.cos(cam.pitch),runs=[]
 let run=null
 pieces.forEach((piece,k)=>{
  const u=piece.x+piece.w/2-128,v=piece.y+piece.h/2-128
  const wide=.5*(piece.w*Math.abs(cos)+piece.h*Math.abs(sin)),deep=.5*(piece.w*Math.abs(sin)+piece.h*Math.abs(cos))
  const x=u*cos-v*sin+cam.panX/scale,y=(u*sin+v*cos)*sp+(cam.panY+H*.07)/scale
  // Include displaced roots, crowns, grass and the full local height range.
  if(Math.abs(x)>W*.5/scale+wide+6||y-deep*sp-(piece.hi-sea)*.325*cp>H*.5/scale+7||
     y+deep*sp-(piece.lo-sea)*.325*cp< -H*.5/scale-7){run=null;return}
  if(run)run.last=k;else runs.push(run={first:k,last:k})
 })
 return runs
}
function drawGround(runs){
 for(const {first,last} of runs){
  const start=tiles[first][step],count=tiles[last][step]+6*(34/step)**2-start
  g.drawElements(g.TRIANGLES,count,g.UNSIGNED_INT,4*start)
  submitted+=count/3
 }
}
// The cut sides that face the camera, then the border. Nothing ever hides it: where
// a hill or a tree stands in front, it shows through faintly.
let bordered=true
function drawEdge(){
 edge.use();aimAt(edge.at)
 g.uniform1f(edge.at('seaLevel'),sea)
 const strip=side=>{g.uniform1i(edge.at('side'),side);g.drawArrays(g.TRIANGLE_STRIP,0,2*(510/step+1))}
 g.uniform1f(edge.at('line'),0)
 if(!viewID)[-Math.cos(cam.yaw),Math.sin(cam.yaw),Math.cos(cam.yaw),-Math.sin(cam.yaw)].forEach((faces,side)=>{if(faces>0)strip(side)})
 if(!bordered)return
 const border=strength=>{g.uniform1f(edge.at('strength'),strength);for(let side=0;side<4;side++)strip(side)}
 g.uniform1f(edge.at('line'),2*D)
 g.disable(g.DEPTH_TEST);g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA)
 border(viewID?1:.4)
 g.disable(g.BLEND);g.enable(g.DEPTH_TEST)
 if(!viewID)border(1)
}
g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,indices,g.STATIC_DRAW)
g.enable(g.DEPTH_TEST);g.bindTexture(g.TEXTURE_2D,g.createTexture())
for(let a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.NEAREST)
const tex=new Float32Array(L*4)
land.use()
g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,g.createTexture())
g.texStorage2D(g.TEXTURE_2D,1,g.R32F,side,side)
for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.NEAREST)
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
edge.use();g.uniform1i(edge.at('relief'),4);plants.use();g.uniform1i(V('relief'),4);g.uniform1i(V('mark'),7);g.uniform1i(V('crowns'),2);g.uniform1i(V('msaa'),multisample?1:0);land.use()
const plantData=g.createBuffer(),plantState=g.createVertexArray()
g.bindVertexArray(plantState)
for(const k of [0,1]){g.enableVertexAttribArray(k);g.vertexAttribDivisor(k,1)}
g.bindVertexArray(null)
function drawPlants(from,to){
 if(to<=from)return
 g.vertexAttribPointer(0,3,g.FLOAT,false,4*PLANT,4*PLANT*from)
 g.vertexAttribIPointer(1,4,g.UNSIGNED_BYTE,4*PLANT,4*PLANT*from+12)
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
 prepareSeeds()
}
function prepareSeeds(){if(!forest.sow(32))setTimeout(prepareSeeds,12)}
setTimeout(prepareCrowns,300)
// Three RGBA planes hold twelve weights. Three more hold premultiplied
// variant values. Hardware filtering blends weights, never material IDs.
const layers=new Uint8Array(6*4*L)
g.activeTexture(g.TEXTURE3)
g.bindTexture(g.TEXTURE_2D_ARRAY,g.createTexture())
g.texStorage3D(g.TEXTURE_2D_ARRAY,1,g.RGBA8,N,N,6)
for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D_ARRAY,axis,g.MIRRORED_REPEAT)
g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_MIN_FILTER,g.LINEAR)
g.uniform1i(U('layers'),3)
g.activeTexture(g.TEXTURE0)
function pigment(i,code,weight){
 const id=((code>>8)&255)-1
 if(id<0||!weight)return
 const j=4*i+(id&3)+(id>>2)*4*L
 layers[j]+=weight
 layers[j+12*L]=Math.min(255,layers[j+12*L]+Math.round((code&255)*weight/255))
}
const woods=Float32Array.from({length:L},(_,i)=>{
 const x=i%N,y=i>>8,u=x*.8+y*.6,v=y*.8-x*.6
 return .54*noise(u/15+20,v/10+25)+.31*noise(x/5,y/4)+.15*noise(u/2+90,v/2+120)
})
g.activeTexture(g.TEXTURE1)
g.texStorage2D(g.TEXTURE_2D,1,g.RGBA8,N,N)
g.activeTexture(g.TEXTURE0)
g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,N,N)
let refreshMaterials=true,reliefPending=false
function sendRelief(left,topRow,width,height){
 refine()
 g.activeTexture(g.TEXTURE4)
 g.pixelStorei(g.UNPACK_ROW_LENGTH,side)
 g.texSubImage2D(g.TEXTURE_2D,0,left*2,topRow*2,width*2-1,height*2-1,g.RED,g.FLOAT,fine,2*(topRow*side+left))
 g.pixelStorei(g.UNPACK_ROW_LENGTH,0)
 g.activeTexture(g.TEXTURE0)
 reliefPending=false
}
// Cells whose change matters to plants.
let touched=null,restUntil=0,settledSea=sea
// Plants and their shade follow the ground. While a brush is down they may
// trail it by a moment, so that the brush stays quick.
function settle(){
 const begin=performance.now()
 if(sea!==settledSea)touched={x0:0,y0:0,x1:N-1,y1:N-1}
 if(!touched||stroke&&begin<restUntil)return
 settledSea=sea
 const area=forest.grow(tex,cover,sea,touched)
 if(area){
  g.bindBuffer(g.ARRAY_BUFFER,plantData)
  g.bufferData(g.ARRAY_BUFFER,forest.data.subarray(0,forest.count*PLANT),g.DYNAMIC_DRAW)
  const x=area.x0*DETAIL,y=area.y0*DETAIL,wide=forest.wide
  g.activeTexture(g.TEXTURE5);g.pixelStorei(g.UNPACK_ROW_LENGTH,wide)
  g.texSubImage2D(g.TEXTURE_2D,0,x,y,(area.x1-area.x0+1)*DETAIL,(area.y1-area.y0+1)*DETAIL,g.RG,g.UNSIGNED_BYTE,forest.shade,2*(y*wide+x))
  g.pixelStorei(g.UNPACK_ROW_LENGTH,0)
 }
 g.activeTexture(g.TEXTURE0)
 touched=null
 const end=performance.now()
 restUntil=end+4*(end-begin)
}
function upload(){
 // Comparing with the previous height texture also catches cancelled and
 // redirected strokes. Include the shadow ray and woodland neighbourhood.
 let left=0,right=255,topRow=0,bottomRow=255
 if(!refreshMaterials){
  left=topRow=256;right=bottomRow=-1
  for(let i=0;i<L;i++)if(tex[i*4]!==bed[i]){
   const x=i&255,y=i>>8
   left=Math.min(left,x);right=Math.max(right,x)
   topRow=Math.min(topRow,y);bottomRow=Math.max(bottomRow,y)
  }
  if(right<0)return
  left=Math.max(0,left-6);topRow=Math.max(0,topRow-6)
  right=Math.min(255,right+46);bottomRow=Math.min(255,bottomRow+23)
 }
 const width=right-left+1,height=bottomRow-topRow+1
 elevations()
 if(step===2)reliefPending=true
 else if(!reliefPending)sendRelief(left,topRow,width,height)
 if(refreshMaterials)layers.fill(0)
 for(let row=topRow;row<=bottomRow;row++)for(let i=row*N+left;i<=row*N+right;i++){
 let h=bed[i],x=i%256,y=i>>8,dx=(bed[i+(x<255?1:0)]-bed[i-(x?1:0)])*.1625,dy=(bed[i+(y<255?256:0)]-bed[i-(y?256:0)])*.1625
 let slope=Math.sqrt(dx*dx+dy*dy),light=.46+.76*Math.max(0,(.74*dx+.32*dy+.6)/Math.sqrt(1+slope*slope))
 let shade=0
 for(let k=2;k<=Math.min(x,y*2,46);k+=2)shade=Math.max(shade,(bed[i-k*129]-h)*.325/k-.72)
 const before=[tex[i*4],tex[i*4+2],cover[i*4+2],cover[i*4+3]]
 tex[i*4]=h;tex[i*4+1]=light*(1-.46*clamp(shade*3))
 const code=paint[i],m=(code>>8)&255,v=(code&255)/255,zone=(code>>16)&15
 const under=baseCoat[i],lower=under&0xffffff,top=code?coverage[i]:0,bottom=under>>>24
 if(refreshMaterials){pigment(i,code,top);pigment(i,lower,bottom)}
 cover[i*4]=m;cover[i*4+1]=code&255;cover[i*4+2]=zone
 // Stable woodland patches. Compare local relief to the surrounding slopes.
 const r=Math.min(6,x,255-x,y,255-y)
 const hollow=clamp(.5+((bed[i-r]+bed[i+r]+bed[i-r*N]+bed[i+r*N])*.25-h)*.049)
 const grove=woods[i]
 const habitat=clamp(.4+.55*hollow+.34*grove-.32*slope)
 cover[i*4+3]=Math.round(255*habitat)
 const natural=clamp((grove-.29)*2.05+.39*(hollow-.5))*clamp((154-h)/27)*clamp((h-63)/5)
 const naturalTrees=source?source.src.forest[i]:bare?0:natural
 const canopy=zone?(code>>>20)/15:m===4?v:0
 const lowTrees=lower>>16?(lower>>>20)/15:(lower>>8)===4?(lower&255)/255:0
 let rest=255-top-bottom,trees=canopy*top+lowTrees*bottom
 const extra=extraCoats.get(i)
 if(extra)for(const item of extra){
  const material=item&0xffffff,weight=item>>>24
  if(refreshMaterials)pigment(i,material,weight)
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
 if(refreshMaterials){
  g.activeTexture(g.TEXTURE3)
  g.texSubImage3D(g.TEXTURE_2D_ARRAY,0,0,0,0,N,N,6,g.RGBA,g.UNSIGNED_BYTE,layers)
 }
 g.pixelStorei(g.UNPACK_ROW_LENGTH,N)
 g.activeTexture(g.TEXTURE1)
 g.texSubImage2D(g.TEXTURE_2D,0,left,topRow,width,height,g.RGBA,g.UNSIGNED_BYTE,cover,4*(topRow*N+left))
 g.activeTexture(g.TEXTURE0)
 g.texSubImage2D(g.TEXTURE_2D,0,left,topRow,width,height,g.RGBA,g.FLOAT,tex,4*(topRow*N+left))
 g.pixelStorei(g.UNPACK_ROW_LENGTH,0)
 refreshMaterials=false
}
let cam={size:N},W,H,D,dirty=true,redraw=true,hover=null
// Is the whole map in view, just as home() leaves it?
function atHome(){const all=wholeMap(W,H,cam.pitch,tools);return !cam.yaw&&Object.keys(all).every(key=>cam[key]===all[key])}
function home(){const pitch=viewID?Math.PI/2:W<H?1.05:.88;Object.assign(cam,{yaw:0,pitch,...wholeMap(W,H,pitch,tools)});redraw=true}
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
// The camera and brush, which everything drawn shares.
function aimAt(place,t=0){
 const {yaw,pitch,panX,panY}=cam
 g.uniform4f(place('view'),Math.cos(yaw),Math.sin(yaw),Math.sin(pitch),Math.cos(pitch))
 g.uniform4f(place('screen'),W*D,H*D,panX*D,(panY+H*.07)*D)
 g.uniform1f(place('scale'),terrainScale(W,H,cam)*D);g.uniform1f(place('clock'),still.matches?0:t/1000)
 g.uniform1i(place('stride'),step);g.uniform1i(place('styleID'),viewID)
 const {kind,square}=inHand()
 g.uniform2i(place('brushLook'),square?1:0,{rough:1,scattered:2}[kind]||0)
 g.uniform3f(place('brush'),hover?.x||0,hover?.y||0,hover?radius:0)
}
// Rough and Scattered follow the ground, so their mark changes as they move.
let marking=''
function drawMark(){if(special==='Text')return;
 const brush=inHand(),relief=mode==='Sculpt'&&['Raise','Lower'].includes(choices.Sculpt),moves=['rough','scattered'].includes(brush.kind)
 const {x,y}=moves?hover:{x:0,y:0},now=[brush.kind,!!brush.square,relief,radius,x,y].join()
 if(now===marking)return
 marking=now
 const acts=brushShape(brush,radius,relief),s=2*radius/MARK
 for(let i=0;i<markMap.length;i++){
  const dx=(i%MARK+.5)*s-radius,dy=(Math.floor(i/MARK)+.5)*s-radius
  markMap[i]=255*acts(x+dx,y+dy,dx,dy)
 }
 g.activeTexture(g.TEXTURE7);g.texSubImage2D(g.TEXTURE_2D,0,0,0,MARK,MARK,g.RED,g.UNSIGNED_BYTE,markMap);g.activeTexture(g.TEXTURE0)
}
function render(t){
 step=stroke?.mesh??meshStep()
 if(dirty){upload();dirty=false}
 settle()
 if(step===1&&reliefPending)sendRelief(0,0,N,N)
 if(forest.count)prepareCrowns(true)
 if(hover)drawMark()
 g.clearColor(...BACKDROP,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT)
 submitted=0
 const scale=terrainScale(W,H,cam),seen=visibleRuns(tiles,scale)
 // Plants come first: ground hidden beneath a canopy is then never shaded.
 if(viewID<2&&forest.count){
  const [x,y,z]=SUN,{yaw,pitch}=cam,u=x*Math.cos(yaw)-y*Math.sin(yaw),v=x*Math.sin(yaw)+y*Math.cos(yaw),long=Math.hypot(x,y,z)
  plants.use();aimAt(V,t)
  g.uniform3f(V('sun'),u/long,(z*Math.cos(pitch)-v*Math.sin(pitch))/long,(v*Math.cos(pitch)+z*Math.sin(pitch))/long)
  g.bindVertexArray(plantState);g.bindBuffer(g.ARRAY_BUFFER,plantData)
  if(multisample)g.enable(g.SAMPLE_ALPHA_TO_COVERAGE)
  for(const {first,last} of seen)drawPlants(forest.start[first],forest.end[last])
  if(multisample)g.disable(g.SAMPLE_ALPHA_TO_COVERAGE)
  g.bindVertexArray(null)
 }
 land.use();aimAt(U,t)
 g.uniform1f(U('seaLevel'),sea);g.uniform1i(U('wooded'),forest.count?1:0)
 drawGround(seen)
 drawEdge()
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
const presets={}
try{Object.assign(presets,JSON.parse(localStorage.pocketBrushes||'{}'))}catch{}
if(presets.Level&&!presets.Flatten)presets.Flatten=presets.Level
if(presets.Channel&&!presets.River)presets.River=presets.Channel
for(const k in presets)presets[k]=carryOver(presets[k])
// Add and Remove are one tool, so they share a size.
const current=()=>special==='Path'?(presets.Path??=carryOver({kind:'soft',size:4,opacity:100,grass:2})):presets[mode==='Land'?'Land':choices[mode]]??=carryOver({grass:2})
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
 bed.set(startHeights(kind,N));paint.fill(0);baseCoat.fill(0);coverage.fill(255);extraCoats=new Map()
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
 const c=document.createElement('canvas'),size=64,saved=readMap(id);c.width=c.height=size
 if(!saved)return c
 const ctx=c.getContext('2d'),im=ctx.createImageData(size,size)
 for(let i=0;i<size*size;i++){
  const j=(i%size)*4+(i/size|0)*4*N,h=saved.h[j],light=clamp(1+(h-(saved.h[j+3]??h))*.03,.6,1.35)
  const color=h<sea?[43,116,138]:h<sea+3?[206,190,142]:h>150?[190,190,176]:[116,146,82]
  for(let k=0;k<3;k++)im.data[4*i+k]=color[k]*(h<sea?1:light)
  im.data[4*i+3]=255
 }
 ctx.putImageData(im,0,0)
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
 Object.assign(cam,{zoom:terrainScale(W,H,cam)/terrainScale(part.w,part.h,{zoom:1,size:N}),panX:cam.panX+(W-part.w)/2-part.x,panY:cam.panY+.57*(H-part.h)-part.y})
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
 if((dirty||reliefPending)&&meshStep()===1)refine()
 return pickTerrain(p.x,p.y,W,H,cam,bed,sea,true,meshStep()===1?surface:null)
}
// Past the edge of the map, a touch lands as if the ground went on level, so a
// brush can slide off the side without a jump.
const level=(q,heights=bed)=>sampleTerrain(q.x,q.y,heights,sea,true,N)
const around=(p,heights)=>pickAround(p.x,p.y,W,H,cam,(x,y)=>level({x,y},heights),255,sea)
const onMap=q=>q.x>=0&&q.y>=0&&q.x<=255&&q.y<=255
// A brush may hang over the edge, as long as part of it still reaches the map.
function reaching(q){
 return q&&Math.hypot(q.x-clamp(q.x,0,255),q.y-clamp(q.y,0,255))<radius?q:null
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
 if(layer==='Land'){stroke.coast.add(from,p,r);stroke.drawn=true;redraw=true;return}
 let applied=false
 if(layer==='Sculpt'){
  const surface=stroke.preview,{x0,y0,x1,y1}=box(N,from||p,p,r)
  sculpt(surface,N,stroke,p,amount,from)
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   let i=x+y*N,old=bed[i]
   bed[i]=surface[i]
   if(old!==bed[i])applied=true
  }
 }else sweep(N,from,p,r,brush,(i,w,x,y)=>{
  if(layer==='Paint'){
   // Resolve overlapping dabs once per stroke, independent of event rate.
   const alpha=Math.round(255*w*opacity)
   if(alpha<=stroke.mask[i])return
   stroke.mask[i]=alpha
   let m=ids[k],zone=Math.max(0,m-12),trees=0
   let variant=Math.round(255*(k==='Grass'?grass/4:k==='Forest'?config.density/100:config.variant/100))
   if(zone){
    const h=bed[i],l=bed[i-(x?1:0)],r=bed[i+(x<255?1:0)],u=bed[i-(y?256:0)],d=bed[i+(y<255?256:0)]
    const slope=clamp(Math.hypot(l-r,u-d)*.09),shelter=clamp(.52+((l+r+u+d)/4-h)*.1)
    const setting=zone===4?coveSetting(bed,N,x,y,j=>bed[j]<sea):null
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
 const h=Math.round(sampleTerrain(q.x,q.y,bed,sea,false,N)),off=h-Math.round(stroke.target),note=heightBox.querySelector('span')
 heightBox.querySelector('b').textContent=h
 note.hidden=stroke.k!=='Flatten'
 note.textContent=note.hidden?'':off?Math.abs(off)+(off>0?' above target':' below target'):'at target'
}
function anchor(p){
 let q=pick(p)
 if(!q){q=around(p);return{...q,z:level(q)}}
 return {...q,z:meshStep()===1?sampleTerrain(q.x*2,q.y*2,surface.z,sea,true,side):sampleTerrain(q.x,q.y,bed,sea,true,N)}
}
function align(a,p){if(a){let q=projectTerrain(a.x,a.y,a.z,W,H,cam);cam.panX+=p.x-q.x;cam.panY+=p.y-q.y}stayNear();redraw=true}
// Never let the map drift out of reach.
function stayNear(){
 const c=pickAround(W/2,H/2,W,H,cam,()=>sea,sea,sea),x=clamp(c.x,0,255),y=clamp(c.y,0,255)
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
  const el=$('#target');el.value=Math.round(meshStep()===1?sampleTerrain(q.x*2,q.y*2,fine,sea,false,side):sampleTerrain(q.x,q.y,bed,sea,false,N));el.oninput();remember();cancelPick();panel(true);say('Target height · '+el.value,900);return
 }
 if(source){
  const keys=mode==='Paint'?['forests','surface']:['elevation']
  if(keys.some(k=>source.src.layers[k].locked||!source.src.layers[k].visible)){
   say('Show and unlock the affected layers in Studio first.');return
  }
 }
 const cfg={...current()},sculpting=mode==='Sculpt'
 if(source){cfg.floor=source.src.floor;cfg.ceiling=source.src.ceiling}
 hover=q;stroke={before:snap(),mesh:meshStep(),surface:meshStep()===1?{...surface,z:surface.z.slice()}:null,mask:mode==='Paint'?new Uint8Array(L):null,config:cfg,layer:mode,r:radius,grass:cfg.grass,
 tool:choices[mode].toLowerCase(),strength:cfg.strength,floor:cfg.floor,ceiling:cfg.ceiling,target:cfg.target,opacity:mode==='Paint'?cfg.opacity/100:undefined,
 preview:sculpting?bed.slice():null,k:choices[mode],q,start:performance.now(),p,origin:q,last:q,
 brush:{...inHand()},line:!!cfg.straight&&(sculpting||mode==='Paint'),grown:0,still:p}
 stroke.pre=stroke.before[0]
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
 if(stroke.changed){pendingTap=document.body.classList.contains("clean")&&performance.now()-stroke.start<250&&Math.hypot(e.clientX-stroke.p.x,e.clientY-stroke.p.y)<6?stroke.before:null;past.push(stroke.before);if(past.length>28)past.shift();future.length=0;history();save()}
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
function projectName(o){return projectTerrain(o.x,o.y,sampleTerrain(o.x,o.y,bed,sea,true,N),W,H,cam)}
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
 if(redraw||dirty||touched||(viewID<2&&!still.matches&&!document.hidden&&t-lastFrame>=1000/24-1)){render(t);showNames();lastFrame=t;redraw=false}
 requestAnimationFrame(frame)
}
if(benchmark)runBenchmark().catch(err=>{document.body.textContent='Test stopped · '+err.message})
else {
 requestAnimationFrame(frame)
 const ownBrush=presets.Land
 if(first)first=firstLand({cam,size:N,sea,home,heights:()=>bed,touching:()=>points.size>0,hasMaps:()=>store.list().length>0,
  look(view){Object.assign(cam,view);hover=null;redraw=true},
  // A new map of open water, with the Land brush at a set size.
  water(size){presets.Land={...ownBrush||carryOver({grass:2}),size};newMap('water')},
  // The island becomes a map like any other, and the visitor's own Land brush comes back.
  keep(){
   if(ownBrush)presets.Land=ownBrush;else delete presets.Land
   storing=true;ui();save();bringOldMaps()
  },
  studio:openInStudio,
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
 return toStudio({name:mapName||'New map',bed,paint,base:baseCoat,alpha:coverage,extra:extraCoats,forest:forestField,source,sea,floor:source?.src.floor,ceiling:source?.src.ceiling})
}
async function openInStudio(){
 const sent=await import('lw/to-studio.mjs').then(m=>m.sendToStudio(asWorld(),labels,{idb:globalThis.indexedDB,storage,first:!!first})).catch(()=>null)
 if(sent){unsaved=false;location.href='studio.html'}
 else say('This browser can’t keep worlds · Save a copy, then open it in Studio',4200)
 return !!sent
}
$('#studio').onclick=async()=>{
 if(points.size)return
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
 bed.set(next.h);paint.set(next.p);baseCoat.set(next.base);coverage.set(next.alpha);extraCoats=new Map(next.extra)
 project=null;bare=false;arrive(next.src.name)
 source=next;sea=next.src.sea;dirty=true;ui()
 say('Save a copy to keep your changes',4200)
}
