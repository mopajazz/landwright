import {dims} from './grid.mjs?v=2.18.0';
import{brushWeight}from'./brushes.mjs?v=2.18.0';
import{verticalScale}from'./terrain3d.mjs?v=2.18.0';
export function generate(n,seed=42,{shape="island",relief=1}={}){const{w:gw,h:gh}=dims(n),L=Math.max(gw,gh);if(shape==='flat')return new Float32Array(gw*gh).fill(80);let hash=(x,y)=>{let v=Math.sin(x*127.1+y*311.7+seed*0.79)*43758.5453;return v-Math.floor(v)};let noise=(x,y)=>{let a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;u=u*u*(3-2*u);v=v*v*(3-2*v);return (hash(a,b)*(1-u)+hash(a+1,b)*u)*(1-v)+(hash(a,b+1)*(1-u)+hash(a+1,b+1)*u)*v};if(REGIONS.has(shape))return region(gw,gh,seed,shape,relief,noise);let data=new Float32Array(gw*gh);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let u=x/gw*2-1,v=y/gh*2-1;let angle=Math.atan2(v,u),radius=Math.hypot(u*1.04,v);let coast=.74+.09*Math.sin(angle*3+1)+.05*Math.sin(angle*7);let f=noise(x/L*4,y/L*4)*.55+noise(x/L*9,y/L*9)*.27+noise(x/L*22,y/L*22)*.12+noise(x/L*60,y/L*60)*.06;let mask=coast-radius;
if(shape==='continent')mask=.85-Math.hypot(u*.72+.13,v*.91)+.12*Math.sin(v*7+u*3);
if(shape==='atoll')mask=.16-Math.abs(radius-(.55+.04*Math.sin(angle*5)));
let z=62+mask*155+(f-.48)*155;
if(shape==='atoll')z=62+mask*250+(f-.48)*60;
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
const REGIONS=new Set(['kingdom','northlands','gulf']);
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
  }else{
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
