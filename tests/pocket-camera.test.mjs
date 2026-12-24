import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {projectTerrain,pickTerrain,pickAround,sampleTerrain,terrainScale}=await import('../app/lw/pocket-camera.mjs');
const {CAMERA,N,HOME}=await import('../app/lw/pocket-world.mjs');
const W=390,H=844,SEA=62;
const views=[{yaw:0,pitch:1.05,zoom:5.4,panX:0,panY:-50},{yaw:.7,pitch:.6,zoom:2,panX:30,panY:12},{yaw:0,pitch:Math.PI/2,zoom:.6,panX:0,panY:0}];

test('a map from before looks exactly the same in the middle of the larger one',()=>{
  for(const view of views){
    const was={...view,size:256},is={...view,...CAMERA};
    assert.equal(terrainScale(W,H,is),terrainScale(W,H,was));
    for(const [x,y,z] of [[0,0,71],[255,255,150],[40,200,62]]){
      const a=projectTerrain(x,y,z,W,H,was),b=projectTerrain(x+HOME,y+HOME,z,W,H,is);
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-6);
    }
  }
});
test('a touch finds the ground under the finger anywhere on the larger map',()=>{
  const ground=new Float32Array(N*N).map((_,i)=>70+20*Math.sin(i%N/19)*Math.cos(Math.floor(i/N)/23));
  for(const view of views)for(const [x,y] of [[300,300],[90,610],[700,120],[384,384]]){
    const camera={...view,...CAMERA},at=(x,y)=>Math.max(SEA,ground[y*N+x]),p=projectTerrain(x,y,at(x,y),W,H,camera);
    const q=pickTerrain(p.x,p.y,W,H,camera,ground,SEA,true);
    // A hill in front may hide the point; what is found must still lie under the finger.
    const back=projectTerrain(q.x,q.y,sampleTerrain(q.x,q.y,ground,SEA,true,N),W,H,camera);
    assert.ok(Math.hypot(back.x-p.x,back.y-p.y)<.05,`${x},${y} -> ${q.x},${q.y}`);
    if(view.pitch>1)assert.ok(Math.hypot(q.x-x,q.y-y)<.02,`${x},${y} -> ${q.x},${q.y}`);
  }
});
test('past the end of the map a touch still lands on the sea',()=>{
  const camera={...views[2],...CAMERA},p=projectTerrain(-40,800,SEA,W,H,camera),q=pickAround(p.x,p.y,W,H,camera,()=>SEA,SEA,SEA);
  assert.ok(Math.hypot(q.x+40,q.y-800)<1e-6);
});
test('fine ground below the sea reads as water',()=>{
  const camera={...views[0],...CAMERA},side=2*N-1,fine=new Float32Array(side*side).fill(30),ground=new Float32Array(N*N).fill(30);
  const p=projectTerrain(380,390,SEA,W,H,camera),q=pickTerrain(p.x,p.y,W,H,camera,ground,SEA,true,{level:2,x:0,y:0,cols:side,rows:side,z:fine});
  assert.ok(Math.hypot(q.x-380,q.y-390)<.02);
});
