import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {fromStudio,toStudio}=await import('../app/lw/world-bridge.mjs');
const {normalizeProject}=await import('../app/lw/editor.mjs');
const {N,HOME,SEA,OPEN,createWorld,startHeights,landBox,usedBlocks,encodeBlock}=await import('../app/lw/pocket-world.mjs');
const {placeProject,cutProject}=await import('../app/lw/studio-world.mjs');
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
test('a larger map is saved whole, and lies in Studio just where it lies here',()=>{
  const world=island(60,100,700,600,200),out=save(world);normalizeProject(out);
  assert.equal(out.pocket,undefined);assert.deepEqual(out.world.home,{x:HOME,y:HOME,w:256,h:256});assert.equal(out.world.open,OPEN);
  const there=placeProject(normalizeProject(out));
  for(let i=0;i<N*N;i+=7)close(there.heights[i],world.bed[i]);
  assert.equal(there.paint[300*N+300],1);assert.equal(there.paint[30*N+30],0);assert.equal(there.beyond,true);
});
for(const [name,world] of [['small',island(HOME+40,HOME+50,HOME+200,HOME+190)],['large',island(150,200,530,470)],['very large',island(20,40,740,730,200)]])test(`a ${name} map comes back as it was`,()=>{
  const back=fromStudio(save(world));
  for(let i=0;i<N*N;i++){if(Math.abs(back.world.bed[i]-world.bed[i])>1e-4||back.world.paint[i]!==world.paint[i])assert.fail(`${i%N},${i/N|0}: ${back.world.bed[i]} for ${world.bed[i]}`)}
});
test('a map that grew in Studio comes back from here just as it was',()=>{
  for(const size of [[256,256],[512,362]]){
    const there=placeProject(normalizeProject(studio(...size))),{home}=there;
    for(let y=60;y<150;y++)for(let x=120;x<320;x++){const i=y*N+x;there.heights[i]=64+(x+y)%60;there.paint[i]=1;there.paintAlpha[i]=1;there.forest[i]=.5;for(let k=0;k<3;k++)there.paintColors[3*i+k]=90+k}
    there.beyond=true;const raw=JSON.parse(JSON.stringify({...cutProject(there),name:'Grown'})),source=fromStudio(raw),out=save(source.world,{source});
    for(const key of ['width','height','world','heights','paint','paintColors','paintAlpha','forest','surfaceMaterials','routes','marks','waterDrops','pouredWater','sea','floor','ceiling'])assert.deepEqual(out[key],raw[key],key);
    // One hill raised here, and nothing else is different there.
    const world=createWorld();for(const layer of ['bed','paint','base','cover'])world[layer].set(source.world[layer]);for(const [i,v] of source.world.extra)world.extra.set(i,v);
    const at=(home.y+40)*N+home.x+50;world.bed[at]+=10;const next=save(world,{source}),j=(home.y+40-out.world.y)*out.width+home.x+50-out.world.x;
    assert.ok(next.heights[j]>raw.heights[j]+2);next.heights[j]=raw.heights[j];assert.deepEqual(next.heights,raw.heights);
  }
});
test('the open sea is as deep there as here, at any size and sea level',()=>{
  for(const [w,sea] of [[256,62],[512,62],[128,90],[256,10]]){
    const raw=studio(w,w,{sea,heights:Array.from({length:w*w},(_,i)=>i%w<w/2?Math.max(0,sea-18):sea+20)}),source=fromStudio(raw);
    close(source.world.bed[at(source.place,5,w>>1)],OPEN);
    const world=createWorld();world.bed.set(source.world.bed);for(let y=100;y<110;y++)for(let x=100;x<110;x++)world.bed[y*N+x]=80;
    const there=placeProject(normalizeProject(save(world,{source})));close(there.heights[300*N+5],Math.max(0,sea-18));assert.equal(there.open,Math.max(0,sea-18));
  }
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
  assert.ok(out.width>256);normalizeProject(out);assert.equal(out.world.home.w,256);
  const dx=out.routes[0].points[0].x-10,dy=out.routes[0].points[0].y-12;
  assert.ok(dx>=100&&dy>=0,`${dx},${dy}`);
  assert.deepEqual(out.marks[0],{...raw.marks[0],x:20+dx,y:24+dy});
  assert.equal(out.waterDrops[0].cell,(3+dy)*out.width+5+dx);assert.equal(out.waterDrops[0].level,80);
  assert.equal(out.pouredWater[1][0],(9+dy)*out.width+1+dx);
  assert.equal(out.heights[(50+dy)*out.width+60+dx],raw.heights[50*256+60]);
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
  const torn=smallCopy(island(60,100,700,600,200));torn.pocket.blocks[0][1]='AAAA';assert.throws(()=>fromStudio(torn),/isn’t a Landwright map/);
});
// For a short while, files of very wide maps held a smaller copy for Studio and the ground itself beside it.
function smallCopy(world){
  const step=2,w=350,text=bytes=>Buffer.from(bytes).toString('base64');
  return {...studio(w,w),pocket:{x:40,y:40,step,bare:true,blocks:usedBlocks(world).map(b=>[b,text(encodeBlock(world,b))])}};
}
test('a file with a smaller copy and the ground beside it still opens in full, and is saved the new way',()=>{
  const world=island(60,100,700,600,200),source=fromStudio(JSON.parse(JSON.stringify(smallCopy(world))));
  for(let i=0;i<N*N;i+=5)close(source.world.bed[i],world.bed[i],.011);
  const out=save(source.world,{source});normalizeProject(out);assert.equal(out.pocket,undefined);
  const there=placeProject(normalizeProject(out));for(let i=0;i<N*N;i+=5)close(there.heights[i],world.bed[i],.011);
  // What lay on the copy lies on the same spot of the map.
  assert.equal(there.marks[0].x,40+20*2);assert.equal(there.routes[0].points[1].y,40+30*2);
});
