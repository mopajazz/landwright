import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {brushReach,openingScale,scaleLimits,timesFarther,homeView,WIDEST}=await import('../app/lw/pocket-view.mjs');
const {projectTerrain,terrainScale}=await import('../app/lw/pocket-camera.mjs');
const {CAMERA,N,HOME}=await import('../app/lw/pocket-world.mjs');
const SCREENS=[[390,844],[844,390],[820,1180],[1440,900],[1920,1080]],SEA=62;

test('on opening, a brush is exactly as big on the map as it used to be',()=>{
  for(const [W,H] of SCREENS)for(const size of [4,24,120])assert.equal(brushReach(size,openingScale(W,H),W,H),size/2);
});
test('a brush keeps its size under the finger at every zoom',()=>{
  for(const [W,H] of SCREENS){
    const {least,most}=scaleLimits(W,H),onScreen=24/2*openingScale(W,H);
    for(let scale=least;scale<most;scale*=1.3)if(brushReach(24,scale,W,H)>1.2)assert.ok(Math.abs(brushReach(24,scale,W,H)*scale-onScreen)<1e-6,`${W}×${H} at ${scale}`);
    assert.ok(brushReach(24,least,W,H)>40,`continents on ${W}×${H}: ${brushReach(24,least,W,H)}`);
  }
});
test('the smallest brush always reaches some ground and the largest stays workable',()=>{
  for(const [W,H] of SCREENS){const {least,most}=scaleLimits(W,H);assert.ok(brushReach(4,most,W,H)>=1.2);assert.ok(brushReach(120,least,W,H)<=WIDEST)}
});
test('how much farther away than on opening, never less than once',()=>{
  const [W,H]=SCREENS[0],scale=openingScale(W,H);
  assert.equal(timesFarther(scale,W,H),1);assert.equal(timesFarther(scale*4,W,H),1);assert.ok(Math.abs(timesFarther(scale/5,W,H)-5)<1e-9);
});
test('zoomed right out, the whole map fits on the screen',()=>{
  for(const [W,H] of SCREENS){
    const {least}=scaleLimits(W,H),camera={...CAMERA,yaw:0,pitch:Math.PI/2,panX:0,panY:-.06*H,zoom:least/terrainScale(W,H,{...CAMERA,zoom:1})};
    for(const [x,y] of [[0,0],[N-1,N-1]]){const p=projectTerrain(x,y,SEA,W,H,camera);assert.ok(p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H,`${W}×${H}: ${p.x},${p.y}`)}
    assert.ok(least<openingScale(W,H));
  }
});
const seen=(box,W,H,pitch)=>{
  const view=homeView(box,W,H,pitch),camera={...CAMERA,yaw:0,pitch,...view};
  return {view,corners:[[box.x0,box.y0],[box.x1,box.y1],[box.x0,box.y1],[box.x1,box.y0]].map(([x,y])=>projectTerrain(x,y,SEA,W,H,camera))};
};
test('home shows a map from before, or a new one, just as it always did',()=>{
  for(const [W,H] of SCREENS)for(const box of [null,{x0:HOME-30,y0:HOME-20,x1:HOME+290,y1:HOME+280},{x0:300,y0:290,x1:350,y1:380}]){
    const view=homeView(box,W,H,.88);
    assert.ok(Math.abs(view.panX)<1e-6&&Math.abs(view.panY+.06*H)<1e-6);
    assert.ok(Math.abs(terrainScale(W,H,{...CAMERA,...view})-openingScale(W,H))<1e-9);
  }
});
test('home brings all of the land into view once there is more of it',()=>{
  for(const [W,H] of SCREENS)for(const box of [{x0:120,y0:200,x1:700,y1:640},{x0:600,y0:60,x1:690,y1:130},{x0:30,y0:300,x1:300,y1:330}]){
    const {view,corners}=seen(box,W,H,.88);
    for(const p of corners)assert.ok(p.x>0&&p.x<W&&p.y>0&&p.y<H*.95,`${W}×${H} ${JSON.stringify(box)}: ${p.x},${p.y}`);
    assert.ok(terrainScale(W,H,{...CAMERA,...view})<=openingScale(W,H)+1e-9,'never closer than on opening');
  }
});
test('on a phone held upright, home keeps the land clear of the tools on the left',()=>{
  const [W,H]=[390,844];
  for(const box of [{x0:120,y0:200,x1:700,y1:640},{x0:30,y0:300,x1:300,y1:330}])for(const p of seen(box,W,H,1.05).corners)assert.ok(p.x>=78,`${JSON.stringify(box)}: ${p.x}`);
});
