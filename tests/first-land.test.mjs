import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';

const FRONT='https://example.test/';
const has=(page,name)=>page.doc.body.classList.contains(name);
// A drag with one finger, a few frames long.
function drag(page,points=[[120,420],[160,380],[210,360],[260,390]],more={}){
 page.touch('down',...points[0],more);page.turn(20);
 for(const p of points.slice(1)){page.touch('move',...p,more);page.turn(20)}
 return points.at(-1);
}

test('Pocket at its own address has no opening',async()=>{
 const page=await openPocket({tag:'pocket'});
 assert.equal(has(page,'intro'),false);
 assert.equal(page.$('maps').open,true,'a first visit still starts with Land or Water');
});

for(const [name,url] of [['the front address',FRONT],['the same page by name','https://example.test/index.html'],['the address GitHub sends people to','https://example.test/app/pocket.html?first']])
 test('open water, and nothing to choose, at '+name,async()=>{
  const page=await openPocket({tag:url,url});
  assert.equal(has(page,'intro'),true);
  assert.notEqual(page.$('maps').open,true);
  assert.equal(page.$('line').textContent,'It’s just water.');
  assert.equal(page.land(),0);
 });

test('a finger makes land, and nothing is stored',async()=>{
 const page=await openPocket({tag:'draw',url:FRONT}),at=drag(page);
 assert.equal(has(page,'touched'),true,'the line and the hint go at the first touch');
 page.touch('up',...at);page.turn(50);
 assert.ok(page.land()>400,`${page.land()} cells of land`);
 assert.equal(page.w.localStorage.length,0);
});

test('nothing but one finger or the left button does anything',async()=>{
 const page=await openPocket({tag:'only',url:FRONT}),before=page.view(),looks=page.doc.body.className;
 const nothing=what=>{page.turn(50);assert.equal(page.land(),0,what);assert.equal(page.view(),before,what);assert.equal(page.doc.body.className,looks,what)};
 for(const [what,more] of [['a second finger',{id:2}],['the right button',{pointerType:'mouse',button:2}],['the middle button',{pointerType:'mouse',button:1}],['a drag with Shift',{pointerType:'mouse',shiftKey:true}]]){
  const at=drag(page,undefined,more);page.touch('up',...at,more);nothing(what);
 }
 let stopped=0;
 page.world.onwheel({clientX:200,clientY:400,deltaY:-300,preventDefault(){stopped++}});nothing('the wheel');
 assert.equal(stopped,1,'and the page itself doesn’t scroll or zoom');
 for(const key of ['Tab','c','z','Escape'])globalThis.onkeydown({key,target:page.doc.body,ctrlKey:key==='z',preventDefault(){assert.fail(key+' is left to the browser')}}),nothing(key);
});

test('a second finger during a drag leaves the drag alone',async()=>{
 const page=await openPocket({tag:'pinch',url:FRONT}),before=page.view(),at=drag(page);
 page.touch('down',300,600,{id:2});page.touch('move',340,700,{id:2});page.touch('up',340,700,{id:2});
 page.touch('move',290,420);page.turn(20);page.touch('up',290,420);page.turn(50);
 assert.ok(page.land()>400);assert.equal(page.view(),before);
});

test('a palm resting beside a stylus leaves the drag alone',async()=>{
 const page=await openPocket({tag:'palm',url:FRONT}),before=page.view(),pen={pointerType:'pen'},palm={id:2,isPrimary:true};
 drag(page,undefined,pen);page.touch('down',300,600,palm);page.touch('move',340,700,palm);page.turn(20);
 page.touch('move',290,420,pen);page.turn(20);page.touch('up',340,700,palm);page.touch('up',290,420,pen);page.turn(50);
 assert.ok(page.land()>400);assert.equal(page.view(),before);
});
test('a drag the browser takes away leaves open sea, and the hint comes back',async()=>{
 const page=await openPocket({tag:'cancel',url:FRONT,still:false}),at=drag(page);
 page.touch('cancel',...at);page.turn(50);
 assert.equal(page.land(),0);assert.equal(has(page,'touched'),false);
 let shown=0;const ring=page.doc.querySelector('#hint circle');
 for(let i=0;i<70;i++){page.turn(100);shown=Math.max(shown,+ring.getAttribute('opacity'))}
 assert.ok(shown>.5);
});

test('the hint presses and glides, and never makes land',async()=>{
 const page=await openPocket({tag:'hint',url:FRONT,still:false}),[trail,ring]=page.$('hint').children,places=new Set;
 for(let i=0;i<70;i++){page.turn(100);if(+ring.getAttribute('opacity')>.5)places.add(ring.getAttribute('cx'))}
 assert.ok(places.size>5,'it moves');assert.equal(page.land(),0);
});

test('with animations off the hint is a still dotted line',async()=>{
 const page=await openPocket({tag:'still',url:FRONT}),[trail,ring]=page.$('hint').children;
 assert.ok(+trail.getAttribute('opacity')>0);assert.equal(trail.style.strokeLinecap,'round');
 const looks=page.$('hint').innerHTML;page.turn(3000);assert.equal(page.$('hint').innerHTML,looks);
});

test('the keyboard comes first to a way past the opening',async()=>{
 const page=await openPocket({tag:'keys',url:FRONT}),first=page.doc.querySelector('a[href],button,input,[tabindex]');
 assert.equal(first.textContent,'Go straight to the editor');assert.equal(first.getAttribute('href'),'studio.html');
});
