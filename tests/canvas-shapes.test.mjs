// Square, Wide and Tall: the three maps a new world can be.
import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {CANVASES,canvasShape,dims}=await import('../app/lw/grid.mjs');
const camera=await import('../app/lw/pocket-camera.mjs'),studio=await import('../app/lw/terrain3d.mjs');
const {BASE,mapOnScreen,wholeMap}=await import('../app/lw/pocket-edge.mjs');
const {coastStroke,LAND_RISE,SEA_DROP}=await import('../app/lw/pocket-coast.mjs');
const {startHeights}=await import('../app/lw/pocket-maps.mjs');
const SEA=62,WIDE=CANVASES.wide,TALL=CANVASES.tall;

test('Wide and Tall are the square with more map beside it',()=>{
 assert.deepEqual(CANVASES,{square:{w:256,h:256},wide:{w:375,h:256},tall:{w:256,h:375}});
 // The terrain picture is laid in tiles of 17 cells.
 for(const {w,h} of Object.values(CANVASES))assert.deepEqual([(w-1)%17,(h-1)%17],[0,0]);
 assert.equal(canvasShape(256),'square');assert.equal(canvasShape({w:375,h:256}),'wide');assert.equal(canvasShape({w:256,h:375}),'tall');
 for(const other of [128,512,{w:256,h:181},{w:375,h:375}])assert.equal(canvasShape(other),null);
});

test('a hill is as tall on all three, and older sizes keep their proportions',()=>{
 for(const {verticalScale} of [camera,studio]){
  for(const size of [256,WIDE,TALL])assert.equal(verticalScale(size),.325);
  assert.equal(verticalScale({w:512,h:362}),.65);assert.equal(verticalScale({w:192,h:136}),.65*192/512);assert.equal(verticalScale(128),.1625);
 }
});

test('a larger map still fits the 3D view it starts in',()=>{
 for(const {terrainScale} of [camera,studio])for(const size of [WIDE,TALL])
  assert.ok(Math.abs(terrainScale(900,700,{zoom:1,size})*375-terrainScale(900,700,{zoom:1,size:256})*256)<1e-9);
});

test('the whole map is in view on every shape, clear of the bars',()=>{
 for(const size of [WIDE,TALL])for(const [w,h] of [[390,844],[844,390],[1280,800]])for(const pitch of [.88,1.05,Math.PI/2])for(const tools of ['left','bottom','right']){
  const view={size,yaw:0,pitch,...wholeMap(w,h,pitch,tools,size)},where=`${size.w}x${size.h} on ${w}x${h}, tools ${tools}`;
  const points=[0,size.w-1].flatMap(x=>[0,size.h-1].flatMap(y=>[BASE,71].map(z=>camera.projectTerrain(x,y,z,w,h,view))));
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  assert.ok(Math.min(...xs)>=(tools==='left'?80:8)&&Math.max(...xs)<=w-(tools==='right'?80:8),`${where}: ${Math.min(...xs)}..${Math.max(...xs)}`);
  assert.ok(Math.min(...ys)>=60&&Math.max(...ys)<=h-(tools==='bottom'?143:80),`${where}: ${Math.min(...ys)}..${Math.max(...ys)}`);
  const middle=camera.pickAround(w/2,h/2,w,h,view,()=>SEA,SEA,SEA);
  assert.ok(middle.x>0&&middle.x<size.w-1&&middle.y>0&&middle.y<size.h-1,where);
 }
});

test('a picture of a wide map holds all of it and no more',()=>{
 const view={size:WIDE,yaw:0,pitch:Math.PI/2,...wholeMap(1280,800,Math.PI/2,'left',WIDE)},bed=startHeights('land',WIDE);
 const part=mapOnScreen(1280,800,view,bed,SEA,true);
 assert.ok(Math.abs(part.w/part.h-374/255)<.01,`${part.w} x ${part.h}`);
});

test('new ground fills any shape',()=>{
 assert.equal(startHeights('land',WIDE).length,375*256);assert.equal(startHeights('water',64).length,64*64);
 assert.ok(startHeights('water',TALL).every(h=>h===SEA-SEA_DROP));
});

