// The New world window that Keep shaping opens over the block.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';

const FRONT='https://example.test/';
const has=(page,name)=>page.doc.body.classList.contains(name);
async function atBlock(tag,more={}){
 const page=await openPocket({tag:'dialog '+tag,url:FRONT,...more}),points=[[120,420],[160,380],[210,360],[260,390]];
 page.touch('down',...points[0]);page.turn(20);
 for(const p of points.slice(1)){page.touch('move',...p);page.turn(20)}
 page.touch('up',...points.at(-1));page.turn(4000);
 assert.equal(has(page,'revealed'),true);
 const box=page.$('newworld');
 return {...page,box,ask(){page.$('inPocket').click();page.turn(20)},
  chosen:()=>[...box.querySelectorAll('input:checked')].map(i=>i.value).join(' '),
  pick:value=>box.querySelector(`[value=${value}]`).closest('label').click()};
}
const words=el=>el.textContent.replace(/\s+/g,' ').trim();

test('it waits for the button, and says what was asked for',async()=>{
 const page=await atBlock('words'),{box,doc}=page;
 assert.notEqual(box.open,true,'the opening comes first');page.ask();assert.equal(box.open,true);
 assert.equal(doc.getElementById(box.getAttribute('aria-labelledby')).textContent,'New world');
 const name=box.querySelector('input[type=text]');assert.equal(words(name.labels[0]),'Name');assert.equal(name.placeholder,'Untitled world');
 assert.deepEqual([...box.querySelectorAll('fieldset')].map(f=>[words(f.querySelector('legend')),[...f.querySelectorAll('label')].map(words)]),[
  ['Shape',['Square','Wide','Tall']],
  ['What are you making?',['World A whole planet','Continent One major landmass','Region A kingdom or campaign area','Local A valley or town']]]);
 assert.deepEqual([...box.querySelectorAll('button')].map(words),['Start with Land','Start with Water','Cancel']);
 assert.doesNotMatch(box.textContent,/\d|pixel|paper|size|seed/i);
 assert.equal(page.chosen(),'square region');
});
test('choosing moves the highlight, one of each',async()=>{
 const page=await atBlock('choose');page.ask();
 page.pick('tall');assert.equal(page.chosen(),'tall region');page.pick('world');assert.equal(page.chosen(),'tall world');
 page.pick('wide');page.pick('local');assert.equal(page.chosen(),'wide local');
});
for(const [how,leave] of [['Cancel',p=>p.press('Cancel',p.box)],['Escape',p=>p.box.close()]])
 test(how+' goes back to the block, the island and the button, and nothing is stored',async()=>{
  const page=await atBlock(how),{box,w}=page,land=page.land(),view=page.view(),looks=page.doc.body.className;
  page.ask();assert.equal(page.view(),view,'the block stands still behind it');
  box.querySelector('input[type=text]').value='Arden';page.pick('wide');leave(page);page.turn(2000);
  assert.equal(box.open,false);assert.equal(page.land(),land);assert.equal(page.view(),view);assert.equal(page.doc.body.className,looks);
  assert.equal(w.localStorage.length,0);assert.equal(w.location.pathname,'/');
  page.ask();assert.equal(box.open,true);assert.equal(box.querySelector('input[type=text]').value,'Arden');assert.equal(page.chosen(),'wide region');
 });
test('Enter in the name starts nothing, so it can’t cost anyone their island',async()=>{
 const page=await atBlock('enter'),{box,w}=page,land=page.land();page.ask();
 const form=box.querySelector('form'),asked=new w.Event('submit',{cancelable:true});form.dispatchEvent(asked);page.turn(1500);
 assert.equal(asked.defaultPrevented,true);assert.equal(box.open,true);assert.equal(page.land(),land);assert.equal(w.localStorage.length,0);
 assert.equal(page.doc.activeElement.value,'square','it goes on to the next question');
 for(const button of box.querySelectorAll('button'))assert.equal(button.type,'button');
});
test('turning the phone with the window open keeps both the window and the block',async()=>{
 const page=await atBlock('turned');page.ask();page.$('newworld').querySelector('input[type=text]').value='Arden';
 [globalThis.innerWidth,globalThis.innerHeight]=[innerHeight,innerWidth];globalThis.onresize();page.turn(50);
 assert.equal(page.box.open,true);assert.equal(has(page,'revealed'),true);assert.equal(page.box.querySelector('input[type=text]').value,'Arden');
 page.press('Start with Water',page.box);page.turn(1500);await page.settle();assert.equal(has(page,'intro'),false);
 assert.equal(JSON.parse(page.w.localStorage.pocketMaps).maps[0].name,'Arden');
});
test('a double click makes one world, and the window is gone afterwards',async()=>{
 const page=await atBlock('twice'),{w}=page;page.ask();
 page.press('Start with Water',page.box);page.press('Start with Land',page.box);page.turn(1500);await page.settle();
 assert.equal(JSON.parse(w.localStorage.pocketMaps).maps.length,1);assert.equal(page.$('newworld'),null);assert.ok(page.land()<65536);
});
test('nobody can open it while a finger is still drawing',async()=>{
 const page=await atBlock('busy');page.touch('down',195,300);page.ask();assert.notEqual(page.box.open,true);
 page.touch('up',195,300);page.turn(20);page.ask();assert.equal(page.box.open,true);
});
