import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';

const FRONT='https://example.test/';
const has=(page,name)=>page.doc.body.classList.contains(name);
function draw(page,points=[[120,420],[160,380],[210,360],[260,390]]){
 page.touch('down',...points[0]);page.turn(20);
 for(const p of points.slice(1)){page.touch('move',...p);page.turn(20)}
 page.touch('up',...points.at(-1));
}
const tap=page=>draw(page,[[200,420]]);
// On through the New world window, as it stands when it opens, keeping the island.
const begin=page=>{page.$('inPocket').click();page.press('Start with Water',page.$('newworld'))};
async function pocket(page){begin(page);await page.settle();page.turn(1200);await page.settle()}
// Turned, and further away than the water was.
const block=view=>{const [cos,,sin]=view.split(' ').map(Number);return cos<.95&&sin<.7};
// Two maps from earlier visits, as Pocket keeps them, with some land on each.
async function twoMaps(){
 const page=await openPocket({tag:'maker'});
 for(const x of [150,240]){
  if(!page.$('maps').open){page.$('logo').click();page.press('New map',page.$('maps'))}
  page.press('Water',page.$('maps'));page.turn(50);draw(page,[[x,420],[x+40,400]]);page.turn(50);
 }
 return {...page.w.localStorage};
}

test('a real piece of land is followed by the whole block, a second after the lift',async()=>{
 const page=await openPocket({tag:'reveal',url:FRONT}),close=page.view();
 draw(page);page.turn(1000);
 assert.equal(has(page,'revealed'),false);assert.equal(page.view(),close);
 page.turn(200);
 assert.equal(has(page,'revealed'),true);assert.ok(block(page.view()),page.view());
});
test('the ways on can be seen and pressed once the block is in view, and not before',async()=>{
 const page=await openPocket({tag:'button',url:FRONT}),looks=()=>{const s=page.w.getComputedStyle(page.$('onward'));return [s.visibility,s.opacity,s.pointerEvents].join(' ')};
 draw(page);page.turn(500);assert.equal(looks(),'hidden 0 none');
 page.turn(700);assert.equal(looks(),'visible 1 auto');
 const plain=await openPocket({tag:'button plain',url:FRONT,webgl:false}),s=plain.w.getComputedStyle(plain.$('onward'));
 assert.equal([s.visibility,s.opacity,s.pointerEvents].join(' '),'visible 1 auto');
});
test('a single tap is given longer, in case there is more to come',async()=>{
 const page=await openPocket({tag:'tap',url:FRONT});
 tap(page);assert.ok(page.land()>0||(page.turn(20),page.land()>0));page.turn(4000);assert.equal(has(page,'revealed'),false);
 page.turn(600);assert.equal(has(page,'revealed'),true);
});
test('a new touch starts the wait again',async()=>{
 const page=await openPocket({tag:'again',url:FRONT});
 draw(page);page.turn(900);
 page.touch('down',150,300);page.turn(3000);assert.equal(has(page,'revealed'),false,'not while a finger is down');
 page.touch('up',150,300);page.turn(1000);assert.equal(has(page,'revealed'),false);
 page.turn(200);assert.equal(has(page,'revealed'),true);
});
test('the view moves away smoothly, and nobody draws while it does',async()=>{
 const page=await openPocket({tag:'fly',url:FRONT,still:false});
 draw(page);page.turn(1150);const land=page.land(),seen=new Set;
 for(let i=0;i<10;i++){page.turn(100);seen.add(page.view())}
 assert.ok(seen.size>6,`${seen.size} different views`);
 tap(page);page.turn(20);assert.equal(page.land(),land);assert.equal(has(page,'revealed'),false);
 page.turn(1500);assert.equal(has(page,'revealed'),true);assert.ok(block(page.view()));
});
test('a window that changes size keeps the picture for the moment',async()=>{
 const page=await openPocket({tag:'size',url:FRONT,still:false}),turnPhone=()=>{[globalThis.innerWidth,globalThis.innerHeight]=[innerHeight,innerWidth];globalThis.onresize();page.turn(50)};
 const [,,steep]=page.view().split(' ');turnPhone();assert.equal(page.view().split(' ')[2],steep,'still close over the water');turnPhone();
 draw(page);page.turn(1500);assert.equal(has(page,'revealed'),false);
 turnPhone();assert.equal(has(page,'revealed'),true);
 const there=page.view();assert.ok(block(there));page.turn(3000);assert.equal(page.view(),there,'and stays');
});
test('Start with Water brings the tools in around the island and keeps it',async()=>{
 const page=await openPocket({tag:'forge',url:FRONT,storage:{pocketBrushes:'{"Land":{"kind":"soft","size":60}}'}}),{w,doc,$}=page;
 draw(page);page.turn(1200);const land=page.land();assert.deepEqual(Object.keys(w.localStorage),['pocketBrushes']);
 await pocket(page);
 for(const name of ['intro','touched','revealed','awake','arriving'])assert.equal(has(page,name),false,name);
 assert.equal($('first'),null);assert.equal(page.land(),land);
 assert.equal(w.location.pathname,'/pocket.html');assert.equal(w.location.search,'');assert.equal(doc.title,'Untitled world · Landwright Pocket');
 const {maps}=JSON.parse(w.localStorage.pocketMaps);assert.deepEqual(maps.map(m=>m.name),['Untitled world']);
 assert.equal($('quickSize').value,'60','the visitor’s own brush');assert.equal(JSON.parse(w.localStorage.pocketBrushes).Land.size,60);
 const again=await openPocket({tag:'reload',storage:{...w.localStorage}});
 assert.notEqual(again.$('maps').open,true);assert.ok(Math.abs(again.land()-land)<5,'it is there after a reload');
});
test('turning the phone while the tools come in ends the opening, with the whole map in view',async()=>{
 const page=await openPocket({tag:'turned',url:FRONT,still:false});
 draw(page);page.turn(4000);begin(page);page.turn(400);
 assert.equal(has(page,'arriving'),true);tap(page);
 [globalThis.innerWidth,globalThis.innerHeight]=[innerHeight,innerWidth];globalThis.onresize();
 assert.equal(has(page,'arriving'),false);assert.equal(page.$('first'),null);
 const view=page.view();page.turn(1500);assert.equal(page.view(),view);
 page.$('home').click();assert.equal(page.view(),view);
});
test('after that it is Pocket: undo, the wheel and drawing work',async()=>{
 const page=await openPocket({tag:'after',url:FRONT});
 draw(page);page.turn(1200);await pocket(page);const land=page.land(),view=page.view();
 tap(page);page.turn(50);assert.ok(page.land()>=land);
 page.world.onwheel({clientX:200,clientY:400,deltaY:-300,preventDefault(){}});assert.notEqual(page.view(),view);
 page.$('undo').click();page.$('undo').click();page.turn(50);assert.equal(page.land(),0);
});
test('maps from earlier visits are left exactly as they were',async()=>{
 const before=await twoMaps(),kept=Object.keys(before).filter(k=>/^pocketWorld/.test(k));assert.equal(kept.length,2);
 const page=await openPocket({tag:'maps',url:FRONT,storage:before}),{w}=page;
 assert.equal(page.land(),0,'the sea is empty all the same');
 draw(page);page.turn(1200);assert.deepEqual({...w.localStorage},before,'nothing is stored yet');
 await pocket(page);
 for(const key of kept)assert.equal(w.localStorage[key],before[key]);
 assert.deepEqual(JSON.parse(w.localStorage.pocketMaps).maps.map(m=>m.name),['Map 1','Map 2','Untitled world']);
});
test('a map from the days without an edge is still brought back, but not before the choice',async()=>{
 const block=new Uint8Array(1+2*64*64),view=new DataView(block.buffer);
 for(let k=0;k<64*64;k++)view.setUint16(1+2*k,k<900?9000:4400,true);
 const before={pocketMaps:'{"next":10,"maps":[{"id":9,"name":"Wide","vault":true}]}','pocketWorld9/':'{"blocks":[65],"bare":true}','pocketWorld9/65':btoa(String.fromCharCode(...block))};
 const page=await openPocket({tag:'wide',url:FRONT,storage:before}),{w}=page;
 draw(page);page.turn(1200);assert.deepEqual({...w.localStorage},before);
 await pocket(page);
 const {maps}=JSON.parse(w.localStorage.pocketMaps);
 assert.deepEqual(maps.map(m=>[m.name,m.vault]),[['Wide',undefined],['Untitled world',undefined]]);assert.ok(w.localStorage.pocketWorld9);
});
test('a browser that keeps nothing says so, and the island stays',async()=>{
 const page=await openPocket({tag:'refused',url:FRONT,storage:null});
 draw(page);page.turn(1200);const land=page.land();await pocket(page);
 assert.equal(has(page,'intro'),false);assert.equal(page.land(),land);
 assert.match(page.$('msg').textContent,/can’t save/);
});
test('without WebGL 2 there is the name and a way to Studio',async()=>{
 const page=await openPocket({tag:'plain',url:FRONT,webgl:false});
 assert.equal(has(page,'plain'),true);
 assert.equal(page.$('skip').getAttribute('href'),'studio.html');assert.equal(page.$('inPocket'),null);
 const link=page.$('onward').querySelector('a:only-child');
 assert.equal(link.getAttribute('href'),'studio.html');assert.equal(link.textContent,'Continue in Studio');
});
