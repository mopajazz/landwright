import{test}from'node:test';
import assert from'node:assert/strict';
import{generate,fitHeightRange}from'../terrain.mjs';
import{flowRoute,accumulate,erode}from'../flow.mjs';
import{startWaters,waterCells}from'../start-waters.mjs';
import{createBasinFill,MAX_WATER_DROPS}from'../water-dropper.mjs';

const SEA=62;
const world=(shape,w=192,h=136,seed=42)=>{const size={w,h},heights=fitHeightRange(generate(size,seed,{shape}));return{size,w,h,heights};};

test('flow routing drains every land cell to the sea or the page edge',()=>{
 const w=24,h=16,z=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)z[y*w+x]=x<3?50:70+x+Math.abs(y-8)*2;
 z[8*w+12]=66;// a pit in the middle, above the sea
 const r=flowRoute(z,{w,h});
 assert.equal(r.count,w*h,'every cell is reached once');
 for(let i=0;i<w*h;i++){let c=i,steps=0;while(r.recv[c]>=0&&steps<w*h){c=r.recv[c];steps++;}const x=c%w,y=(c/w)|0;assert.ok(z[c]<=SEA||x===0||y===0||x===w-1||y===h-1,`cell ${i} ends at an outlet`);}
 assert.ok(r.filled[8*w+12]>z[8*w+12],'the pit is filled to its spill');
 const A=accumulate(r);assert.ok(Math.max(...A)>1);
 const before=z.slice();erode(z,{w,h},{iterations:3,k:.05});
 for(let i=0;i<w*h;i++){if(before[i]<=SEA)assert.equal(z[i],before[i],'the sea floor is left alone');else assert.ok(z[i]<=before[i]+1e-3&&z[i]>SEA,'land only wears down, and stays land');}
});

test('each start gets rivers that run downhill to the sea and lakes that hold water',()=>{
 for(const shape of['heartland','province','tiers','realm','northlands','wester','kingdom','gulf']){
  const{size,w,h,heights}=world(shape),a=heights.slice(),b=heights.slice();
  const one=startWaters(size,42,shape,a),two=startWaters(size,42,shape,b);
  assert.deepEqual(one,two,`${shape} water is deterministic`);assert.deepEqual(a,b);
  assert.ok(one.rivers>=3,`${shape} has rivers (${one.rivers})`);
  assert.ok(one.routes.length>=one.rivers);
  for(const r of one.routes){
   assert.equal(r.type,'river');assert.ok(r.width>=1&&r.points.length>=2);
   for(let k=1;k<r.points.length;k++)assert.ok(r.points[k].level<=r.points[k-1].level+.05,`${shape} river water never climbs`);
   for(const p of r.points)assert.ok(p.x>=0&&p.y>=0&&p.x<=w&&p.y<=h);
  }
  // At least one river reaches the sea (or runs off the page).
  const reach=one.routes.some(r=>{const p=r.points.at(-1),c=Math.min(h-1,Math.round(p.y))*w+Math.min(w-1,Math.round(p.x));return a[c]<=SEA+3||p.x<2||p.y<2||p.x>w-3||p.y>h-3;});
  assert.ok(reach,`${shape} has a river mouth`);
  assert.ok(one.waterDrops.length<=MAX_WATER_DROPS);
  const fill=createBasinFill(size);
  for(const d of one.waterDrops){assert.ok(Number.isInteger(d.cell)&&d.cell>=0&&d.cell<w*h);assert.ok(a[d.cell]<d.level,`${shape} lake bed sits under its water`);assert.ok(fill(a,d.cell,d.level,null),`${shape} lake at ${d.cell} does not leak off the page`);}
  const wet=waterCells(a,size,one);assert.ok(wet.some(v=>v===1)&&wet.some(v=>v===2),`${shape} preview shows lakes and rivers`);
 }
});

test('designed lakes fill, and an inland sea cut off from the ocean is kept wet',()=>{
 for(const[shape,u,v]of[['heartland',.03,.6],['tiers',-.45,-.1]]){
  const{size,w,h,heights}=world(shape,256,181,1),sw=startWaters(size,1,shape,heights),wet=waterCells(heights,size,sw);
  const c=Math.floor((v+1)/2*h)*w+Math.floor((u+1)/2*w);
  let lake=0;for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++)if(wet[c+dy*w+dx]===1)lake++;assert.ok(wet[c]>0&&lake>40,`${shape}'s named lake holds water (${lake})`);assert.ok(heights[c]>SEA,'its bed is above the sea, so it is a lake and not ocean');
 }
 const w=40,h=30,z=new Float32Array(w*h).fill(80);
 for(let y=10;y<20;y++)for(let x=12;x<28;x++)z[y*w+x]=50;
 for(let x=0;x<w;x++){z[x]=40;z[(h-1)*w+x]=40;}
 const sw=startWaters({w,h},1,'kingdom',z);
 assert.ok(sw.waterDrops.some(d=>d.level===SEA&&z[d.cell]<SEA),'the cut-off basin is filled to sea level');
});
