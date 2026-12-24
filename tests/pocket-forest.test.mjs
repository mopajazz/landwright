import test from 'node:test';
import assert from 'node:assert/strict';
import {createForest,mapBeds,PLANT,TREE,FIR,SHRUB,TUFT} from '../app/lw/pocket-forest.mjs';
const N=256,L=N*N,SEA=62;
// The renderer's two ground arrays: height, light, growth, slope / material, variant, zone, habitat.
function land(growth=()=>0,height=()=>90,zone=()=>0){
  const ground=new Float32Array(L*4),cover=new Uint8Array(L*4);
  for(let i=0;i<L;i++){const x=i%N,y=i>>8;ground.set([height(x,y),.92,growth(x,y),0],i*4);cover[i*4+2]=zone(x,y);cover[i*4+3]=150}
  return {ground,cover};
}
const all={x0:0,y0:0,x1:N-1,y1:N-1};
const wood=(cx,cy,r,d=.6)=>(x,y)=>Math.hypot(x-cx,y-cy)<r?d:0;
function grow(field,forest=createForest(mapBeds(N))){const changed=forest.grow(field.ground,field.cover,SEA,all);return {forest,changed}}
const plants=f=>f.beds.flatMap((_,b)=>Array.from({length:f.end[b]-f.start[b]},(_,k)=>{const i=f.start[b]+k;return {x:f.data[i*PLANT],y:f.data[i*PLANT+1],size:f.data[i*PLANT+2],kind:f.bytes[i*PLANT*4+17]}}));
const trees=f=>plants(f).filter(p=>p.kind===TREE||p.kind===FIR);
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;

