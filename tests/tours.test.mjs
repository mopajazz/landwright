import{test}from'node:test';
import assert from'node:assert/strict';
import fs from'node:fs/promises';
import{JSDOM}from'jsdom';
import{fakeIndexedDB}from'./support/fake-indexeddb.mjs';
import{bootApp,legacyProject}from'./support/boot-app.mjs';
import{openLibrary,worldMeta}from'../library.mjs';
import{TOURS,createTours}from'../tours.mjs';

const editorHtml=await fs.readFile(new URL('../editor.html',import.meta.url),'utf8');
const memoryStorage=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const wait=ms=>new Promise(r=>setTimeout(r,ms));

test('every tour step points at something that exists in the editor',()=>{
 const doc=new JSDOM(editorHtml).window.document;
 const one=t=>typeof t==='function'?t(doc):doc.querySelector(t);
 assert.deepEqual(TOURS.map(t=>t.id),['welcome','sculpt','water','paint','share']);
 for(const tour of TOURS){
  assert.ok(tour.steps.length>=4&&tour.steps.length<=8,`${tour.id} stays short`);
  for(const[i,step]of tour.steps.entries()){
   assert.ok(step.title&&step.body,`${tour.id} ${i} has words`);
   if(step.click)assert.ok(doc.querySelector(step.click),`${tour.id} ${i} click ${step.click}`);
   if(!step.target)continue;
   const found=[].concat(step.target).map(one).filter(Boolean);
   assert.ok(found.length,`${tour.id} step ${i} (${step.title}) has a target`);
  }
  if(tour.finish)assert.ok(doc.querySelector(tour.finish),`${tour.id} finish`);
 }
});

function harness(html='',tours){
 const dom=new JSDOM(`<!doctype html><body>${html}</body>`),doc=dom.window.document,storage=memoryStorage();
 return{dom,doc,storage,t:createTours(doc,{storage,tours})};
}
const sample=[{id:'a',title:'Alpha',summary:'First.',steps:[{title:'One',body:'1'},{target:'#x',title:'Two',body:'2'},{target:'#x',title:'Three',body:'3'}]},
 {id:'b',title:'Beta',summary:'Second.',steps:[{title:'Only',body:'b'},{target:'#x',title:'End',body:'e'}]}];

test('a tour steps forward and back, then records that it was finished',()=>{
 const{doc,storage,t}=harness('<div id="x">x</div>',sample);
 const layer=doc.querySelector('.tour-layer'),btn=n=>doc.querySelector(`[data-tour="${n}"]`);
 assert.equal(layer.hidden,true);
 t.start('a');
 assert.equal(layer.hidden,false);assert.equal(t.active().title,'One');assert.equal(t.active().centered,true,'a step without a target sits in the middle');
 assert.equal(btn('back').hidden,true);assert.equal(doc.getElementById('tour-count').textContent,'Alpha · 1 of 3');
 btn('next').click();assert.equal(t.active().title,'Two');assert.equal(t.active().target,doc.getElementById('x'));assert.equal(layer.classList.contains('centered'),false);
 btn('back').click();assert.equal(t.active().step,0);
 btn('next').click();btn('next').click();
 assert.equal(btn('next').textContent,'Done');assert.equal(btn('skip').hidden,true);
 btn('next').click();
 assert.equal(t.active(),null);assert.equal(layer.hidden,true);
 assert.deepEqual(JSON.parse(storage.getItem('landwright-tours')),{a:'done'});
 assert.equal(t.seen('a'),true);assert.equal(t.seen('b'),false);
});

test('Escape and Skip leave a tour as skipped, without undoing an earlier finish',()=>{
 const{dom,doc,storage,t}=harness('<div id="x">x</div>',sample);
 let ended=[];t.onEnd((id,done)=>ended.push([id,done]));
 t.start('b');doc.querySelector('.tour-card').dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 assert.equal(t.active(),null);assert.equal(t.progress().b,'skipped');
 t.start('a');for(let i=0;i<3;i++)doc.querySelector('[data-tour="next"]').click();
 t.start('a');doc.querySelector('[data-tour="skip"]').click();
 assert.equal(t.progress().a,'done','skipping a replay keeps it finished');
 assert.deepEqual(ended,[['b',false],['a',true],['a',false]]);
 assert.equal(JSON.parse(storage.getItem('landwright-tours')).b,'skipped');
});

test('starting another tour replaces the running one, and unknown ids do nothing',()=>{
 const{t}=harness('<div id="x">x</div>',sample);
 t.start('nope');assert.equal(t.active(),null);
 t.start('a');t.start('b');assert.equal(t.active().id,'b');
 t.stop();assert.equal(t.active(),null);
});

