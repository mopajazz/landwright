import {test} from 'node:test';
import assert from 'node:assert/strict';
import {difference,openStudio} from './support/studio.mjs';

const studio=await openStudio();
const {$,brush,fresh,ground,height,key,lift,move,press,set,state,tool,turn,undo}=studio;
const changed=before=>difference(before,ground()).cells.length,most=before=>difference(before,ground()).most;

test('a straight line runs from press to release, and only grows once it rests',async()=>{
  for(const t of ['raise','lower','flatten']){
    const before=await fresh(t);if(t==='flatten')set('target',110);brush('sharp',{straight:true});
    press(30,40);move([30,40],[90,120],{ms:400});move([90,120],[95,40],{ms:900});
    const aimed=most(before);
    turn(300);assert.ok(Math.abs(most(before)-aimed)<.01,`${t} grew before it was at rest`);
    // Saved maps never hold a line that is still being aimed.
    assert.equal(difference(before,state()).cells.length,0);
    turn(1500);lift(95,40);turn(20);
    const after=state(),{cells}=difference(before,after);
    assert.ok(cells.length>1200,`${t} changed ${cells.length} cells`);
    for(const i of cells)assert.ok(Math.abs(Math.floor(i/128)-40)<=12,`${t} left a trace at ${i%128}, ${Math.floor(i/128)}`);
    const along=[45,55,65,75,85].map(x=>after.heights[40*128+x]);
    assert.ok(Math.max(...along)-Math.min(...along)<.01,`${t} is uneven: ${along}`);
    assert.ok(Math.abs(along[0]-80)>(t==='flatten'?20:12),`${t} grew to ${along[0]} only`);
    undo();assert.equal(changed(before),0,`${t} is not one step to undo`);
  }
});
test('Escape takes a line back, and leaves undo and redo alone',async()=>{
  await fresh();press(40,40);turn(500);lift(40,40);undo();
  const before=state();assert.equal($('redo').disabled,false);const steps=$('undo').title;
  brush('rough',{straight:true});
  press(30,64);move([30,64],[90,64],{ms:300});turn(1200);key('Escape');
  move([90,64],[60,30],{ms:200});lift(60,30);turn(500);
  assert.equal(changed(before),0);
  assert.equal($('redo').disabled,false);assert.equal($('undo').title,steps);
});
test('Shift turns a line around while it is aimed',async()=>{
  await fresh();brush('sharp',{straight:true});
  press(30,64);move([30,64],[90,64],{ms:300});key('Shift','keydown',{shiftKey:true});turn(50);lift(90,64,{shiftKey:true});turn(20);
  assert.ok(height(60,64)<76,`${height(60,64)}`);
});
