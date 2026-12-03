import {dims} from './grid.mjs?v=2.18.0';
import{brushWeight}from'./brushes.mjs?v=2.18.0';
import{verticalScale}from'./terrain3d.mjs?v=2.18.0';
export function generate(n,seed=42,{shape="island",relief=1}={}){const{w:gw,h:gh}=dims(n),L=Math.max(gw,gh);if(shape==='flat')return new Float32Array(gw*gh).fill(80);const noise=makeNoise(seed);if(REGIONS.has(shape))return region(gw,gh,seed,shape,relief,noise);let data=new Float32Array(gw*gh);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let u=x/gw*2-1,v=y/gh*2-1;let angle=Math.atan2(v,u),radius=Math.hypot(u*1.04,v);let coast=.74+.09*Math.sin(angle*3+1)+.05*Math.sin(angle*7);let f=noise(x/L*4,y/L*4)*.55+noise(x/L*9,y/L*9)*.27+noise(x/L*22,y/L*22)*.12+noise(x/L*60,y/L*60)*.06;let mask=coast-radius;
let z=62+mask*155+(f-.48)*155;
if(shape==='blank')z=30;else if(z>62)z=62+(z-62)*relief;
data[y*gw+x]=Math.max(10,Math.min(250,z));}return data;}
export function stroke(a,n,cx,cy,r,p,tool,target=100,{preserveBoundary=true,preset='soft'}={}){const{w:gw,h:gh}=dims(n);let original=tool==='smooth'?a.slice():a;for(let y=Math.max(0,Math.floor(cy-r));y<Math.min(gh,cy+r);y++)for(let x=Math.max(0,Math.floor(cx-r));x<Math.min(gw,cx+r);x++){let d=Math.hypot(x-cx,y-cy)/r;if(d>=1)continue;let i=y*gw+x,w=brushWeight(x,y,cx,cy,r,preset);if(tool==='smooth'){let sum=0,c=0;for(let yy=Math.max(0,y-2);yy<=Math.min(gh-1,y+2);yy++)for(let xx=Math.max(0,x-2);xx<=Math.min(gw-1,x+2);xx++){sum+=original[yy*gw+xx];c++;}a[i]+=(sum/c-a[i])*w*p/15;}else if(tool==='flatten'){if(preserveBoundary)w*=Math.min(1,x/4,y/4,(gw-1-x)/4,(gh-1-y)/4);a[i]+=(target-a[i])*w*p/30;}else a[i]+=w*p*(tool==='lower'?-1:1);a[i]=Math.max(0,Math.min(255,a[i]));}}

// ---------------------------------------------------------------------------
// Height baseline. Every world has a soft working range inside the hard 0..255
// limits. Raise/Lower slow down near it and never cross it.
export const DEFAULT_FLOOR=20,DEFAULT_CEILING=190,FLOOR_MAX=120,CEILING_MIN=100,MIN_RANGE=30;
export function validHeightRange(floor,ceiling){return Number.isInteger(floor)&&Number.isInteger(ceiling)&&floor>=0&&floor<=FLOOR_MAX&&ceiling>=CEILING_MIN&&ceiling<=255&&ceiling-floor>=MIN_RANGE;}
// Steepest slope a stroke may create, in height units per cell: about 50° as
// drawn in 3D, whatever the map size.
export const maxSlope=n=>1.2/verticalScale(n);
// Raise (dir 1) or Lower (dir -1) with a per-stroke budget in height units.
// `pre` is the terrain before the stroke and `reach` the strongest footprint
// weight each cell has received this stroke, so holding or scrubbing can never
// add more than budget × footprint, much like paint opacity per stroke.
export function heightStroke(a,n,cx,cy,r,{dir=1,budget=3,pre,reach,floor=DEFAULT_FLOOR,ceiling=DEFAULT_CEILING,preset='soft'}={}){const{w:gw,h:gh}=dims(n);
 const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(gw-1,Math.ceil(cx+r)),y0=Math.max(0,Math.floor(cy-r)),y1=Math.min(gh-1,Math.ceil(cy+r)),rate=Math.min(1,.2+1.5/Math.max(1,r)),soft=14;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){let w=brushWeight(x,y,cx,cy,r,preset);if(!w)continue;let i=y*gw+x;if(w>reach[i])reach[i]=w;
  let goal=pre[i]+dir*budget*reach[i],h=a[i];
  if(dir>0){if(h>=ceiling||h>=goal)continue;goal=Math.min(goal,ceiling);let ease=Math.max(.08,Math.min(1,(ceiling-h)/soft));a[i]=Math.min(goal,h+budget*w*rate*ease);}
  else{if(h<=floor||h<=goal)continue;goal=Math.max(goal,floor);let ease=Math.max(.08,Math.min(1,(h-floor)/soft));a[i]=Math.max(goal,h-budget*w*rate*ease);}}
 limitSlope(a,n,x0,y0,x1,y1,dir,pre);}
