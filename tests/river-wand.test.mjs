import {test} from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {wandDab}=await import('../app/lw/river-wand.mjs');
const {erodeField,settleSuspended}=await import('../app/lw/erosion.mjs');
const {createWaterField,WET}=await import('../app/lw/water-field.mjs');
// The app's water: one field with the sea held at the map edge.
const waterFor=(h,n)=>{const f=createWaterField(n,{sea:62});f.fillSea(h);return f;};

// a slope falling east into the sea at x≈105
const slope=n=>{const h=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)h[y*n+x]=120-x*.55;return h;};
function draw(h,n,{from=10,to=60,y=64,erode=true,depth=.75}={}){
 const poured=waterFor(h,n),stroke={pre:h.slice(),reach:new Float32Array(n*n)};
 for(let x=from;x<=to;x++){wandDab(h,poured.depth,n,x,y,3,{depth,flow:60,stroke,floor:20,ceiling:190});poured.wake(x-4,y-4,x+4,y+4);for(let s=0;s<3;s++){poured.step(h);if(erode)erodeField(h,poured,n,{floor:20,ceiling:190,sea:62,region:{x0:0,y0:0,x1:n-1,y1:n-1}});}}
 // the water keeps running after release while the edit window is open
 for(let k=0;k<200;k++){poured.step(h);if(erode)erodeField(h,poured,n,{floor:20,ceiling:190,sea:62,region:{x0:0,y0:0,x1:n-1,y1:n-1}});}
 settleSuspended(h,poured,{ceiling:190,sea:62});return {poured,stroke};
}

test('a dab carves a bounded groove and releases water at the brush',()=>{const n=64,h=new Float32Array(n*n).fill(80),poured=createWaterField(n),stroke={pre:h.slice(),reach:new Float32Array(n*n),sediment:new Float32Array(n*n)};
 for(let k=0;k<200;k++)wandDab(h,poured.depth,n,32,32,4,{depth:.75,stroke,floor:20,ceiling:190});
 let deepest=0;for(const v of h)deepest=Math.max(deepest,80-v);assert.ok(Math.abs(deepest-.75)<1e-6,'held carving stops at the per-stroke depth');
 assert.ok(poured.depth[32*n+32]>0);
 const dry=createWaterField(n);wandDab(h,dry.depth,n,32,32,4,{flow:0,stroke,floor:20,ceiling:190});assert.equal(dry.depth[32*n+32],0,'Water 0% carves without adding water');});

test('flowing water deepens the drawn channel and carries sediment to a delta at the coast',()=>{const n=128,base=slope(n);
 const eroded=base.slice();draw(eroded,n);const carvedOnly=base.slice();draw(carvedOnly,n,{erode:false});
 const along=(h,x0,x1)=>{let s=0;for(let x=x0;x<=x1;x++)s+=base[64*n+x]-h[64*n+x];return s;};
 assert.ok(along(eroded,15,55)>along(carvedOnly,15,55)+1,'erosion deepens the channel beyond the brush cut');
 let delta=0;for(let x=95;x<115;x++)for(let y=58;y<=70;y++)delta=Math.max(delta,eroded[y*n+x]-base[y*n+x]);assert.ok(delta>.3,'sediment builds up where the river meets the sea');
 for(let x=95;x<115;x++)for(let y=58;y<=70;y++)if(base[y*n+x]<62)assert.ok(eroded[y*n+x]<=62-.2+1e-4||eroded[y*n+x]<=base[y*n+x]+1e-6,'deltas stay just below sea level');
 // dry land away from the river is untouched; the river's sediment plume may
 // spread along the shore under water, as a delta fan does
 let farthest=0;for(let y=0;y<40;y++)for(let x=0;x<n;x++)if(base[y*n+x]>=63)farthest=Math.max(farthest,Math.abs(eroded[y*n+x]-base[y*n+x]));
 assert.ok(farthest<1e-3,`dry land away from the river changed by ${farthest}`);});

