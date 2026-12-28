import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {pageErrors} from './support/page-clock.mjs';

// A visible page with frames we advance by hand, so the River's water can keep
// running (and carving) after the pointer is released.
test('River water keeps carving after release, inside the same undo step', async () => {
  const size=128;
  // A slope falling west to a sea strip, so stroke water runs downhill.
  const heights=Array.from({length:size*size},(_,i)=>{const x=i%size;return x<6?40:Math.min(150,64+x*.7);});
  const html=await fs.readFile(new URL('../app/studio.html',import.meta.url),'utf8');
  const {window:w}=new JSDOM(html,{url:'https://example.test/',pretendToBeVisual:true});
  const errors=pageErrors(w),d=w.document,$=id=>d.getElementById(id),pending=new Map();
  let id=0,time=0;
  // Frames and the brush's own timing read one clock, which only frames move.
  Object.defineProperty(performance,'now',{configurable:true,value:()=>time});
  Object.defineProperty(d,'hidden',{get:()=>false});
  const request=cb=>{pending.set(++id,cb);return id;};
  const cancel=handle=>pending.delete(handle);
  const frame=(count=1)=>{for(let k=0;k<count;k++){time+=35;const batch=[...pending.values()];pending.clear();for(const cb of batch)cb(time);}};
  w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/png;base64,'+'A'.repeat(80);
  w.HTMLCanvasElement.prototype.getContext=function(kind){if(kind!=='2d')return null;return new Proxy({createImageData:(a,b)=>({width:a,height:b,data:new Uint8ClampedArray(a*b*4)}),getImageData:(x,y,a,b)=>({data:new Uint8ClampedArray(a*b*4)})},{get:(o,k)=>o[k]??(()=>{})});};
  w.HTMLCanvasElement.prototype.setPointerCapture=()=>{};
  const map=$('map');Object.defineProperties(map,{clientWidth:{value:1024},clientHeight:{value:768}});
  const motion=new w.EventTarget();motion.matches=false;
  Object.assign(w,{requestAnimationFrame:request,cancelAnimationFrame:cancel,matchMedia:()=>motion});
  Object.assign(globalThis,{ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height})}},document:d,localStorage:w.localStorage,devicePixelRatio:1,requestAnimationFrame:request,cancelAnimationFrame:cancel,ResizeObserver:class{observe(){}}});
  localStorage.setItem('worldpainter-project',JSON.stringify({version:2,size,name:'Slope',heights,paint:heights.map(()=>0),sea:62,water:true}));
  const app=await import('../app/lw/app.mjs');
  const state=()=>JSON.parse(JSON.stringify(app.projectState()));
  const scale=(768-96)/size,at=(x,y)=>({clientX:(1024-size*scale)/2+x*scale,clientY:(768-size*scale)/2-4+y*scale,button:0});
  const send=(type,x,y)=>map['on'+type](new w.MouseEvent(type,at(x,y)));
  frame(3);

  d.querySelector('[data-tool="river"]').click();
  $('size').value='8';$('size').dispatchEvent(new w.Event('input'));
  const before=state();
  const draw=()=>{send('pointerdown',100,64);for(let x=98;x>=40;x-=2){send('pointermove',x,64);frame();}send('pointerup',40,64);};
  draw();
  const released=state();
  assert.equal(released.routes.length,before.routes.length+1,'the creek appears on release');
  frame(12);
  const later=state();
  assert.ok(later.heights.some((v,i)=>v<released.heights[i]-.001),'water kept cutting the bed after release');
  frame(200);
  const settled=state();
  assert.equal(settled.routes.length,before.routes.length+1,'carving ends on its own and still leaves one creek');
  const creek=settled.routes.at(-1),bed=p=>settled.heights[Math.round(p.y)*size+Math.round(p.x)];
  const worst=Math.max(...creek.points.map(p=>p.level-bed(p)));assert.ok(worst<=.35+.05,'refitted creek water stays a thin film over the final bed; feathered trims can lower a point by a few hundredths ('+worst+')');
  assert.ok(creek.points.every((p,i)=>!i||p.level<=creek.points[i-1].level),'and never runs uphill');

  $('undo').click();
  assert.deepEqual(state().heights,before.heights,'one undo removes the stroke and everything it carved afterwards');
  assert.equal(state().routes.length,before.routes.length);

  // A new stroke during carving settles the previous one first.
  $('redo').click();
  const redone=state();
  draw();
  frame(2);
  send('pointerdown',100,90);send('pointermove',90,90);send('pointerup',90,90);
  const now=state(),ys=r=>r.points.map(p=>Math.round(p.y));
  assert.equal(now.routes.length,redone.routes.length+2,'both strokes keep a creek');
  assert.ok(ys(now.routes.at(-2)).every(y=>Math.abs(y-64)<=2),'the earlier stroke kept its own creek when it was settled early');
  assert.ok(ys(now.routes.at(-1)).every(y=>Math.abs(y-90)<=2),'and the new stroke has its own');
  // Creeks are sources that never run dry: once the edit window has closed the
  // creek keeps running down its channel, but running water never carves
  // outside an edit.
  frame(300);
  const quiet=state().heights,depth=app.waterDepth(),wetAlong=()=>{let c=0;for(let x=44;x<=96;x++)if(depth[64*size+x]>.005)c++;return c;};
  frame(60);
  assert.ok(wetAlong()>=30,`the creek runs the length of its channel (${wetAlong()} cells)`);
  assert.deepEqual(state().heights,quiet,'flowing creeks do not reshape the map on their own');
  // Erosion: Off is remembered, and then nothing carves after release.
  $('erosion-level').value='off';$('erosion-level').dispatchEvent(new w.Event('change'));
  assert.equal(localStorage.getItem('landwright-erosion'),'off');
  send('pointerdown',100,104);for(let x=98;x>=50;x-=2){send('pointermove',x,104);frame();}send('pointerup',50,104);
  const releasedOff=state().heights;frame(40);
  assert.deepEqual(state().heights,releasedOff,'with erosion off, the bed does not change after release');
  // A held droplet pour opens an edit window too: its water cuts the slope
  // after release, and one undo removes the pour and everything it carved.
  $('erosion-level').value='wild';$('erosion-level').dispatchEvent(new w.Event('change'));
  $('water-dropper').click();
  const beforePour=state().heights;
  send('pointerdown',110,20);frame(40);send('pointerup',110,20);
  const pourReleased=state().heights;frame(20);
  assert.ok(state().heights.some((v,i)=>v<pourReleased[i]-.001),'poured water keeps carving after release');
  frame(300);
  $('undo').click();
  assert.deepEqual(state().heights,beforePour,'one undo removes the pour and its carving');
  // Raise heaves: the ground is still rising just after release, surges past
  // its height, settles well under a second later, and the whole rise is one undo step. A new stroke
  // lands any rise still under way first.
  d.querySelector('[data-tool="raise"]').click();
  $('size').value='16';$('size').dispatchEvent(new w.Event('input'));
  frame(300);
  const flat=state().heights,peak=40*size+60;
  send('pointerdown',60,40);frame(6);send('pointerup',60,40);
  const justAfter=app.liveBed()[peak];
  let highest=justAfter;for(let k=0;k<70;k++){frame();highest=Math.max(highest,app.liveBed()[peak]);}
  const landed=app.liveBed()[peak],final=state().heights[peak];
  assert.ok(highest>final+.02,`it heaves past its height on the way (${highest.toFixed(2)} vs ${final.toFixed(2)})`);
  assert.ok(final>flat[peak]+.05,'the stroke raised the ground');
  assert.ok(justAfter<final-.05,`just after release it is still rising (${justAfter.toFixed(2)} of ${final.toFixed(2)})`);
  assert.ok(Math.abs(landed-final)<.002,'a moment later it has arrived');
  send('pointerdown',60,40);frame(6);send('pointerup',60,40);
  $('undo').click();
  assert.ok(Math.abs(state().heights[peak]-final)<.002,'undoing the second stroke returns to the first one\'s full height');
  $('undo').click();
  assert.deepEqual(state().heights,flat,'one more undo removes the first rise');
  assert.deepEqual(errors,[],'no errors in the page');
  w.close();
});
