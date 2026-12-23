import {holdAmount,brushDefaults,softTip,scaledStrength,sampleBlend,sweepRidge} from 'lw/sculpt.mjs'
import {brushWeight,noise as noiseAt,strengthStroke,stroke as studioStroke} from 'lw/sculpt.mjs'
import {terrainScale,pickTerrain,projectTerrain,sampleTerrain} from 'lw/pocket-camera.mjs'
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
import {mapStore,startHeights} from 'lw/pocket-maps.mjs'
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
let project=null,mapName='',started=false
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
 return {v:2,h,p,base,alpha,extra:new Map(s.extra||[]),bare:s.bare}
}
function encodeWorld(){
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
 return JSON.stringify({v:3,bare,cells:btoa(data),coats:btoa(extra),extra:Array.from(extraCoats)})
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
function showMap(s){
 bare=s.bare
 bed.set(s.h);paint.set(s.p);baseCoat.fill(0);coverage.fill(255);extraCoats=new Map()
 if(s.base){baseCoat.set(s.base);coverage.set(s.alpha);extraCoats=s.extra}
}
bed.set(startHeights('water',N))
if(benchmark)started=true
else{
 const id=store.active(),saved=id===null?null:readMap(id)
 if(saved){showMap(saved);project=id;mapName=store.list().find(m=>m.id===id).name;started=true}
}
function save(){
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
if(!g){say('Enable WebGL 2 to sculpt this landscape',1e8);throw Error('WebGL2 required')}
const vs=`#version 300 es
precision highp float;
uniform highp sampler2D map;
uniform highp sampler2D relief;
uniform highp sampler2D cover;
uniform vec4 view;
uniform vec4 screen;
uniform float scale;
uniform int stride;
uniform float clock;
uniform float seaLevel;
out vec2 bend;
uniform bool trees;
out vec3 pt;
out vec3 data;
out float fog;
// Independent, stable choices for placement, survival and maturity.
float randomAt(uint x){
 x^=x>>16u;x*=0x7feb352du;x^=x>>15u;x*=0x846ca68bu;x^=x>>16u;
 return float(x>>8u)/16777216.;
}
float ground(ivec2 p){return stride==2?texelFetch(map,p/2,0).x:texelFetch(relief,p,0).x;}
void main(){
 bend=vec2(0.);
 int i=gl_VertexID;vec2 p=vec2(i%256,i/256);
 vec4 a;
 if(trees)a=texelFetch(map,ivec2(p),0);
 else{
  ivec2 grid=ivec2(i%511,i/511);
  p=vec2(grid)*.5;
  if(stride==2)a=texelFetch(map,grid/2,0);
  else{
  ivec2 lo=grid/2,hi=min(lo+1,ivec2(255));
  vec2 f=fract(p);
  a=mix(mix(texelFetch(map,lo,0),texelFetch(map,ivec2(hi.x,lo.y),0),f.x),
        mix(texelFetch(map,ivec2(lo.x,hi.y),0),texelFetch(map,hi,0),f.x),f.y);
  a.x=ground(grid);
  }
 }
 float h=max(seaLevel,a.x);
 if(trees){
 uint seed=uint(i)*5u+1u;
 float k=randomAt(seed);
 bool tuft=a.z<0.;
 float size;
 if(tuft){
  float growth=-a.z-1.;
  if(h<seaLevel+2.||growth<.1||k>.15+.83*growth){gl_Position=vec4(3,3,3,1);return;}
  p+=vec2(randomAt(seed+1u),randomAt(seed+2u))-.5;
  size=(.44+growth*1.28)*(.8+randomAt(seed+3u)*.6);
  h+=size*.68;
 }else{
  // Scatter across neighbouring cells, then query the actual planting site.
  p+=(vec2(randomAt(seed+1u),randomAt(seed+2u))-.5)*3.6;
  if(any(lessThan(p,vec2(0.)))||any(greaterThanEqual(p,vec2(255.)))){
   gl_Position=vec4(3,3,3,1);return;
  }
  a=texelFetch(map,ivec2(floor(p+.5)),0);
  if(k>=a.z){gl_Position=vec4(3,3,3,1);return;}
  // Interpolate the same diagonal as the two mesh triangles in each cell.
  ivec2 cell=ivec2(p*(2./float(stride)))*stride;
  vec2 f=fract(p*(2./float(stride)));
  float lo=ground(cell),hi=ground(cell+ivec2(stride));
  float mid=ground(cell+(f.x>=f.y?ivec2(stride,0):ivec2(0,stride)));
  h=lo*(1.-max(f.x,f.y))+mid*abs(f.x-f.y)+hi*min(f.x,f.y);
  if(h<=seaLevel+.35){gl_Position=vec4(3,3,3,1);return;}
  float vigor=texelFetch(cover,ivec2(floor(p+.5)),0).a;
  float maturity=randomAt(seed+3u);
  size=(.73+1.95*maturity*maturity)*(.74+.55*vigor);
  h+=size*1.32;
  // Wind moves across the map. Individual crowns lag behind the gust.
  float along=dot(p,vec2(.91,.414));
  float phase=randomAt(seed+4u)*6.283;
  float gust=sin(along*.175-clock*1.24+.55*sin(p.y*.21-clock*.49));
  float sway=.019+.054*gust+.022*sin(along*.31-clock*2.15+phase*.4)
             +.009*sin(phase+clock*3.4);
  vec2 dir=mat2(view.x,view.y,-view.y,view.x)*vec2(.91,.414);
  bend=vec2(dir.x,dir.y*view.z*.64)*sway*(.78+.4*maturity);
 }
 gl_PointSize=scale*size;
 }
 pt=vec3(p,a.x);data=a.yzw;
 vec2 q=mat2(view.x,view.y,-view.y,view.x)*(p-128.);
 float z=(h-62.)*.325;
 float depth=q.y*view.w+z*view.z;
 vec2 xy=vec2(q.x,q.y*view.z-z*view.w)*scale+screen.zw;
 gl_Position=vec4(xy/screen.xy*vec2(2,-2),-depth/290.,1);
 fog=clamp(.045-q.y*.0024,0.,.46);
}`
const fs=`#version 300 es
precision highp float;
in vec3 pt;
in vec3 data;
in float fog;
in vec2 bend;
uniform bool trees;
uniform vec3 brush;
uniform int tipKind;
uniform int styleID;
uniform highp sampler2DArray crowns;
uniform highp sampler2DArray layers;
uniform highp sampler2D cover;
uniform float clock;
uniform float seaLevel;
uniform bool msaa;
out vec4 color;
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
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
 float alpha=1.;
 float pixel=max(.001,fwidth(h));
 float footprint=length(fwidth(p));
 // Skip any detail too fine to see at this zoom.
 float a=n(p*1.7),b=trees||styleID>2||footprint<.34?n(p*5.):.5,c=trees||styleID>2||footprint<.11?n(p*16.):.5;
 float gr=(a-.5)*.18*(1.-smoothstep(.3,.9,footprint))+(b-.5)*.14*(1.-smoothstep(.1,.34,footprint))+(c-.5)*.1*(1.-smoothstep(.03,.11,footprint));
 vec3 col;
 if(trees){
 vec2 t=gl_PointCoord;
 if(data.y<0.){
  float growth=-data.y-1.;
  float lean=.13*sin(clock*1.8+p.x*.29+p.y*.23)*growth;
  float blade=(t.x-.5+lean*(1.-t.y))/(.85-.55*t.y)*7.;
  float tip=.12+.44*hash(floor(blade)+p);
  float edge=min(min(t.y-tip,.92-t.y),(.08+.4*(t.y-tip)-abs(fract(blade)-.5))*.1);
  float width=max(.001,fwidth(t.y)*.55);
  alpha=smoothstep(-width,width,edge);
  if(alpha<(msaa?.01:.5))discard;
  col=mix(vec3(.74,.79,.34),vec3(.95,.76,.34),growth*hash(p))*max(.55,data.x)*(1.13-.67*t.y);
 }else{
 float variety=hash(p+8.);
 bool narrow=variety<min(.48,.14+.26*data.z);
 float layer=narrow?32.+floor(hash(p+27.)*16.):floor(hash(p+11.)*32.);
 // Pin the trunk and ease the bend towards the tip. Leave room at sprite edges.
 float flex=1.-smoothstep(.04,.96,t.y);
 vec2 uv=t-(narrow?1.08:.92)*bend*flex;
 uv.x=.5+(uv.x-.5)*1.13;
 vec4 leaf=texture(crowns,vec3(clamp(uv,0.,1.),layer));
 alpha=smoothstep(.14,.7,leaf.a);
 if(alpha<(msaa?.01:.46))discard;
 float sun=leaf.r/leaf.a*(1.+flex*dot(bend,vec2(.85,.6)));
 vec3 tipColor=mix(vec3(.28,.49,.24),vec3(.64,.68,.29),narrow?.08+.2*c:b);
 col=mix(vec3(.034,.094,.074),tipColor,sun)*(.24+.86*data.x)+gr*.19;
 if(leaf.g>.53*leaf.a)col=vec3(.21,.155,.09)*data.x;
 }
 }else{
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
 col=(col+gr)*vec3(1.05,1.,.91)*data.x+vec3(.04,.08,.115)*(1.-data.x);
 col=mix(water,col,smoothstep(-shore,shore,wetted));
 }
 }
 if(styleID==0)col=mix(col,vec3(.72,.82,.86),fog);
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

 if(brush.z>0.){
 vec2 delta=p-brush.xy;
 float d=length(delta)-brush.z;
 if(tipKind==2||tipKind==3)d=max(abs(delta.x),abs(delta.y))-brush.z;
 if(tipKind==5){float theta=atan(delta.y,delta.x);d=length(delta)-brush.z*(.88+.08*sin(7.*theta)+.06*sin(13.*theta));}
 float w=max(.02,fwidth(d));
 float fill=1.-smoothstep(-w,w,d);
 if(tipKind==0||tipKind==2||tipKind==6){
  float u=clamp(1.+d/brush.z,0.,1.);
  float detail=(1.-u*u)*(1.-u*u);
  float broad=(1.-.10*u*u)*(1.-smoothstep(.70,1.,u));
  fill=mix(detail,broad,clamp((brush.z-3.)/9.,0.,1.));
 }
 col=mix(col,vec3(1.,.91,.65),.15*fill+.85*(1.-smoothstep(.45*w,1.6*w,abs(d))));
 }
 color=vec4(col,msaa?alpha:1.);
}`
const program=g.createProgram()
for(let [type,src] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){
 let s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));g.attachShader(program,s)}
