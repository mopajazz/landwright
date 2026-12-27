// Pocket's map is a model on a table: a block of ground cut clean on four sides.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import './support/app-modules.mjs';
const {pickAround,pickTerrain,projectTerrain,sampleTerrain,terrainScale}=await import('../app/lw/pocket-camera.mjs');
const {BASE,wholeMap}=await import('../app/lw/pocket-table.mjs');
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
test('the opening view shows the whole model, clear of the bars above and below',()=>{
  for(const [w,h] of [[390,664],[360,740],[430,932],[844,390],[820,1180],[1440,900]])for(const pitch of [1.05,.88,Math.PI/2]){
    const camera={size:N,yaw:0,pitch,...wholeMap(w,h,pitch)};
    const points=[0,255].flatMap(x=>[0,255].flatMap(y=>[BASE,71].map(z=>projectTerrain(x,y,z,w,h,camera))));
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y),top=h>480?64:h*.13,bottom=h>480?(w<h?80:148):h*.3;
    assert.ok(Math.min(...xs)>=8&&Math.max(...xs)<=w-8,`${w}x${h}: ${Math.min(...xs)}..${Math.max(...xs)}`);
    assert.ok(Math.min(...ys)>=top-9&&Math.max(...ys)<=h-bottom,`${w}x${h}: ${Math.min(...ys)}..${Math.max(...ys)}`);
    // And no smaller than it has to be.
    assert.ok(Math.max(...xs)-Math.min(...xs)>w-40||Math.max(...ys)-Math.min(...ys)>h*.5,`${w}x${h} is too small`);
    assert.ok(camera.zoom>=.7&&terrainScale(w,h,camera)>0);
  }
});
test('the table is below the deepest ground, so the cut never runs out',()=>{assert.ok(BASE<0);});
test('nothing is drawn past the edge any more: no sea, no invented coast',async()=>{
  const src=await readFile(new URL('../app/lw/pocket.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(src,/pocket-surround|outskirts|outerBeds|rimUntil/);
});