test('rivers run out: water reaching the sea joins it, and water reaching a dry edge leaves the map',()=>{const n=32,sea=createWaterField(n,{sea:62}),deep=new Float32Array(n*n).fill(40);sea.fillSea(deep);sea.add(16*n+16,30);for(let k=0;k<800&&sea.awake;k++)sea.step(deep);
 for(let i=0;i<n*n;i++)assert.ok(Math.abs(deep[i]+sea.depth[i]-62)<.05,'the sea is back at sea level');
 const land=new Float32Array(n*n).fill(80),dry=createWaterField(n,{sea:62});for(let i=0;i<n*n;i++)dry.add(i,1);const before=dry.volume();for(let k=0;k<400;k++)dry.step(land);assert.ok(dry.volume()<before*.5,'flat land drains off the map edge');
 const box=new Float32Array(n*n).fill(80);for(let y=8;y<24;y++)for(let x=8;x<24;x++)box[y*n+x]=60;const held=createWaterField(n,{sea:62});held.add(16*n+16,40);for(let k=0;k<600;k++)held.step(box);assert.ok(Math.abs(held.volume()-40)<.01,'water in a closed basin stays (to Float32 rounding)');});

test('the channel is graded downhill along the stroke, through a rise, but holding still does not dig',()=>{
 const n=96,h=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)h[y*n+x]=100-x*.3+(x>40&&x<48?3:0);// a slope with a 3-block ridge across it
 const water=new Float32Array(n*n),stroke={pre:h.slice(),reach:new Float32Array(n*n),sediment:new Float32Array(n*n)};
 for(let x=10;x<=80;x++)wandDab(h,water,n,x,48,3,{depth:1,flow:0,stroke,floor:20,ceiling:190});
 for(let x=11;x<=80;x++)assert.ok(h[48*n+x]<=h[48*n+x-1]+1e-6,`bed never rises along the stroke (x=${x})`);
 const still=new Float32Array(n*n).fill(80),s2={pre:still.slice(),reach:new Float32Array(n*n),sediment:new Float32Array(n*n)};
 for(let k=0;k<300;k++)wandDab(still,new Float32Array(n*n),n,48,48,3,{depth:1,flow:0,stroke:s2,floor:20,ceiling:190});
 let deepest=0;for(const v of still)deepest=Math.max(deepest,80-v);assert.ok(deepest<=1+1e-6,`holding still stays within the carve depth (${deepest})`);});

test('a spring from an older map runs out instead of continuously filling a closed basin',async()=>{
 const {feedSprings,springSupply}=await import('../app/lw/river-wand.mjs');
 const water=new Float64Array(64), springs=[{cell:27,rate:100,remaining:springSupply(100)}], add=(i,v)=>{water[i]+=v;};
 const supply=springs[0].remaining;
 assert.ok(supply>0&&supply<=2);
 for(let i=0;i<1000;i++)feedSprings(add,springs);
 assert.ok(Math.abs(water[27]-supply)<1e-9);
 assert.equal(feedSprings(add,springs),false);
});


const {feedTrail,STROKE_WATER}=await import('../app/lw/river-wand.mjs');
// A short mountain creek beside a meadow, separated by a low bank, driven the
// way the app drives it: dabs while dragging, simulation ticks of three flow
// steps, trail water while held, and a short-lived spring after release.
function creekWorld(n=128){const h=new Float32Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){let v;
  if(x<62)v=130-x*.5;                    // mountain slope falling west → east
  else if(x<=63)v=130-61*.5+.6;          // a low lip at the foot of the slope
  else v=130-61*.5-1;                    // the meadow: flat, a block below the slope's foot
  h[y*n+x]=v;}return h;}
// One simulation tick (about 90 ms): trail water while the stroke is held, the
// creek's source once it exists, three flow steps with erosion while editing.
const CREEK_FLOW=.06,everywhere=n=>({x0:0,y0:0,x1:n-1,y1:n-1});
function tick(h,poured,n,{stroke=null,creekHead=-1,erode=false}={}){if(stroke)feedTrail((i,v)=>poured.add(i,v),stroke.trail,STROKE_WATER);if(creekHead>=0)poured.add(creekHead,CREEK_FLOW);
 for(let s=0;s<3;s++){poured.step(h);if(erode)erodeField(h,poured,n,{floor:20,ceiling:190,region:everywhere(n)});}}
