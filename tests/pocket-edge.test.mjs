// Where Pocket's map ends: a border around everything you can draw on, and black beyond it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openPocket} from './support/pocket.mjs';
const {pickAround,pickTerrain,projectTerrain,sampleTerrain,terrainScale}=await import('../app/lw/pocket-camera.mjs');
const {BASE,mapOnScreen,wholeMap}=await import('../app/lw/pocket-edge.mjs');
const N=256,L=N*N,SEA=62,W=900,H=640;
const map=height=>Float32Array.from({length:L},(_,i)=>height(i%N,i>>8));
const cameras=[{yaw:0,pitch:.88,zoom:1.1,panX:0,panY:0,size:N},{yaw:2.1,pitch:.5,zoom:2,panX:80,panY:-30,size:N},{yaw:-.8,pitch:1.2,zoom:1.4,panX:-20,panY:10,size:N}];
// The two cut sides that face the camera, as points along each with the way out of the map.
const facing=camera=>[[0,-1],[1,0],[0,1],[-1,0]].filter(([x,y])=>x*Math.sin(camera.yaw)+y*Math.cos(camera.yaw)>.05);
const along=([x,y],t)=>({x:x>0?255:x<0?0:t,y:y>0?255:y<0?0:t});
const pickOver=(p,camera,bed)=>pickAround(p.x,p.y,W,H,camera,(x,y)=>sampleTerrain(x,y,bed,SEA,true,N),255,SEA);