// The opening draws on a square. Its strokes are drawn again on the larger map.
test('a stroke laid again on a larger map is the same land, and goes on past the old edge',()=>{
 const shift=59,path=[{x:30,y:120},{x:9,y:132},{x:-3,y:140}],wide={...WIDE,x:-shift,y:0};
 const lay=(size,dx)=>{
  const before=startHeights('water',size),out=before.slice(),coast=coastStroke(before,size,SEA);
  path.forEach((p,i)=>{const from=path[Math.max(0,i-1)];coast.add({x:from.x+dx,y:from.y},{x:p.x+dx,y:p.y},12)});
  coast.apply(out);return out;
 };
 const small=lay(256,0),large=lay(wide,shift);
 // Away from the old edge, where the shore is now somewhere else, every cell is the same.
 for(let y=0;y<256;y++)for(let x=14;x<256;x++)assert.ok(Math.abs(large[y*375+x+shift]-small[y*256+x])<1e-4,`${x},${y}`);
 const row=Array.from({length:60},(_,x)=>large[136*375+x]);
 assert.ok(row[shift-4]>SEA+2,'land carries on over the line');
 for(let x=1;x<row.length;x++)assert.ok(Math.abs(row[x]-row[x-1])<3.5,`no cliff at ${x}: ${row[x-1]} to ${row[x]}`);
 assert.equal(LAND_RISE,9);assert.deepEqual(dims(wide),{w:375,h:256});
});

const {castShadowRow}=await import('../app/lw/landscape.mjs');
test('hills cast the same shadow wherever they stand on a wide map',()=>{
 const shade=(cols,at)=>{const bed=new Float32Array(cols*60).fill(70),out=new Float32Array(cols);bed[20*cols+at]=130;castShadowRow(bed,26,0,cols-1,out,cols);return out.slice(at-20,at+40)};
 const near=shade(256,100);assert.ok(Math.max(...near)>.2);
 for(const at of [100,300])assert.deepEqual(shade(375,at),near);
});

const {overhead,pictureTiles}=await import('../app/lw/studio-landscape.mjs');
test('Studio’s flat map stays under the brush on Wide and Tall',()=>{
 const t={x:-45,y:103,scale:3.5};
 for(const size of [WIDE,TALL]){
  const view=overhead(t,1024,768,size);
  for(const [x,y,z] of [[0,0,0],[size.w-1,size.h-1,255],[97,131,83]]){
   const p=camera.projectTerrain(x,y,z,1024,768,view);
   assert.ok(Math.hypot(p.x-t.x-x*t.scale,p.y-t.y-y*t.scale)<1e-6);
  }
 }
});
test('a picture of a wide map is filled to its last corner',()=>{
 const wide=2048,high=Math.round(2048*255/374),scale=wide/374,tile={width:1024,height:1024},spots=[];let view;
 pictureTiles({canvas:{width:wide,height:high},drawImage(from,x,y){const p=camera.projectTerrain(374,255,90,1024,1024,view);spots.push([p.x+x,p.y+y])}},tile,scale,cam=>{view=cam},WIDE);
 assert.equal(spots.length,4);
 for(const [x,y] of spots)assert.ok(Math.abs(x-wide)<1e-6&&Math.abs(y-high)<1);
});

const {fromStudio,toStudio}=await import('../app/lw/world-bridge.mjs');
test('a Wide and a Tall map go to Studio and back unchanged; other sizes are still Studio’s alone',()=>{
 for(const size of [WIDE,TALL]){
  const L=size.w*size.h,last=L-3,bed=startHeights('land',size),paint=new Float32Array(L),alpha=new Uint8Array(L).fill(255),base=new Uint32Array(L);
  bed[last]=133;paint[last]=3*256+90;alpha[last]=200;
  const world=JSON.parse(JSON.stringify(toStudio({name:'Long Coast',bed,paint,base,alpha,extra:new Map(),forest:new Float32Array(L),size,ceiling:250})));
  assert.deepEqual([world.width,world.height,world.heights.length,world.ceiling],[size.w,size.h,L,250]);
  const back=fromStudio(world);
  assert.equal(back.h[last],133);assert.equal(back.h[0],71);assert.equal(back.p[last],3*256+90);assert.equal(back.alpha[last],200);
 }
 assert.throws(()=>fromStudio({width:300,height:200}),/only Studio/);assert.throws(()=>fromStudio({}),/only Studio/);
});