test('the tour list shows each tour with its state and starts the one picked',()=>{
 const{doc,t}=harness('<div id="x">x</div><ul id="list"></ul>',sample);
 const picked=[];t.mountList(doc.getElementById('list'),id=>picked.push(id));
 const items=[...doc.querySelectorAll('#list [data-start-tour]')];
 assert.deepEqual(items.map(b=>b.dataset.startTour),['a','b']);
 assert.match(items[0].textContent,/Alpha/);assert.match(items[0].textContent,/First\./);
 items[1].click();assert.deepEqual(picked,['b']);
 t.start('a');for(let i=0;i<3;i++)doc.querySelector('[data-tour="next"]').click();
 assert.match(doc.querySelector('#list [data-start-tour="a"]').closest('li').textContent,/Taken/,'finished tours are marked');
});

test('a step inside a collapsed drawer opens it, and the tour closes it again',()=>{
 const{doc,t}=harness(`<button id="rail-settings" aria-expanded="false"></button><div id="tool-settings"><label id="inner">in</label></div><div id="x">x</div>`,
  [{id:'d',title:'D',summary:'',steps:[{target:'#inner',title:'In',body:''},{target:'#x',title:'Out',body:''},{target:'#inner',title:'Again',body:''}]}]);
 const rail=doc.getElementById('rail-settings');rail.onclick=()=>rail.setAttribute('aria-expanded',String(rail.getAttribute('aria-expanded')!=='true'));
 t.start('d');assert.equal(rail.getAttribute('aria-expanded'),'true');
 doc.querySelector('[data-tour="next"]').click();assert.equal(rail.getAttribute('aria-expanded'),'false','closed once the step moves on');
 doc.querySelector('[data-tour="next"]').click();assert.equal(rail.getAttribute('aria-expanded'),'true');
 t.stop();assert.equal(rail.getAttribute('aria-expanded'),'false');
 rail.setAttribute('aria-expanded','true');t.start('d');t.stop();
 assert.equal(rail.getAttribute('aria-expanded'),'true','a drawer the person opened stays open');
});

test('a broken storage does not stop the tours',()=>{
 const doc=new JSDOM('<body><div id="x"></div></body>').window.document;
 const t=createTours(doc,{storage:{getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}},tours:sample});
 t.start('b');doc.querySelector('[data-tour="next"]').click();doc.querySelector('[data-tour="next"]').click();
 assert.equal(t.active(),null);assert.equal(t.seen('b'),true);
});

test('a first visit opens the welcome tour; the help dialog lists every tour',async()=>{
 const a=await bootApp({indexedDB:fakeIndexedDB(),tag:'tour-first'});
 await wait(650);
 assert.equal(a.$('newdialog').open,true,'a first visit opens New world first');
 assert.equal(a.app.guidedTours().active(),null,'no tour over the New world menu');
 a.$('newdialog').close('');await wait(650);
 assert.equal(a.app.guidedTours().active(),null,'cancelling New world does not start the tour');
 a.$('new').click();a.$('newname').value='First Light';a.$('world-size').value='128';a.doc.querySelector('[data-shape="flat"]').click();a.$('newdialog').close('generate');
 await wait(650);
 assert.equal(a.app.guidedTours().active()?.id,'welcome','the welcome tour follows the first world');
 assert.equal(a.doc.querySelector('.tour-layer').hidden,false);
 a.doc.querySelector('[data-tour="skip"]').click();
 assert.equal(JSON.parse(a.w.localStorage.getItem('landwright-tours')).welcome,'skipped');
 a.$('help').click();
 const buttons=[...a.$('tour-list').querySelectorAll('[data-start-tour]')];
 assert.deepEqual(buttons.map(b=>b.dataset.startTour),TOURS.map(t=>t.id));
 buttons.find(b=>b.dataset.startTour==='sculpt').click();
 assert.equal(a.$('helpdialog').open,false,'picking a tour closes Help');
 assert.equal(a.app.guidedTours().active().id,'sculpt');
 a.doc.querySelector('[data-tour="next"]').click();
 const tours=a.app.guidedTours();while(tours.active()?.id==='sculpt'){if(tours.active().step===5)assert.equal(a.doc.querySelector('[data-tool].selected').dataset.tool,'flatten','the Flatten step selects Flatten');a.doc.querySelector('[data-tour="next"]').click();}
 assert.equal(a.doc.querySelector('[data-tool].selected').dataset.tool,'raise','the tour hands back Raise');
 a.w.close();
});

test('returning visitors are not interrupted by the welcome tour',async()=>{
 const idb=fakeIndexedDB(),lib=await openLibrary(idb),p=legacyProject('Kept');await lib.save(worldMeta(p),p);
 const a=await bootApp({indexedDB:idb,tag:'tour-return'});
 await wait(650);
 assert.equal(a.app.guidedTours().active(),null);
 a.w.close();
 const b=await bootApp({indexedDB:fakeIndexedDB(),storage:{'landwright-tours':'{"welcome":"skipped"}'},tag:'tour-seen'});
 await wait(650);
 assert.equal(b.app.guidedTours().active(),null,'a skipped welcome stays skipped');
 b.w.close();
});