test('a map without woodland has no plants and no shade',()=>{
  const {forest,changed}=grow(land());
  assert.equal(forest.count,0);assert.equal(changed,null);assert.ok(forest.shade.every(v=>v===0));
});
test('trees stand only where woodland is, and always in the same places',()=>{
  const a=grow(land(wood(100,100,30))).forest,b=grow(land(wood(100,100,30))).forest;
  assert.ok(trees(a).length>800,`${trees(a).length} trees`);
  assert.deepEqual(plants(a),plants(b));
  for(const p of plants(a))assert.ok(Math.hypot(p.x-100,p.y-100)<31);
});
test('planting one wood never moves another',()=>{
  const one=grow(land(wood(60,60,25))).forest;
  const both=grow(land((x,y)=>wood(60,60,25)(x,y)||wood(190,180,25)(x,y))).forest;
  assert.deepEqual(plants(both).filter(p=>p.x<100),plants(one));
});
test('a wood is tallest inside and lower at its edge, with undergrowth between the trees',()=>{
  const {forest}=grow(land(wood(128,128,50)));
  const at=(a,b)=>mean(trees(forest).filter(p=>{const d=Math.hypot(p.x-128,p.y-128);return d>=a&&d<b}).map(p=>p.size));
  assert.ok(at(0,40)>1.25*at(48,51),`inside ${at(0,40)}, edge ${at(48,51)}`);
  const shrubs=plants(forest).filter(p=>p.kind===SHRUB);
  assert.ok(shrubs.length>trees(forest).length*.12,`${shrubs.length} shrubs, ${trees(forest).length} trees`);
  assert.ok(mean(shrubs.map(p=>p.size))<.6*at(0,40));
});
test('nothing grows in the sea',()=>{
  const {forest}=grow(land(()=>.7,x=>x<128?50:90));
  assert.ok(forest.count>0);for(const p of plants(forest))assert.ok(p.x>126.5);
});
test('high ground carries more firs than the lowlands; jungle has none',()=>{
  const share=f=>{const t=trees(f);return t.filter(p=>p.kind===FIR).length/t.length};
  const low=share(grow(land(()=>.6,()=>72)).forest),high=share(grow(land(()=>.6,()=>140)).forest);
  assert.ok(low<.35&&high>low+.25,`low ${low}, high ${high}`);
  assert.equal(share(grow(land(()=>.6,()=>140,()=>1)).forest),0);
});
test('painted grass still grows tufts',()=>{
  const {forest}=grow(land((x,y)=>Math.hypot(x-50,y-50)<20?-1.6:0));
  assert.ok(forest.count>400);assert.ok(plants(forest).every(p=>p.kind===TUFT));
  assert.ok(forest.shade.every(v=>v===0),'grass casts no tree shade');
});
test('the ground is shaded beneath a wood and on the side away from the sun',()=>{
  const {forest}=grow(land(wood(128,128,12)));
  const shade=(x,y)=>forest.shadeAt(x,y);
  const patch=(cx,cy)=>{let sun=0,floor=0;for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){const s=shade(cx+x,cy+y);sun+=s.shadow/25;floor+=s.floor/25}return {sun,floor}};
  assert.ok(patch(128,128).floor>.35,`floor ${patch(128,128).floor}`);
  assert.ok(patch(128,128).sun>.3);
  // The sun is up and to the left, so every tree darkens the ground down and to the right of it.
  const single=grow(land((x,y)=>x%14===7&&y%14===7?.9:0)).forest,lone=trees(single);
  const side=k=>mean(lone.map(p=>single.shadeAt(p.x+k*.55*p.size,p.y+k*.24*p.size).shadow));
  assert.ok(lone.length>100&&side(1)>.4&&side(-1)<.12,`${lone.length} trees: ${side(1)} away from the sun, ${side(-1)} towards it`);
  assert.equal(shade(200,200).shadow,0);assert.equal(shade(200,200).floor,0);
});
test('touching up part of a wood gives the same ground as growing it all at once',()=>{
  const forest=createForest(mapBeds(N)),before=land(wood(90,90,30)),after=land((x,y)=>wood(90,90,30)(x,y)&&!wood(100,95,10)(x,y)?.6:0);
  grow(before,forest);
  const changed=forest.grow(after.ground,after.cover,SEA,{x0:88,y0:83,x1:112,y1:107});
  const fresh=grow(after).forest;
  assert.deepEqual(plants(forest),plants(fresh));assert.deepEqual(forest.shade,fresh.shade);
  assert.ok(changed.every(area=>area.x1-area.x0<90&&area.x0>40&&area.y1<140),'only the part that changed is redrawn');
  assert.equal(forest.count,plants(forest).length);
});
test('deep inside a wood the canopy closes, so there is less undergrowth than at the edge',()=>{
  const {forest}=grow(land(wood(128,128,50)));
  const share=(a,b)=>{const p=plants(forest).filter(q=>{const d=Math.hypot(q.x-128,q.y-128);return d>=a&&d<b});return p.filter(q=>q.kind===SHRUB).length/p.length};
  assert.ok(share(46,51)>1.8*share(0,38),`edge ${share(46,51)}, inside ${share(0,38)}`);
});
test('a large change grows a few patches at a time and ends up the same as all at once',()=>{
  const slow=createForest(mapBeds(N)),field=land(wood(90,90,60));let steps=1;
  slow.grow(field.ground,field.cover,SEA,all,2);
  while(slow.waiting){slow.grow(field.ground,field.cover,SEA,null,2);steps++}
  assert.ok(steps>=8,`${steps} steps`);
  const at=grow(field).forest;
  assert.deepEqual(plants(slow),plants(at));assert.deepEqual(slow.shade,at.shade);
});
test('a wood of an earlier map stands tree by tree where it was, on the larger map',()=>{
  const n=512,origin=128,before=land(wood(90,90,30)),ground=new Float32Array(n*n*4),cover=new Uint8Array(n*n*4);
  for(let y=0;y<N;y++){ground.set(before.ground.subarray(y*N*4,(y+1)*N*4),((y+origin)*n+origin)*4);cover.set(before.cover.subarray(y*N*4,(y+1)*N*4),((y+origin)*n+origin)*4)}
  const large=createForest(mapBeds(n),n,origin);large.grow(ground,cover,SEA,{x0:0,y0:0,x1:n-1,y1:n-1});
  const was=plants(grow(before).forest),is=plants(large);
  assert.equal(is.length,was.length);
  for(const p of was)assert.ok(is.some(q=>Math.abs(q.x-origin-p.x)<.001&&Math.abs(q.y-origin-p.y)<.001&&Math.abs(q.size-p.size)<.001&&q.kind===p.kind),JSON.stringify(p));
  assert.deepEqual(large.shadeAt(origin+90,origin+90),grow(before).forest.shadeAt(90,90));
});
test('the floor of a wood is dark inside and fades into open ground',()=>{
  const {forest}=grow(land(wood(128,128,40)));
  // Averaged all the way round, so single trees do not matter.
  const floor=r=>{let sum=0;for(let k=0;k<360;k++)sum+=forest.shadeAt(128+r*Math.cos(k/57.3),128+r*Math.sin(k/57.3)).floor;return sum/360};
  assert.ok(floor(25)>.8,`inside ${floor(25)}`);
  const steps=[34,36,38,40,42,44].map(floor);
  for(let k=1;k<steps.length;k++)assert.ok(steps[k]<steps[k-1]+.02,`fades steadily: ${steps}`);
  assert.ok(steps[3]>.12&&steps[3]<.7,`edge ${steps[3]}`);
  assert.ok(floor(47)<.02,`outside ${floor(47)}`);
});
test('the edge of a broad wood is ragged, but something grows wherever it was painted',()=>{
  const {forest}=grow(land(wood(128,128,34)));
  // How far out the trees reach, all the way round.
  const reach=Array(36).fill(0),any=Array(36).fill(0);
  for(const p of plants(forest)){const k=Math.floor((Math.atan2(p.y-128,p.x-128)/Math.PI+1)*18)%36,d=Math.hypot(p.x-128,p.y-128);if(p.kind!==SHRUB)reach[k]=Math.max(reach[k],d);any[k]=Math.max(any[k],d)}
  assert.ok(Math.max(...reach)-Math.min(...reach)>1.5,`trees reach ${Math.min(...reach).toFixed(1)} to ${Math.max(...reach).toFixed(1)}`);
  assert.ok(Math.min(...reach)>28,'and never step back far');
  assert.ok(mean(any)>32,`plants reach ${mean(any).toFixed(1)}`);
});
test('a thin row of trees and a painted biome keep their edges',()=>{
  const row=grow(land((x,y)=>Math.abs(y-100)<2&&x>40&&x<200?.6:0)).forest,gaps=[];
  const along=trees(row).map(p=>p.x).sort((a,b)=>a-b);for(let k=1;k<along.length;k++)gaps.push(along[k]-along[k-1]);
  assert.ok(Math.max(...gaps)<4,`widest gap ${Math.max(...gaps).toFixed(1)}`);
  const count=zone=>trees(grow(land(wood(128,128,30),()=>90,()=>zone)).forest).filter(p=>Math.hypot(p.x-128,p.y-128)>27).length;
  assert.ok(count(1)>1.25*count(0),`jungle ${count(1)}, plain ${count(0)}`);
});
test('repeating the same ground reports no change',()=>{
  const forest=createForest(mapBeds(N)),field=land(wood(90,90,30));
  assert.ok(grow(field,forest).changed);assert.equal(grow(field,forest).changed,null);
});
