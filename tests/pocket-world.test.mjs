import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {N,HOME,BLOCKS,OPEN,LAND_HEIGHT,createWorld,startHeights,keepShore,mark,takeChanges,putBack,swap,encodeBlock,decodeBlock,usedBlocks,landBox,picture}=await import('../app/lw/pocket-world.mjs');
const {coastStroke}=await import('../app/lw/pocket-coast.mjs');
const {sculpt}=await import('../app/lw/strokes.mjs');
const SEA=62,at=(x,y)=>y*N+x,all={x0:0,y0:0,x1:N-1,y1:N-1};
const hill=(world,x,y,h=120,r=20)=>{for(let v=y-r;v<=y+r;v++)for(let u=x-r;u<=x+r;u++)world.bed[at(u,v)]=h;return {x0:x-r,y0:y-r,x1:x+r,y1:y+r}};

test('a new map is open sea, or one large natural island in the middle of it',()=>{
  assert.ok(startHeights('water').every(h=>h===OPEN));
  const land=startHeights('land'),{x0,y0,x1,y1}=landBox(land,SEA);
  assert.ok(land[at(384,384)]===LAND_HEIGHT);
  // It fills the screen on opening, as the square of land used to.
  for(let y=HOME+20;y<HOME+236;y+=4)for(let x=HOME+20;x<HOME+236;x+=4)assert.ok(land[at(x,y)]>SEA,`${x},${y}`);
  assert.ok(x0>140&&y0>140&&x1<628&&y1<628,JSON.stringify([x0,y0,x1,y1]));
  // Its coast is not a square, nor a circle.
  const reach=Array.from({length:72},(_,k)=>{const c=Math.cos(k/36*Math.PI),s=Math.sin(k/36*Math.PI);let d=300;while(land[at(Math.round(384+c*d),Math.round(384+s*d))]<=SEA)d--;return d});
  assert.ok(Math.max(...reach)-Math.min(...reach)>30,`${Math.min(...reach)} to ${Math.max(...reach)}`);
});
test('land that comes near the end of the map gets a shore, and the last of it is always open sea',()=>{
  const world=createWorld(),coast=coastStroke(world.bed.slice(),N,SEA);
  coast.add({x:700,y:300},{x:768,y:420},40);coast.apply(world.bed);keepShore(world.bed,coast.written,SEA);
  for(let t=0;t<N;t++)for(const i of [at(t,0),at(0,t),at(t,N-1),at(N-1,t)])assert.equal(world.bed[i],OPEN);
  const row=Array.from({length:90},(_,k)=>world.bed[at(N-1-k,370)]);
  assert.ok(row.some(h=>h>SEA+8),'there is land');
  for(let k=1;k<row.length;k++)assert.ok(Math.abs(row[k]-row[k-1])<6,`no wall ${k} cells in: ${row[k-1]} to ${row[k]}`);
  // Not a straight line along the edge.
  const shore=[];for(let y=335;y<395;y++){let x=N-1;while(world.bed[at(x,y)]<=SEA)x--;shore.push(N-1-x)}
  assert.ok(Math.max(...shore)-Math.min(...shore)>=3,String(shore));
});
test('mountains and trenches near the end ease off too, and the middle is never touched',()=>{
  const world=createWorld(),pre=world.bed.slice();
  world.bed.fill(190);keepShore(world.bed,all,SEA);
  assert.equal(world.bed[at(120,384)],190);assert.equal(world.bed[at(0,384)],OPEN);
  for(let x=1;x<120;x++)assert.ok(Math.abs(world.bed[at(x,384)]-world.bed[at(x-1,384)])<8);
  world.bed.fill(20);keepShore(world.bed,all,SEA);
  assert.equal(world.bed[at(120,384)],20);assert.equal(world.bed[at(384,N-1)],OPEN);
  world.bed.set(pre);keepShore(world.bed,all,SEA);assert.deepEqual(world.bed,pre,'open sea stays as it is');
});
test('undo keeps only what a stroke changed, and goes both ways',()=>{
  const now=createWorld(),kept=createWorld(),marks=new Uint8Array(BLOCKS**2);
  mark(marks,hill(now,400,400));
  const first=takeChanges(now,kept,marks);
  assert.ok(first.blocks.length<=4&&first.size<4*64*64*4+200,`${first.blocks.length} blocks, ${first.size} bytes`);
  assert.deepEqual(kept.bed,now.bed);assert.ok(marks.every(v=>!v));
  now.paint[at(405,405)]=300;now.extra.set(at(405,405),[7,8]);mark(marks,{x0:405,y0:405,x1:405,y1:405});
  const second=takeChanges(now,kept,marks);
  assert.equal(second.blocks.length,1);
  const last={bed:now.bed.slice(),paint:now.paint.slice()};
  assert.deepEqual(swap(second,now,kept),[second.blocks[0].b]);assert.equal(now.paint[at(405,405)],0);assert.equal(now.extra.size,0);
  swap(first,now,kept);assert.ok(now.bed.every(h=>h===OPEN));assert.ok(kept.bed.every(h=>h===OPEN));
  swap(first,now,kept);swap(second,now,kept);
  assert.deepEqual(now.bed,last.bed);assert.deepEqual(now.paint,last.paint);assert.deepEqual(now.extra.get(at(405,405)),[7,8]);
});
test('a stroke that ends up changing nothing leaves nothing to undo',()=>{
  const now=createWorld(),kept=createWorld(),marks=new Uint8Array(BLOCKS**2);
  mark(marks,{x0:10,y0:10,x1:300,y1:90});assert.equal(takeChanges(now,kept,marks),null);
});
test('a cancelled stroke puts the ground, the paint and its layers back',()=>{
  const now=createWorld(),kept=createWorld(),marks=new Uint8Array(BLOCKS**2);
  now.extra.set(5000,[1]);kept.extra.set(5000,[1]);
  mark(marks,hill(now,130,130));now.cover[5000]=3;now.extra.set(5000,[2]);now.extra.set(5001,[3]);mark(marks,{x0:5000%N,y0:5000/N|0,x1:5001%N,y1:5000/N|0});
  putBack(now,kept,marks);
  assert.deepEqual(now.bed,kept.bed);assert.equal(now.cover[5000],255);assert.deepEqual([...now.extra],[[5000,[1]]]);
});
test('a block of the map saves and opens exactly, and open sea takes no room',()=>{
  const world=createWorld(),b=5*BLOCKS+6,x=6*64,y=5*64;
  assert.equal(encodeBlock(world,b),null);assert.deepEqual(usedBlocks(world),[]);
  for(let v=0;v<64;v++)for(let u=0;u<64;u++)world.bed[at(x+u,y+v)]=70+Math.round(100*Math.sin(u/9+v/7))/100;
  const plain=encodeBlock(world,b);assert.ok(plain.length<8300,`${plain.length} bytes without paint`);
  world.paint[at(x+3,y+4)]=4*256+200+3*65536+9*1048576;world.cover[at(x+3,y+4)]=90;world.base[at(x+3,y+4)]=4000000000;world.extra.set(at(x+3,y+4),[123456789,4111222333]);
  world.paint[at(x+63,y+63)]=300;
  assert.deepEqual(usedBlocks(world),[b]);
  const back=createWorld();decodeBlock(back,b,encodeBlock(world,b));
  assert.deepEqual(back,world);
});
test('damaged blocks are refused instead of half read',()=>{
  const world=createWorld();hill(world,400,400);
  const bytes=encodeBlock(world,6*BLOCKS+6);
  for(const bad of [bytes.subarray(0,100),new Uint8Array(0),Uint8Array.of(9,...bytes.subarray(1))])assert.throws(()=>decodeBlock(createWorld(),0,bad));
});
test('the picture of a map shows all of its land',()=>{
  const world=createWorld();hill(world,150,600,100,30);hill(world,600,150,100,30);
  const small=picture(world.bed,SEA),land=[...small].filter(h=>h>SEA).length;
  assert.equal(small.length,64*64);assert.ok(land>40,`${land} dots of land`);
  assert.deepEqual(landBox(createWorld().bed,SEA),null);assert.equal(picture(createWorld().bed,SEA).length,64*64);
});
test('raising ground by the end of the map leaves no wall there',()=>{
  const world=createWorld(),pre=world.bed.slice();
  const stroke={tool:'raise',brush:{kind:'soft'},r:60,strength:100,pre,floor:20,ceiling:190,steepest:7.7};
  for(let k=0;k<12;k++)sculpt(world.bed,N,stroke,{x:760,y:384},1,k?null:{x:760,y:384});
  keepShore(world.bed,all,SEA);
  assert.equal(world.bed[at(N-1,384)],OPEN);
  for(let x=N-70;x<N;x++)assert.ok(Math.abs(world.bed[at(x,384)]-world.bed[at(x-1,384)])<9);
});
