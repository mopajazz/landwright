import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';
const {besideBrush}=await import('../app/lw/pocket-height.mjs');
const phone=await openPocket(),{$,doc,turn,touch,start}=phone;
const label=()=>$('height'),number=()=>+label().querySelector('b').textContent,note=()=>label().querySelector('span');
const shown=()=>!label().hidden&&!label().classList.contains('gone');

const area={x0:84,y0:70,x1:378,y1:780},size={w:90,h:40};
test('the number stands beside the brush, clear of the finger and of a hill rising from it',()=>{
 const at=besideBrush({x:300,y:400},60,size,area);
 assert.equal(at.side,'left');
 assert.ok(at.x+size.w<=300-60,'outside the brush');
 assert.ok(at.y<400&&at.y+size.h>360,'about level with the finger, a little higher');
});
test('it goes to the other side where there is no room, and stays there while it can',()=>{
 const right=besideBrush({x:140,y:400},60,size,area);
 assert.equal(right.side,'right');assert.ok(right.x>=200);
 assert.equal(besideBrush({x:180,y:400},60,size,area,'right').side,'right');
 assert.equal(besideBrush({x:300,y:400},60,size,area,'right').side,'left');
});
test('it never leaves the screen, however large the brush',()=>{
 for(const x of [0,90,195,231,300,390])for(const y of [0,60,400,844])for(const reach of [5,60,400]){
  const at=besideBrush({x,y},reach,size,area);
  assert.ok(at.x>=area.x0&&at.x+size.w<=area.x1&&at.y>=area.y0&&at.y+size.h<=area.y1,JSON.stringify({x,y,reach,at}));
 }
});
test('with the largest brush it still leaves the finger free',()=>{
 for(let x=area.x0;x<=area.x1;x+=7){
  const at=besideBrush({x,y:400},400,size,area);
  assert.ok(at.x+size.w<=x-20||at.x>=x+20,`finger at ${x}, number from ${at.x}`);
 }
});

test('raising shows the height under the finger, and it climbs while you hold',()=>{
 start('Land','Sculpt','Raise');
 assert.equal(label().hidden,true);
 touch('down',250,400);turn(120);
 assert.ok(shown());assert.match(label().textContent,/^Height\s*\d+$/);
 const first=number();turn(500);
 assert.ok(number()>first,`${first}, then ${number()}`);
});
test('there are no X and Z to puzzle over',()=>{
 assert.equal($('readout'),null);assert.doesNotMatch(label().textContent,/[XZ]/);
});
test('it moves along with the finger',()=>{
 const before=label().style.left;
 for(let x=250;x<=330;x+=10){touch('move',x,420);turn()}
 assert.notEqual(label().style.left,before);
});
test('letting go leaves the result up for a moment',()=>{
 const last=number();touch('up',330,420);turn(50);
 assert.equal(label().hidden,false);assert.ok(label().classList.contains('gone'),'on its way out');
 assert.ok(Math.abs(number()-last)<=1);
});
test('off the edge of the map there is no height to show; back on it there is',()=>{
 touch('down',250,400);turn(60);assert.ok(shown());
 touch('move',250,-4000);turn();assert.equal(label().hidden,true);
 touch('move',280,430);turn();assert.ok(shown());
 touch('up',280,430);turn(60);
});
test('a second finger moves the map, so the number goes at once',()=>{
 touch('down',250,400);turn(60);assert.ok(shown());
 touch('down',300,500,{id:2});assert.equal(label().hidden,true);
 touch('up',250,400);touch('up',300,500,{id:2});turn(60);assert.equal(label().hidden,true);
});
test('Flatten also says how far the ground is from its target',()=>{
 phone.press('Flatten',doc.querySelector('aside'));
 $('target').value='70';$('target').oninput();
 touch('down',200,510);turn(17);
 assert.equal(note().hidden,false);assert.match(note().textContent,/^\d+ above target$/);
 turn(8000);assert.equal(note().textContent,'at target');assert.equal(number(),70);
 touch('up',200,510);turn(50);
 phone.press('Raise',doc.querySelector('aside'));touch('down',250,300);turn(60);
 assert.equal(note().hidden,true);touch('up',250,300);turn(60);
});
test('digging a lake shows it too; painting and drawing land do not',()=>{
 phone.press('Water',doc.querySelector('nav'));phone.press('Lake',doc.querySelector('aside'));
 touch('down',250,300);turn(60);assert.ok(shown());assert.ok(number()<62,'a lake bed lies below the sea');
 touch('up',250,300);turn(1500);
 for(const group of ['Paint','Land']){
  phone.press(group,doc.querySelector('nav'));touch('down',250,350);turn(100);
  assert.equal(shown(),false,group);touch('up',250,350);turn(60);
 }
});
