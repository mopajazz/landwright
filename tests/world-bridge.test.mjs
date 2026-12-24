import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {fromStudio,toStudio}=await import('../app/lw/world-bridge.mjs');
const {normalizeProject}=await import('../app/lw/editor.mjs');
const {N,HOME,SEA,OPEN,createWorld,startHeights,landBox}=await import('../app/lw/pocket-world.mjs');
const GRASS=256+128;
const empty=()=>new Float32Array(N*N);
const save=(world,more={})=>JSON.parse(JSON.stringify(toStudio({name:'Test',world,forest:empty(),source:null,...more})));
// A block of land with sloping sides, painted green in the middle.
function island(x0,y0,x1,y1,top=120){
  const world=createWorld();
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const d=Math.min(x-x0,y-y0,x1-x,y1-y);
    world.bed[y*N+x]=Math.min(top,OPEN+2*d);if(d>25)world.paint[y*N+x]=GRASS;
  }
  return world;
}
// A Studio file of any size, with one of everything that can lie on a map.
function studio(w,h,more={}){
  const L=w*h,heights=Array.from({length:L},(_,i)=>70+30*Math.sin((i%w)/9)*Math.cos((i/w|0)/11));
  return {version:11,width:w,height:h,name:'Drawn in Studio',sea:62,floor:20,ceiling:190,heights,paint:Array(L).fill(0),paintColors:Array(3*L).fill(0),paintAlpha:Array(L).fill(0),forest:Array(L).fill(.25),surfaceMaterials:'',
    routes:[{type:'path',width:4,opacity:1,material:2,points:[{x:10,y:12},{x:40,y:30}]}],
    marks:[{type:'mountain',x:20,y:24,size:9}],waterDrops:[{cell:3*w+5,level:80}],pouredWater:[[2*w+7,4],[9*w+1,2]],...more};
}
const close=(a,b,by=1e-3)=>assert.ok(Math.abs(a-b)<=by,`${a} ≈ ${b}`);
const at=(place,x,y)=>(place.y+y)*N+place.x+x;

