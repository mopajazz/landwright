import {test} from 'node:test';
import assert from 'node:assert/strict';
import {difference,openStudio} from './support/studio.mjs';

const studio=await openStudio();
const {$,brush,fresh,ground,height,key,lift,move,press,set,state,tool,turn,undo}=studio;
const KINDS=['soft','sharp','rough','scattered'];
const changed=before=>difference(before,ground()).cells.length,most=before=>difference(before,ground()).most;
// Hills to smooth or flatten.
function hills(){
  tool('raise');brush('sharp');set('size',8);
  for(let x=30;x<=100;x+=14){press(x,64);turn(500);lift(x,64)}
  set('size',24);brush('soft');turn(100);
}

test('Raise and Lower go on for as long as the button is down, and stop when it is let go',async()=>{
  for(const [t,way] of [['raise',1],['lower',-1]])for(const kind of KINDS){
    const before=await fresh(t);brush(kind);
    press(64,64);turn(1000);const one=most(before);
    turn(1000);const two=most(before);
    lift(64,64);const end=ground();
    assert.ok(one>10,`${t} ${kind}: ${one} after a second`);
    // Digging ends at the lowest ground there is, 60 down.
    assert.ok(two>one+10||two>59,`${t} ${kind}: ${one} after one second, ${two} after two`);
    assert.ok(end.heights.every((h,i)=>(h-before.heights[i])*way>=0),`${t} ${kind} went the wrong way`);
    turn(500);assert.equal(changed(end),0,`${t} ${kind} went on after it was let go`);
    undo();assert.equal(changed(before),0,'one step to undo');
  }
});
test('a drag raises the ground all along, and more than it used to',async()=>{
  const before=await fresh();
  press(30,64);move([30,64],[100,64],{ms:1500});lift(100,64);
  // The same drag with the old brush added 5.4.
  for(let x=45;x<=85;x+=5)assert.ok(height(x,64)-80>8,`${height(x,64)-80} at ${x}`);
  assert.equal(height(64,20),80);
  undo();assert.equal(changed(before),0);
});
test('Shift turns the brush around, also while it rests',async()=>{
  await fresh();brush('sharp');
  press(64,64);turn(1000);const up=height(64,64);
  key('Shift','keydown',{shiftKey:true});turn(100);
  assert.ok(height(64,64)>up-8,`it fell from ${up} to ${height(64,64)} at once`);
  turn(500);const down=height(64,64);
  assert.ok(down<up-3&&down>82,`from ${up} to ${down}`);
  key('Shift','keyup');turn(500);
  assert.ok(height(64,64)>down+3);
  move([64,64],[64.2,64],{ms:20});lift(64,64);
  tool('lower');press(64,64,{shiftKey:true});const low=height(64,64);turn(500);assert.ok(height(64,64)>low+3);lift(64,64,{shiftKey:true});
});
test('Smooth and Flatten go on while the pointer rests',async()=>{
  await fresh();hills();
  tool('smooth');const rough=ground();
  press(58,64);turn(150);const first=most(rough);turn(1500);const later=ground();lift(58,64);
  const relief=s=>{let least=Infinity,top=0;for(let x=50;x<=66;x++){const h=s.heights[64*128+x];least=Math.min(least,h);top=Math.max(top,h)}return top-least};
  assert.ok(relief(later)<.7*relief(rough),`from ${relief(rough)} to ${relief(later)}`);assert.ok(most(rough)>first+.5);
  tool('flatten');set('target',100);const before=height(58,64);
  press(58,64);turn(2500);lift(58,64);
  assert.ok(Math.abs(height(58,64)-100)<1.5,`${height(58,64)}, it was ${before}`);
});
test('the brush stops when the window loses the pointer, or a second finger lands',async()=>{
  const before=await fresh();
  press(64,64);turn(500);studio.w.dispatchEvent(new studio.w.Event('blur'));
  const left=ground();assert.ok(most(before)>3);turn(1000);
  assert.equal(changed(left),0,'it went on after the window was left');
  move([64,64],[90,64],{ms:200});assert.equal(changed(left),0,'moving went on without a press');
  lift(90,64);undo();
  const touch=(id,isPrimary)=>({touch:{pointerId:id,pointerType:'touch',isPrimary}});
  press(64,64,touch(1,true));turn(800);assert.ok(most(before)>5);
  press(80,80,touch(2,false));turn(800);
  assert.equal(changed(before),0,'the first finger left a mark');
  lift(80,80,touch(2,false));lift(64,64,touch(1,true));turn(300);
  assert.equal(changed(before),0);
});
test('undoing while the button is down ends the stroke',async()=>{
  const before=await fresh();
  press(64,64);turn(1000);key('z','keydown',{ctrlKey:true});turn(1000);
  assert.equal(changed(before),0);lift(64,64);
});
test('strokes land under the pointer on wide and tall maps, up to every edge',async()=>{
  for(const shape of ['wide','tall']){
    await fresh('raise',{size:128,shape});const before=studio.ground(),{w,h}=studio.size();
    assert.notEqual(w,h);brush('sharp');
    for(const [x,y] of [[w>>1,h>>1],[0,h>>1],[w-1,h>>1],[w>>1,0],[w>>1,h-1],[w-1,h-1]]){
      press(x,y);turn(600);lift(x,y);
      const {cells}=difference(before,studio.ground());
      assert.ok(cells.includes(y*w+x),`nothing at ${x}, ${y} of ${w} by ${h}`);
      for(const i of cells)assert.ok(Math.hypot(i%w-x,Math.floor(i/w)-y)<=13,`${shape}: a mark at ${i%w}, ${Math.floor(i/w)} from ${x}, ${y}`);
      undo();turn(20);assert.equal(difference(before,studio.ground()).cells.length,0);
    }
    brush('sharp',{straight:true});press(20,20);move([20,20],[w-20,h-20],{ms:300});lift(w-20,h-20);turn(20);
    assert.ok(height(w>>1,h>>1)>84,`${shape}: no line through the middle`);undo();
  }
});
test('the ground eases toward what a held brush asks for, and gets there',async()=>{
  await fresh();studio.motion.matches=false;
  // What is saved is what the brush asked for, not what is shown on the way there.
  const saved=(x,y)=>state().heights[y*128+x];
  try{
    press(64,64);turn(1500);const asked=saved(64,64),seen=height(64,64);
    assert.ok(asked>90,`${asked}`);assert.ok(seen>80&&seen<asked,`it shows ${seen} of ${asked}`);
    lift(64,64);turn(6000);
    assert.ok(Math.abs(height(64,64)-asked)<3,`${height(64,64)} instead of ${asked}`);
    // The same for a line that grows.
    undo();brush('sharp',{straight:true});press(30,64);move([30,64],[90,64],{ms:300});turn(2000);
    assert.ok(height(60,64)>88);assert.equal(saved(60,64),80);
    key('Escape');turn(1500);assert.equal(height(60,64),80);lift(90,64);
  }finally{studio.motion.matches=true;turn(100)}
});
test('nothing keeps the page busy once the brush is let go',async()=>{
  await fresh();press(64,64);turn(300);assert.ok(studio.pending()>0);lift(64,64);turn(8000);
  assert.equal(studio.pending(),0);
});
test('the keys for size and strength work in the middle of a stroke',async()=>{
  const before=await fresh();brush('sharp');
  press(64,64);turn(300);const narrow=changed(before);
  for(let i=0;i<2;i++)key('W','keydown',{shiftKey:true});turn(300);
  assert.ok(changed(before)>narrow*2.2);lift(64,64);
});
