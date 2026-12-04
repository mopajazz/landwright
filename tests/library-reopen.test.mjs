import{test}from'node:test';
import assert from'node:assert/strict';
import{fakeIndexedDB}from'./support/fake-indexeddb.mjs';
import{bootApp,legacyProject}from'./support/boot-app.mjs';
import{openLibrary,worldMeta}from'../library.mjs';

async function seeded(worlds){const idb=fakeIndexedDB(),lib=await openLibrary(idb),metas=[];for(const[name,extra]of worlds){const p=legacyProject(name),m={...worldMeta(p),...extra};await lib.save(m,p);metas.push(m);}return{idb,metas};}

test('a returning visitor reopens the world they last had open, not the most recently edited',async()=>{
 const{idb,metas}=await seeded([['Evergreen Island',{edited:1000}],['Ring Reef',{edited:5000}]]);
 const t=await bootApp({indexedDB:idb,storage:{'landwright-current':metas[0].id},tag:'reopen'});
 assert.equal(t.app.libraryState().currentId,metas[0].id);assert.equal(t.$('worldname').value,'Evergreen Island');
 assert.equal(t.$('library').open,false,'the editor opens straight away');assert.equal(t.$('undo').disabled,true);
 assert.equal(t.app.libraryState().worlds.length,2,'nothing is migrated or duplicated');
 t.w.close();
});

test('without a remembered world the most recently edited one opens; if every world is deleted, Worlds opens instead',async()=>{
 const{idb,metas}=await seeded([['Old Map',{edited:1000,deleted:Date.now()-864e5}],['Only Deleted',{edited:9000,deleted:Date.now()-2*864e5}]]);
 const t=await bootApp({indexedDB:idb,tag:'all-deleted'});
 assert.equal(t.app.libraryState().currentId,null);assert.equal(t.$('library').open,true);assert.equal(t.$('library-back').hidden,true,'there is no world to go back to');
 t.$('library').dispatchEvent(new t.w.Event('cancel',{cancelable:true}));assert.equal(t.$('library').open,true,'Escape cannot leave an empty library');
 assert.equal(t.$('trash-list').querySelectorAll('.trash-row').length,2);
 t.$('trash-list').querySelector(`[data-world="${metas[1].id}"] [data-action="restore"]`).click();await t.settle();
 assert.equal(t.app.libraryState().currentId,metas[1].id);assert.equal(t.$('worldname').value,'Only Deleted');assert.equal(t.$('library-back').hidden,false);
 t.w.close();
});

test('a first visit starts at New world instead of a generated map, and stores nothing until a world is made',async()=>{
 const idb=fakeIndexedDB(),t=await bootApp({indexedDB:idb,tag:'first-visit'});
 assert.equal(t.app.libraryState().currentId,null);assert.equal(t.app.libraryState().worlds.length,0,'no stand-in world is saved');
 assert.equal(t.$('library').open,true);assert.equal(t.$('newdialog').open,true,'New world is the first thing shown');
 t.$('newdialog').close('');await t.settle();
 assert.equal(t.$('library').open,true,'cancelling leaves the empty library, with New world one click away');
 assert.equal((await (await openLibrary(idb)).list()).length,0);
 t.$('new').click();t.$('newname').value='First Light';t.$('world-size').value='128';t.doc.querySelector('[data-shape="flat"]').click();t.$('newdialog').close('generate');await t.settle();
 assert.equal(t.$('library').open,false);assert.equal(t.$('worldname').value,'First Light');
 const list=await (await openLibrary(idb)).list();assert.deepEqual(list.map(w=>w.name),['First Light']);
 // Left open: the "new world is ready" notice still has a timer running.
});

test('the homepage enters through New world even with saved worlds; Cancel returns to the open world',async()=>{
 const{idb,metas}=await seeded([['Evergreen Island',{edited:1000}]]);
 const t=await bootApp({indexedDB:idb,storage:{'landwright-current':metas[0].id},tag:'homepage-new',url:'https://example.test/editor.html?new'});
 assert.equal(t.$('newdialog').open,true,'New world shows on arrival');
 assert.equal(t.app.libraryState().currentId,metas[0].id,'the last world is open behind it');
 assert.equal(t.w.location.search,'','the address is tidied so a reload does not reopen the menu');
 t.$('newdialog').close('');await t.settle();
 assert.equal(t.$('worldname').value,'Evergreen Island');assert.equal(t.app.libraryState().worlds.length,1,'cancelling makes nothing');
 // Left open: an earlier test's notice timer still reads the shared document.
});

test('the homepage links open the editor through New world',async()=>{
 const html=await (await import('node:fs/promises')).readFile(new URL('../index.html',import.meta.url),'utf8');
 const links=[...html.matchAll(/href="([^"]*editor\.html[^"]*)"/g)].map(m=>m[1]);
 assert.ok(links.length>=1);for(const href of links)assert.equal(href,'./editor.html?new');
});
