import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';
const phone=await openPocket(),{$,doc,turn,touch,start}=phone;
const label=()=>$('height'),number=()=>+label().querySelector('b').textContent,note=()=>label().querySelector('span');
const shown=()=>!label().hidden&&!label().classList.contains('gone');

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
test('it has one place, in the top bar, and stays there wherever the finger goes',()=>{
 assert.equal(label().parentElement,doc.querySelector('header'));
 for(const [x,y] of [[330,420],[100,300],[250,420]]){touch('move',x,y);turn();assert.ok(shown());assert.equal(label().getAttribute('style'),null)}
});
test('zoomed in, a finger can draw right through it, unlike the buttons beside it',()=>{
 const touches=e=>phone.w.getComputedStyle(e).getPropertyValue('pointer-events');
 assert.equal(touches(label()),'none');assert.equal(touches($('logo')),'auto');
});
test('letting go leaves the result up for a moment',()=>{
 const last=number();touch('up',250,420);turn(50);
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
