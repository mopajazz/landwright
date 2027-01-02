import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';
import {openStudio} from './support/studio.mjs';
import {fakeIndexedDB} from './support/fake-indexeddb.mjs';
const {openLibrary}=await import('../app/lw/library.mjs');

const database=fakeIndexedDB(),went=[];
// Pocket with one map on it, and a place that has a name.
async function withMap(tag,options){
 const page=await openPocket({tag,...options});
 const {search,pathname}=page.w.location;
 Object.defineProperty(globalThis,'location',{configurable:true,writable:true,value:{search,pathname,set href(to){went.push(to)}}});
 if(page.$('maps').open){
  page.start('Water','Land');
  page.touch('down',150,420);page.turn(20);page.touch('move',220,400);page.turn(20);page.touch('up',220,400);page.turn(50);
  page.press('Text',page.doc.querySelector('nav'));page.touch('down',185,410);page.touch('up',185,410);
  page.$('labeler').querySelector('input').value='Long Reach';page.$('labeler').querySelector('form').onsubmit({preventDefault(){}});
 }
 return page;
}
const send=async page=>{page.$('studio').click();for(let i=0;i<8;i++)await page.settle()};
const worlds=async()=>(await openLibrary(database)).list();

test('the map goes to Worlds as a copy, and Studio opens on it with its place names',async()=>{
 const other=await openLibrary(database);await other.save(/* edited last, so Studio's own pick */ {id:'other',name:'Elsewhere',size:256,created:1,edited:Date.now()+1e7},{});
 const page=await withMap('send',{database}),before={...page.w.localStorage};
 assert.equal(page.$('studio').closest('.row'),page.$('share').closest('.row'),'beside Share');
 await send(page);
 assert.deepEqual(went,['studio.html']);
 const {id}=(await worlds()).find(w=>w.name==='Map 1');
 const storage={...page.w.localStorage};
 for(const key of Object.keys(before))assert.equal(storage[key],before[key],key+' is as it was');
 globalThis.indexedDB=database;
 const studio=await openStudio({storage});studio.turn(200);await studio.settle();
 assert.equal(studio.app.libraryState().currentId,id);
 const land=studio.state().heights.filter(h=>h>62).length;assert.ok(Math.abs(land-page.land())<5,`${land} of ${page.land()} cells`);
 const names=studio.$('names-panel').shadowRoot.getElementById('list');assert.match(names.textContent,/Long Reach/);
});
test('sending it again makes another world, never an overwritten one',async()=>{
 const page=await withMap('again',{database});await send(page);await send(page);
 const names=(await worlds()).map(w=>w.name);
 assert.equal(names.length,4);assert.equal(new Set(names).size,4,names.join(', '));
});
test('a double click makes one copy, and the button works again after',async()=>{
 const page=await withMap('double',{database}),before=(await worlds()).length;
 page.$('studio').click();await send(page);assert.equal((await worlds()).length,before+1);
 await send(page);assert.equal((await worlds()).length,before+2);
});
test('with Pocket’s own storage full, the copy still opens',async()=>{
 went.length=0;const page=await withMap('brim',{database,storage:{'landwright-current':'other'}}),before=(await worlds()).length;
 page.w.Storage.prototype.setItem=()=>{throw Error('QuotaExceededError')};
 await send(page);assert.equal((await worlds()).length,before+1);assert.deepEqual(went,['studio.html']);
 assert.equal(page.w.localStorage.getItem('landwright-current'),null,'so Studio opens the newest world, not the last one');
});
test('where the browser keeps no worlds, Pocket says how to carry on',async()=>{
 went.length=0;const page=await withMap('no',{database:{open(){throw Error('refused')}}});await send(page);
 assert.deepEqual(went,[]);assert.match(page.$('msg').textContent,/Save a copy/);
});
test('nor does it leave when the browser has no room',async()=>{
 went.length=0;const full=fakeIndexedDB(),open=full.open;
 full.open=(...a)=>{const r=open(...a);setTimeout(()=>{const db=r.result,transaction=db.transaction;db.transaction=(names,mode)=>{if(mode==='readwrite')throw Error('QuotaExceededError');return transaction.call(db,names)}},0);return r};
 const page=await withMap('full',{database:full});await send(page);
 assert.deepEqual(went,[]);assert.match(page.$('msg').textContent,/Save a copy/);
});

// The front page, with an island on it and the whole block in view.
async function onBlock(tag,options){
 const page=await openPocket({tag,url:'https://example.test/',...options});went.length=0;
 const {search,pathname}=page.w.location;
 Object.defineProperty(globalThis,'location',{configurable:true,writable:true,value:{search,pathname,set href(to){went.push(to)}}});
 page.touch('down',120,420);page.turn(20);for(const at of [[160,380],[210,360],[260,390]]){page.touch('move',...at);page.turn(20)}page.touch('up',260,390);
 page.turn(1200);assert.ok(page.doc.body.classList.contains('revealed'));
 return page;
}
for(const [wide,high] of [[1366,768],[390,844]])test('Keep shaping keeps the island in Pocket at '+wide,async()=>{
 const own=fakeIndexedDB(),page=await onBlock('keep'+wide,{database:own,wide,high}),land=page.land();
 assert.ok(land>0);assert.equal(page.$('onward').children.length,1);
 assert.equal(page.$('inPocket').textContent,'Keep shaping →');
 assert.equal(page.w.localStorage.getItem('pocketMaps'),null);
 page.$('inPocket').click();page.press('Start with Water',page.$('newworld'));page.turn(1200);await page.settle();
 assert.equal(page.$('first'),null);assert.equal(page.land(),land);
 assert.equal(JSON.parse(page.w.localStorage.pocketMaps).maps.length,1);
 assert.deepEqual(went,[]);assert.equal((await (await openLibrary(own)).list()).length,0);
 if(wide>=900){
  await send(page);assert.deepEqual(went,['studio.html']);
  assert.equal((await (await openLibrary(own)).list()).length,1);
  assert.equal(JSON.parse(page.w.localStorage.pocketMaps).maps.length,1);
 }
});