g.linkProgram(program);if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));g.useProgram(program)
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
const indices=new Uint32Array((N-1)**2*30+L)
const tiles=[],runs=[]
let cursor=0
for(let y=0;y<255;y+=17)for(let x=0;x<255;x+=17)tiles.push({x,y,lo:sea,hi:255})
for(const step of [1,2])for(const tile of tiles){
 tile[step]=cursor
 for(let y=tile.y*2;y<(tile.y+17)*2;y+=step)for(let x=tile.x*2;x<(tile.x+17)*2;x+=step){
  const i=y*side+x,j=i+step*side
  indices[cursor++]=i;indices[cursor++]=i+step;indices[cursor++]=j+step
  indices[cursor++]=i;indices[cursor++]=j+step;indices[cursor++]=j
 }
}
for(const tile of tiles){
 tile.trees=cursor
 for(let y=tile.y;y<tile.y+17+(tile.y===238);y++)for(let x=tile.x;x<tile.x+17+(tile.x===238);x++)indices[cursor++]=x+y*N
 tile.end=cursor
}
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
let submitted=0,plants=0
function visibleRuns(scale){
 const cos=Math.cos(cam.yaw),sin=Math.sin(cam.yaw),sp=Math.sin(cam.pitch),cp=Math.cos(cam.pitch)
 const span=8.5*(Math.abs(cos)+Math.abs(sin))
 runs.length=0
 let run=null
 for(const tile of tiles){
  const u=tile.x+8.5-128,v=tile.y+8.5-128
  const x=u*cos-v*sin+cam.panX/scale,y=(u*sin+v*cos)*sp+(cam.panY+H*.07)/scale
  // Include displaced roots, crowns, grass and the full local height range.
  if(Math.abs(x)>W*.5/scale+span+6||y-span*sp-(tile.hi-sea)*.325*cp>H*.5/scale+7||
     y+span*sp-(tile.lo-sea)*.325*cp< -H*.5/scale-7){run=null;continue}
  if(!run){run={first:tile,last:tile};runs.push(run)}
  run.last=tile
 }
}
function drawRuns(vegetation,step){
 for(const {first,last} of runs){
  const start=vegetation?first.trees:first[step]
  const count=(vegetation?last.end:last[step]+6*(34/step)**2)-start
  g.drawElements(vegetation?g.POINTS:g.TRIANGLES,count,g.UNSIGNED_INT,4*start)
  if(vegetation)plants+=count
  else submitted+=count/3
 }
}
g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,indices,g.STATIC_DRAW)
g.enable(g.DEPTH_TEST);g.bindTexture(g.TEXTURE_2D,g.createTexture())
for(let a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.NEAREST)
const tex=new Float32Array(L*4),U=s=>g.getUniformLocation(program,s)
g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,g.createTexture())
g.texStorage2D(g.TEXTURE_2D,1,g.R32F,side,side)
for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.NEAREST)
g.uniform1i(U('relief'),4)
const multisample=g.getParameter(g.SAMPLES)>1
g.uniform1i(U('msaa'),multisample?1:0)
const cover=new Uint8Array(L*4)
g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,g.createTexture())
for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,g.NEAREST)
g.uniform1i(U('cover'),1);g.activeTexture(g.TEXTURE0)
// Bake irregular branch clusters once. Each layer gets independent mipmaps
// so a distant crown never borrows leaves from a neighbouring tree.
function makeCrowns(){
 const side=96,count=48,pixels=new Uint8Array(side*side*count*4)
 let state=47983
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 for(let layer=0;layer<count;layer++){
  const offset=side*side*layer
  function dab(x,y,r,light,wood=false){
   for(let j=Math.max(1,Math.floor(y-r));j<=Math.min(94,y+r);j++){
    for(let i=Math.max(1,Math.floor(x-r));i<=Math.min(94,x+r);i++){
     let dx=(i-x)/r,dy=(j-y)/r,d=dx*dx+dy*dy
     if(d>1)continue
     const k=(offset+j*side+i)*4
     pixels[k]=wood?0:255*clamp(light-.11*dx-.14*dy-.12*d+.17*(random()-.5))
     pixels[k+1]=wood?255:0
     pixels[k+3]=255
    }
   }
  }
  function limb(x,y,u,v,width){
   const steps=Math.ceil(Math.hypot(x-u,y-v))
   for(let j=0;j<=steps;j++){
    const t=j/steps
    dab(mix(x,u,t),mix(y,v,t),Math.max(.85,width*(1-.73*t)),0,true)
   }
  }
  const narrow=layer>=32,spread=narrow?12+random()*9:18+random()*10
  const lean=(random()-.5)*16, fork=56+random()*18
  const axis=y=>48+lean*(1-y/91)+1.7*Math.sin(y*.11+layer)
  limb(48,92,axis(fork),fork,2.3)
  limb(axis(fork),fork,axis(19),19,1.7)
  const branches=[]
  for(let j=0;j<12;j++){
   const y=18+j*4.55+random()*6
   const side=j%2?1:-1
   const x=axis(y)+side*spread*(.28+.8*random())*Math.min(1,(y+12)/45)
   const r=(narrow?7:10)+random()*6
   const start=Math.min(fork,y+9+random()*16)
   limb(axis(start),start,x,y,1.3)
   branches.push([clamp(x,r+4,91-r),y,r])
  }
  branches.push([axis(18),17,10],[axis(41),40,14],[axis(59),58,12])
  branches.sort((a,b)=>b[1]-a[1])
  for(const [x,y,r] of branches){
   const sun=.46+(70-y)*.004+(48-x)*.004+random()*.19
   dab(x,y,r*.7,sun-.19)
   for(let j=0;j<15;j++){
    const angle=random()*Math.PI*2,reach=Math.sqrt(random())*r*.91
    const u=Math.cos(angle)*reach,v=Math.sin(angle)*reach
    const light=sun-(u*.14+v*.21)/r+random()*.22-.13
    dab(x+u,y+v,r*(.22+random()*.28),light)
    for(let leaf=0;leaf<8;leaf++){
     dab(x+u+(random()-.5)*r*.92,y+v+(random()-.5)*r*.87,.83+random()*1.55,light+random()*.32-.13)
    }
   }
  }
 }
 g.activeTexture(g.TEXTURE2)
 g.bindTexture(g.TEXTURE_2D_ARRAY,g.createTexture())
 g.texImage3D(g.TEXTURE_2D_ARRAY,0,g.RGBA8,side,side,count,0,g.RGBA,g.UNSIGNED_BYTE,pixels)
 g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
 g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_MAX_LEVEL,5)
 g.generateMipmap(g.TEXTURE_2D_ARRAY)
 g.uniform1i(U('crowns'),2)
 g.activeTexture(g.TEXTURE0)
}
makeCrowns()
// Three RGBA planes hold twelve weights. Three more hold premultiplied
// variant values. Hardware filtering blends weights, never material IDs.
const layers=new Uint8Array(6*4*L)
g.activeTexture(g.TEXTURE3)
g.bindTexture(g.TEXTURE_2D_ARRAY,g.createTexture())
g.texStorage3D(g.TEXTURE_2D_ARRAY,1,g.RGBA8,N,N,6)
for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D_ARRAY,axis,g.CLAMP_TO_EDGE)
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
function home(){Object.assign(cam,{yaw:0,pitch:viewID?Math.PI/2:W<H?1.05:.88,panX:0,panY:-H*.06,zoom:Math.max(W/187,H/168)/terrainScale(W,H,{zoom:1,size:N})});redraw=true}
const budgets=[640000,1050000,1750000,2600000]
let quality=2,slow=0,fast=0,lastActive=0,step=1
function resolution(){
 D=Math.min(Math.max(1,devicePixelRatio),2.25,Math.sqrt(budgets[quality]/(W*H)))
 canvas.width=Math.round(W*D);canvas.height=Math.round(H*D)
 g.viewport(0,0,canvas.width,canvas.height)
}
function resize(){W=innerWidth;H=innerHeight;resolution();home()}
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
onresize=resize;resize()
const still=matchMedia('(prefers-reduced-motion: reduce)')
still.addEventListener('change',()=>{redraw=true})
function render(t){
 step=stroke?.mesh??meshStep()
 if(dirty){upload();dirty=false}
 if(step===1&&reliefPending)sendRelief(0,0,N,N)
 g.clearColor(.64,.77,.79,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT)
 let {yaw,pitch,panX,panY}=cam
 g.uniform4f(U('view'),Math.cos(yaw),Math.sin(yaw),Math.sin(pitch),Math.cos(pitch))
 g.uniform4f(U('screen'),W*D,H*D,panX*D,(panY+H*.07)*D)
 g.uniform1f(U('seaLevel'),sea);g.uniform1f(U('scale'),terrainScale(W,H,cam)*D);g.uniform1f(U('clock'),still.matches?0:t/1000)
 g.uniform1i(U('styleID'),viewID)
 g.uniform1i(U('tipKind'),tipOptions.indexOf(tip()))
 g.uniform3f(U('brush'),hover?.x||0,hover?.y||0,hover?radius:0)
 submitted=plants=0
 visibleRuns(terrainScale(W,H,cam))
 g.uniform1i(U('stride'),step)
 g.uniform1i(U('trees'),0);drawRuns(false,step)
 if(viewID<2){
  if(multisample)g.enable(g.SAMPLE_ALPHA_TO_COVERAGE)
  g.uniform1i(U('trees'),1);drawRuns(true,step)
  if(multisample)g.disable(g.SAMPLE_ALPHA_TO_COVERAGE)
 }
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
let mode='Land',choices={Land:'Add',Sculpt:'Raise',Paint:'Grass',Water:'River'},radius=12
const menu=$('aside'),bar=$('#bar'),nav=$('nav')
const names=['Short','Trimmed','Meadow','Tall','Wild']
const specs={variant:['Variant',0,100,50],size:['Size',4,120,24],strength:['Strength',1,100,45],opacity:['Opacity',0,100,100],target:['Target',0,255,80],floor:['Floor',0,120,20],ceiling:['Ceiling',100,255,190],density:['Density',0,100,65]}
const controls=[...Object.keys(specs),'grass']
const presets={}
try{Object.assign(presets,JSON.parse(localStorage.pocketBrushes||'{}'))}catch{}
if(presets.Level&&!presets.Flatten)presets.Flatten=presets.Level
if(presets.Channel&&!presets.River)presets.River=presets.Channel
const tipOptions=['soft','hard','soft-square','hard-square','grain','coast','line']
const tipLabels=['Soft','Hard','Soft square','Hard square','Grain','Coast','Line']
const tips=['<circle cx="12" cy="12" r="9" opacity=".4"/><circle cx="12" cy="12" r="5" fill="currentColor"/>','<circle cx="12" cy="12" r="9" fill="currentColor"/>','<rect x="3" y="3" width="18" height="18" opacity=".4"/><rect x="7" y="7" width="10" height="10" fill="currentColor"/>','<rect x="3" y="3" width="18" height="18" fill="currentColor"/>','<path d="M6 7h.1M12 4h.1M15 10h.1M9 12h.1M19 15h.1M12 19h.1M5 17h.1" stroke-width="3.4"/>','<path d="M3 11 6 8 6 4 13 5 17 3 20 9 18 13 21 16 15 21 10 19 5 20Z"/>','<path d="M6 18 18 6"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/>']
// Add and Remove are one tool, so they share a size.
const current=()=>presets[mode==='Land'?'Land':choices[mode]]??={grass:2}
function remember(){try{localStorage.pocketBrushes=JSON.stringify(presets)}catch{}}
let pinned=false,sampling=false
const tip=()=>current().tip||'soft'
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
 bar.classList.toggle('open',visible);bar.inert=!visible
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
 const sculpt=mode==='Sculpt'
 if(mode!=='Paint')delete cfg.opacity
 if(source&&sculpt){cfg.floor=source.src.floor;cfg.ceiling=source.src.ceiling}
 for(const key of controls){
  if(key==='opacity'&&mode!=='Paint')continue
  const el=$('#'+key)
  el.value=cfg[key]??(key==='grass'?2:brushDefaults[key]??specs[key][3]);cfg[key]=+el.value;setting(key)
 }
 $('#strength').parentNode.hidden=!sculpt
 $('#opacity').parentNode.hidden=mode!=='Paint'
 $('#density').parentNode.hidden=name!=='Forest'
 $('#target').parentNode.hidden=$('#flatten').hidden=name!=='Flatten'
 $('#edges').checked=cfg.edges!==false
 $('#limits').hidden=!sculpt||name==='Smooth'
 $('#growth').hidden=name!=='Grass'
 $('#tips').hidden=mode==='Water'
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
 $('#tipName').textContent=sculpt&&['Raise','Lower'].includes(name)&&tip()==='soft'?'Soft · Drag':mode==='Water'?'':tipLabels[tipOptions.indexOf(tip())]
 $('#tips').replaceChildren(...tipOptions.map((k,i)=>{
 const b=document.createElement('button');b.title=tipLabels[i];b.setAttribute('aria-label',b.title);b.classList.toggle('sel',tip()===k);b.setAttribute('aria-pressed',tip()===k)
 b.innerHTML='<svg viewBox="0 0 24 24">'+tips[i]+'</svg>'
 b.onclick=()=>{cfg.tip=k;remember();configure();if(k==='line')say('Drag to aim · Lift to commit')}
 return b
 }))
}
$('#edges').onchange=e=>{current().edges=e.target.checked;remember()}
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
function newMap(kind){
 const first=!store.list().length
 bed.set(startHeights(kind,N));paint.fill(0);baseCoat.fill(0);coverage.fill(255);extraCoats=new Map()
 // Nothing is saved until the first stroke, so a change of mind leaves no empty map.
 project=null;bare=true;arrive('')
 mode='Land';choices.Land=kind==='land'?'Remove':'Add';ui()
 if(first){say(kind==='land'?'Drag to carve out the sea':'Drag to draw land',12000);hinting=true}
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
// Only the backdrop closes the menu. A button tap can resize the panel first.
maps.onclick=e=>{if(!started||e.target!==maps)return;const r=maps.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)maps.close()}
$('#logo').onclick=()=>openMaps('maps')
titleWorld()
function hide(){maps.close();lastTap=null;ui();let off=document.body.classList.toggle('clean');if(off)say('Double-tap to restore tools',1350)}
$('#hide').onclick=hide
const past=[],future=[],snap=()=>[bed.slice(),paint.slice(),baseCoat.slice(),coverage.slice(),new Map(extraCoats)]
function history(){ $('#undo').disabled=!past.length;$('#redo').disabled=!future.length }
function restore(s){[bed,paint,baseCoat,coverage,extraCoats]=s;refreshMaterials=true;dirty=true;history()}
function travel(a,b){if(a.length&&!points.size){b.push(snap());restore(a.pop());save()}}
$('#undo').onclick=()=>travel(past,future);$('#redo').onclick=()=>travel(future,past)
onkeydown=e=>{if(e.target.tagName==='INPUT')return;if(e.key==='Tab'&&!e.repeat){e.preventDefault();hide()}if(e.key==='Escape')ui();if(e.key.toLowerCase()==='c'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!maps.open){mode='Land';choices.Land=e.shiftKey?'Remove':'Add';ui()}if(e.key==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.shiftKey?$('#redo').click():$('#undo').click()}}
ui();history()
let pendingTap=null,points=new Map(),stroke,gesture,orbit,lastTap,previous=0,lastFrame=0
const pick=p=>{
 if((dirty||reliefPending)&&meshStep()===1)refine()
 return pickTerrain(p.x,p.y,W,H,cam,bed,sea,true,meshStep()===1?surface:null)
}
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
 const {k,r,strength,opacity,grass,layer,config,before}=stroke
 if(layer==='Paint'&&!opacity)return
 if(layer==='Land'){stroke.coast.add(from,p,r);stroke.drawn=true;redraw=true;return}
 const surface=stroke.preview||bed
 let applied=false
 const preset=config.tip==='line'?'soft':config.tip||'soft'
 const a=from||p
 const x0=Math.max(0,Math.floor(Math.min(p.x,a.x)-r)-1),y0=Math.max(0,Math.floor(Math.min(p.y,a.y)-r)-1)
 const x1=Math.min(255,Math.ceil(Math.max(p.x,a.x)+r)+1),y1=Math.min(255,Math.ceil(Math.max(p.y,a.y)+r)+1)
 if(layer==='Sculpt'){
  const {floor,ceiling,target,edges}=config
  if(k==='Raise'||k==='Lower')strengthStroke(surface,N,p.x,p.y,r,{dir:k==='Raise'?1:-1,strength:scaledStrength(strength,r,amount),from,pre:before[0],floor,ceiling,preset})
  else studioStroke(surface,N,p.x,p.y,r,3*strength*amount/100,k.toLowerCase(),clamp(target,floor,ceiling),{preserveBoundary:edges!==false,preset})
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   let i=x+y*N,old=bed[i]
   bed[i]=surface[i]
   if(old!==bed[i])applied=true
  }
 }else for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const i=x+y*N,w=brushWeight(x,y,p.x,p.y,r,preset)
  if(!w)continue
  if(layer==='Paint'){
   // Resolve overlapping dabs once per stroke, independent of event rate.
   const alpha=Math.round(255*w*opacity)
   if(alpha<=stroke.mask[i])continue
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
 }
 if(applied){if(layer==='Paint')refreshMaterials=true;dirty=true;stroke.changed=true;if(hinting){hinting=false;msg.style.opacity=0}}
}
function dabSpacing(){return Math.min(3,stroke.r*.6)}
function reliefTool(){
 return stroke.layer==='Sculpt'&&(stroke.k==='Raise'||stroke.k==='Lower')
}
// A soft ridge grows behind the moving tip. Each pass sweeps only
// newly travelled ground. The tail stays tapered when motion stops.
function feathered(){
 return reliefTool()&&softTip(stroke.config.tip||'soft')
}
function sweep(a,b){sweepRidge(stroke,a,b,stamp)}
// Land is worked out once per frame from the whole stroke, not dab by dab.
function drawCoast(){
 if(!stroke?.drawn)return
 stroke.drawn=false
 if(!stroke.coast.apply(bed))return
 dirty=stroke.changed=true
 if(hinting){hinting=false;msg.style.opacity=0}
}
function segment(a,b){
 if(stroke.layer==='Land'){stamp(b,1,a);return}
 if(feathered()){sweep(a,b);return}
 if(reliefTool()){stamp(b,1,a);return}
 const d=Math.hypot(a.x-b.x,a.y-b.y)
 if(d<.0001)return
 const count=Math.ceil(d/dabSpacing())
 for(let j=1;j<=count;j++)stamp({x:mix(a.x,b.x,j/count),y:mix(a.y,b.y,j/count)},stroke.layer==='Water'?5:1)
}
// Spread this frame's growth along the path since the last one, so a quick
// drag stays smooth. The straight-line tip is committed on release instead.
function build(now,dt){
 const amount=holdAmount(stroke,now,dt),to=stroke.q,from=stroke.built||to
 stroke.built=to
 if(!amount)return
 const n=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/Math.max(1,stroke.r*.25)))
 for(let j=1;j<=n;j++)stamp({x:mix(from.x,to.x,j/n),y:mix(from.y,to.y,j/n)},amount/n,null)
 readPoint(to)
}
function aim(q){
 bed.set(stroke.before[0]);paint.set(stroke.before[1]);baseCoat.set(stroke.before[2]);coverage.set(stroke.before[3]);extraCoats=new Map(stroke.before[4]);stroke.mask?.fill(0);stroke.preview?.set(bed)
 stroke.changed=false;if(stroke.layer==='Paint')refreshMaterials=true;dirty=true;stamp(stroke.origin);segment(stroke.origin,q)
}
function readPoint(q){
 const el=$('#readout')
 el.hidden=!q||mode==='Land'
 if(q)el.textContent='X '+Math.round(q.x)+'   Z '+Math.round(q.y)+'   Height '+Math.round(sampleTerrain(q.x,q.y,bed,sea,false,N))
}
function anchor(p){let q=pick(p);return q&&{...q,z:meshStep()===1?sampleTerrain(q.x*2,q.y*2,surface.z,sea,true,side):sampleTerrain(q.x,q.y,bed,sea,true,N)}}
function align(a,p){if(a){let q=projectTerrain(a.x,a.y,a.z,W,H,cam);cam.panX+=p.x-q.x;cam.panY+=p.y-q.y}redraw=true}
function pair(){let [a,b]=points.values();return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(4,Math.hypot(a.x-b.x,a.y-b.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)}}
function zoom(v){cam.zoom=clamp(v,.85,36)}
function pos(e){return{x:e.clientX,y:e.clientY}}
canvas.onpointerdown=e=>{
 if(!pinned)panel(false);canvas.setPointerCapture(e.pointerId);let p=pos(e);points.set(e.pointerId,p)
 if(points.size>=2){
 if(stroke?.changed)restore(stroke.before)
 readPoint(null);stroke=orbit=hover=null;let a=pair();gesture={a,base:{...cam},target:anchor(a)};redraw=true;return
 }
 if(document.body.classList.contains('clean')){
 if(lastTap&&performance.now()-lastTap.time<340&&Math.hypot(lastTap.x-p.x,lastTap.y-p.y)<28){if(pendingTap&&past.at(-1)===pendingTap){restore(past.pop());save()}pendingTap=null;hide();return}
 lastTap={...p,time:performance.now()}
 }
 if(e.button!==0||e.shiftKey){orbit={p,target:anchor(p),base:{...cam},pan:e.button===1};return}
 // The brush lands exactly where the finger does, never above it.
 let q=pick(p);if(!q)return
 if(sampling){
  const el=$('#target');el.value=Math.round(meshStep()===1?sampleTerrain(q.x*2,q.y*2,fine,sea,false,side):sampleTerrain(q.x,q.y,bed,sea,false,N));el.oninput();remember();cancelPick();panel(true);say('Target height · '+el.value,900);return
 }
 if(source){
  const keys=mode==='Paint'?['forests','surface']:['elevation']
  if(keys.some(k=>source.src.layers[k].locked||!source.src.layers[k].visible)){
   say('Show and unlock the affected layers in Studio first.');return
  }
 }
 const cfg={...current()},sculpt=mode==='Sculpt'
 if(source){cfg.floor=source.src.floor;cfg.ceiling=source.src.ceiling}
 hover=q;stroke={before:snap(),mesh:meshStep(),surface:meshStep()===1?{...surface,z:surface.z.slice()}:null,mask:mode==='Paint'?new Uint8Array(L):null,config:cfg,layer:mode,r:radius,grass:cfg.grass,
 strength:cfg.strength,opacity:mode==='Paint'?cfg.opacity/100:undefined,
 preview:sculpt?bed.slice():null,k:choices[mode],q,start:performance.now(),p,origin:q,line:cfg.tip==='line',last:q}
 if(mode==='Land')stroke.coast=coastStroke(stroke.before[0],N,sea,choices.Land==='Remove')
 lockedScale=terrainScale(W,H,cam);lockedStep=stroke.mesh
 if(!feathered())stamp(q,mode==='Water'?6:1)
 readPoint(q)
 redraw=true
}
canvas.onpointermove=e=>{
 let p=pos(e)
 if(!points.has(e.pointerId)){if(!points.size){hover=pick(p);redraw=true}return}
 points.set(e.pointerId,p)
 if(gesture){
 if(points.size!==2)return
 let m=pair(),{a,base,target}=gesture;Object.assign(cam,base);zoom(base.zoom*m.d/a.d);cam.yaw+=m.angle-a.angle
 cam.panX+=m.x-a.x;cam.panY+=m.y-a.y;align(target,m);return
 }
 if(orbit){let {base,p:a,target,pan}=orbit;Object.assign(cam,base)
 if(pan){cam.panX+=p.x-a.x;cam.panY+=p.y-a.y;redraw=true}
 else{cam.yaw+=(p.x-a.x)*.009;cam.pitch=viewID?Math.PI/2:clamp(base.pitch+(p.y-a.y)*.007,.26,1.53);align(target,a)}return}
 if(!stroke)return
 let q=pickTerrain(p.x,p.y,W,H,cam,stroke.before[0],sea,true,stroke.surface);hover=q;redraw=true
 if(!q){stroke.q=null;stroke.path=null;return}
 if(!stroke.dragged){
  const small=Math.hypot(p.x-stroke.p.x,p.y-stroke.p.y)<3
  if(small&&feathered())return
  if(!small)stroke.dragged=true
 }
 if(stroke.line)aim(q)
 else if(!stroke.q){if(!feathered())stamp(q);stroke.last=q}
 else{
  const a=stroke.last,d=Math.hypot(a.x-q.x,a.y-q.y)
  if(stroke.layer==='Water'){
   const n=Math.ceil(d/(stroke.r*.22))
   if(d>.01)for(let j=1;j<=n;j++)stamp({x:mix(a.x,q.x,j/n),y:mix(a.y,q.y,j/n)},d*21/(stroke.r*n))
   stroke.last=q
  }else{
   // Deposit the entire travelled distance while the pointer is down.
   if(['Paint','Land'].includes(stroke.layer)||reliefTool())segment(a,q)
   else sampleBlend(a,q,stroke.r,stamp)
   stroke.last=q
  }
 }
 readPoint(q)
 stroke.q=q;stroke.moved=performance.now()
}
function end(e){
 if(!points.has(e.pointerId))return
 readPoint(null)
 drawCoast()
 points.delete(e.pointerId)
 if(gesture){if(!points.size)gesture=null;return}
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
    strengthStroke(bed,N,90+i,101,12,{dir:1,strength:45,pre:ground,floor:20,ceiling:190,preset:'soft'})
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

function frame(t){
 drawCoast()
 if(stroke?.q&&!stroke.line&&!['Paint','Land'].includes(stroke.layer)&&t-stroke.start>80){
  if(stroke.layer==='Water')stamp(stroke.q,clamp(t-previous,0,50)*.081)
  else if(reliefTool())build(t,t-previous)
  else if(t-(stroke.moved||stroke.start)>180){
   stroke.credit=(stroke.credit||0)+clamp(t-Math.max(previous,(stroke.moved||stroke.start)+180),0,50)*.06
   while(stroke.credit>=1){stamp(stroke.q);stroke.last=stroke.q;stroke.credit--}
   readPoint(stroke.q)
  }
 }
 previous=t
 if(redraw||dirty)adapt(t)
 else if(t-lastActive>100)lastActive=0
 if(redraw||dirty||(viewID<2&&!still.matches&&!document.hidden&&t-lastFrame>=1000/24-1)){render(t);lastFrame=t;redraw=false}
 requestAnimationFrame(frame)
}
if(benchmark)runBenchmark().catch(err=>{document.body.textContent='Test stopped · '+err.message})
else {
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
  if(dirty)render(performance.now())
  const world=toStudio({name:mapName||'New map',bed,paint,base:baseCoat,alpha:coverage,extra:extraCoats,forest:forestField,source,sea,floor:source?.src.floor,ceiling:source?.src.ceiling})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(world)],{type:'application/json'}))
  a.download=(world.name.replace(/[^a-z0-9 -]/gi,'').trim()||'Landwright')+'.world.json'
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  unsaved=false;maps.close();say('Copy saved · It opens in Studio or Pocket')
 }catch(e){maps.close();say('The copy couldn’t be saved. '+e.message,4200)}
}
window.addEventListener('beforeunload',e=>{if(source&&unsaved){e.preventDefault();e.returnValue=''}})

function enterCopy(next){
 bed.set(next.h);paint.set(next.p);baseCoat.set(next.base);coverage.set(next.alpha);extraCoats=new Map(next.extra)
 project=null;bare=false;arrive(next.src.name)
 source=next;sea=next.src.sea;dirty=true;ui()
 say('Save a copy to keep your changes',4200)
}