// Pull back only what this stroke added (or removed) where it created a slope
// steeper than maxSlope. Pre-existing cliffs are left alone.
function limitSlope(a,n,x0,y0,x1,y1,dir,pre,m=maxSlope(n)){const{w:gw,h:gh}=dims(n);x0=Math.max(0,x0-1);y0=Math.max(0,y0-1);x1=Math.min(gw-1,x1+1);y1=Math.min(gh-1,y1+1);
 for(let pass=0;pass<3;pass++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){let i=y*gw+x,h=a[i];if(dir>0?h<=pre[i]:h>=pre[i])continue;
  let lo=Infinity,hi=-Infinity;if(x>0){lo=Math.min(lo,a[i-1]);hi=Math.max(hi,a[i-1]);}if(x<gw-1){lo=Math.min(lo,a[i+1]);hi=Math.max(hi,a[i+1]);}if(y>0){lo=Math.min(lo,a[i-gw]);hi=Math.max(hi,a[i-gw]);}if(y<gh-1){lo=Math.min(lo,a[i+gw]);hi=Math.max(hi,a[i+gw]);}
  if(dir>0&&h>lo+m)a[i]=Math.max(pre[i],lo+m);else if(dir<0&&h<hi-m)a[i]=Math.min(pre[i],hi-m);}}
// Raise/Lower with a percentage Strength (v2.11.1). Each dab adds
// strength/100 × 3 × footprint weight, so repeated strokes keep building, as
// before v2.10. It still eases into the height range and never passes it, and a
// loose spike guard (about 68° in 3D) stops single-cell needles; ordinary
// strokes never reach it. `pre` is the terrain before the stroke, so cliffs
// that already existed are left alone.
export const spikeSlope=n=>2.5/verticalScale(n);
export function strengthStroke(a,n,cx,cy,r,{dir=1,strength=8,pre,floor=DEFAULT_FLOOR,ceiling=DEFAULT_CEILING,preset='soft'}={}){const{w:gw,h:gh}=dims(n);
 const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(gw-1,Math.ceil(cx+r)),y0=Math.max(0,Math.floor(cy-r)),y1=Math.min(gh-1,Math.ceil(cy+r)),p=strength/100*3,soft=14;
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const w=brushWeight(x,y,cx,cy,r,preset);if(!w)continue;const i=y*gw+x,h=a[i];
  if(dir>0){if(h>=ceiling)continue;a[i]=Math.min(ceiling,h+w*p*Math.max(.08,Math.min(1,(ceiling-h)/soft)));}
  else{if(h<=floor)continue;a[i]=Math.max(floor,h-w*p*Math.max(.08,Math.min(1,(h-floor)/soft)));}}
 if(pre)limitSlope(a,n,x0,y0,x1,y1,dir,pre,spikeSlope(n));}