test('a touch on the cut side of the map never reaches the ground behind it',()=>{
  // A high rim with low ground behind it: the way through the side leads out under the valley.
  const bed=map((x,y)=>Math.min(x,y,255-x,255-y)<12?170:70);
  for(const camera of cameras)for(const way of facing(camera))for(const t of [30,128,220])for(const z of [165,140,100,64,20]){
    const at=along(way,t),p=projectTerrain(at.x,at.y,z,W,H,camera);
    assert.equal(pickTerrain(p.x,p.y,W,H,camera,bed,SEA,true),null,`side ${way}, ${t} along, height ${z}`);
  }
});
test('a touch on the ground still lands under the finger, right up to the edge',()=>{
  const bed=map((x,y)=>75+6*Math.sin(x/19)+5*Math.cos(y/23));
  for(const camera of cameras)for(const [x,y] of [[128,128],[.2,60.3],[254.8,190],[77,.1],[140,254.9]]){
    const p=projectTerrain(x,y,sampleTerrain(x,y,bed,SEA,true,N),W,H,camera),q=pickTerrain(p.x,p.y,W,H,camera,bed,SEA,true);
    assert.ok(q&&Math.hypot(q.x-x,q.y-y)<.05,`${x},${y} -> ${q?.x},${q?.y}`);
  }
});
test('a brush that slides off the edge carries on at the height of the edge',()=>{
  const bed=map((x,y)=>80+9*Math.sin(y/21)+7*Math.cos(x/17));
  for(const camera of cameras)for(const way of facing(camera))for(const t of [40,128,210])for(const out of [.5,4,11]){
    const at=along(way,t),z=sampleTerrain(at.x,at.y,bed,SEA,true,N),p=projectTerrain(at.x+way[0]*out,at.y+way[1]*out,z,W,H,camera);
    assert.equal(pickTerrain(p.x,p.y,W,H,camera,bed,SEA,true),null);
    const q=pickOver(p,camera,bed);
    assert.ok(Math.hypot(q.x-at.x-way[0]*out,q.y-at.y-way[1]*out)<.1,`${out} past ${at.x},${at.y} -> ${q.x},${q.y}`);
  }
});
test('the opening view shows all four sides of the map, with no bar or tool over any of them',()=>{
  for(const [w,h] of [[390,664],[360,740],[430,932],[844,390],[568,320],[820,1180],[1440,900]])for(const pitch of [1.05,.88,Math.PI/2])for(const tools of ['left','bottom','right']){
    const camera={size:N,yaw:0,pitch,...wholeMap(w,h,pitch,tools)},where=`${w}x${h}, tools ${tools}`;
    const points=[0,255].flatMap(x=>[0,255].flatMap(y=>[BASE,71].map(z=>projectTerrain(x,y,z,w,h,camera))));
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y),top=60,bottom=tools==='bottom'?143:80; // the header; the size bar, above the tools or by itself
    // At a side the tools stand 12 to 74 from the edge.
    assert.ok(Math.min(...xs)>=(tools==='left'?80:8)&&Math.max(...xs)<=w-(tools==='right'?80:8),`${where}: ${Math.min(...xs)}..${Math.max(...xs)}`);
    assert.ok(Math.min(...ys)>=top&&Math.max(...ys)<=h-bottom,`${where}: ${Math.min(...ys)}..${Math.max(...ys)}`);
    // And no smaller than it has to be.
    assert.ok(Math.max(...xs)-Math.min(...xs)>w-(tools==='bottom'?40:100)||Math.max(...ys)-Math.min(...ys)>h-top-bottom-20,`${where} is too small`);
    assert.ok(camera.zoom>=.5&&terrainScale(w,h,camera)>0);
    const middle=pickAround(w/2,h/2,w,h,camera,()=>SEA,SEA,SEA); // or the first touch would shift the view
    assert.ok(middle.x>0&&middle.x<255&&middle.y>0&&middle.y<255,`${where}: the middle is at ${JSON.stringify(middle)}`);
  }
});
test('the cut goes below the deepest ground, so it never runs out',()=>{assert.ok(BASE<0);});
test('the far side is as clear as the near one: no haze against the black',async()=>{
  const src=await readFile(new URL('../app/lw/pocket.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(src,/\bfog\b|air\.y/);
});
test('nothing is drawn past the edge any more: no sea, no invented coast',async()=>{
  const src=await readFile(new URL('../app/lw/pocket.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(src,/pocket-surround|outskirts|outerBeds|rimUntil/);
});

// The part of the screen a shared picture is made of.
const flat={size:N,yaw:0,pitch:Math.PI/2};
test('a flat map is shared as the map alone, to its very edge',()=>{
  const camera={...flat,...wholeMap(390,844,Math.PI/2,'left')},r=mapOnScreen(390,844,camera,map(()=>71),SEA,true);
  assert.ok(Math.abs(r.w-r.h)<=2,`${r.w} by ${r.h}`);
  const a=projectTerrain(0,0,71,390,844,camera),b=projectTerrain(255,255,71,390,844,camera);
  assert.ok(Math.abs(r.x-a.x)<=1&&Math.abs(r.y-a.y)<=1&&Math.abs(r.x+r.w-b.x)<=1&&Math.abs(r.y+r.h-b.y)<=1,JSON.stringify([r,a,b]));
});
test('in 3D the picture holds the whole block with its highest peak, and a little room',()=>{
  const bed=map((x,y)=>71+150*Math.max(0,1-Math.hypot(x-128,y-10)/20));
  for(const [w,h] of [[390,844],[1280,800]])for(const yaw of [0,.7,2.4]){
    const camera={size:N,yaw,pitch:.9,...wholeMap(w,h,.9,'bottom')},r=mapOnScreen(w,h,camera,bed,SEA,false),peak=projectTerrain(128,10,221,w,h,camera);
    const all=[peak,...[0,255].flatMap(x=>[0,255].flatMap(y=>[BASE,71].map(z=>projectTerrain(x,y,z,w,h,camera))))];
    for(const p of all)assert.ok(p.x<0||p.x>w||p.y<0||p.y>h||p.x>r.x&&p.x<r.x+r.w&&p.y>r.y&&p.y<r.y+r.h,`${w}x${h} turned ${yaw}: ${p.x},${p.y} in ${JSON.stringify(r)}`);
    assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=w&&r.y+r.h<=h);
  }
});
test('a peak that is off to the side of the screen adds no black above the map',()=>{
  const camera={size:N,yaw:0,pitch:.9,zoom:8,panX:0,panY:0},at=projectTerrain(0,0,71,390,844,camera);
  camera.panX=195-at.x;camera.panY=422-at.y; // the far left corner in the middle of the screen
  const low=mapOnScreen(390,844,camera,map(()=>71),SEA,false),high=mapOnScreen(390,844,camera,map((x,y)=>x>200&&y<20?230:71),SEA,false);
  assert.ok(low.y>380&&low.y<422,'a little room above the edge: '+low.y);assert.deepEqual(high,low);
  assert.equal(low.x+low.w,390);assert.equal(low.y+low.h,844);
});
test('up close, the picture is the whole screen',()=>{
  assert.deepEqual(mapOnScreen(390,844,{...flat,zoom:9,panX:0,panY:0},map(()=>71),SEA,true),{x:0,y:0,w:390,h:844});
});

// The page itself, with its calls to the graphics card written down.
const phone=await openPocket();phone.start('Water','Land');
const frame=()=>phone.listen(()=>{phone.$('home').onclick();phone.turn(20)});
// Each strip of the border that was drawn: how strong, and whether something in front may hide it.
const border=calls=>{
  let line=0,strength=1,hidden=true;const found=[];
  for(const [name,a,b] of calls){
    if(name==='uniform1f'&&a==='line')line=b;
    if(name==='uniform1f'&&a==='strength')strength=b;
    if(a==='DEPTH_TEST')hidden=name==='enable';
    if(name==='useProgram')line=0;
    if(name.startsWith('draw')&&line>0)found.push({strength,hidden});
  }
  return found;
};
test('around the map there is nothing but black',()=>{
  assert.deepEqual(frame().find(c=>c[0]==='clearColor'),['clearColor',0,0,0,1]);
});
test('the border runs along all four sides in every view, whatever stands in front of it',()=>{
  for(const view of ['3D','2D','Heightmap','Parchment','Biome']){
    phone.$('viewPicker').click();phone.press(view,phone.$('maps'));
    const always=border(frame()).filter(s=>!s.hidden);
    assert.equal(always.length,4,view);
    assert.ok(always.every(s=>view==='3D'?s.strength>.2&&s.strength<.6:s.strength===1),view+' '+JSON.stringify(always));
  }
  phone.$('viewPicker').click();phone.press('3D',phone.$('maps'));
});
test('in 3D it is at full strength wherever nothing stands in front',()=>{
  const open=border(frame()).filter(s=>s.hidden);
  assert.equal(open.length,4);assert.ok(open.every(s=>s.strength===1));
});
test('however far it is moved, the middle of the screen is still map, never only black',()=>{
  const {world,touch,turn,listen}=phone;
  phone.$('viewPicker').click();phone.press('2D',phone.$('maps'));
  for(let i=0;i<14;i++)world.onwheel({preventDefault(){},clientX:195,clientY:422,deltaY:-200});
  for(let k=0;k<60;k++){ // two fingers, pushing the map off to the lower right again and again
    touch('down',100,300,{id:1});touch('down',200,300,{id:2});
    touch('move',250,750,{id:1});touch('move',350,750,{id:2});
    touch('up',250,750,{id:1});touch('up',350,750,{id:2});
  }
  const said=Object.fromEntries(listen(()=>turn(50)).filter(c=>c[0].startsWith('uniform')).map(([,name,...v])=>[name,v]));
  const [scale]=said.scale,[W,H,x,y]=said.screen,half=128*scale; // the map runs from 128 cells before its middle to 127 past it
  assert.ok(scale>40,'close up: '+scale);
  assert.ok(x-half<=2&&y-half<=2,`the corner of the map is ${x-half}, ${y-half} dots past the middle of a screen of ${W} by ${H}`);
  phone.$('home').onclick();phone.$('viewPicker').click();phone.press('3D',phone.$('maps'));
});
// Where the border's four corners are on screen, from what the graphics card was told, at the height of the sea.
const corners=()=>{
  const said=Object.fromEntries(phone.listen(()=>{phone.world.onpointermove({pointerId:99,clientX:195,clientY:422});phone.turn(50)}).filter(c=>c[0].startsWith('uniform')).map(([,name,...v])=>[name,v]));
  const [scale]=said.scale,[W,H,px,py]=said.screen,[c,s,sin]=said.view,k=390/W;
  return [[0,0],[255,0],[255,255],[0,255]].map(([x,y])=>{const u=x-128,v=y-128;return {x:((u*c-v*s)*scale+px+W/2)*k,y:((u*s+v*c)*sin*scale+py+H/2)*k}});
};
const see=view=>{phone.$('viewPicker').click();phone.press(view,phone.$('maps'));phone.turn(50)};
test('a change of view keeps the place you were looking at',()=>{
  see('2D');for(let i=0;i<14;i++)phone.world.onwheel({preventDefault(){},clientX:100,clientY:300,deltaY:-200}); // close up, near the top left
  const share=()=>{const [a,b,,d]=corners();return {across:(195-a.x)/(b.x-a.x),down:(422-a.y)/(d.y-a.y)}};
  const before=share();see('3D');const after=share();see('2D');const back=share();
  for(const now of [after,back])assert.ok(Math.abs(now.across-before.across)<.002&&Math.abs(now.down-before.down)<.002,JSON.stringify([before,now]));
  phone.$('home').onclick();
});
test('with the whole map in view, every other view shows the whole map too',()=>{
  see('3D');phone.$('home').onclick();
  for(const view of ['2D','Parchment','3D']){
    see(view);const at=corners();phone.$('home').onclick();assert.deepEqual(at,corners(),view);
  }
});
