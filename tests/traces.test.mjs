import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStudio} from './support/studio.mjs';
import {links,readTraces,kinds} from '../app/lw/traces.mjs';
const s=await openStudio();
const pick=kind=>s.doc.querySelector('[data-trace="'+kind+'"]').click();
test('tap, drag, erase, history and persistence',async()=>{
 await s.newMap();s.tool('paint');pick('Cottage');
 const old=s.state();
 s.press(20,45);s.lift(20,45);assert.equal(s.state().traces.length,1);
 s.press(45,45);s.move([45,45],[112,45],{ms:33});s.lift(112,45);s.turn();
 let saved=s.state();
 assert.ok(saved.traces.length>=4);
 assert.ok(links(saved.traces).edges.length>1);
 for(const k of ['heights','paint','forest'])assert.deepEqual(saved[k],old[k]);
 s.undo();assert.equal(s.state().traces.length,1);
 await s.open(saved);assert.deepEqual(s.state().traces,saved.traces);
 s.tool('paint');pick('Cottage');
 s.press(20,45,{shiftKey:true});s.lift(20,45);
 assert.equal(s.state().traces.length,saved.traces.length-1);
 s.undo();assert.deepEqual(s.state().traces,saved.traces);
 for(const action of ['visible','locked']){
  const toggle=()=>s.doc.querySelector('[data-layer="traces"][data-action="'+action+'"]').click();
  toggle();s.press(20,85);s.lift(20,85);assert.equal(s.state().traces.length,saved.traces.length);toggle();
 }
 s.app.mapPicture(256);
});
test('all swatches and returning to material painting',async()=>{
 await s.newMap();s.tool('paint');
 kinds.forEach((k,i)=>{pick(k);s.press(15+i*22,70);s.lift(15+i*22,70)});
 assert.deepEqual(s.state().traces.map(t=>t.kind),kinds);
 s.doc.querySelector('[data-material="2"]').click();
 s.press(65,30);s.lift(65,30);assert.ok(s.state().paintAlpha.some(Boolean));
 assert.equal(s.state().traces.length,5);
 assert.throws(()=>readTraces([{...s.state().traces[0],angle:Infinity}],128,128));
});
test('drag an existing trace without changing its design',async()=>{
 await s.newMap();s.tool('paint');pick('Cottage');
 s.press(20,20);s.lift(20,20);const [a]=s.state().traces;
 s.press(20,20);s.move([20,20],[70,70],{ms:60});s.lift(70,70);
 const [b]=s.state().traces;
 assert.equal(s.state().traces.length,1);assert.ok(Math.abs(b.x-70)<.1);assert.equal(a.seed,b.seed);
 s.undo();assert.deepEqual(s.state().traces,[a]);
});
test('place from orbit and return to the map',async()=>{
 await s.newMap();s.$('mode3d').click();s.$('orbit-reset').click();s.tool('paint');pick('Cottage');s.turn(80);
 const mini=s.$('preview');
 for(const type of ['pointermove','pointerdown','pointerup']){
  mini['on'+type](Object.assign(new s.w.MouseEvent(type,{clientX:512,clientY:430,button:0}),{pointerId:1,pointerType:'mouse'}));s.turn(35);
 }
 assert.equal(s.state().traces.length,1);
 s.$('mode2d').click();s.turn(40);assert.equal(s.state().traces.length,1);
});