// Knock down walls and spikes one or two cells thick, and fill pits and slots
// one or two cells wide the same way (raised to the lower neighbor - limit). A cell is one when it
// stands more than `limit` above both of its neighbors along either axis (x or
// y); it is lowered to that pair's higher neighbor + limit. A pair of cells is
// a two-cell wall when both stand more than `limit` above the cells either
// side of the pair. Ridges three or more cells thick and one-sided cliffs
// never match. Repeats until nothing changes (at
// most `passes`). Returns the number of cells changed.
const EPS=1e-3;// heights are Float32: ignore rounding so a second run is a no-op
export function removeSpikes(a,n,{limit=spikeSlope(n),x0=0,y0=0,x1=Infinity,y1=Infinity,passes=6}={}){const{w:gw,h:gh}=dims(n);
 x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(gw-1,x1);y1=Math.min(gh-1,y1);const changed=new Set();
 for(let pass=0;pass<passes;pass++){let any=false;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*gw+x,h=a[i];let cap=Infinity;
   if(x>0&&x<gw-1){const m=Math.max(a[i-1],a[i+1]);if(h>m+limit+EPS)cap=Math.min(cap,m+limit);}
   if(y>0&&y<gh-1){const m=Math.max(a[i-gw],a[i+gw]);if(h>m+limit+EPS)cap=Math.min(cap,m+limit);}
   // the mirror case: pits one cell wide are raised to the lower neighbor - limit
   let floorTo=-Infinity;
   if(x>0&&x<gw-1){const m=Math.min(a[i-1],a[i+1]);if(h<m-limit-EPS)floorTo=Math.max(floorTo,m-limit);}
   if(y>0&&y<gh-1){const m=Math.min(a[i-gw],a[i+gw]);if(h<m-limit-EPS)floorTo=Math.max(floorTo,m-limit);}
   if(cap<h){a[i]=cap;changed.add(i);any=true;}else if(floorTo>h){a[i]=floorTo;changed.add(i);any=true;}}
  // walls two cells thick: both cells stand more than limit above the cells
  // either side of the pair
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*gw+x;
   for(const [step,ok] of [[1,x>0&&x<gw-2],[gw,y>0&&y<gh-2]]){if(!ok)continue;const out=Math.max(a[i-step],a[i+2*step]),top=out+limit;
    if(a[i]>top+EPS&&a[i+step]>top+EPS){a[i]=top;a[i+step]=top;changed.add(i);changed.add(i+step);any=true;continue;}
    const rim=Math.min(a[i-step],a[i+2*step]),bottom=rim-limit;
    if(a[i]<bottom-EPS&&a[i+step]<bottom-EPS){a[i]=bottom;a[i+step]=bottom;changed.add(i);changed.add(i+step);any=true;}}}
  if(!any)break;}
 return changed.size;}

// Fit generated terrain into the working range. If peaks exceed the ceiling,
// the band from (ceiling - soft) to the highest peak is compressed linearly
// into (ceiling - soft)..ceiling; the seabed is treated the same way. Shapes
// stay continuous and ordered; terrain already inside the range is untouched.
export function fitHeightRange(a,floor=DEFAULT_FLOOR,ceiling=DEFAULT_CEILING,soft=24){const top=ceiling-soft,bottom=floor+soft;
 let max=-Infinity,min=Infinity;for(const v of a){if(v>max)max=v;if(v<min)min=v;}
 for(let i=0;i<a.length;i++){let v=a[i];
  if(max>ceiling&&v>top)v=top+(v-top)*(ceiling-top)/(max-top);
  if(min<floor&&v<bottom)v=bottom-(bottom-v)*(bottom-floor)/(bottom-min);
  a[i]=v;}return a;}

// A cut that stops just above sea level reads as a channel but holds the sea
// back. When a stroke ends, every cell it lowered into the band between sea
// level and sea + margin is finished to just under sea level, so the water you
// can see is the water you get. Ground the stroke did not lower is untouched,
// and the world's floor still wins. Returns the number of cells finished.
export function finishSeaCut(a,pre,{sea,margin=.25,floor=DEFAULT_FLOOR,below=.15}={}){
 let count=0;const goal=Math.max(floor,sea-below);
 for(let i=0;i<a.length;i++){const h=a[i];if(h<sea||h>=sea+margin||h>=pre[i]-1e-6||h<=goal)continue;a[i]=goal;count++;}
 return count;}