test('a map no wider than before is saved in the size it always was',()=>{
  const out=save(island(HOME+40,HOME+50,HOME+200,HOME+190));
  assert.equal(out.width,256);assert.equal(out.height,256);assert.equal(out.size,256);
  close(out.heights[120*256+120],120);normalizeProject(out);
});
test('a larger map is saved whole, and hills keep their shape in Studio',()=>{
  const world=island(150,200,530,470),out=save(world),land=landBox(world.bed,SEA);
  assert.ok(out.width<=512&&out.height<=512&&out.width>=land.x1-land.x0&&out.height>=land.y1-land.y0,`${out.width}×${out.height}`);
  assert.equal(out.size,out.width===out.height?out.width:out.size);normalizeProject(out);
  // Studio draws a hill higher on a wider map, so the numbers are lower there.
  close(Math.max(...out.heights),SEA+4+(116-SEA)*256/Math.max(out.width,out.height),.01);
});
for(const [name,world] of [['small',island(HOME+40,HOME+50,HOME+200,HOME+190)],['large',island(150,200,530,470)],['wider than Studio can open',island(60,100,700,600,200)]])test(`a ${name} map comes back as it was`,()=>{
  const back=fromStudio(save(world)),a=landBox(world.bed,SEA),b=landBox(back.world.bed,SEA),dx=b.x0-a.x0,dy=b.y0-a.y0;
  assert.equal(b.x1-b.x0,a.x1-a.x0);assert.equal(b.y1-b.y0,a.y1-a.y0);
  for(let y=a.y0;y<=a.y1;y+=3)for(let x=a.x0;x<=a.x1;x+=3){
    const i=y*N+x,j=(y+dy)*N+x+dx;
    close(back.world.bed[j],world.bed[i],.011);assert.equal(back.world.paint[j],world.paint[i]);
  }
});
test('a map wider than Studio can open is a smaller copy there, all of it',()=>{
  const out=save(island(60,100,700,600,200));
  assert.equal(Math.max(out.width,out.height),512);normalizeProject(out);
  assert.ok(out.heights[(out.height>>1)*out.width+(out.width>>1)]>SEA+20);
  assert.ok(out.heights[0]<SEA&&out.heights.at(-1)<SEA);
});
// Studio draws all land less than 4 above the sea as sand, however wide the map is.
test('flat land stays green in Studio and beaches stay sand, on a map of any width',()=>{
  for(const [x0,y0,x1,y1] of [[HOME+20,HOME+20,HOME+220,HOME+220],[150,200,530,470],[20,60,740,650]]){
    const flat=save(island(x0,y0,x1,y1,71)),middle=(flat.height>>1)*flat.width+(flat.width>>1);
    assert.ok(flat.heights[middle]>=SEA+4,`${flat.width} wide: ${flat.heights[middle]}`);
    const low=save(island(x0,y0,x1,y1,65));close(low.heights[middle],65,.01);
  }
  // The other way round: a beach on a wide Studio map is no higher here.
  const raw=studio(512,512,{heights:Array.from({length:512*512},(_,i)=>i%512<200?65:71)}),{world,place}=fromStudio(raw);
  close(world.bed[at(place,100,100)],65,.01);assert.ok(world.bed[at(place,400,100)]>71);
});
test('a file from Studio that nobody changed is saved again exactly as it was',()=>{
  for(const [w,h] of [[256,256],[200,128],[512,362]]){
    const raw=studio(w,h),source=fromStudio(raw),out=save(source.world,{source});
    assert.equal(out.width,w);assert.equal(out.height,h);
    assert.deepEqual(out.heights,raw.heights);assert.deepEqual(out.routes,raw.routes);assert.deepEqual(out.pouredWater,raw.pouredWater);assert.deepEqual(out.waterDrops,raw.waterDrops);assert.deepEqual(out.marks,raw.marks);assert.deepEqual(out.forest,raw.forest);
  }
});
test('the woods of a Studio file stand where they were',()=>{
  const source=fromStudio(studio(200,128));
  close(source.woods[at(source.place,0,0)],.25);close(source.woods[at(source.place,199,127)],.25);assert.equal(source.woods[at(source.place,200,127)],0);
});
test('land added beside a Studio map takes everything on it along',()=>{
  const raw=studio(256,256),source=fromStudio(raw),world=createWorld();
  world.bed.set(source.world.bed);
  for(let y=300;y<400;y++)for(let x=150;x<290;x++)world.bed[y*N+x]=Math.max(world.bed[y*N+x],90);
  const out=save(world,{source});
  assert.ok(out.width>256);normalizeProject(out);
  const dx=out.routes[0].points[0].x-10,dy=out.routes[0].points[0].y-12,f=256/Math.max(out.width,out.height);
  assert.ok(dx>=100&&dy>=0,`${dx},${dy}`);
  assert.deepEqual(out.marks[0],{...raw.marks[0],x:20+dx,y:24+dy});
  assert.equal(out.waterDrops[0].cell,(3+dy)*out.width+5+dx);close(out.waterDrops[0].level,SEA+4+(76-SEA)*f);
  assert.equal(out.pouredWater[1][0],(9+dy)*out.width+1+dx);
  const h=raw.heights[50*256+60];assert.ok(h>SEA+4);close(out.heights[(50+dy)*out.width+60+dx],SEA+4+(h-SEA-4)*f,.01);
});
test('high peaks on a large Studio map are not cut off',()=>{
  const raw=studio(512,512,{routes:[],marks:[],waterDrops:[],pouredWater:[]});raw.heights[200*512+200]=240;raw.heights[200*512+201]=239;
  const source=fromStudio(raw),i=at(source.place,200,200);
  assert.ok(source.world.bed[i]<=255&&source.world.bed[i]>source.world.bed[i+1]);
  assert.deepEqual(save(source.world,{source}).heights,raw.heights);
});
test('a new limit set here reaches the file, an old one is left alone',()=>{
  const source=fromStudio(studio(256,256));
  assert.equal(save(source.world,{source}).floor,20);
  source.floor=30;source.ceiling=200;
  const out=save(source.world,{source});assert.equal(out.floor,30);assert.equal(out.ceiling,200);
});
test('anything that is no map is refused in plain words',()=>{
  for(const bad of [null,{},{version:11,width:9999,height:4}])assert.throws(()=>fromStudio(bad),/isn’t a Landwright map/);
  const torn=save(island(60,100,700,600,200));torn.pocket.blocks[0][1]='AAAA';assert.throws(()=>fromStudio(torn),/isn’t a Landwright map/);
});
