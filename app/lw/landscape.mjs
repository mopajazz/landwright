import {dims} from 'lw/grid.mjs'
import {terrainScale} from 'lw/pocket-camera.mjs'
import {brushShape} from 'lw/brush-shapes.mjs'
import {BACKDROP,waterVertex,edgeFs,edgeVs} from 'lw/pocket-edge.mjs'
import {createCrowns,FIR_FOOT} from 'lw/pocket-crowns.mjs'
import {createForest,mapBeds,PLANT,DETAIL,SUN} from 'lw/pocket-forest.mjs'

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t
let seed=93268
function rand(){seed=seed*16807%2147483647;return seed/2147483647}
const field=Float32Array.from({length:65536},rand)
export function noise(x,y){let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;u*=u*(3-2*u);v*=v*(3-2*v);let a=(i+j*256)&65535;return mix(mix(field[a],field[a+1&65535],u),mix(field[a+256&65535],field[a+257&65535],u),v)}

// Sun rays advance two columns per row. Blend adjacent rays in a
// 1:2:1 ratio so even a one-cell peak covers the spaces between steps.
// Filter only cast shadows, keeping slope light and terrain detail crisp.
// `N` is how many cells lie in a row.
export function castShadowRow(bed,y,left,right,out,N=256){
 const limit=Math.min(y,23)
 let prev=0,center=0
 for(let x=left-1;x<=right+1;x++){
  const column=clamp(x,0,N-1),i=y*N+column,h=bed[i],end=Math.min(limit,column>>1)
  let shade=0
  for(let d=1;d<=end;d++){
   const rise=bed[i-d*(N+2)]-h
   if(rise*.1625>.72*d){
    shade=Math.max(shade,rise*.1625/d-.72)
    if(shade>=1/3)break
   }
  }
  const next=Math.min(1,shade*3)
  if(x>left)out[x-1]=(prev+2*center+next)*.25
  prev=center;center=next
 }
}