// Regional starts: land shaped like a map of one part of a larger world.
// u,v run -1..1 across the page; noise is sampled in square cells so
// features keep their proportions on any page shape.
function makeNoise(seed){const hash=(x,y)=>{let v=Math.sin(x*127.1+y*311.7+seed*0.79)*43758.5453;return v-Math.floor(v)};return(x,y)=>{let a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;u=u*u*(3-2*u);v=v*v*(3-2*v);return (hash(a,b)*(1-u)+hash(a+1,b)*u)*(1-v)+(hash(a,b+1)*(1-u)+hash(a+1,b+1)*u)*v};}
const REGIONS=new Set(['kingdom','northlands','gulf','heartland','province','tiers']);
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function region(gw,gh,seed,shape,relief,noise){
 const L=Math.max(gw,gh),data=new Float32Array(gw*gh),s=seed%1000;
 const fbm=(x,y,o=5)=>{let t=0,a=.5,f=1,n=0;for(let i=0;i<o;i++){t+=noise(x*f+i*31.7,y*f+i*17.3)*a;n+=a;a*=.5;f*=2.03;}return t/n;};
 // Ridged multifractal: sharp crests that branch, like eroded ranges.
 const ridged=(x,y,o=5)=>{let t=0,a=.5,f=1,w=1,n=0;for(let i=0;i<o;i++){let r=1-Math.abs(noise(x*f+i*13.1,y*f+i*7.7)*2-1);r*=r;r*=w;w=Math.min(1,r*1.6);t+=r*a;n+=a;a*=.5;f*=2.1;}return t/n;};
 for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
  const u=x/gw*2-1,v=y/gh*2-1,px=x/L,py=y/L;
  // Domain warp bends every line so nothing looks ruled.
  const wx=fbm(px*2.2+5.2,py*2.2+1.3,4)-.5,wy=fbm(px*2.2+9.7,py*2.2+4.1,4)-.5;
  const qx=px+wx*.18,qy=py+wy*.18;
  const detail=fbm(qx*7,qy*7)-.5,coastNoise=fbm(qx*4.5+3,qy*4.5+8)-.5+(fbm(qx*16+1,qy*16+3,3)-.5)*.35;
  let mask,land;
  if(shape==='kingdom'){
   // A broad realm; a mountain wall down the east, plains falling west to the sea.
   const e=Math.pow(Math.pow(Math.abs((u-.04)*1.05),2.4)+Math.pow(Math.abs(v*1.08),2.4),1/2.4);
   const bays=Math.pow(Math.max(0,fbm(qx*2.4+21,qy*2.4+5,3)-.55),1.2)*1.4;
   mask=.9-e+coastNoise*.62+wy*.2-bays;
   const spine=.5+.12*Math.sin(v*2.4+s*.37)+wx*.35;
   const dSpine=Math.abs(u-spine);
   // A spur range runs west from the spine through the north.
   const spurY=-.42+.1*Math.sin(u*3+s*.21)+wy*.3,dSpur=Math.abs(v-spurY)+Math.max(0,(-.35-u))*.9+Math.max(0,u-spine)*2;
   const width=.13+.08*fbm(qx*2+40,qy*2+3,3),broken=.55+.45*smooth(.3,.6,fbm(qx*2.5+8,qy*2.5+30,3));
   const range=Math.max(Math.exp(-Math.pow(dSpine/width,2)),.8*Math.exp(-Math.pow(dSpur/(width*.65),2)))*broken;
   const rise=smooth(-1,spine,u+wx*.3);
   const crest=ridged(qx*6+2,qy*6+6,6);
   land=8+rise*30+detail*30+range*(30+crest*crest*260+detail*40);
  }else if(shape==='northlands'){
   // The south edge of a continent that runs off the top and left of the page.
   const cy=.18-.42*u+.14*Math.sin(u*3.4+s*.29)+coastNoise*.7;
   mask=(cy-v)*.55;
   // Fjords: narrow drowned valleys cut along ridged-noise creases near the coast.
   const crease=1-Math.abs(fbm(qx*3.1+11,qy*3.1+2,3)*2-1);
   mask-=Math.pow(crease,7)*.3*smooth(-.05,.25,mask+.08)*(1-smooth(.18,.32,mask));
   // Skerries and isles off the coast.
   const isles=fbm(qx*9+4,qy*9+9)-.6;
   if(mask<0&&mask>-.3)mask=Math.max(mask,isles*.9+mask*.6);
   const inland=smooth(0,.45,mask);
   const crest=ridged(qx*6+7,qy*6+1,6);
   land=6+inland*40+detail*30+inland*inland*crest*crest*240;
  }else if(shape==='gulf'){
   // A coast down the west of the page with a long gulf reaching inland.
   const cx=-.3+.16*Math.sin(v*2.6+s*.31)+coastNoise*.75;
   mask=(u-cx)*.5;
   const gy=.1+.15*Math.sin(s*.7)+.06*Math.sin(u*3.1+s)+wy*.18,tip=.42+.1*Math.cos(s*.5);
   const half=(.07*Math.min(1,Math.max(0,(tip-u)/.2))+.36*Math.pow(Math.max(0,(tip-u)/(tip+1)),.75))*(1+coastNoise*.5);
   const gulf=Math.abs(v-gy)-half;
   mask=Math.min(mask,gulf*.9+Math.max(0,u-tip)*.6);
   // A river valley continues east from the head of the gulf.
   const valley=Math.exp(-Math.pow((v-gy)/.05,2))*smooth(tip-.05,tip+.15,u);
   const inland=smooth(0,.6,mask);
   const crest=ridged(qx*6+3,qy*6+5,6);
   const highland=smooth(.1,.9,(u*.6-v*.8))*inland;
   land=8+inland*38+detail*34+highland*(30+crest*crest*240)-valley*14;
  }else if(shape==='heartland'){
   // A vast kingdom ringed by highlands: snowfields to the north-west, a
   // volcano to the north-east, a desert basin to the south-west, a
   // cliff-walled plateau, and the sea only in the south-east.
   mask=(1.12-(u*.86+v*.74))*.5+coastNoise*.45;
   const inletY=.5+.08*Math.sin(u*4+s)+wy*.15,inlet=Math.abs(v-inletY)-.09*smooth(-.1,.75,u);
   mask=Math.min(mask,inlet*.9+smooth(.15,-.25,u)*.5);
   const edge=Math.min(1-Math.abs(u),1-Math.abs(v)),rim=smooth(.55,.05,edge+wx*.35)*smooth(1.1,.3,u+v);
   const crest=ridged(qx*6+5,qy*6+2,6);
   const vol=Math.hypot((u-.6)*1.3,v+.52+wy*.05),cone=Math.pow(Math.max(0,1-vol/.36),1.5)*170*(1+detail*.3)-Math.pow(Math.max(0,1-vol/.07),.8)*55;
   const north=Math.hypot(u+.58,(v+.5)*1.2),snow=smooth(.6,.05,north+wx*.3);
   const desert=smooth(.55,.1,Math.hypot(u+.58,v-.58)+wy*.25);
   const pd=Math.pow(Math.pow(Math.abs(u+.2+wx*.3)/.24,2.6)+Math.pow(Math.abs(v-.2+wy*.3)/.17,2.6),1/2.6)+coastNoise*.35;
   const plateau=smooth(1.04,.96,pd)*(40+detail*20);
   const canyon=Math.pow(1-Math.abs(fbm(qx*3.6+70,qy*3.6+5,3)*2-1),12)*smooth(.1,.4,mask)*(1-desert*.5);
   const dunes=desert*(Math.sin(qx*70+fbm(qx*4,qy*4)*9)*.5+.5)*6;
   const hills=Math.pow(fbm(qx*5+12,qy*5+40),2)*70;
   land=10+detail*30+hills+rim*(30+crest*crest*200)+snow*(40+crest*crest*120)+cone+plateau+dunes-desert*12-canyon*34;
  }else if(shape==='province'){
   // A cold province: a fjord coast along the north, mountain walls on the
   // other sides, rivers draining north, and one enormous lone peak.
   const cy=-.6+.1*Math.sin(u*3+s*.3)+coastNoise*.45;
   mask=(v-cy)*.55;
   const crease=1-Math.abs(fbm(qx*3.4+19,qy*3.4+7,3)*2-1);
   mask-=Math.pow(crease,7)*.3*smooth(-.05,.25,mask+.08)*(1-smooth(.16,.3,mask));
   const isles=fbm(qx*9+2,qy*9+12)-.6;
   if(mask<0&&mask>-.25)mask=Math.max(mask,isles*.9+mask*.6);
   const wall=smooth(.36,.04,Math.min(1-Math.abs(u),1-v)+wx*.3);
   const crest=ridged(qx*6+9,qy*6+4,6);
   // One great massif: a lopsided summit ridge with branching spurs,
   // not a cone, so no lines meet at a single point.
   const ax=-.08+.08*Math.sin(s*.9),ay=.32,bx=.34+.06*Math.cos(s*.7),by=.02;
   const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((u+wx*.25-ax)*dx+(v+wy*.25-ay)*dy)/(dx*dx+dy*dy)));
   const along=Math.sin(Math.PI*Math.pow(t,.8));
   const d=Math.hypot((u+wx*.25-ax-dx*t)*1.2,v+wy*.25-ay-dy*t),reach=.18+.14*along;
   const body=Math.max(0,1-d/reach),branch=ridged(qx*4.2+50,qy*4.2+20,5);
   const peak=Math.pow(body,1.4)*(18+along*30)+Math.pow(body,.8)*branch*branch*95+body*crest*crest*30;
   const southward=smooth(-.4,.8,v);
   const hills=Math.pow(fbm(qx*5+3,qy*5+21),2)*60;
   land=8+southward*22+detail*28+hills+wall*(34+crest*crest*120)+peak;
  }else if(shape==='tiers'){
   // A shattered realm: terraced plateaus split by sheer cliffs and chasms,
   // rising toward a high plateau in the north, around a great lake.
   const e=Math.pow(Math.pow(Math.abs(u*1.02),2.6)+Math.pow(Math.abs((v-.04)*1.06),2.6),1/2.6);
   mask=.88-e+coastNoise*.6+wy*.2;
   const lake=Math.hypot((u+.22+wx*.25)*1.1,v-.12+wy*.3)-.25-coastNoise*.3;
   const channel=Math.abs(v-.12-.05*Math.sin(u*6+s)+wy*.1)-.05+smooth(-.3,-.15,u)*.6;
   mask=Math.min(mask,Math.min(lake,channel)*2.5);
   const rise=smooth(.9,-.8,v)*1.6+fbm(qx*2.4+31,qy*2.4+17,4)*1.9+smooth(.15,-.1,lake)*-.8;
   const lvl=Math.max(0,rise*1.5),step=Math.floor(lvl),frac=lvl-step;
   const tiers=(step+smooth(.78,.97,frac+detail*.12))*24;
   const chasm=Math.pow(1-Math.abs(fbm(qx*2.8+41,qy*2.8+23,3)*2-1),16);
   const crest=ridged(qx*7+1,qy*7+3,5);
   const ne=smooth(.55,.05,Math.hypot(u-.62,v+.55)+wx*.2);
   land=6+tiers+detail*14+crest*14+ne*(30+crest*crest*160)-chasm*smooth(.08,.3,mask)*70;
  }else{
   mask=-1;land=0;
  }
  let z;
  if(mask<=0)z=62+mask*120+detail*30;
  else z=62+Math.max(1,1.5+land*smooth(0,.06,mask)+mask*20);
  if(z>62)z=62+(z-62)*relief;
  // Ease peaks toward the ceiling instead of clipping them flat.
  if(z>175)z=245-70*Math.exp(-(z-175)/70);
  data[y*gw+x]=Math.max(10,Math.min(250,z));
 }
 return data;
}

