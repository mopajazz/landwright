import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {openPocket} from './support/pocket.mjs';
import {fakeIndexedDB} from './support/fake-indexeddb.mjs';
import './support/app-modules.mjs';
const {kept}=await import('../app/lw/kept.mjs');
const {openLibrary}=await import('../app/lw/library.mjs');

const FRONT='https://example.test/',settled=async page=>{for(let i=0;i<8;i++){page.turn(40);await page.settle()}};
const shown=page=>[...page.$('back').querySelectorAll('a:not([hidden])')].map(a=>[a.textContent,a.getAttribute('href')]);
const MAPS=['Your maps','pocket.html'],WORLDS=['Your worlds','studio.html'],IMAGES=['My images','images.html'];
const world=(id,more)=>({id,name:id,size:256,created:1,edited:1,...more});
async function withWorlds(...worlds){const idb=fakeIndexedDB(),library=await openLibrary(idb);for(const w of worlds)await library.save(w,{name:w.name});return idb}
// Pictures as the homepage has kept them until now.
function withImages(idb=fakeIndexedDB(),names=['Coast.png']){
 return new Promise(resolve=>{
  const r=idb.open('landwright-images',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('images',{keyPath:'id'});
  r.onsuccess=()=>{const tx=r.result.transaction('images','readwrite');names.forEach((name,i)=>tx.objectStore('images').put({id:'i'+i,name,created:i,blob:new Blob([name]),thumb:new Blob([name])}));tx.oncomplete=()=>resolve(idb)};
 });
}

test('looking for something kept never makes a place to keep it',async()=>{
 const idb=fakeIndexedDB();
 assert.deepEqual(await kept('landwright','worlds',idb),[]);assert.equal(idb._dbs.size,0);
 assert.deepEqual(await kept('landwright','worlds',undefined),[]);
 assert.deepEqual((await kept('landwright-images','images',await withImages())).map(i=>i.name),['Coast.png']);
});
test('a first visit shows no ways back, and leaves no database behind',async()=>{
 const database=fakeIndexedDB(),page=await openPocket({tag:'none',url:FRONT,database});await settled(page);
 assert.deepEqual(shown(page),[]);assert.equal(database._dbs.size,0);
});
for(const [name,storage,make,want] of [
 ['maps in Pocket',{pocketMaps:'{"next":7,"maps":[{"id":6,"name":"Map 1"}]}',pocketWorld6:'x'},()=>fakeIndexedDB(),[MAPS]],
 ['worlds in Studio',{},()=>withWorlds(world('a')),[WORLDS]],
 ['only deleted worlds',{},()=>withWorlds(world('a',{deleted:5})),[]],
 ['a world from before there was a library',{'worldpainter-project':'{}'},()=>fakeIndexedDB(),[WORLDS]],
 ['pictures',{},()=>withImages(),[IMAGES]],
 ['all three',{pocketMaps:'{"next":7,"maps":[{"id":6,"name":"Map 1"}]}',pocketWorld6:'x'},async()=>withImages(await withWorlds(world('a'))),[MAPS,WORLDS,IMAGES]],
])test('ways back for someone with '+name,async()=>{
 const page=await openPocket({tag:'back '+name,url:FRONT,storage,database:await make()});await settled(page);
 assert.deepEqual(shown(page),want);
});
test('without WebGL 2 there is still a way to worlds and pictures',async()=>{
 const page=await openPocket({tag:'back plain',url:FRONT,webgl:false,storage:{pocketMaps:'{"next":7,"maps":[{"id":6,"name":"Map 1"}]}',pocketWorld6:'x'},database:await withImages(await withWorlds(world('a')))});await settled(page);
 assert.deepEqual(shown(page),[WORLDS,IMAGES]);
});

test('the images page has the pictures people kept on the homepage, and takes more',async()=>{
 const dom=new JSDOM(await fs.readFile(new URL('../app/images.html',import.meta.url),'utf8'),{url:'https://example.test/images.html'}),{window:w}=dom,doc=w.document,$=id=>doc.getElementById(id);
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){}});w.HTMLCanvasElement.prototype.toBlob=give=>give(new Blob(['small']));
 let urls=0;URL.createObjectURL=()=>'blob:'+ ++urls;URL.revokeObjectURL=()=>{};
 Object.assign(globalThis,{window:w,document:doc,indexedDB:await withImages(undefined,['Old coast.png','Newer ridge.png']),createImageBitmap:async()=>({width:900,height:600,close(){}})});
 await import('../app/lw/images.mjs');
 const settle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setTimeout(r,0))},names=()=>[...$('cards').querySelectorAll('span')].map(s=>s.textContent);
 w.dispatchEvent(new w.Event('pageshow'));await settle();
 assert.deepEqual(names(),['Newer ridge.png','Old coast.png']);
 $('cards').querySelector('button').click();assert.equal(doc.querySelector('dialog').open,true);assert.equal($('caption').textContent,'Newer ridge.png');
 Object.defineProperty($('files'),'files',{value:[new File(['x'],'Third.png')]});await $('files').onchange();await settle();
 assert.deepEqual(names(),['Third.png','Newer ridge.png','Old coast.png']);
 assert.equal(doc.querySelector('header a').getAttribute('href'),'pocket.html?first');
});