// One instance per WebGL context. The editor owns the terrain and camera. The map is
// `size` cells a side, or {w, h}; resize() lays another in its place.
export function createLandscape(g,size=256){
// Everything that depends on the map's size: cells across and down, how many there are,
// and the same at half a cell's spacing. lay() sets them.
let N,rows,L,side,sideRows,fine,surface,tiles,forest,tex,shadows,cover,layers,woods,flooded
let sea=62,bed,paint,baseCoat,coverage,extraCoats,forestField,bare,source,stroke,cam,W,H,D,viewID,step,hover,radius,mode,choices,special,still,dirty,hand
const inHand=()=>hand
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
${waterVertex}
out vec3 pt;
out vec3 data;
invariant gl_Position; // the cut sides of the map meet these points exactly
// Height, light, growth and slope at half a cell's precision.
vec4 onMap(ivec2 grid){
 if(stride==2)return texelFetch(map,grid/2,0);
 ivec2 lo=grid/2,hi=min(lo+1,cells-1);
 vec2 f=fract(vec2(grid)*.5);
 vec4 a=mix(mix(texelFetch(map,lo,0),texelFetch(map,ivec2(hi.x,lo.y),0),f.x),
            mix(texelFetch(map,ivec2(lo.x,hi.y),0),texelFetch(map,hi,0),f.x),f.y);
 a.x=texelFetch(relief,grid,0).x;
 return a;
}
void main(){
 int i=gl_VertexID;
 mat2 turn=mat2(view.x,view.y,-view.y,view.x);
 int wide=2*cells.x-1;
 ivec2 grid=ivec2(i%wide,i/wide);
 vec2 p=vec2(grid)*.5;
 vec4 a=onMap(grid);
 waterline=levelAt(grid);
 float z=(max(waterline,a.x)-62.)*.325;
 pt=vec3(p,a.x);data=a.yzw;
 vec2 q=turn*(p-.5*vec2(cells));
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
uniform highp sampler2D map;
uniform highp sampler2D levels;
uniform highp ivec2 cells;
uniform bool localWater;
uniform float seaLevel;
uniform float clock;
in float waterline;
uniform bvec2 guides;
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
// Cubic B-spline weights in world space. A slanted shore spans two
// samples on each side, including where the dry and wet beds are flat.
vec4 shoreWeights(float f){
 float g=1.-f;
 return vec4(g*g*g,4.-6.*f*f+3.*f*f*f,4.-6.*g*g+3.*g*g*g,f*f*f)/6.;
}
float seaMargin(vec2 p,float fallback,out float support,out float wet){
 ivec2 cell=ivec2(floor(p));
 vec2 f=fract(p);
 vec4 wx=shoreWeights(f.x),wy=shoreWeights(f.y);
 float sum=0.;wet=0.;
 for(int j=0;j<4;j++)for(int i=0;i<4;i++){
  ivec2 q=clamp(cell+ivec2(i-1,j-1),ivec2(0),cells-1);
  float z=texelFetch(map,q,0).x;
  float level=texelFetch(levels,q,0).r;
  float weight=wx[i]*wy[j];
  // Measure water against the bed at each sample. A flat beach can
  // have wet and dry samples at exactly the same terrain elevation.
  float coverage=smoothstep(-.6,.08,level-z);
  float depth=clamp(abs(z-seaLevel),.82,1.08);
  sum+=(1.-2.*coverage)*depth*weight;
  wet+=coverage*weight;
 }
 // Keep the interior continuously wet even when the floor is only one
 // block below sea level. Retain the real depth away from the edge.
 float interior=min(fallback,-1.);
 // Keep one-cell diagonal channels visible where the spline averages
 // wet and dry samples. Leave solid land and open water unchanged.
 if(styleID==1)sum-=.28*4.*wet*(1.-wet);
 float wetSide=mix(sum,interior,smoothstep(.88,1.,wet));
 support=smoothstep(0.,.14,wet);
 return wetSide;
}
void main(){
 vec2 p=pt.xy;
 float h=pt.z-waterline;
 // Disturb only the visible margin. Keep the variation fixed in world space.
 float ocean=localWater?1.-smoothstep(.12,1.1,abs(waterline-seaLevel)):0.;
 float bank=localWater?max(ocean,smoothstep(.0,.5,waterline-seaLevel)):0.;
 // Keep the actual elevation for the mesh, contours and brush hit surface.
 // Limit the extra texture reads to the visible coastal strip at close zoom.
 float closeUp=1.-smoothstep(.16,.45,length(fwidth(p)));
 float coast=ocean*closeUp*smoothstep(-4.,-2.,h)*(1.-smoothstep(12.,24.,h));
 // A raised lake can be far from sea level on both sides of the bank.
 // In plan view use the local wet footprint, including steep cuts. Keep
 // the original mesh-bound filter in orbit.
 bool plan=localWater&&styleID==1;
 if(plan)coast=closeUp*smoothstep(-9.,-4.,h)*(1.-smoothstep(22.,32.,h));
 float margin=h,sandHeight=h;
 if(coast>0.){
  float support,wet;
  vec2 sampleAt=p;
  if(plan)sampleAt+=(vec2(n(p*.39+7.),n(p*.42+32.))-.5)*.48;
  float filtered=seaMargin(sampleAt,h,support,wet);
  if(plan){
   // Bank extension supplies dry neighbors for interpolation. Its square
   // perimeter must not become a second, sandy shoreline.
   float dry=max(h,pt.z-seaLevel);
   float beachHeight=mix(dry,min(h,1.),smoothstep(.0,.45,wet));
   sandHeight=mix(h,beachHeight,coast*smoothstep(1.,4.,pt.z-seaLevel));
  }
  coast*=support;
  margin=mix(h,filtered,coast);
  // Damp soil must fade with the same footprint as sand and foam.
  bank=plan?mix(bank,smoothstep(.015,.28,wet),closeUp):max(bank,coast);
 }
 // In Orbit the silhouette belongs to the mesh. Never project water
 // up a vertical bank or expose the bed beneath the flat water plane.
 if(styleID==0&&coast>0.)margin=clamp(margin,h-.18,h+.18);
 float edgeDetail=bank*(1.-smoothstep(.12,1.9,abs(margin)));
 margin+=edgeDetail*((n(p*.63+5.)-.5)*.61+(n(p*2.31+21.)-.5)*.25);
 float pixel=max(.001,min(fwidth(margin),mix(256.,.17,plan?closeUp:coast)));
 float footprint=length(fwidth(p));
 // Skip any detail too fine to see at this zoom.
 float a=n(p*1.7),b=styleID>2||footprint<.34?n(p*5.):.5,c=styleID>2||footprint<.11?n(p*16.):.5;
 float gr=(a-.5)*.18*(1.-smoothstep(.3,.9,footprint))+(b-.5)*.14*(1.-smoothstep(.1,.34,footprint))+(c-.5)*.1*(1.-smoothstep(.03,.11,footprint));
 vec3 col;
 float shore=max(.42,pixel*.85);
 float wetted=margin+(abs(margin)<shore+2.?(n(p*1.17)-.5)*.52:0.)+gr*.7;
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
 float deep=max(0.,-mix(h,margin,coast));
 float relief=data.x-.916;
 water=mix(vec3(.022,.15,.225),vec3(.25,.67,.65),exp(-deep*.095));
 water*=1.+1.15*relief*exp(-deep*.018);
 vec3 bottom=mix(vec3(.83,.76,.54),vec3(.35,.42,.37),smoothstep(.3,.95,data.z*(1.-.62*coast)+gr))*(.35+.7*data.x)+gr*.35;
 water=mix(water,bottom*vec3(.66,.98,.92),.6*exp(-deep*.2));
 glint*=.25+.75*smoothstep(3.,14.,deep);
 water*=1.+.27*clamp(facing,-1.,1.)+.22*(swell-.5);
 water=mix(water,vec3(.70,.90,.90),.42*glint);
 float wash=.65+.55*sin(h*2.1+clock*1.85+swell*3.)+.4*crest;
 water=mix(water,vec3(.87,.96,.85),mix(.68,.11,bank)*smoothstep(-1.9,.24,mix(h,margin,coast)+wash));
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
 col=mix(vec3(.84,.76,.55),col,smoothstep(.2,5.,sandHeight+gr*8.));
 // Perturb sample positions in world space. Fine detail follows the rock
 // strata even where the heightfield is stretched over a steep cliff.
 vec2 face=p+vec2(.053,-.123)*pt.z;
 vec2 shift=vec2(n(face*1.08),n(face*1.13+23.))-.5;
 vec2 uv=(p+.5+shift*.47+vec2(b-.5,c-.5)*.14)/vec2(cells);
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
  vec2 under=texture(shade,(p+.5)/vec2(cells)).rg;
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
 if(bank>0.){
  float steep=smoothstep(.18,1.,data.z);
  float damp=1.-smoothstep(.03,mix(2.35,.48,steep),margin+.38*(n(p*2.12)-.5));
  vec3 soil=mix(vec3(.45,.36,.22),vec3(.22,.24,.20),steep)*(.68+.38*data.x)+gr*.8;
  col=mix(col,soil,bank*damp*(.63+.2*n(p*3.)));
 }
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
  vec2 q=clamp(p+vec2(a-.5,b-.5)*.21,vec2(0.),vec2(cells)-1.0001);
  ivec2 k=ivec2(q);
  vec2 f=smoothstep(vec2(0.),vec2(1.),fract(q));
  col=mix(mix(region(k,h),region(k+ivec2(1,0),h),f.x),
          mix(region(k+ivec2(0,1),h),region(k+ivec2(1),h),f.x),f.y);
  col=mix(vec3(.15,.41,.57),col,smoothstep(-pixel,pixel,h));
  col*=.84+.16*data.x;
 }

 // Studio overlays follow the actual slopes, including during orbit.
 float interval=abs(fract(pt.z*.1+.5)-.5)*10.;
 // A level plain at a contour height (new land is 80) is not a line.
 float gradient=fwidth(pt.z);
 float band=max(.02,gradient);
 if(guides.x&&h>0.)col*=1.-.2*smoothstep(.005,.045,gradient)*(1.-smoothstep(0.,band,interval))*(1.-smoothstep(3.,7.,band));
 vec2 lines=abs(fract(p/16.+.5)-.5)*16./max(fwidth(p),vec2(.001));
 if(guides.y)col=mix(col,vec3(.88,.92,.83),.25*(1.-smoothstep(.1,.9,min(lines.x,lines.y))));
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
uniform highp ivec2 cells;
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
 vec2 q=turn*(p-.5*vec2(cells));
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
function midpoint(a,b,c,d){
 return Math.max(Math.min(b,c),Math.min(Math.max(b,c),(9*(b+c)-a-d)/16))
}
function refine(){
 for(let y=0;y<rows;y++){
  const row=2*y*side
  for(let x=0;x<N;x++){
   const i=y*N+x
   fine[row+2*x]=bed[i]
   if(x<N-1)fine[row+2*x+1]=midpoint(bed[x?i-1:i],bed[i],bed[i+1],bed[x<N-2?i+2:i+1])
  }
 }
 for(let y=1;y<sideRows;y+=2){
  const a=Math.max(0,y-3)*side,d=Math.min(sideRows-1,y+3)*side
  for(let x=0;x<side;x++){
   const i=y*side+x
   fine[i]=midpoint(fine[a+x],fine[i-side],fine[i+side],fine[d+x])
  }
 }
 for(let i=0;i<fine.length;i++)surface.z[i]=Math.max(sea,fine[i])
}
// Group each resolution by tile, so one indexed call draws a visible run.
// Both meshes reference the same height samples at integer coordinates.
function mesh(){
 const indices=new Uint32Array((N-1)*(rows-1)*30)
 let cursor=0
 tiles=[]
 for(let y=0;y<rows-1;y+=17)for(let x=0;x<N-1;x+=17)tiles.push({x,y,w:17,h:17,lo:sea,hi:255})
 for(const step of [1,2])for(const tile of tiles){
  tile[step]=cursor
  for(let y=tile.y*2;y<(tile.y+17)*2;y+=step)for(let x=tile.x*2;x<(tile.x+17)*2;x+=step){
   const i=y*side+x,j=i+step*side
   indices[cursor++]=i;indices[cursor++]=i+step;indices[cursor++]=j+step
   indices[cursor++]=i;indices[cursor++]=j+step;indices[cursor++]=j
  }
 }
 return indices
}
function elevations(){
 for(const t of tiles){
  let low=255,high=sea
  for(let y=Math.max(0,t.y-2);y<=Math.min(rows-1,t.y+20);y++)
   for(let x=Math.max(0,t.x-2);x<=Math.min(N-1,t.x+20);x++){
    const h=levels?Math.max(levels[y*N+x],bed[y*N+x]):bed[y*N+x]
    if(h<low)low=h
    if(h>high)high=h
   }
  t.lo=levels?low:Math.max(low,sea);t.hi=high
 }
}
let submitted=0
// Which pieces of ground are on screen. Neighbours are merged, so that one call
// draws each run of them.
function visibleRuns(pieces,scale){
 const cos=Math.cos(cam.yaw),sin=Math.sin(cam.yaw),sp=Math.sin(cam.pitch),cp=Math.cos(cam.pitch),runs=[]
 let run=null
 pieces.forEach((piece,k)=>{
  const u=piece.x+piece.w/2-N/2,v=piece.y+piece.h/2-rows/2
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
let bordered=true,levels,contours,grid,waterDirty
function drawEdge(){
 edge.use();aimAt(edge.at)
 g.uniform1f(edge.at('seaLevel'),sea)
 const strip=side=>{g.uniform1i(edge.at('side'),side);g.drawArrays(g.TRIANGLE_STRIP,0,2*(2*((side%2?rows:N)-1)/step+1))}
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
const multisample=g.getParameter(g.SAMPLES)>1,ground=g.createBuffer(),pictures=new Map()
g.enable(g.DEPTH_TEST)
// A texture with one dot per cell, or as many as it says, in place of the last map's.
function picture(unit,format,wide,high,filter=g.NEAREST){
 g.activeTexture(g['TEXTURE'+unit]);g.deleteTexture(pictures.get(unit)??null)
 const made=g.createTexture();pictures.set(unit,made)
 g.bindTexture(g.TEXTURE_2D,made);g.texStorage2D(g.TEXTURE_2D,1,format,wide,high)
 for(const a of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,a,filter)
 for(const a of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,a,g.CLAMP_TO_EDGE)
}
// Lay a map of this size. Its ground and paint come with the next frame, which has to be
// drawn as `dirty`.
function lay(size){
 ({w:N,h:rows}=dims(size));L=N*rows;side=2*N-1;sideRows=2*rows-1
 fine=new Float32Array(side*sideRows);surface={level:2,x:0,y:0,cols:side,rows:sideRows,z:new Float32Array(side*sideRows)}
 g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,ground);g.bufferData(g.ELEMENT_ARRAY_BUFFER,mesh(),g.STATIC_DRAW)
 forest=createForest(mapBeds(size),size)
 tex=new Float32Array(L*4);shadows=new Float32Array(N);cover=new Uint8Array(L*4);flooded=new Uint8Array(L)
 picture(0,g.RGBA32F,N,rows);picture(1,g.RGBA8,N,rows);picture(4,g.R32F,side,sideRows);picture(6,g.R32F,N,rows)
 // Beneath the plants: how much sunlight they take, and the forest floor.
 picture(5,g.RG8,forest.wide,rows*DETAIL,g.LINEAR)
 // Three RGBA planes hold twelve weights. Three more hold premultiplied
 // variant values. Hardware filtering blends weights, never material IDs.
 layers=new Uint8Array(6*4*L)
 g.activeTexture(g.TEXTURE3);g.deleteTexture(pictures.get(3)??null)
 const made=g.createTexture();pictures.set(3,made)
 g.bindTexture(g.TEXTURE_2D_ARRAY,made);g.texStorage3D(g.TEXTURE_2D_ARRAY,1,g.RGBA8,N,rows,6)
 for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D_ARRAY,axis,g.MIRRORED_REPEAT)
 g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_MIN_FILTER,g.LINEAR)
 g.activeTexture(g.TEXTURE0)
 woods=Float32Array.from({length:L},(_,i)=>{
  const x=i%N,y=i/N|0,u=x*.8+y*.6,v=y*.8-x*.6
  return .54*noise(u/15+20,v/10+25)+.31*noise(x/5,y/4)+.15*noise(u/2+90,v/2+120)
 })
}
lay(size)
land.use()
for(const [name,unit] of Object.entries({cover:1,layers:3,relief:4,shade:5}))g.uniform1i(U(name),unit)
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
function pigment(i,code,weight){
 const id=((code>>8)&255)-1
 if(id<0||!weight)return
 const j=4*i+(id&3)+(id>>2)*4*L
 layers[j]+=weight
 layers[j+12*L]=Math.min(255,layers[j+12*L]+Math.round((code&255)*weight/255))
}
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
 if(sea!==settledSea)touched={x0:0,y0:0,x1:N-1,y1:rows-1}
 if(!touched||stroke&&begin<restUntil)return
 settledSea=sea
 const area=forest.grow(tex,cover,sea,touched,levels?flooded:null)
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
 let left=0,right=N-1,topRow=0,bottomRow=rows-1
 if(!refreshMaterials){
  left=N;topRow=rows;right=bottomRow=-1
  for(let i=0;i<L;i++)if(tex[i*4]!==bed[i]){
   const x=i%N,y=i/N|0
   left=Math.min(left,x);right=Math.max(right,x)
   topRow=Math.min(topRow,y);bottomRow=Math.max(bottomRow,y)
  }
  if(right<0)return
  left=Math.max(0,left-6);topRow=Math.max(0,topRow-6)
  right=Math.min(N-1,right+47);bottomRow=Math.min(rows-1,bottomRow+23)
 }
 const width=right-left+1,height=bottomRow-topRow+1
 elevations()
 if(step===2)reliefPending=true
 else if(!reliefPending)sendRelief(left,topRow,width,height)
 if(refreshMaterials)layers.fill(0)
 for(let row=topRow;row<=bottomRow;row++){
 castShadowRow(bed,row,left,right,shadows,N)
 for(let i=row*N+left;i<=row*N+right;i++){
 let h=bed[i],x=i-row*N,y=row,dx=(bed[i+(x<N-1?1:0)]-bed[i-(x?1:0)])*.1625,dy=(bed[i+(y<rows-1?N:0)]-bed[i-(y?N:0)])*.1625
 let slope=Math.sqrt(dx*dx+dy*dy),light=.46+.76*Math.max(0,(.74*dx+.32*dy+.6)/Math.sqrt(1+slope*slope))
 const before=[tex[i*4],tex[i*4+2],cover[i*4+2],cover[i*4+3]]
 tex[i*4]=h;tex[i*4+1]=light*(1-.46*shadows[x])
 const code=paint[i],m=(code>>8)&255,v=(code&255)/255,zone=(code>>16)&15
 const under=baseCoat[i],lower=under&0xffffff,top=code?coverage[i]:0,bottom=under>>>24
 if(refreshMaterials){pigment(i,code,top);pigment(i,lower,bottom)}
 cover[i*4]=m;cover[i*4+1]=code&255;cover[i*4+2]=zone
 // Stable woodland patches. Compare local relief to the surrounding slopes.
 const r=Math.min(6,x,N-1-x,y,rows-1-y)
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
  touched??={x0:N,y0:rows,x1:0,y1:0}
  if(x<touched.x0)touched.x0=x
  if(x>touched.x1)touched.x1=x
  if(y<touched.y0)touched.y0=y
  if(y>touched.y1)touched.y1=y
 }
 }
 }
 if(refreshMaterials){
  g.activeTexture(g.TEXTURE3)
  g.texSubImage3D(g.TEXTURE_2D_ARRAY,0,0,0,0,N,rows,6,g.RGBA,g.UNSIGNED_BYTE,layers)
 }
 g.pixelStorei(g.UNPACK_ROW_LENGTH,N)
 g.activeTexture(g.TEXTURE1)
 g.texSubImage2D(g.TEXTURE_2D,0,left,topRow,width,height,g.RGBA,g.UNSIGNED_BYTE,cover,4*(topRow*N+left))
 g.activeTexture(g.TEXTURE0)
 g.texSubImage2D(g.TEXTURE_2D,0,left,topRow,width,height,g.RGBA,g.FLOAT,tex,4*(topRow*N+left))
 g.pixelStorei(g.UNPACK_ROW_LENGTH,0)
 refreshMaterials=false
}
// The camera and brush, which everything drawn shares.
function aimAt(place,t=0){
 const {yaw,pitch,panX,panY}=cam
 g.uniform1i(place('levels'),6);g.uniform1i(place('localWater'),levels?1:0)
 g.uniform2i(place('guides'),contours?1:0,grid?1:0);g.uniform2i(place('cells'),N,rows)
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
// Rebuild shade only where persistent inundation changes, not on every ripple.
function updateFlooded(){
 for(let i=0;i<L;i++){
  const wet=levels[i]>sea&&levels[i]-bed[i]>(flooded[i] ? .03 : .10)?1:0
  if(flooded[i]===wet)continue
  flooded[i]=wet
  const x=i%N,y=i/N|0
  touched??={x0:N,y0:rows,x1:0,y1:0}
  touched.x0=Math.min(x,touched.x0);touched.x1=Math.max(x,touched.x1)
  touched.y0=Math.min(y,touched.y0);touched.y1=Math.max(y,touched.y1)
 }
}
function render(t){

 if((dirty||waterDirty)&&levels){
  updateFlooded()
  g.activeTexture(g.TEXTURE6)
  g.texSubImage2D(g.TEXTURE_2D,0,0,0,N,rows,g.RED,g.FLOAT,levels)
  g.activeTexture(g.TEXTURE0)
 }
 if(dirty){upload();dirty=false}
 settle()
 if(step===1&&reliefPending)sendRelief(0,0,N,rows)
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

}

return {
 get surface(){return surface},get fine(){return fine},
 resize(size){
  const {w,h}=dims(size)
  if(w===N&&h===rows)return
  lay(size)
  touched=null;restUntil=0;refreshMaterials=true;reliefPending=false
  if(crownsDrawn===crowns.count)setTimeout(prepareSeeds,12)
 },
 refine(h,s){bed=h;sea=s;refine()},
 get reliefPending(){return reliefPending},
 get touched(){return touched},
 draw(state,t){
  ({sea,bed,paint,baseCoat,coverage,extraCoats,forestField,bare,source,stroke,cam,W,H,D,viewID,step,hover,radius,mode,choices,special,still,dirty,hand,bordered,levels,contours,grid,waterDirty}=state)
  refreshMaterials||=state.refreshMaterials
  render(t)
  return submitted
 }
}
}