// Start biomes: each regional start also lays down regions of ground cover.
// Zone ids match START_BIOMES in biome-paint.mjs. Heights are the fitted
// world heights (sea at 62, peaks up to the ceiling).
export const BIOME_ZONES=['','forest','desert','alpine','volcanic','jungle','tundra','swamp','steppe'];
export function startBiomes(n,seed,shape,heights){
 const{w:gw,h:gh}=dims(n),L=Math.max(gw,gh),cells=gw*gh,zone=new Uint8Array(cells),weight=new Float32Array(cells);
 if(!REGIONS.has(shape))return{zone,weight};
 const noise=makeNoise(seed),s=seed%1000;
 const fbm=(x,y,o=4)=>{let t=0,a=.5,f=1,n=0;for(let i=0;i<o;i++){t+=noise(x*f+i*31.7,y*f+i*17.3)*a;n+=a;a*=.5;f*=2.03;}return t/n;};
 const Z=Object.fromEntries(BIOME_ZONES.map((k,i)=>[k,i]));
 const near=(d,r)=>smooth(r,r*.55,d);
 for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
  const i=y*gw+x,z=heights[i];if(z<=62.5)continue;
  const u=x/gw*2-1,v=y/gh*2-1,px=x/L,py=y/L;
  const wx=fbm(px*2.2+5.2,py*2.2+1.3)-.5,wy=fbm(px*2.2+9.7,py*2.2+4.1)-.5;
  const qx=px+wx*.18,qy=py+wy*.18;
  const patch=smooth(.43,.55,fbm(qx*3.2+60,qy*3.2+11)),low=smooth(80,66,z),high=smooth(140,165,z);
  const c={alpine:high};
  if(shape==='kingdom'){c.forest=patch*smooth(.55,.2,u);c.swamp=low*smooth(.3,.7,v)*smooth(.1,-.4,u)*smooth(.5,.6,fbm(qx*4+3,qy*4+8));c.steppe=smooth(.5,.62,fbm(qx*2.5+7,qy*2.5+70))*smooth(.6,.1,u)*.8;}
  else if(shape==='northlands'){c.tundra=smooth(-.05,-.45,v+wy*.4)*(1-high);c.forest=patch*smooth(-.4,-.05,v+wy*.4);}
  else if(shape==='gulf'){c.forest=patch;c.swamp=low*smooth(.25,.05,Math.abs(v-.1-wy*.2))*smooth(.1,.45,u);c.steppe=smooth(.3,.8,v-u*.3)*smooth(.45,.58,fbm(qx*2.6+1,qy*2.6+9))*.9;}
  else if(shape==='heartland'){
   c.desert=near(Math.hypot(u+.58,v-.58)+wy*.25,.5);
   c.volcanic=near(Math.hypot((u-.6)*1.3,v+.52+wy*.05),.42);
   c.alpine=Math.max(high,near(Math.hypot(u+.58,(v+.5)*1.2)+wx*.3,.45));
   c.jungle=smooth(.75,1.05,u+v*.9+wx*.4)*(1-high);
   c.forest=patch*(1-c.desert);
  }else if(shape==='province'){
   c.tundra=smooth(-.2,-.55,v+wy*.4);
   c.forest=patch*smooth(-.3,.1,v)*(1-high);
   c.volcanic=near(Math.hypot(u-.58,v+.12+wy*.2),.24);
   c.swamp=near(Math.hypot(u+.62,v+.3+wx*.2),.22)*low*2;
  }else{
   c.steppe=smooth(-.05,-.35,v+wy*.4)*smooth(.25,.5,Math.hypot(u-.62,v+.55));
   c.volcanic=near(Math.hypot(u-.55,v-.5+wx*.2),.38);
   c.swamp=near(Math.hypot((u+.22)*1.1,v-.12),.5)*smooth(84,66,z);
   c.forest=patch*smooth(.1,-.3,u)*(1-c.swamp);
   c.alpine=Math.max(high,near(Math.hypot(u-.62,v+.55)+wx*.2,.4));
  }
  let best=0,bw=0;for(const[k,w]of Object.entries(c))if(w>bw){bw=w;best=Z[k];}
  if(bw>.02){zone[i]=best;weight[i]=Math.min(1,bw);}
 }
 return{zone,weight};
}
