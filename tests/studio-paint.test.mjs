import {test} from 'node:test';
import assert from 'node:assert/strict';
import {difference,openStudio} from './support/studio.mjs';
const {brushShape}=await import('../app/lw/brush-shapes.mjs');

const studio=await openStudio();
const {$,brush,doc,key,lift,move,newMap,press,set,state,tool,turn,undo}=studio;
const KINDS=['soft','sharp','rough','scattered'],N=128,cell=(x,y)=>y*N+x;
// Everything paint can change.
const PAINTED=['paint','paintColors','paintAlpha','forest','heights'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const material=id=>doc.querySelector(`[data-material="${id}"]`).click(),biome=key=>doc.querySelector(`[data-biome-brush="${key}"]`).click();
// The things that lay paint, and how each is picked.
const PAINTS={
  sand:()=>{tool('paint');material(2)},
  trees:()=>{tool('paint');material(4)},
  jungle:()=>{tool('paint');biome('jungle')},
  path:()=>tool('path')
};
async function fresh(pick=PAINTS.sand){
  await newMap({size:N});pick();set('size',24);set('opacity',100);brush('soft');
  return state();
}
test('paint covers what its brush covers',async()=>{
  const before=await fresh();
  for(const kind of KINDS)for(const square of [false,true]){
    brush(kind,{square});press(64,64);turn(400);lift(64,64);
    const after=state(),weigh=brushShape({kind,square},12),home=studio.size();let n=0;
    for(let i=0;i<N*N;i++){
      const x=i%N,y=Math.floor(i/N),want=weigh(home.x+x,home.y+y,x-64,y-64);if(want)n++; // patterns are counted from the corner of the world
      assert.ok(Math.abs(after.paintAlpha[i]-want)<.0002,`${kind} ${square?'square':'round'}: ${after.paintAlpha[i]} instead of ${want} at ${x}, ${y}`);
    }
    assert.ok(n>120);assert.equal(after.paint[cell(64,64)]===2||kind==='scattered',true);
    undo();assert.ok(same(before,state()));
  }
});
test('one stroke never paints more than Opacity, and has no gaps however fast it is',async()=>{
  await fresh();brush('sharp');set('opacity',50);
  press(20,64);move([20,64],[108,64],{ms:33});move([108,64],[20,64],{ms:300});turn(500);lift(20,64);
  const {paintAlpha}=state();
  for(let x=20;x<=108;x++)assert.equal(paintAlpha[cell(x,70)],.5,`${paintAlpha[cell(x,70)]} at ${x}`);
  assert.ok(Math.max(...paintAlpha)<=.5);
});
test('a straight line of paint leaves no trace of where it was aimed before',async()=>{
  for(const [name,pick] of Object.entries(PAINTS))for(const kind of ['soft','rough']){
    const before=await fresh(pick);
    // Something to paint over, trees too.
    PAINTS.jungle();brush('sharp');set('size',60);press(40,50);lift(40,50);set('size',24);pick();const under=state();
    brush(kind,{straight:true});
    press(30,64);move([30,64],[40,110],{ms:150});move([40,110],[60,20],{ms:150});
    // Saved maps never hold a line that is still being aimed.
    assert.ok(same(under,state()),`${name} ${kind}: the line is saved while it is aimed`);
    move([60,20],[96,64],{ms:150});turn(1500);lift(96,64);turn(20);const aimed=state();
    undo();assert.ok(same(under,state()),`${name} ${kind}: not one step to undo`);
    press(30,64);studio.pointer('pointermove',96,64);turn(20);lift(96,64);turn(20);const straight=state();
    // Undo brings paint back rounded to four digits, and the second line starts from there.
    for(const k of PAINTED)assert.ok(difference(aimed,straight,k).most<.0003,`${name} ${kind}: aiming left a trace in ${k}`);
    const changed=new Set(PAINTED.flatMap(k=>difference(under,straight,k,k==='paintColors'?3:1).cells));
    assert.ok(changed.size>400,`${name} ${kind} changed ${changed.size} cells`);
    for(const i of changed)assert.ok(Math.abs(Math.floor(i/N)-64)<=12);
    undo();undo();assert.ok(same(before,state()));
  }
});
test('Escape takes a painted line back, and leaves undo and redo alone',async()=>{
  for(const [name,pick] of Object.entries(PAINTS)){
    await fresh(pick);press(100,100);move([100,100],[110,100],{ms:100});lift(110,100);undo();
    const before=state(),steps=$('undo').title;assert.equal($('redo').disabled,false);
    brush('scattered',{straight:true});
    press(30,64);move([30,64],[90,64],{ms:200});key('Escape');move([90,64],[60,30],{ms:100});lift(60,30);turn(300);
    assert.ok(same(before,state()),name);assert.equal($('redo').disabled,false);assert.equal($('undo').title,steps);
  }
});
test('Shift erases, along a line too, and in the middle of a stroke',async()=>{
  await fresh();brush('sharp');set('size',60);press(64,64);lift(64,64);set('size',10);
  brush('sharp',{straight:true});
  press(45,64);move([45,64],[85,64],{ms:200});key('Shift','keydown',{shiftKey:true});turn(20);lift(85,64,{shiftKey:true});key('Shift','keyup');turn(20);
  let s=state();
  assert.equal(s.paintAlpha[cell(64,64)],0);assert.equal(s.paintAlpha[cell(64,75)],1);assert.equal(s.paint[cell(64,64)],0);
  // Painting, then taking away what was just painted, without letting go.
  await fresh();brush('sharp');
  press(30,64);move([30,64],[90,64],{ms:200});key('Shift','keydown',{shiftKey:true});move([90,64],[60,64],{ms:200,shiftKey:true});lift(60,64,{shiftKey:true});key('Shift','keyup');
  s=state();assert.equal(s.paintAlpha[cell(35,64)],1);assert.equal(s.paintAlpha[cell(75,64)],0,'what was just painted is still there');
  undo();assert.ok(!state().paintAlpha.some(a=>a));
});
test('trees and paths follow the brush, and a path keeps trees off',async()=>{
  await fresh(PAINTS.trees);brush('sharp',{square:true});set('size',60);press(64,64);lift(64,64);
  let {forest}=state();
  assert.ok(forest[cell(36,36)]>.5,'the corner of a square is empty');assert.equal(forest[cell(64,20)],0);
  tool('path');set('size',10);brush('sharp',{straight:true});press(40,64);move([40,64],[88,64],{ms:200});lift(88,64);turn(20);
  const s=state();
  for(let x=42;x<=86;x+=4){assert.equal(s.forest[cell(x,64)],0);assert.equal(s.paintAlpha[cell(x,64)],1)}
  assert.ok(s.forest[cell(64,72)]>.5);
});
test('River and Land work as always, whatever brush is in hand',async()=>{
  for(const [t,shiftKey] of [['river',false],['land',false],['land',true]]){
    const results=[];
    for(const [kind,options] of [['soft',{}],['scattered',{square:true,straight:true}],['sharp',{}]]){
      await newMap({size:N});tool('raise');set('size',24);brush(kind,options);tool(t);
      press(40,60,{shiftKey});move([40,60],[80,70],{ms:200,shiftKey});lift(80,70,{shiftKey});turn(100);
      const s=state();results.push(s.heights);assert.ok(s.heights.some(h=>Math.abs(h-80)>1),`${t} did nothing`);
    }
    assert.ok(same(results[0],results[1])&&same(results[0],results[2]),`${t} depends on the brush in hand`);
  }
});
test('a line needs a layer that is open, and some paint',async()=>{
  const before=await fresh();brush('soft',{straight:true});set('opacity',0);
  press(40,64);move([40,64],[80,64],{ms:100});lift(80,64);turn(50);assert.ok(same(before,state()));
  set('opacity',100);const lock=()=>doc.querySelector('[data-layer="surface"][data-action="locked"]').click();
  lock();const locked=state();press(40,64);move([40,64],[80,64],{ms:100});lift(80,64);turn(50);
  assert.ok(same(locked,state()));lock();
});
test('things from old projects are erased by hand, also with Straight line on',async()=>{
  await fresh();const old=state();old.marks=[{type:'tree',x:40,y:64,size:6,opacity:1},{type:'tree',x:70,y:64,size:6,opacity:1},{type:'tree',x:70,y:110,size:6,opacity:1}];
  Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'old.json',size:9,text:async()=>JSON.stringify(old)}]});await $('file').onchange();await studio.settle();
  tool('paint');brush('soft',{straight:true});set('size',10);$('erase-target').value='landmarks';$('erase-target').dispatchEvent(new studio.w.Event('change'));
  press(40,64,{shiftKey:true});move([40,64],[70,64],{ms:200,shiftKey:true});lift(70,64,{shiftKey:true});turn(50);
  assert.deepEqual(state().marks.map(m=>m.y),[110]);
});
test('Shift in the middle of a stroke cannot erase from a locked layer',async()=>{
  await fresh(PAINTS.trees);brush('sharp');set('size',60);press(64,64);lift(64,64);
  PAINTS.sand();set('size',24);$('erase-target').value='forests';$('erase-target').dispatchEvent(new studio.w.Event('change'));
  const lock=()=>doc.querySelector('[data-layer="forests"][data-action="locked"]').click();
  for(const straight of [false,true]){
    lock();brush('sharp',{straight});const {forest}=state();
    press(50,64);move([50,64],[60,64],{ms:100});key('Shift','keydown',{shiftKey:true});move([60,64],[80,64],{ms:100,shiftKey:true});turn(50);lift(80,64,{shiftKey:true});key('Shift','keyup');turn(20);
    assert.ok(same(forest,state().forest),`trees are gone, straight ${straight}`);lock();
  }
  press(50,64,{shiftKey:true});lift(50,64,{shiftKey:true});assert.ok(state().forest[cell(50,64)]<.5,'open again, it does erase');
});
