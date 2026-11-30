import{test}from'node:test';import assert from'node:assert/strict';
import{previewStep,previewZoom,createTerrainPreview,PREVIEW_INTERVAL,viewDirection,viewerPoint,topDownRect}from'../preview3d.mjs';
import{projectTerrain}from'../terrain3d.mjs';
import{normalizePreferences}from'../ui.mjs';
import{terrainScale}from'../terrain3d.mjs';
test('3D preview stays coarse and fits a panel-sized canvas',()=>{assert.equal(previewStep(128),2);assert.equal(previewStep(256),4);assert.equal(previewStep(512),8);let w=222,h=158,s=terrainScale(w,h,{zoom:previewZoom(w,h),size:256});assert.ok(s*256*Math.SQRT2<=w*1.05,'map diagonal fits the preview width at any yaw');assert.ok(s*256*Math.SQRT2>=w*.85,'map fills most of the preview');});
test('right panel preferences default to expanded with the preview on',()=>{assert.deepEqual(normalizePreferences({}),{theme:'dark',sidebarWidth:228,collapsed:false,rightCollapsed:false,preview3d:true});assert.equal(normalizePreferences({preview3d:false}).preview3d,false);assert.equal(normalizePreferences({rightCollapsed:true}).rightCollapsed,true);});
test('preview renders coalesce, skip while disabled, and never touch the scene',()=>{
 let calls=0,timers=[],clock=0,listeners={};
 const ctx=new Proxy({getImageData:(x,y,a,b)=>({data:new Uint8ClampedArray(a*b*4)})},{get:(o,k)=>k in o?o[k]:()=>{calls++;}});
 const doc={defaultView:{devicePixelRatio:1},createElement:()=>({width:0,height:0,getContext:()=>ctx})};
 const canvas={ownerDocument:doc,isConnected:true,clientWidth:220,clientHeight:150,width:0,height:0,getContext:()=>ctx,classList:{add(){},remove(){}},addEventListener:(t,f)=>listeners[t]=f};
 const heights=new Float32Array(64*64).fill(80),before=heights.slice();let opened=0;
 const preview=createTerrainPreview(canvas,{scene:()=>({n:64,heights,sea:62,layers:[]}),open:()=>opened++,now:()=>clock,later:(fn,ms)=>timers.push({fn,ms})});
 preview.schedule();preview.schedule();preview.schedule();assert.equal(timers.length,1,'bursts of edits queue one render');
 timers.shift().fn();assert.ok(calls>0);assert.equal(canvas.width,220);
 clock=20;preview.schedule();assert.equal(timers[0].ms,PREVIEW_INTERVAL-20,'renders are spaced by the interval');timers.shift().fn();
 preview.setEnabled(false);preview.schedule();assert.equal(timers.length,0,'disabled preview does no work');
 preview.setEnabled(true);assert.equal(timers.length,1);timers.shift().fn();
 listeners.dblclick();assert.equal(opened,1);
 assert.deepEqual(heights,before);
});
test('top-down overview places the orbit camera opposite the way it looks, and the walker where they stand',()=>{
 const cam={yaw:-.65,pitch:.65,zoom:1,size:256},d=viewDirection(cam.yaw);
 // Moving along the view direction goes into the screen: up on screen and deeper.
 const a=projectTerrain(128,128,62,800,600,cam),b=projectTerrain(128+d.x*20,128+d.y*20,62,800,600,cam);
 assert.ok(b.y<a.y,'view direction points up the screen');assert.ok(Math.abs(b.x-a.x)<1e-6,'and straight ahead');
 const r=topDownRect(220,150);assert.equal(r.size,134);assert.equal(r.x,43);
 const orbit=viewerPoint({dir:d},r,256);assert.ok((orbit.ex-(r.x+r.size/2))*d.x+(orbit.ey-(r.y+r.size/2))*d.y<0,'camera marker sits behind the centre');
 const walker=viewerPoint({x:0,y:255,dir:{x:1,y:0}},r,256);assert.ok(walker.ex<r.x+2&&walker.ey>r.y+r.size-2,'walker marker is at its map cell');
});