function drawCreek(h,n,poured){const stroke={pre:h.slice(),reach:new Float32Array(n*n),trail:[]};
 for(let x=10;x<=60;x++){wandDab(h,poured.depth,n,x,56,3,{depth:1.5,flow:STROKE_WATER,stroke,floor:20,ceiling:190});poured.wake(x-4,52,x+4,60);const c=56*n+x;if(!stroke.trail.includes(c))stroke.trail.push(c);if(x%3===0)tick(h,poured,n,{stroke,erode:true});}
 return stroke;}
const wetIn=(poured,n,x0,x1,y0,y1,t=WET)=>{let c=0;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(poured.depth[y*n+x]>t)c++;return c;};

test('a creek keeps running down its channel; flooding the meadow beyond a low lip takes a deliberate pour',()=>{
 const n=128,h=creekWorld(n),before=h.slice(),poured=createWaterField(n,{sea:62});const stroke=drawCreek(h,n,poured);
 // readable: the channel is cut along the stroke and carries water at release
 let cut=0;for(let x=12;x<=58;x++)if(before[56*n+x]-h[56*n+x]>.5)cut++;assert.ok(cut>=40,`channel cut along the stroke (${cut}/47)`);
 assert.ok(wetIn(poured,n,10,70,54,58)>=20,'water shows the channel');
 // the creek is a source that never runs dry: its water stays in the channel at first...
 const head=stroke.trail[0];
 for(let k=0;k<20;k++)tick(h,poured,n,{creekHead:head});
 assert.ok(wetIn(poured,n,10,60,54,58)>=30,'the creek runs down its channel');
 assert.equal(wetIn(poured,n,70,110,40,72),0,'the meadow is still dry a moment later');
 // ...and keeps running: it fills the foot of the slope, which drains off the map edges
 for(let k=0;k<600;k++)tick(h,poured,n,{creekHead:head});
 assert.ok(wetIn(poured,n,58,61,0,127)>60,'the creek keeps flowing along the foot of the slope');
 assert.ok(wetIn(poured,n,10,60,54,58)>=30,'and down its channel');
 // a deliberate pour with the droplet tops the lip and floods the meadow
 for(let k=0;k<300;k++){poured.add(56*n+20,1.2);tick(h,poured,n,{creekHead:head});}
 assert.ok(wetIn(poured,n,66,110,40,72)>50,`a deliberate pour floods the meadow (${wetIn(poured,n,66,110,40,72)})`);
 // without erosion (outside an edit) the running water never changes the bed
 const bed=h.slice();for(let k=0;k<200;k++)tick(h,poured,n,{creekHead:head});assert.deepEqual(h,bed);});

const {creekRoute,CREEK_FILL}=await import('../app/lw/river-wand.mjs');
test('the creek a stroke leaves is continuous and runs downhill, even past a bump in the bed',()=>{
 const n=64,h=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)h[y*n+x]=100-x*.4;
 h[32*n+20]-=1.5;h[32*n+30]+=1;// a scour, then a bump of settled sediment
 const trail=[];for(let x=5;x<=55;x++)trail.push(32*n+x);
 const creek=creekRoute(trail,h,n,{diameter:6,depth:1.5});
 assert.equal(creek.type,'river');assert.ok(creek.width>=2&&creek.width<=32);
 for(let i=1;i<creek.points.length;i++)assert.ok(creek.points[i].level<=creek.points[i-1].level,'never rises');
 for(const p of creek.points)assert.ok(p.level>h[p.y*n+p.x]+.01,`water shows at every point (x=${p.x})`);
 for(const p of creek.points)assert.ok(p.level<=h[p.y*n+p.x]+CREEK_FILL+.05,'and stays a thin film (feathered trims can lower a neighbor by a few hundredths)');});
