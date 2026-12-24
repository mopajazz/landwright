import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {coastAround,placeMap,REACH}=await import('../app/lw/pocket-surround.mjs');
const {N:WIDE,HOME,landBox}=await import('../app/lw/pocket-world.mjs');
const N=256,L=N*N,SEA=62,OPEN=SEA-18;
const map=height=>Float32Array.from({length:L},(_,i)=>height(i%N,i>>8));
const around=ground=>({height:coastAround(ground,{w:N,h:N},SEA)});
// Walk straight out from a point on the left edge.
const out=(s,y)=>Array.from({length:REACH},(_,d)=>s.height(-d,y));

test('beyond an all-water map there is only more open sea',()=>{
  const s=around(map(()=>OPEN));
  for(let y=-REACH;y<N+REACH-1;y+=5)for(let x=-REACH;x<N+REACH-1;x+=5)if(x<0||y<0||x>255||y>255)assert.ok(Math.abs(s.height(x,y)-OPEN)<.01,`${x},${y}: ${s.height(x,y)}`);
});
test('land that meets the edge carries on to a beach, shallows and open sea',()=>{
  const s=around(map(()=>71));
  for(const y of [20,90,128,200]){
    const h=out(s,y),shore=h.findIndex(v=>v<SEA);
    assert.equal(h[0],71);
    assert.ok(shore>=6&&shore<=40,`shore ${shore} cells out`);
    assert.ok(h.filter(v=>v>SEA&&v<SEA+4).length>=2,'beach');
    assert.ok(h.filter(v=>v<SEA&&v>SEA-9).length>=4,'shallows');
    for(let d=1;d<h.length;d++)assert.ok(Math.abs(h[d]-h[d-1])<4,`no cliff at ${d}: ${h[d-1]} to ${h[d]}`);
  }
});
test('the new coast wanders instead of following the square',()=>{
  const s=around(map(()=>71)),shores=[];
  for(let y=30;y<226;y+=4)shores.push(out(s,y).findIndex(v=>v<SEA));
  assert.ok(Math.max(...shores)-Math.min(...shores)>=6,`${Math.min(...shores)} to ${Math.max(...shores)}`);
});
test('a mountain cut by the edge falls away to the sea, never above its own height',()=>{
  const s=around(map((x,y)=>71+90*Math.exp(-((x-4)**2+(y-128)**2)/900)));
  const h=out(s,128);
  assert.ok(h[0]>150);assert.ok(h.every(v=>v<=h[0]+.01));
  assert.ok(h.some(v=>v<SEA));assert.ok(Math.max(...h.map((v,d)=>d?h[d-1]-v:0))<9);
});
test('it meets the map exactly, all the way round',()=>{
  const height=(x,y)=>62+14*Math.sin(x/17)+11*Math.cos(y/13),s=around(map(height));
  for(let t=0;t<255;t+=3)for(const [x,y,u,v] of [[t,0,t,-1],[255,t,256,t],[t,255,t,256],[0,t,-1,t]]){
    assert.equal(s.height(x,y),Math.fround(height(x,y)));
    assert.ok(Math.abs(s.height(u,v)-height(x,y))<3,`${u},${v}: ${s.height(u,v)} next to ${height(x,y)}`);
  }
});
test('the outermost ring is always open sea, whatever is on the map',()=>{
  for(const h of [()=>190,()=>20,(x,y)=>x>y?150:30]){
    const s=around(map(h));
    for(let t=-REACH;t<N+REACH-1;t+=7)for(const [x,y] of [[t,-REACH],[t,N+REACH-1],[-REACH,t],[N+REACH-1,t]])assert.ok(Math.abs(s.height(x,y)-OPEN)<.01);
  }
});
// How far land reaches out from the left edge, at its farthest.
const farthest=s=>{let far=0;for(let y=30;y<226;y++){let d=0;while(d<REACH-1&&s.height(-d-1,y)>SEA)d++;far=Math.max(far,d)}return far};
test('a sliver of land left along the edge does not grow an island outside the map',()=>{
  for(const wide of [1,2,3]){
    const s=around(map(x=>x<wide?71:48));
    assert.ok(farthest(s)<=wide,`${wide} inside, ${farthest(s)} outside`);
    for(const y of [60,128,200])assert.ok(s.height(-20,y)<SEA-9,`deep water soon after, not a shelf: ${s.height(-20,y)}`);
  }
});
test('land runs on past the edge about as far as there is land behind it, at most',()=>{
  const reach=[4,8,16,60].map(wide=>farthest(around(map(x=>x<wide?71:48))));
  [4,8,16].forEach((wide,i)=>assert.ok(reach[i]<=wide+6,`${wide} inside, ${reach[i]} outside`));
  assert.ok(reach[3]>=18);for(let i=1;i<4;i++)assert.ok(reach[i]>reach[i-1],String(reach));
});
test('the map itself is only read',()=>{
  const ground=map((x,y)=>60+x/20),copy=ground.slice();around(ground);assert.deepEqual(ground,copy);
});
const old=(height,paint=()=>0)=>({h:map(height),p:map(paint),base:new Uint32Array(L),alpha:new Uint8Array(L).fill(255),extra:new Map()});
const at=(x,y)=>(y+HOME)*WIDE+x+HOME;
test('a map from before lies unchanged in the middle, and its coast is now real land around it',()=>{
  const height=(x,y)=>71+Math.max(0,60-Math.hypot(x-40,y-200)),before=old(height,(x,y)=>x>250?1*256+200:0);
  before.base[300]=77;before.alpha[300]=140;before.extra.set(300,[5,6]);
  const world=placeMap(before,{w:N,h:N},SEA),s=around(before.h);
  for(let i=0;i<L;i+=37)assert.equal(world.bed[at(i%N,i>>8)],before.h[i]);
  assert.equal(world.base[at(44,1)],77);assert.equal(world.cover[at(44,1)],140);assert.deepEqual(world.extra.get(at(44,1)),[5,6]);
  for(const [x,y] of [[-1,30],[-20,200],[262,90],[128,-12],[290,270]])assert.ok(Math.abs(world.bed[at(x,y)]-s.height(x,y))<.01,`${x},${y}`);
  const box=landBox(world.bed,SEA);assert.ok(box.x0<HOME&&box.x1>HOME+255&&box.x0>HOME-REACH&&box.x1<HOME+255+REACH);
  assert.equal(world.bed[0],OPEN);
});
test('paint that reached the edge carries on over the new coast and gives way to the beach',()=>{
  const world=placeMap(old(()=>71,(x,y)=>y>100&&y<160?4*256+200:0),{w:N,h:N},SEA);
  assert.equal(world.paint[at(-2,130)],4*256+200);assert.ok(world.cover[at(-2,130)]>200);
  assert.equal(world.paint[at(-2,40)],0);
  for(let y=100;y<160;y+=3)for(let d=1;d<REACH;d++)if(world.bed[at(-d,y)]<SEA+1)assert.equal(world.paint[at(-d,y)],0);
});
test('maps of other shapes are placed in the middle too',()=>{
  const w=200,h=120,world=placeMap({h:new Float32Array(w*h).fill(80),p:new Float32Array(w*h),base:new Uint32Array(w*h),alpha:new Uint8Array(w*h).fill(255),extra:new Map()},{w,h},SEA),{x0,y0,x1,y1}=landBox(world.bed,SEA);
  assert.ok(Math.abs((x0+x1)/2-384)<16&&Math.abs((y0+y1)/2-384)<16);assert.ok(x1-x0>w&&x1-x0<w+90&&y1-y0>h&&y1-y0<h+90);
});

test('deep water that reaches the edge carries on without a step, also beside land',()=>{
 const w=128,h=128,ground=new Float32Array(w*h).fill(30);for(let y=0;y<h;y++)for(let x=0;x<56;x++)ground[y*w+x]=75
 const at=coastAround(ground,{w,h},62);let edge=0,most=0
 for(let x=60;x<w;x++)for(let y=h-1;y<h+20;y++){const step=Math.abs(at(x,y+1)-at(x,y));most=Math.max(most,step);if(y<h+3)edge=Math.max(edge,step)}
 assert.ok(edge<2,`a step of ${edge.toFixed(1)} at the edge`);assert.ok(most<6,`a step of ${most.toFixed(1)}`)
})

test('deep water around a map does not end in a square',()=>{
 const w=256,h=256,at=coastAround(new Float32Array(w*h).fill(30),{w,h},62),ends=[]
 for(let x=20;x<w-20;x++){let d=1;while(at(x,h-1+d)<37)d++;ends.push(d)}
 assert.ok(Math.max(...ends)-Math.min(...ends)>=8,`${Math.min(...ends)} to ${Math.max(...ends)}`)
})
