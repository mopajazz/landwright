import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {TOURS}=await import('../app/lw/tours.mjs');
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {pageClock,pageErrors} from './support/page-clock.mjs';
const {pickTerrain,projectTerrain,sampleTerrain}=await import('../app/lw/terrain3d.mjs');
// Real DOM events and application state; canvas methods are stubbed because these
// tests verify editing/history behavior, not raster rendering or PNG encoding.
const dom=new JSDOM(await fs.readFile(new URL('../app/studio.html',import.meta.url),'utf8'),{url:'https://example.test/'});
const w=dom.window,errors=pageErrors(w),doc=w.document,$=id=>doc.getElementById(id);let blobs=[],symbols=0,strokes=0,draws=[],moves=[],shiftErase=false;
const canvasContext=new Proxy({createImageData:(x,y)=>({data:new Uint8ClampedArray(x*y*4)}),getImageData:(x,y,a,b)=>({data:new Uint8ClampedArray(a*b*4)}),drawImage:(...args)=>draws.push(args),moveTo:(...args)=>moves.push(args),translate:()=>{symbols++;},stroke:()=>{strokes++;}},{get:(o,k)=>k in o?o[k]:()=>{}});
w.HTMLCanvasElement.prototype.getContext=type=>type==='2d'?canvasContext:null;
w.HTMLCanvasElement.prototype.toBlob=function(cb){cb(new Blob(['image']));};
w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/png;base64,'+'A'.repeat(80);
w.HTMLCanvasElement.prototype.setPointerCapture=()=>{};
w.HTMLAnchorElement.prototype.click=()=>{};
for(let id of['map','preview']){Object.defineProperty($(id),'clientWidth',{value:id==='map'?1024:224});Object.defineProperty($(id),'clientHeight',{value:id==='map'?768:165});}
const turn=pageClock(w);
Object.assign(globalThis,{document:doc,localStorage:w.localStorage,devicePixelRatio:1,ResizeObserver:class{observe(){}}});
const oldCreate=URL.createObjectURL,oldRevoke=URL.revokeObjectURL;
URL.createObjectURL=b=>{blobs.push(b);return'blob:test'};URL.revokeObjectURL=()=>{};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(value){this.open=false;if(value!==undefined)this.returnValue=value;this.dispatchEvent(new w.Event('close'));};
const app=await import('../app/lw/app.mjs');
await app.worldsReady();turn(8);
// The open world's project, round-tripped through JSON exactly as a backup file would be.
async function state(){turn(40);return JSON.parse(JSON.stringify(app.projectState()));}
// Library helpers. Comparisons use JSON strings so a failure does not print a diff of whole heightfields.
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function settle(){for(let i=0;i<4;i++){await new Promise(r=>setTimeout(r,0));await app.worldsReady();turn(4);}}
async function openFromLibrary(id){if(!$('library').open)$('worlds').click();doc.querySelector(`[data-world="${id}"] .world-open`).click();await settle();}
async function menuAction(id,action){if(!$('library').open)$('worlds').click();doc.querySelector(`[data-world="${id}"] .world-more`).click();const item=$('world-menu').querySelector(`[data-action="${action}"]`);assert.ok(item,`menu has ${action}`);item.click();await settle();}
function key(key,more={}){doc.body.dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,...more}));turn();}
// Studio takes no notice of a press shorter than a twelfth of a second, so one
// lasts a little longer here.
const hold=type=>turn(type==='pointerdown'?8:3);
function pointer(type,x=512,y=380){$('map')['on'+type](new w.MouseEvent(type,{clientX:x,clientY:y,button:0,bubbles:true,shiftKey:shiftErase}));hold(type);}
function touch(type,id,x,y,primary=false){const e=new w.MouseEvent(type,{clientX:x,clientY:y,button:0,bubbles:true});Object.defineProperty(e,'pointerId',{value:id});Object.defineProperty(e,'pointerType',{value:'touch'});Object.defineProperty(e,'isPrimary',{value:primary});$('map')['on'+type](e);hold(type);}
function clickTool(t){shiftErase=false;doc.querySelector(`[data-tool="${t}"]`).click();turn();}
// New worlds are all one size; any other size comes from a file, as an older map would.
async function levelMap(size){const n=size*size,project={version:9,size,name:'Level',heights:Array(n).fill(80),paint:Array(n).fill(0),paintColors:Array(n*3).fill(0),paintAlpha:Array(n).fill(0),forest:Array(n).fill(0),surfaceMaterials:'',sea:62,water:true,shade:true,routes:[],marks:[],shapes:[]};
 Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'level.json',size:100,text:async()=>JSON.stringify(project)}]});await $('file').onchange();}
// The brush in hand, and how it draws.
function brush(kind,{square=false,straight=false}={}){doc.querySelector(`[data-brush="${kind}"]`).click();for(const [id,on] of [['square',square],['straight',straight]])if(($(id).getAttribute('aria-pressed')==='true')!==on)$(id).click();}
after(()=>{URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke;});
const legacyRoutes=await import('../app/lw/routes.mjs');
test('Raise and Lower share a Strength, and Smooth and Flatten another, as a percentage',()=>{
 clickTool('smooth');const blend=$('strength').value;
 clickTool('raise');assert.equal($('strength-name').textContent,'Strength');assert.equal($('strengthout').value,$('strength').value+'%');
 $('strength').value='100';$('strength').dispatchEvent(new w.Event('input'));assert.equal($('strengthout').value,'100%');
 clickTool('lower');assert.equal($('strength').value,'100');clickTool('flatten');assert.equal($('strength').value,blend);clickTool('raise');assert.equal($('strength').value,'100');
 $('strength').value='8';$('strength').dispatchEvent(new w.Event('input'));
});
test('resizing keys preserve active tool, and shift-wheel does not zoom',()=>{key('s');assert.equal($('size').value,'23');assert.ok(doc.querySelector('[data-tool="raise"]').classList.contains('selected'));key('W',{shiftKey:true});assert.equal($('size').value,'33');let zoom=$('zoomtext').textContent;$('map').dispatchEvent(new w.WheelEvent('wheel',{deltaY:-10,shiftKey:true,bubbles:true,cancelable:true}));assert.equal($('size').value,'34');assert.equal($('zoomtext').textContent,zoom);});
test('rejected JSON import preserves redo and project',async()=>{pointer('pointerdown');pointer('pointerup');$('undo').click();assert.equal($('redo').disabled,false);let before=await state();Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'bad.json',size:5,text:async()=>'{"version":2}'}]});await $('file').onchange();assert.equal($('redo').disabled,false);assert.deepEqual(await state(),before);});
test('switching tools during a stroke cannot edit locked relief',async()=>{doc.querySelector('[data-layer="elevation"][data-action="locked"]').click();let before=await state();clickTool('paint');pointer('pointerdown');key('r');pointer('pointermove',530,390);pointer('pointerup');assert.deepEqual((await state()).heights,before.heights);doc.querySelector('[data-layer="elevation"][data-action="locked"]').click();});
test('water toggle clears redo and can be independently undone',async()=>{clickTool('raise');pointer('pointerdown');pointer('pointerup');$('undo').click();assert.equal($('redo').disabled,false);const before=await state();$('water').click();assert.equal($('redo').disabled,true);$('undo').click();assert.equal((await state()).water,before.water);});
test('typing a name forms one undo group',async()=>{let before=await state();$('worldname').focus();$('worldname').value='The';$('worldname').dispatchEvent(new w.Event('input'));$('worldname').value='The Reach';$('worldname').dispatchEvent(new w.Event('input'));$('worldname').blur();assert.equal($('redo').disabled,true);$('undo').click();assert.equal((await state()).name,before.name);$('redo').click();assert.equal((await state()).name,'The Reach');});
test('Escape after reopening New world preserves project',async()=>{$('new').click();$('newdialog').close('water');const before=await state();$('new').click();$('newdialog').close();assert.equal($('newdialog').returnValue,'');assert.deepEqual(await state(),before);});
// JSDOM does not implement dialog methods; this only models returnValue/event wiring.
test('opacity remains bounded over one paint stroke and builds over separate strokes',async()=>{$('new').click();$('newdialog').close('land');clickTool('paint');$('opacity').value='25';pointer('pointerdown',550,400);for(let j=0;j<8;j++)pointer('pointermove',550,400);pointer('pointerup',550,400);let first=await state();assert.ok(Math.max(...first.paintAlpha)<=.2501);pointer('pointerdown',550,400);pointer('pointerup',550,400);let second=await state();assert.ok(Math.max(...second.paintAlpha)>.25&&Math.max(...second.paintAlpha)<=.438);$('opacity').value='100';$('new').click();$('newdialog').close('land');});
test('workspace 3D orbit preserves the project and tool selection stays in 3D',async()=>{let before=await state();$('mode3d').click();assert.equal($('map').hidden,true);assert.equal($('preview').hidden,false);$('preview').onpointerdown(new w.MouseEvent('pointerdown',{clientX:100,clientY:100,button:2}));$('preview').onpointermove(new w.MouseEvent('pointermove',{clientX:120,clientY:110,button:2}));$('preview').onpointerup(new w.MouseEvent('pointerup',{clientX:120,clientY:110,button:2}));assert.deepEqual(await state(),before);clickTool('raise');assert.equal($('map').hidden,true);assert.equal($('preview').hidden,false);$('mode2d').click();});

test('zero opacity leaves paint, landmarks and drawings unchanged for opacity-driven tools',async()=>{$('opacity').value='0';let before=await state();for(let erasing of[false,true]){clickTool('paint');shiftErase=erasing;pointer('pointerdown',520,350);pointer('pointermove',600,400);pointer('pointerup',600,400);}assert.deepEqual(await state(),before);$('opacity').value='100';});
test('undo during a held brush gesture stops subsequent edits and preserves redo',async()=>{clickTool('paint');let before=await state();pointer('pointerdown',500,300);pointer('pointermove',570,350);key('z',{ctrlKey:true});assert.ok(JSON.stringify(await state())===JSON.stringify(before),'Project should remain at the restored state');pointer('pointermove',620,400);pointer('pointerup',620,400);assert.ok(JSON.stringify(await state())===JSON.stringify(before),'Project should remain at the restored state');assert.equal($('redo').disabled,false);$('redo').click();assert.notDeepEqual((await state()).paintAlpha,before.paintAlpha);});

function worldScreen(x,y,s){let camera={yaw:-.65,pitch:.65,zoom:1,panX:0,panY:0},height=sampleTerrain(x,y,s.heights,s.sea,s.water);return projectTerrain(x,y,height,224,165,camera);}
function event3(type,p,more={}){$('preview')['on'+type](new w.MouseEvent(type,{clientX:p.x,clientY:p.y,button:0,bubbles:true,shiftKey:shiftErase,...more}));hold(type);}
test('all sculpt tools edit terrain directly in the 3D workspace',async()=>{$('mode3d').click();$('orbit-reset').click();$('opacity').value='100';$('strength').value='100';$('target').value='20';for(let tool of['raise','smooth','lower','flatten']){clickTool(tool);let before=await state(),p=worldScreen(140,140,before);event3('pointerdown',p);event3('pointerup',p);let after=await state();assert.ok(JSON.stringify(after.heights)!==JSON.stringify(before.heights),tool+' should alter terrain');assert.equal($('map').hidden,true);}});
test('surface paint and coastline removal work in 3D',async()=>{clickTool('paint');doc.querySelector('[data-material="5"]').click();let before=await state(),p=worldScreen(170,130,before);event3('pointerdown',p);event3('pointerup',p);assert.ok(JSON.stringify((await state()).paintColors)!==JSON.stringify(before.paintColors));clickTool('land');before=await state();p=worldScreen(140,140,before);event3('pointerdown',p,{shiftKey:true});event3('pointerup',p,{shiftKey:true});assert.ok(JSON.stringify((await state()).heights)!==JSON.stringify(before.heights));});
test('selecting an editing tool exits Orbit mode without leaving 3D',()=>{$('mode3d').click();$('orbit-toggle').click();assert.equal($('orbit-toggle').getAttribute('aria-pressed'),'true');clickTool('paint');assert.equal($('orbit-toggle').getAttribute('aria-pressed'),'false');assert.equal($('map').hidden,true);$('mode2d').click();});
test('Canvas fallback reduces draw work while orbiting and restores full detail on release',()=>{$('mode3d').click();$('preview').onpointerdown(new w.MouseEvent('pointerdown',{clientX:100,clientY:100,button:2}));turn();strokes=0,draws=[],moves=[];$('preview').onpointermove(new w.MouseEvent('pointermove',{clientX:110,clientY:105,button:2}));turn(1);let moving=strokes;strokes=0,draws=[],moves=[];$('preview').onpointerup(new w.MouseEvent('pointerup',{clientX:110,clientY:105,button:2}));turn(1);assert.ok(moving>0&&strokes>moving*3,'Full detail should return after orbit ends');$('mode2d').click();});
// Sharp blends its rim, so a slightly wider brush is needed to clear all it laid.
function wider(work){const size=$('size').value;$('size').value=String(+size+6);work();$('size').value=size;}
function eraseTarget(value){clickTool('paint');shiftErase=true;$('erase-target').value=value;$('erase-target').dispatchEvent(new w.Event('change'));}
test('Erase surface paint reveals base color without altering terrain and supports undo',async()=>{$('mode2d').click();clickTool('paint');$('opacity').value='100';pointer('pointerdown',550,400);pointer('pointerup',550,400);let before=await state();assert.equal(doc.querySelector('[data-tool="erase"]'),null);eraseTarget('surface');pointer('pointerdown',550,400);pointer('pointerup',550,400);let after=await state();assert.ok(after.paintAlpha.reduce((a,b)=>a+b,0)<before.paintAlpha.reduce((a,b)=>a+b,0));assert.deepEqual(after.heights,before.heights);$('undo').click();assert.deepEqual((await state()).paintAlpha,before.paintAlpha);});
test('eraser respects the selected layer lock',async()=>{eraseTarget('surface');doc.querySelector('[data-layer="surface"][data-action="locked"]').click();let before=await state();pointer('pointerdown',550,400);pointer('pointerup',550,400);assert.deepEqual((await state()).paintAlpha,before.paintAlpha);doc.querySelector('[data-layer="surface"][data-action="locked"]').click();});
test('the surface eraser works directly in 3D',async()=>{$('mode3d').click();$('orbit-reset').click();clickTool('paint');let s=await state(),p=worldScreen(170,130,s);event3('pointerdown',p);event3('pointerup',p);let before=await state();eraseTarget('surface');event3('pointerdown',p);event3('pointerup',p);let after=await state();assert.ok(after.paintAlpha.reduce((a,b)=>a+b,0)<before.paintAlpha.reduce((a,b)=>a+b,0));assert.deepEqual(after.heights,before.heights);assert.equal($('map').hidden,true);$('mode2d').click();});
test('toolbox collapse keeps tools available and exposes a settings flyout',async()=>{let before=await state();$('collapse-sidebar').click();assert.ok(doc.body.classList.contains('sidebar-collapsed'));assert.equal($('collapse-sidebar').getAttribute('aria-expanded'),'false');assert.equal(doc.querySelectorAll('[data-tool]').length,8);$('rail-settings').click();assert.ok(doc.body.classList.contains('tool-settings-open'));key('Escape');assert.equal(doc.body.classList.contains('tool-settings-open'),false);$('collapse-sidebar').click();assert.equal(doc.body.classList.contains('sidebar-collapsed'),false);assert.deepEqual(await state(),before);});
test('toolbox resize supports pointer and keyboard with persisted bounds',()=>{let handle=$('sidebar-resizer');handle.setPointerCapture=()=>{};handle.onpointerdown(new w.MouseEvent('pointerdown',{clientX:228,button:0}));handle.onpointermove(new w.MouseEvent('pointermove',{clientX:600,button:0}));handle.onpointerup();assert.equal(handle.getAttribute('aria-valuenow'),'360');handle.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Home'}));assert.equal(handle.getAttribute('aria-valuenow'),'180');handle.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight'}));assert.equal(handle.getAttribute('aria-valuenow'),'190');assert.equal(JSON.parse(w.localStorage.getItem('landwright-ui')).sidebarWidth,190);});
test('light and dark preferences persist without modifying project data',async()=>{let before=await state();$('theme-toggle').click();assert.equal(doc.documentElement.dataset.theme,'light');assert.equal(JSON.parse(w.localStorage.getItem('landwright-ui')).theme,'light');$('theme-toggle').click();assert.equal(doc.documentElement.dataset.theme,'dark');assert.deepEqual(await state(),before);});
test('Flatten in Studio works right up to the edge of the map and has no option to hold it',async()=>{clickTool('flatten');assert.equal($('preserve-edges'),null);assert.doesNotMatch(doc.body.textContent,/Preserve map edges/);$('strength').value='100';$('target').value='120';$('opacity').value='100';const scale=Math.min((1024-70)/256,(768-96)/256),x=(1024-256*scale)/2+2*scale,y=(768-256*scale)/2-4+128*scale;const gap=s=>[0,1,2,3].map(c=>Math.abs(120-s.heights[128*256+c]));const before=gap(await state());assert.ok(before[0]>5,'the edge starts away from the target');for(let j=0;j<10;j++){pointer('pointerdown',x,y);pointer('pointerup',x,y);}const after=gap(await state());assert.ok(after[0]<before[0]*.8,`the edge itself moves: ${before[0]} to ${after[0]}`);for(let c=1;c<4;c++)assert.ok(Math.abs(after[c]/before[c]-after[0]/before[0])<.1,'and as much as the ground beside it');});
test('New world creates a separate world and keeps the previous one',async()=>{const before=await state(),firstId=app.libraryState().currentId;for(const[kind,height]of[['land',80],['water',30]]){$('new').click();$('newdialog').close(kind);let s=await state();assert.equal(s.size,256);assert.equal(s.heights.length,256*256);assert.ok(s.heights.every(h=>h===height));assert.ok(s.paint.every(p=>p===0));assert.equal(s.routes.length,0);assert.equal($('undo').disabled,true,'a new world starts with its own empty history');assert.notEqual(app.libraryState().currentId,firstId);}await settle();const library=app.libraryState();assert.ok(library.worlds.some(w=>w.id===firstId&&!w.deleted),'the earlier world is still in the library');await openFromLibrary(firstId);assert.ok(same(await state(),before),'opening the earlier world brings it back unchanged');assert.equal(app.libraryState().currentId,firstId);});
test('small project save/import preserves size and edits after 3D reset',async()=>{await levelMap(128);const saved=await state();$('new').click();$('newdialog').close('land');Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'small.json',size:100,text:async()=>JSON.stringify(saved)}]});await $('file').onchange();assert.deepEqual(await state(),saved);$('mode3d').click();$('orbit-reset').click();clickTool('raise');let c={yaw:-.65,pitch:.65,zoom:1,size:128},p=projectTerrain(64,64,80,224,165,c);for(let type of['pointerdown','pointerup'])event3(type,p);assert.ok((await state()).heights.some(h=>h>80));$('mode2d').click();});
test('Scattered and Sand combine without switching tools or altering elevation',async()=>{$('new').click();$('newdialog').close('land');clickTool('paint');doc.querySelector('[data-brush="scattered"]').click();assert.equal(doc.querySelector('[data-tool="paint"]').getAttribute('aria-pressed'),'true');doc.querySelector('[data-material="2"]').click();assert.equal(doc.querySelector('[data-brush="scattered"]').getAttribute('aria-pressed'),'true');const before=await state();pointer('pointerdown');pointer('pointerup');let after=await state();assert.deepEqual(after.heights,before.heights);assert.ok(after.paint.some(x=>x===2));assert.equal(after.marks.length,0);clickTool('raise');clickTool('paint');assert.equal(doc.querySelector('[data-brush="scattered"]').getAttribute('aria-pressed'),'true');});
test('brushes and materials never select another tool; brush menus stay visible',()=>{assert.equal(doc.querySelector('[data-brush="forest"]'),null);for(let tool of['raise','paint']){clickTool(tool);for(let brush of['soft','sharp','rough','scattered']){let b=doc.querySelector(`[data-brush="${brush}"]`);b.click();assert.equal(doc.querySelector(`[data-tool="${tool}"]`).getAttribute('aria-pressed'),'true');}doc.querySelector('[data-material="2"]').click();assert.equal(doc.querySelector(`[data-tool="${tool}"]`).getAttribute('aria-pressed'),'true');assert.equal($('brush-settings').hidden,false);assert.equal($('palette-section').hidden,tool!=='paint');assert.equal($('brush-controls').hidden,false);}});
test('all four brushes, round and square, paint Sand in 3D without modifying relief or landmarks',async()=>{$('mode3d').click();$('orbit-reset').click();clickTool('paint');$('opacity').value='100';doc.querySelector('[data-material="2"]').click();for(const kind of['soft','sharp','rough','scattered'])for(const square of[false,true]){brush(kind,{square});const what=kind+(square?' square':''),before=await state();let p=worldScreen(128,128,before);event3('pointerdown',p);event3('pointerup',p);const after=await state();assert.ok(after.paint.some(x=>x===2),what);assert.ok(!same(after.paintAlpha,before.paintAlpha),what);assert.deepEqual(after.heights,before.heights);assert.deepEqual(after.marks,before.marks);$('undo').click();}brush('soft');});
test('Drawing and Details are removed from toolbar, settings, and keyboard shortcuts',async()=>{assert.equal(doc.querySelector('[data-tool="draw"]'),null);assert.equal(doc.querySelector('[data-tool="stamp"]'),null);assert.equal($('drawing-settings'),null);assert.equal($('stamp-settings'),null);clickTool('paint');let before=await state();for(let k of['d','D','t','T']){key(k);assert.equal(doc.querySelector('[data-tool="paint"]').getAttribute('aria-pressed'),'true');}assert.deepEqual(await state(),before);assert.equal(doc.querySelectorAll('[data-tool]').length,8);});
test('new maps show only terrain layers and surface erasing',async()=>{$('new').click();$('newdialog').close('land');assert.equal(doc.querySelectorAll('.layer-row').length,2);assert.deepEqual([...$('erase-target').options].map(o=>o.value),['surface']);});
test('legacy drawings and landmarks survive import as a new world, terrain edits, undo, and artwork download',async()=>{const {makeShape}=await import('../app/lw/shapes.mjs');let project=await state();project.marks=[{type:'tree',x:128,y:128,size:10,opacity:1}];project.shapes=[makeShape('line',{x:120,y:120},{x:140,y:140},{color:'#123456',width:2,opacity:1,filled:false},false,256)];Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'legacy.json',size:100,text:async()=>JSON.stringify(project)}]});await $('file').onchange();assert.deepEqual((await state()).marks,project.marks);assert.deepEqual((await state()).shapes,project.shapes);assert.equal(doc.querySelectorAll('.layer-row').length,4);assert.deepEqual([...$('erase-target').options].map(o=>o.value),['surface','landmarks','shapes']);$('mode2d').click();clickTool('paint');pointer('pointerdown');pointer('pointerup');$('undo').click();assert.deepEqual((await state()).marks,project.marks);assert.deepEqual((await state()).shapes,project.shapes);symbols=strokes=0,draws=[],moves=[];await menuAction(app.libraryState().currentId,'map-1024');assert.ok(symbols>0&&strokes>0);doc.querySelector('[data-layer="landmarks"][data-action="visible"]').click();doc.querySelector('[data-layer="shapes"][data-action="visible"]').click();symbols=strokes=0,draws=[],moves=[];await menuAction(app.libraryState().currentId,'map-1024');assert.equal(symbols,0);assert.equal(strokes,0);$('library').close();});
test('starting fresh after legacy erasing restores surface eraser controls',()=>{eraseTarget('landmarks');assert.equal($('opacity').disabled,false);$('new').click();$('newdialog').close('land');assert.equal($('erase-target').value,'surface');assert.equal($('opacity').disabled,false);assert.match($('erase-description').textContent,/natural ground/);});
test('erasing the last legacy mark never changes target mid-gesture and refreshes controls on release',async()=>{let project=await state();project.marks=[{type:'tree',x:128,y:128,size:10,opacity:1}];project.paintAlpha.fill(1);project.paint.fill(1);Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'legacy.json',size:100,text:async()=>JSON.stringify(project)}]});await $('file').onchange();eraseTarget('landmarks');pointer('pointerdown');assert.equal($('erase-target').value,'landmarks');pointer('pointermove',520,380);let during=await state();assert.equal(during.marks.length,0);assert.deepEqual(during.paintAlpha,project.paintAlpha);pointer('pointerup',520,380);assert.equal($('erase-target').value,'surface');assert.equal($('opacity').disabled,false);assert.match($('erase-description').textContent,/natural ground/);$('undo').click();assert.deepEqual((await state()).marks,project.marks);});
function routeClick(x,y){pointer('pointerdown',x,y);pointer('pointerup',x,y);}
test('legacy routes from older projects still load, draw local water and keep Reflow',async()=>{$('mode2d').click();$('new').click();$('newdialog').close('land');
 const s=await state(),n=s.size,h=Float32Array.from(s.heights),p=Uint8Array.from(s.paint),c=Uint8ClampedArray.from(s.paintColors),a=Float32Array.from(s.paintAlpha);
 const path=legacyRoutes.makeRoute('path',[{x:30,y:30},{x:110,y:60}],{width:6,material:6,opacity:1},h,n),river=legacyRoutes.makeRoute('river',[{x:60,y:120},{x:200,y:150}],{width:8,depth:5,opacity:1},h,n);
 legacyRoutes.applyRoute(path,h,p,c,a,n);legacyRoutes.applyRoute(river,h,p,c,a,n);
 // the map was edited after the river was carved: a ridge now crosses it, so Reflow has work to do
 for(let y=0;y<n;y++)for(let x=128;x<136;x++)h[y*n+x]+=12;
 const project={...s,heights:Array.from(h),paint:Array.from(p),paintColors:Array.from(c),paintAlpha:Array.from(a),routes:[path,river]};
 Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'legacy.json',size:1000,text:async()=>JSON.stringify(project)}]});await $('file').onchange();
 const loaded=await state();assert.deepEqual(loaded.routes.map(r=>r.type),['path','river']);assert.equal($('reflow-rivers').closest('[hidden]'),null,'Reflow is offered for maps with old rivers');});
test('routes survive project import and a rejected route leaves the current project and history intact',async()=>{let before=await state();Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'routes.json',size:100,text:async()=>JSON.stringify(before)}]});await $('file').onchange();assert.deepEqual(await state(),before);let bad=structuredClone(before);bad.routes[0].points[0].x=Infinity;Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'bad.json',size:100,text:async()=>JSON.stringify(bad)}]});await $('file').onchange();assert.deepEqual(await state(),before);});

test('palette and opacity are contextual; sculpting ignores paint opacity',()=>{for(let tool of['raise','lower','smooth','flatten','land','path','river']){clickTool(tool);assert.equal($('palette-section').hidden,true,tool);}clickTool('paint');assert.equal($('palette-section').hidden,false);assert.equal($('opacity-label').hidden,false);for(let tool of['raise','lower','smooth','flatten','land']){clickTool(tool);assert.equal($('opacity-label').hidden,true,tool);}clickTool('path');assert.equal($('opacity-label').hidden,false);clickTool('paint');assert.equal($('opacity-label').hidden,false);});
test('zero paint opacity does not silently disable sculpting',async()=>{clickTool('paint');$('opacity').value='0';$('opacity').dispatchEvent(new w.Event('input'));clickTool('raise');let before=(await state()).heights;pointer('pointerdown');pointer('pointermove',516,384);pointer('pointerup');let after=(await state()).heights;assert.notDeepEqual(after,before);$('opacity').value='100';$('opacity').dispatchEvent(new w.Event('input'));});

test('River is a freehand wand: one stroke carves a channel, leaves a creek that runs downhill, and undoes in one step',async()=>{clickTool('river');assert.equal($('wand-controls').hidden,false);assert.equal($('route-bar').hidden,true);assert.equal($('river-taper-label').hidden,true);
 assert.equal(doc.querySelector('#wand-water'),null,'no Water slider');assert.equal(doc.querySelector('#wand-meander'),null,'no Meander slider');assert.match($('wand-depth').closest('label').textContent,/Carve depth/);
 const before=await state();pointer('pointerdown',300,520);for(let k=1;k<=20;k++)pointer('pointermove',300+k*6,520+k*2);pointer('pointerup',420,560);
 const after=await state();assert.equal($('route-bar').hidden,true,'no draft bar');
 assert.ok(after.heights.some((v,i)=>v<before.heights[i]-.05),'the stroke carved');
 const creek=after.routes.at(-1);assert.equal(after.routes.length,before.routes.length+1,'the stroke leaves one creek');assert.equal(creek.type,'river');
 assert.ok(creek.points.every((p,i)=>!i||p.level<=creek.points[i-1].level),'creek water never runs uphill');
 assert.ok(creek.points.every(p=>p.level<=after.heights[Math.round(p.y)*after.size+Math.round(p.x)]+.35+.002),'creek water sits just above the carved bed (saved heights are rounded to 3 decimals)');
 const first=creek.points[0],last=creek.points.at(-1);const sx=(p)=>({x:p.x,y:p.y});assert.ok(Math.hypot(first.x-last.x,first.y-last.y)>5,'follows the drawn stroke');
 $('undo').click();assert.ok(JSON.stringify(await state())===JSON.stringify(before),'one undo restores bed, water and creek');});
test('the river wand respects hidden or locked Relief',async()=>{clickTool('river');const lock=()=>doc.querySelector('[data-layer="elevation"][data-action="locked"]');lock().click();assert.equal((await state()).layers.elevation.locked,true);const before=await state();pointer('pointerdown',300,520);pointer('pointermove',340,530);pointer('pointerup',340,530);assert.deepEqual((await state()).heights,before.heights);lock().click();assert.equal((await state()).layers.elevation.locked,false);});
test('Path is a freehand brush: paints its surface, clears trees, keeps heights and honours D/E opacity',async()=>{clickTool('paint');doc.querySelector('[data-material="4"]').click();pointer('pointerdown',600,300);for(let k=1;k<=10;k++)pointer('pointermove',600+k*8,300);pointer('pointerup',680,300);
 const forested=await state();assert.ok(forested.forest.some(v=>v>.2));
 clickTool('path');assert.equal($('path-material-label').hidden,false);assert.equal($('wand-controls').hidden,true);$('path-material').value='3';$('opacity').value='100';$('opacity').dispatchEvent(new w.Event('input'));
 key('d');assert.equal($('opacity').value,'95');assert.equal(doc.querySelector('[data-tool="path"]').getAttribute('aria-pressed'),'true');key('e');
 const before=await state();pointer('pointerdown',600,300);for(let k=1;k<=10;k++)pointer('pointermove',600+k*8,300);pointer('pointerup',680,300);const after=await state();
 assert.deepEqual(after.heights,before.heights,'paths do not change heights');assert.equal(after.routes.length,before.routes.length,'no route record');
 const changed=after.paint.map((v,i)=>v!==before.paint[i]?i:-1).filter(i=>i>=0);assert.ok(changed.length>0&&changed.every(i=>after.paint[i]===3),'paints Bedrock');
 assert.ok(after.forest.reduce((t,v)=>t+v,0)<before.forest.reduce((t,v)=>t+v,0),'clears trees on the track');
 $('undo').click();assert.ok(JSON.stringify(await state())===JSON.stringify(before));});
test('Path and River use the ordinary brush controls and keep their water modes',()=>{for(const t of ['path','river']){clickTool(t);assert.equal($('size-label').hidden,false);assert.equal($('size').disabled,false);assert.equal($('brush-settings').hidden,t==='river','River has a plain brush of its own');assert.match($('toolkeys').textContent,/brush size/);assert.equal(doc.querySelector('#route-width').closest('label').hidden,true);}
 clickTool('river');$('water-dropper').click();assert.equal($('wand-controls').hidden,true);assert.equal($('river-depth-label').hidden,false);$('water-dropper').click();assert.equal($('wand-controls').hidden,false);});
test('reflow rivers is one undo group, recuts wet channels, leaves paths and ocean unchanged, and respects locks',async()=>{let s=await state();assert.ok(s.routes.some(r=>r.type==='river'));const before=structuredClone(s);$('reflow-rivers').click();let after=await state();assert.equal(after.sea,before.sea);assert.deepEqual(after.routes.filter(r=>r.type==='path'),before.routes.filter(r=>r.type==='path'));assert.ok(after.routes.filter(r=>r.type==='river').some((r,i)=>r.points.some((p,j)=>p.level!==before.routes.filter(r=>r.type==='river')[i].points[j].level)));$('undo').click();assert.ok(JSON.stringify(await state())===JSON.stringify(before));$('redo').click();assert.ok(JSON.stringify(await state())===JSON.stringify(after));doc.querySelector('[data-layer="elevation"][data-action="locked"]').click();const locked=await state();assert.equal($('reflow-rivers').disabled,true);$('reflow-rivers').click();assert.ok(JSON.stringify(await state())===JSON.stringify(locked));doc.querySelector('[data-layer="elevation"][data-action="locked"]').click();});
test('Forest paints density with a stable tool, target density and opacity-once-per-stroke; undo restores ground',async()=>{$('mode2d').click();await levelMap(128);clickTool('paint');doc.querySelector('[data-material="4"]').click();assert.equal($('forest-settings').hidden,false);assert.equal(doc.querySelector('[data-tool="paint"]').getAttribute('aria-pressed'),'true');brush('sharp');$('forest-density').value='80';$('opacity').value='50';let before=await state();pointer('pointerdown');for(let j=0;j<12;j++)pointer('pointermove');pointer('pointerup');let after=await state();assert.equal(after.version,9);assert.ok(Math.abs(Math.max(...after.forest)-.4)<.0001);assert.deepEqual(after.paintAlpha,before.paintAlpha);assert.deepEqual(after.heights,before.heights);assert.ok(doc.querySelector('[data-layer="forests"]'));assert.ok([...$('erase-target').options].some(o=>o.value==='forests'));$('undo').click();assert.deepEqual((await state()).forest,before.forest);$('redo').click();assert.deepEqual((await state()).forest,after.forest);assert.equal(doc.querySelectorAll('[data-tool]').length,8);});
test('Forest erase honors opacity and its own locks while preserving surface color; Shift Forest clears',async()=>{clickTool('paint');doc.querySelector('[data-material="2"]').click();$('opacity').value='100';pointer('pointerdown');pointer('pointerup');let before=await state();eraseTarget('forests');assert.equal($('opacity').disabled,false);doc.querySelector('[data-layer="forests"][data-action="locked"]').click();pointer('pointerdown');pointer('pointerup');assert.deepEqual((await state()).forest,before.forest);doc.querySelector('[data-layer="forests"][data-action="locked"]').click();$('opacity').value='50';pointer('pointerdown');pointer('pointerup');let cleared=await state();assert.ok(cleared.forest.reduce((a,b)=>a+b,0)<before.forest.reduce((a,b)=>a+b,0));assert.deepEqual(cleared.paintAlpha,before.paintAlpha);assert.deepEqual(cleared.heights,before.heights);clickTool('paint');doc.querySelector('[data-material="4"]').click();$('opacity').value='100';wider(()=>{shiftErase=true;pointer('pointerdown');pointer('pointerup');shiftErase=false;});assert.ok((await state()).forest.every(v=>v===0));assert.equal($('erase-target').value,'forests');});
test('Forest edits work in 3D, survive project import, reject malformed imports without losing redo, and clear on new world',async()=>{clickTool('paint');doc.querySelector('[data-material="4"]').click();$('mode3d').click();$('orbit-reset').click();let before=await state(),p=projectTerrain(64,64,80,224,165,{yaw:-.65,pitch:.65,zoom:1,size:128});event3('pointerdown',p);event3('pointerup',p);let saved=await state();assert.ok(saved.forest.some(v=>v>0));assert.deepEqual(saved.heights,before.heights);Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'forest.json',size:100,text:async()=>JSON.stringify(saved)}]});await $('file').onchange();assert.deepEqual((await state()).forest,saved.forest);assert.equal($('undo').disabled,true,'an imported world starts with its own history');$('water').click();$('undo').click();let restored=await state();assert.equal($('redo').disabled,false);Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'badforest.json',size:100,text:async()=>JSON.stringify({...saved,forest:[2]})}]});await $('file').onchange();assert.equal($('redo').disabled,false);assert.ok(JSON.stringify(await state())===JSON.stringify(restored));$('mode2d').click();$('new').click();$('newdialog').close('land');assert.ok((await state()).forest.every(v=>v===0));});
test('stopping a Forest stroke with Escape retains edits and reconciles conditional layer/erase controls',async()=>{$('mode2d').click();await levelMap(128);clickTool('paint');doc.querySelector('[data-material="4"]').click();brush('sharp');$('forest-density').value='100';$('opacity').value='100';pointer('pointerdown');key('Escape');assert.ok((await state()).forest.some(v=>v>0));assert.ok(doc.querySelector('[data-layer="forests"]'));assert.ok([...$('erase-target').options].some(o=>o.value==='forests'));eraseTarget('forests');wider(()=>{pointer('pointerdown');key('Escape');});assert.ok((await state()).forest.every(v=>v===0));assert.equal(doc.querySelector('[data-layer="forests"]'),null);assert.equal($('erase-target').value,'forests');});
test('3D woodland rendering preserves legacy landmark order in project data',async()=>{let s=await state();s.marks=[{type:'mountain',x:110,y:110,size:9,opacity:1},{type:'tree',x:5,y:5,size:9,opacity:1}];Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'legacyorder.json',size:100,text:async()=>JSON.stringify(s)}]});await $('file').onchange();$('mode3d').click();$('orbit-reset').click();assert.deepEqual((await state()).marks,s.marks);$('mode2d').click();});

async function flatTestWorld(){$('mode2d').click();await levelMap(128);}
function releaseSpace(){doc.body.dispatchEvent(new w.KeyboardEvent('keyup',{key:' ',code:'Space',bubbles:true}));}
test('Space left-drag pans 2D without editing or changing the tool; keyup resumes sculpting',async()=>{await flatTestWorld();$('fit').click();clickTool('raise');const before=await state();draws=[];key(' ',{code:'Space'});pointer('pointerdown');pointer('pointermove',572,410);pointer('pointerup',572,410);releaseSpace();assert.deepEqual(await state(),before);assert.equal(doc.querySelector('[data-tool="raise"]').getAttribute('aria-pressed'),'true');const mapDraw=draws.filter(a=>a.length===5&&Math.abs(a[3]-672)<.01).at(-1);assert.ok(mapDraw);assert.ok(Math.abs(mapDraw[1]-(176+60))<.01);pointer('pointerdown');pointer('pointerup');assert.notDeepEqual((await state()).heights,before.heights);});
test('Space left-drag pans 3D even off terrain, without orbiting or editing',async()=>{await flatTestWorld();$('mode3d').click();$('orbit-reset').click();clickTool('raise');const before=await state();moves=[];key(' ',{code:'Space'});event3('pointerdown',{x:0,y:0});let initial=moves[0];moves=[];event3('pointermove',{x:60,y:30});let shifted=moves[0];event3('pointerup',{x:60,y:30});releaseSpace();assert.ok(initial&&shifted);assert.ok(Math.abs(shifted[0]-initial[0]-60)<.01);assert.ok(Math.abs(shifted[1]-initial[1]-30)<.01);assert.deepEqual(await state(),before);$('mode2d').click();});
test('Space typing does not capture pan, and blur clears held Space',async()=>{await flatTestWorld();clickTool('raise');$('worldname').dispatchEvent(new w.KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true}));const before=await state();pointer('pointerdown');pointer('pointerup');assert.notDeepEqual((await state()).heights,before.heights);key(' ',{code:'Space'});w.dispatchEvent(new w.Event('blur'));const next=await state();pointer('pointerdown');pointer('pointerup');assert.notDeepEqual((await state()).heights,next.heights);releaseSpace();});


test('D/E adjust opacity by five points, clamp, and preserve tool and project',async()=>{clickTool('paint');$('opacity').value='50';const before=await state();key('d');assert.equal($('opacity').value,'45');key('e');assert.equal($('opacity').value,'50');assert.equal($('opacityout').value,'50%');for(let i=0;i<30;i++)key('D');assert.equal($('opacity').value,'0');for(let i=0;i<30;i++)key('E');assert.equal($('opacity').value,'100');assert.equal(doc.querySelector('[data-tool="paint"]').getAttribute('aria-pressed'),'true');assert.deepEqual(await state(),before);});
test('Erase is removed from the toolbar and E no longer selects a tool',()=>{assert.equal(doc.querySelector('[data-tool="erase"]'),null);assert.equal(doc.querySelectorAll('[data-tool]').length,8);clickTool('raise');$('opacity').value='50';key('e');assert.equal($('opacity').value,'50');assert.equal(doc.querySelector('[data-tool="raise"]').getAttribute('aria-pressed'),'true');});
test('opacity shortcuts respect typing and dialogs',()=>{clickTool('paint');$('opacity').value='50';$('worldname').dispatchEvent(new w.KeyboardEvent('keydown',{key:'e',bubbles:true}));assert.equal($('opacity').value,'50');$('help').click();key('d');assert.equal($('opacity').value,'50');$('helpdialog').close();});


test('New world asks for a name and Land or Water, and closing it changes nothing',async()=>{const before=await state(),dialog=$('newdialog');$('new').click();assert.equal(dialog.getAttribute('aria-labelledby'),'new-world-title');assert.deepEqual([...dialog.querySelectorAll('button:not([type=button])')].map(b=>[b.value,b.textContent.trim()]),[['land','Land'],['water','Water']]);assert.deepEqual([...dialog.querySelectorAll('input')].map(i=>i.id),['newname']);assert.doesNotMatch(dialog.textContent,/\d/);assert.equal(dialog.querySelectorAll('p').length,0,'nothing to read first');dialog.close('cancel');assert.deepEqual(await state(),before);});
test('New World adds a world instead of offering to replace or back up the open one',()=>{$('new').click();assert.equal($('backup-world'),null);assert.doesNotMatch($('newdialog').textContent,/replace|back up/i);$('newdialog').close('cancel');});
test('Download artwork from Worlds: map sizes and heightmap, for the open world and a closed one',async()=>{await settle();const before=await state(),openId=app.libraryState().currentId;const original=w.HTMLCanvasElement.prototype.toBlob;const sizes=[];w.HTMLCanvasElement.prototype.toBlob=function(cb){sizes.push([this.width,this.height]);cb(new Blob(['image']));};try{$('worlds').click();assert.equal($('library').open,true);for(const n of[1024,2048,4096]){await menuAction(openId,`map-${n}`);assert.deepEqual(sizes.at(-1),[n,n]);assert.ok(same(await state(),before));}await menuAction(openId,'heightmap');assert.deepEqual(sizes.at(-1),[before.size,before.size]);const other=app.libraryState().worlds.find(w=>w.id!==openId&&!w.deleted);assert.ok(other,'another world exists from earlier tests');blobs=[];await menuAction(other.id,'map-1024');assert.deepEqual(sizes.at(-1),[1024,1024]);assert.equal(blobs.length,1);assert.ok(same(await state(),before),'rendering a closed world leaves the open world untouched');assert.equal(app.libraryState().currentId,openId);await menuAction(other.id,'heightmap');assert.deepEqual(sizes.at(-1),[other.size,other.size]);}finally{w.HTMLCanvasElement.prototype.toBlob=original;$('library').close();}});

test('earthen palette lists eleven ground swatches with accessible names, Forest separate, four named brushes',()=>{clickTool('paint');assert.deepEqual([...doc.querySelectorAll('#palette [data-material]')].map(e=>+e.dataset.material),[6,7,9,2,3,12,8,11,1,10,5,4]);for(const b of doc.querySelectorAll('[data-material],[data-biome-brush]'))assert.ok(b.getAttribute('aria-label')&&b.dataset.tip,b.dataset.material);assert.equal(doc.querySelectorAll('#palette .material-family').length,0);assert.deepEqual([...doc.querySelectorAll('[data-brush]')].map(b=>b.textContent.trim()),['Soft','Sharp','Rough','Scattered']);assert.ok(doc.querySelector('[data-group="cover"] [data-material="4"]'));assert.equal(doc.querySelectorAll('[data-tool]').length,8);});
test('earthen material coverage paints, mixes once per stroke, erases, and restores through undo',async()=>{await flatTestWorld();clickTool('paint');brush('sharp');$('opacity').value='50';doc.querySelector('[data-material="7"]').click();const before=await state();pointer('pointerdown');for(let i=0;i<5;i++)pointer('pointermove');pointer('pointerup');const clay=await state();assert.equal(clay.version,9);assert.ok(clay.surfaceMaterials.length>0);let bytes=Uint8Array.from(atob(clay.surfaceMaterials),c=>c.charCodeAt(0)),cell=64*128+64;assert.ok(bytes[cell*8+5]>=127&&bytes[cell*8+5]<=128);assert.deepEqual(clay.heights,before.heights);assert.deepEqual(clay.forest,before.forest);doc.querySelector('[data-material="8"]').click();pointer('pointerdown');pointer('pointerup');const mixed=await state();bytes=Uint8Array.from(atob(mixed.surfaceMaterials),c=>c.charCodeAt(0));assert.ok(bytes[cell*8+5]>0&&bytes[cell*8+6]>0);$('undo').click();assert.equal((await state()).surfaceMaterials,clay.surfaceMaterials);$('redo').click();assert.equal((await state()).surfaceMaterials,mixed.surfaceMaterials);eraseTarget('surface');$('opacity').value='100';pointer('pointerdown');pointer('pointerup');const erased=await state();bytes=erased.surfaceMaterials?Uint8Array.from(atob(erased.surfaceMaterials),c=>c.charCodeAt(0)):new Uint8Array(128*128*8);assert.ok([...bytes.slice(cell*8,cell*8+8)].every(v=>v===0));assert.deepEqual(erased.heights,before.heights);});
test('old blended paint and legacy palette RGB survive migration; malformed material coverage preserves world and redo',async()=>{await flatTestWorld();let legacy=await state();legacy.version=6;delete legacy.surfaceMaterials;legacy.paint[0]=3;legacy.paintAlpha[0]=.37;legacy.paintColors.splice(0,3,101,118,137);Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'oldpaint.json',size:100,text:async()=>JSON.stringify(legacy)}]});await $('file').onchange();const migrated=await state();assert.equal(migrated.version,9);assert.equal(migrated.surfaceMaterials,'');assert.deepEqual(migrated.paintColors,legacy.paintColors);assert.deepEqual(migrated.paintAlpha,legacy.paintAlpha);$('water').click();$('undo').click();const before=await state();assert.equal($('redo').disabled,false);Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'badcoverage.json',size:100,text:async()=>JSON.stringify({...migrated,surfaceMaterials:'not-base64!'})}]});await $('file').onchange();assert.ok(same(await state(),before));assert.equal($('redo').disabled,false);});
test('all eleven earthen materials paint in 3D without changing terrain or forest density',async()=>{await flatTestWorld();$('mode3d').click();$('orbit-reset').click();clickTool('paint');$('opacity').value='100';const before=await state();for(let id of[1,6,7,3,8,9,2,5,10,11,12]){doc.querySelector(`[data-material="${id}"]`).click();let p=projectTerrain(64,64,80,224,165,{yaw:-.65,pitch:.65,zoom:1,size:128});event3('pointerdown',p);event3('pointerup',p);const s=await state();assert.equal(s.paint[64*128+64],id);assert.deepEqual(s.heights,before.heights);assert.deepEqual(s.forest,before.forest);}assert.ok((await state()).surfaceMaterials.length>0);$('mode2d').click();});

test('Flatten D/E adjust target height precisely without editing terrain or strength',async()=>{clickTool('raise');$('strength').value='8';$('strength').dispatchEvent(new w.Event('input'));clickTool('flatten');$('target').value='120';const before=await state(),strength=$('strength').value,opacity=$('opacity').value;key('d');assert.equal($('target').value,'119');key('e');assert.equal($('target').value,'120');key('E',{shiftKey:true});assert.equal($('target').value,'130');key('D',{shiftKey:true});assert.equal($('target').value,'120');$('target').value='185';key('E',{shiftKey:true});assert.equal($('target').value,'190','Flatten target stops at the highest-peak limit');$('target').value='25';key('D',{shiftKey:true});assert.equal($('target').value,'20','and at the seabed floor');assert.equal($('targetout').value,'20');assert.equal($('strength').value,strength);assert.equal($('opacity').value,opacity);assert.deepEqual(await state(),before);$('worldname').dispatchEvent(new w.KeyboardEvent('keydown',{key:'e',bubbles:true}));assert.equal($('target').value,'20');$('help').click();key('e');assert.equal($('target').value,'20');$('helpdialog').close();key('e',{ctrlKey:true});key('e',{metaKey:true});key('e',{altKey:true});assert.equal($('target').value,'20');key('e');assert.equal($('target').value,'21');clickTool('raise');key('e');assert.equal($('target').value,'21','E on Raise leaves the Flatten target alone');assert.equal($('strength').value,'9','and raises Strength by 1% instead');key('d');});




test('settlements and their controls are retired from old maps while Paint stays focused on ground',async()=>{await flatTestWorld();const before=await state(),old={...before,version:8,settlements:[{id:'old',kind:'village',x:64,y:64,scale:1,rotation:0,seed:42,name:'Old Village'}],layers:{...before.layers,settlements:{visible:true,locked:false}}};Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'old-map.json',size:100,text:async()=>JSON.stringify(old)}]});await $('file').onchange();const after=await state();assert.equal(after.version,9);assert.equal(Object.hasOwn(after,'settlements'),false);assert.equal(Object.hasOwn(after.layers,'settlements'),false);for(const key of['heights','paint','paintColors','paintAlpha','forest','routes','surfaceMaterials'])assert.deepEqual(after[key],before[key]);clickTool('paint');for(const id of['paint-mode-settings','paint-ground','paint-places','place-settings','place-kinds','place-name','commit-place','cancel-place'])assert.equal($(id),null);assert.equal(doc.querySelector('[data-layer="settlements"]'),null);assert.ok(![...$('erase-target').options].some(o=>o.value==='settlements'));assert.equal(doc.querySelectorAll('[data-tool]').length,8);assert.equal($('palette-section').hidden,false);});
test('holding a paint stroke retains full-resolution ground and woodland canvases',async()=>{
 await flatTestWorld();clickTool('paint');draws=[];pointer('pointerdown');
 const rasters=draws.filter(a=>a.length===5&&a[0] instanceof w.HTMLCanvasElement&&a[3]>100).map(a=>a[0]);
 assert.ok(rasters.length>=2);for(const raster of rasters)assert.equal(raster.width,128*4);
 pointer('pointermove',520,382);for(const raster of rasters)assert.equal(raster.width,128*4);
 pointer('pointerup');for(const raster of rasters)assert.equal(raster.width,128*4);
});

test('basin fill and drain are separate undoable water edits with an unchanged bed',async()=>{
 const n=128,center=64*n+64;
 const heights=Array(n*n).fill(90);
 for(let y=60;y<=68;y++)for(let x=60;x<=68;x++)heights[y*n+x]=70;
 const fixture={version:1,size:n,heights,paint:Array(n*n).fill(0),sea:62};
 Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'basin.json',size:100,text:async()=>JSON.stringify(fixture)}]});
 await $('file').onchange();
 $('mode2d').click();
 $('fit').click();
 clickTool('river');
 $('basin-fill').click();
 $('river-depth').value='4';
 pointer('pointerdown',512,378);
 pointer('pointerup',512,378);
 const filled=await state();
 assert.deepEqual(filled.waterDrops,[{cell:center,level:74}]);
 assert.deepEqual(filled.heights,heights);
 assert.deepEqual(filled.routes,[]);
 shiftErase=true;
 pointer('pointerdown',512,378);
 pointer('pointerup',512,378);
 shiftErase=false;
 assert.equal((await state()).waterDrops,undefined);
 $('undo').click();
 assert.deepEqual((await state()).waterDrops,filled.waterDrops);
 $('undo').click();
 assert.equal((await state()).waterDrops,undefined);
});

test('the height range bounds Raise and Lower, saves with the project and is undoable',async()=>{$('mode2d').click();$('new').click();$('newdialog').close('land');clickTool('raise');assert.equal($('height-floor').value,'20');assert.equal($('height-ceiling').value,'190');
 const before=await state();assert.equal(before.floor,20);assert.equal(before.ceiling,190);
 $('height-ceiling').onpointerdown();$('height-ceiling').value='150';$('height-ceiling').dispatchEvent(new w.Event('input'));assert.equal((await state()).ceiling,150);assert.equal($('target').max,'150');
 // keeps a minimum gap of 30 blocks
 $('height-floor').value='140';$('height-floor').dispatchEvent(new w.Event('input'));assert.equal((await state()).floor,120);assert.equal((await state()).ceiling,150);
 $('undo').click();const restored=await state();assert.equal(restored.floor,20);assert.equal(restored.ceiling,190);});
test('Raise strokes keep building with Strength and never pass the ceiling',async()=>{clickTool('raise');$('size').value='30';$('size').dispatchEvent(new w.Event('input'));$('strength').value='8';$('strength').dispatchEvent(new w.Event('input'));
 const before=await state();pointer('pointerdown',512,380);for(let k=0;k<60;k++)pointer('pointermove',512+(k%2)*4,380);pointer('pointerup',512,380);const after=await state();
 let added=0;for(let i=0;i<after.heights.length;i++)added=Math.max(added,after.heights[i]-before.heights[i]);assert.ok(added>4,`one long scrub builds more than the old 3-block cap (${added})`);
 assert.ok(after.heights.every((v,i)=>v<=Math.max(190,before.heights[i])+1e-6),'no cell is raised past the ceiling');$('undo').click();});
test('D/E adjust Strength (1% below 10%, 5% above) and River carve depth without changing tool or terrain',async()=>{const before=await state();
 clickTool('raise');$('strength').value='8';$('strength').dispatchEvent(new w.Event('input'));key('e');assert.equal($('strength').value,'9');assert.equal($('strengthout').value,'9%');key('e');key('e');assert.equal($('strength').value,'15','5% steps from 10%');key('d');assert.equal($('strength').value,'10');key('d');assert.equal($('strength').value,'9','1% steps at and below 10%');key('D',{shiftKey:true});assert.equal($('strength').value,'5','Shift takes four steps');for(let k=0;k<10;k++)key('d');assert.equal($('strength').value,'1','clamped at 1%');$('strength').value='8';$('strength').dispatchEvent(new w.Event('input'));
 clickTool('smooth');$('strength').value='35';$('strength').dispatchEvent(new w.Event('input'));key('e');assert.equal($('strength').value,'40');key('d');assert.equal($('strength').value,'35');
 clickTool('river');$('wand-depth').value='1.5';$('wand-depth').dispatchEvent(new w.Event('input'));key('e');assert.equal($('wand-depth').value,'1.75');key('d');assert.equal($('wand-depth').value,'1.5');
 assert.equal(doc.querySelector('[data-tool="river"]').getAttribute('aria-pressed'),'true');assert.deepEqual((await state()).heights,before.heights);});

test('Shift + River dries a stretch: removes its creek water and springs but keeps the channel',async()=>{clickTool('river');pointer('pointerdown',300,520);for(let k=1;k<=20;k++)pointer('pointermove',300+k*6,520+k*2);pointer('pointerup',420,560);
 const carved=await state();assert.ok(carved.routes.length>0);
 const shift={shiftKey:true};$('map').onpointerdown(new w.MouseEvent('pointerdown',{clientX:300,clientY:520,button:0,bubbles:true,...shift}));for(let k=1;k<=20;k++)$('map').onpointermove(new w.MouseEvent('pointermove',{clientX:300+k*6,clientY:520+k*2,button:0,bubbles:true,...shift}));$('map').onpointerup(new w.MouseEvent('pointerup',{clientX:420,clientY:560,button:0,bubbles:true,...shift}));
 const dried=await state();const drawn=JSON.stringify(carved.routes.at(-1));assert.ok(dried.routes.length<carved.routes.length&&!dried.routes.some(r=>JSON.stringify(r)===drawn),'the creek is gone');assert.deepEqual(dried.heights,carved.heights,'the channel stays');assert.ok(!(dried.springs||[]).length);
 $('undo').click();$('undo').click();});
test('Smooth spikes lowers thin walls across the map in one undoable step and respects a locked Relief',async()=>{const s=await state(),n=s.size,h=s.heights.slice();for(let x=20;x<60;x++)h[40*n+x]=Math.min(255,h[40*n+x]+90);
 Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'spiky.json',size:1000,text:async()=>JSON.stringify({...s,heights:h})}]});await $('file').onchange();
 const before=await state();$('smooth-spikes').click();const after=await state();assert.ok(after.heights.some((v,i)=>v<before.heights[i]-50),'the wall came down');
 $('undo').click();assert.deepEqual((await state()).heights,before.heights,'one undo restores it');
 const lock=()=>doc.querySelector('[data-layer="elevation"][data-action="locked"]');lock().click();$('smooth-spikes').click();assert.deepEqual((await state()).heights,before.heights,'locked Relief is protected');lock().click();});

test('Pan tool is removed; H selects nothing and Space still pans',()=>{assert.equal(doc.querySelector('[data-tool="pan"]'),null);clickTool('raise');key('h');key('H');assert.equal(doc.querySelector('[data-tool="raise"]').getAttribute('aria-pressed'),'true');});
test('two-finger touch drag pans without editing; a touch that started a stroke is undone',async()=>{await flatTestWorld();$('fit').click();clickTool('raise');const before=await state(),redoDisabled=$('redo').disabled;draws=[];touch('pointerdown',1,512,380);touch('pointerdown',2,560,380);touch('pointermove',1,572,410);touch('pointermove',2,620,410);touch('pointerup',1,572,410);touch('pointerup',2,620,410);assert.deepEqual((await state()).heights,before.heights);assert.equal($('redo').disabled,redoDisabled);const mapDraw=draws.filter(a=>a.length===5&&Math.abs(a[3]-672)<.01).at(-1);assert.ok(mapDraw);assert.ok(Math.abs(mapDraw[1]-(176+60))<.01,String(mapDraw[1]));assert.equal(doc.querySelector('[data-tool="raise"]').getAttribute('aria-pressed'),'true');touch('pointerdown',3,512,380);touch('pointerup',3,512,380);assert.notDeepEqual((await state()).heights,before.heights);});
test('lifting and replacing one finger keeps two-finger pan smooth',async()=>{await flatTestWorld();$('fit').click();clickTool('raise');const before=await state();draws=[];touch('pointerdown',1,500,380);touch('pointerdown',2,540,380);touch('pointerup',2,540,380);touch('pointerdown',4,540,380);touch('pointermove',1,530,380);touch('pointermove',4,570,380);touch('pointerup',1,530,380);touch('pointerup',4,570,380);assert.deepEqual((await state()).heights,before.heights);const mapDraw=draws.filter(a=>a.length===5&&Math.abs(a[3]-672)<.01).at(-1);assert.ok(Math.abs(mapDraw[1]-(176+30))<.01,String(mapDraw[1]));});
test('dials block sits under the tools and shows each tool\'s D/E dial',()=>{const panel=$('tool-settings'),ids=[...panel.children].map(e=>e.id).filter(Boolean);assert.ok(ids.indexOf('brush-controls')>-1&&ids.indexOf('brush-controls')<ids.indexOf('brush-settings'));const dial={raise:'strength-label',lower:'strength-label',smooth:'strength-label',flatten:'target-label',paint:'opacity-label',path:'opacity-label',river:'wand-depth'};const visible=id=>{let el=id==='wand-depth'?$(id).closest('label'):$(id);for(;el&&el!==panel;el=el.parentElement)if(el.hidden)return false;return true;};for(const[t,id]of Object.entries(dial)){clickTool(t);assert.ok($('brush-controls').contains($(id)),t);assert.ok(visible(id),t);for(const other of new Set(Object.values(dial)))if(other!==id&&!(t==='flatten'&&other==='strength-label'))assert.equal(visible(other),false,`${t} hides ${other}`);}clickTool('land');for(const id of new Set(Object.values(dial)))assert.equal(visible(id),false,'land '+id);assert.equal(doc.querySelectorAll('#tools kbd.tool-key').length,8);assert.deepEqual([...doc.querySelectorAll('#tools kbd.tool-key')].map(k=>k.textContent),['C','R','L','Q','F','V','J','P']);});
test('D/E on Land changes no dial',async()=>{clickTool('land');const ids=['strength','target','opacity','wand-depth'],v=ids.map(i=>$(i).value),b=await state();key('d');key('e');key('E',{shiftKey:true});assert.deepEqual(ids.map(i=>$(i).value),v);assert.deepEqual(await state(),b);});
test('a touch-up that never arrives cannot turn the next one-finger stroke into a pan',async()=>{await flatTestWorld();clickTool('raise');const before=await state();touch('pointerdown',11,500,380,true);touch('pointerdown',12,540,380);touch('pointerup',12,540,380);touch('pointerdown',13,512,380,true);touch('pointermove',13,520,384,true);touch('pointerup',13,520,384,true);assert.notDeepEqual((await state()).heights,before.heights);assert.equal(doc.body.classList.contains('panning'),false);});
test('window blur clears touch pan state',async()=>{await flatTestWorld();clickTool('raise');touch('pointerdown',21,500,380,true);touch('pointerdown',22,540,380);w.dispatchEvent(new w.Event('blur'));const before=await state();touch('pointerdown',23,512,380);touch('pointerup',23,512,380);assert.notDeepEqual((await state()).heights,before.heights);});
test('two-finger pan keeps the redo history',async()=>{await flatTestWorld();clickTool('raise');pointer('pointerdown');pointer('pointerup');$('undo').click();assert.equal($('redo').disabled,false);touch('pointerdown',31,500,380,true);touch('pointerdown',32,540,380);touch('pointerup',31,500,380);touch('pointerup',32,540,380);assert.equal($('redo').disabled,false);});
test('two-finger pan rolls back a droplet pour started by the first finger',async()=>{await flatTestWorld();clickTool('river');$('water-dropper').click();const before=await state(),undoLen=$('undo').disabled;touch('pointerdown',41,500,380,true);touch('pointerdown',42,540,380);touch('pointerup',41,500,380);touch('pointerup',42,540,380);assert.deepEqual(await state(),before);assert.equal($('undo').disabled,undoLen);$('water-dropper').click();});
test('only the D/E dial shows a D/E badge, and badge hints match the keys',()=>{clickTool('flatten');const visibleBadges=[...$('brush-controls').querySelectorAll('kbd')].filter(k=>{for(let el=k;el;el=el.parentElement)if(el.hidden)return false;return true;}).map(k=>k.closest('label').id);assert.deepEqual(visibleBadges,['size-label','strength-label','target-label']);assert.equal($('strength-keys').textContent,'[/]');assert.equal($('target-label').querySelector('kbd').textContent,'D/E');assert.doesNotMatch($('opacity-label').querySelector('kbd').title,/Shift/);});

test('biome brushes paint surface and canopy in one undo and respect each layer lock',async()=>{
 await flatTestWorld();
 $('mode2d').click();
 clickTool('paint');
 brush('sharp');
 $('opacity').value='100';
 const biome=name=>doc.querySelector(`[data-biome-brush="${name}"]`).click();
 const stroke=()=>{pointer('pointerdown');pointer('pointermove');pointer('pointerup');};
 const before=await state();
 biome('jungle');stroke();
 const jungle=await state();
 assert.equal(jungle.version,10);
 assert.ok(jungle.paint.includes(10));
 assert.ok(jungle.forest.some(density=>density>.7));
 assert.deepEqual(jungle.heights,before.heights);
 $('undo').click();assert.deepEqual(await state(),before);
 $('redo').click();assert.deepEqual(await state(),jungle);

 const lock=layer=>doc.querySelector(`[data-layer="${layer}"][data-action="locked"]`).click();
 lock('forests');biome('volcanic');stroke();
 const volcanic=await state();
 assert.ok(volcanic.paint.includes(8)||volcanic.paint.includes(11));
 assert.deepEqual(volcanic.forest,jungle.forest);
 lock('forests');lock('surface');biome('alpine');stroke();
 const alpine=await state();
 assert.deepEqual(alpine.surfaceMaterials,volcanic.surfaceMaterials);
 assert.deepEqual(alpine.heights,before.heights);
 assert.notDeepEqual(alpine.forest,volcanic.forest);
 lock('surface');
});


test('Parchment exposes ink in Paint and edits the existing world with undo',async()=>{
 await flatTestWorld();
 clickTool('paint');
 const view=name=>doc.querySelector(`[data-view="${name}"]`);
 const before=await state();
 view('parchment').click();
 assert.equal($('ink-palette').hidden,false);
 assert.equal($('palette').hidden,false);
 assert.equal(doc.querySelectorAll('[data-group="biomes"] [data-biome-brush]').length,4,'biomes stay in the Parchment palette');
 assert.deepEqual(await state(),before);
 const fineLine=doc.querySelector('[data-ink][aria-label="Fine Line"]');
 fineLine.click();
 assert.equal(fineLine.getAttribute('aria-pressed'),'true');
 assert.equal($('size').value,'4');
 pointer('pointerdown');pointer('pointerup');
 const inked=await state();
 assert.ok(inked.paint.includes(6));
 assert.deepEqual(inked.heights,before.heights);
 $('undo').click();
 assert.deepEqual(await state(),before);
 view('terrain').click();
 assert.equal($('palette').hidden,false);
 assert.equal($('ink-palette').hidden,true);
});


test('Parchment sculpting tools use one undo per stroke and no drawn objects',async()=>{
 await flatTestWorld();
 doc.querySelector('[data-view="parchment"]').click();
 assert.equal($('ridge-stamp'),null);
 doc.querySelector('[data-brush="soft"]').click();
 $('size').value='36';
 const before=await state();
 for(const [tool,sign] of [['raise',1],['lower',-1],['land',1]]){
  clickTool(tool);$('strength').value='65';
  pointer('pointerdown');pointer('pointermove',546,380);pointer('pointerup',546,380);
  const after=await state();
  assert.ok(after.heights.some((height,i)=>(height-before.heights[i])*sign>0));
  assert.deepEqual(after.shapes,before.shapes);
  assert.deepEqual(after.paint,before.paint);
  $('undo').click();assert.deepEqual(await state(),before);
 }
 doc.querySelector('[data-view="terrain"]').click();
});


test('Parchment exposes every material and paints biome coverage with the full palette',async()=>{
 await flatTestWorld();
 doc.querySelector('[data-view="parchment"]').click();
 clickTool('paint');
 brush('sharp');
 $('opacity').value='100';$('size').value='32';
 assert.equal($('palette').querySelectorAll('[data-material]').length,12);
 assert.equal($('palette').querySelectorAll('[data-biome-brush]').length,4);
 const before=await state();
 const place=()=>{pointer('pointerdown');pointer('pointerup');};
 for(const [id,name] of [[10,'Moss'],[11,'Lava'],[12,'Metamorphic Rock']]){
  doc.querySelector(`#palette [data-material="${id}"]`).click();
  assert.match($('paint-name').textContent,new RegExp(name));
  place();
  const after=await state();
  assert.ok(after.paint.includes(id));
  assert.deepEqual(after.heights,before.heights);
  $('undo').click();
 }
 doc.querySelector('[data-biome-brush="jungle"]').click();
 place();
 const jungle=await state();
 assert.ok(jungle.forest.some(density=>density>.7));
 assert.ok(jungle.paint.includes(10));
 $('undo').click();assert.deepEqual(await state(),before);
 doc.querySelector('[data-view="terrain"]').click();
});
test('right panel collapses to a rail and the 3D preview toggles from either place',()=>{const body=doc.body;assert.equal(body.classList.contains('right-collapsed'),false);assert.equal($('preview3d-toggle').getAttribute('aria-pressed'),'true');$('collapse-right').click();assert.equal(body.classList.contains('right-collapsed'),true);assert.equal($('collapse-right').getAttribute('aria-expanded'),'false');$('rail-preview3d').click();assert.equal($('preview3d-toggle').getAttribute('aria-pressed'),'false');assert.equal($('preview3d-wrap').hidden,true);assert.equal(JSON.parse(w.localStorage.getItem('landwright-ui')).preview3d,false);$('collapse-right').click();$('preview3d-toggle').click();assert.equal($('preview3d-wrap').hidden,false);assert.equal(body.classList.contains('right-collapsed'),false);$('mode3d').click();assert.equal($('terrain-preview3d').hidden,false,'3D mode keeps the preview as a top-down map');assert.equal($('preview3d-title').textContent,'MAP OVERVIEW');assert.ok($('terrain-preview3d').classList.contains('top-down'));assert.equal($('preview3d-open').textContent,'Back to 2D');$('preview3d-open').click();assert.equal($('map').hidden,false);assert.equal($('preview3d-title').textContent,'3D PREVIEW');assert.ok(!$('terrain-preview3d').classList.contains('top-down'));});
test('Walk and Living World are gone from the interface',()=>{for(let id of['walk','walk-controls','walk-exit','living-overlay','living-toggle','living-options','living-status','living-water','living-clouds','living-vegetation'])assert.equal($(id),null,id);assert.doesNotMatch(doc.getElementById('helpdialog').textContent,/Walk/);});
test('Paint shows a per-material character dial under Opacity; Forest shows Density there; strokes save and undo the dial',async()=>{$('mode2d').click();await levelMap(128);clickTool('raise');assert.equal($('character-label').hidden,true);clickTool('paint');doc.querySelector('#palette [data-material="3"]').click();assert.equal($('character-label').hidden,false);assert.equal($('forest-settings').hidden,true);assert.equal($('character-name').textContent,'Fractures');assert.equal($('character-low').textContent,'Smooth');assert.equal($('character').value,'50');
 const dials=[...$('brush-controls').children];assert.ok(dials.indexOf($('character-label'))>dials.indexOf($('opacity-label')),'the dial sits below Opacity');
 $('character').value='100';$('character').oninput();assert.equal($('characterout').value,'100%');
 doc.querySelector('#palette [data-material="11"]').click();assert.equal($('character-name').textContent,'Heat');assert.equal($('character').value,'50','each material remembers its own dial');
 doc.querySelector('#palette [data-material="4"]').click();assert.equal($('character-label').hidden,true);assert.equal($('forest-settings').hidden,false);
 doc.querySelector('#palette [data-material="3"]').click();assert.equal($('character').value,'100');
 brush('sharp');$('opacity').value='100';let before=await state();assert.equal(before.surfaceCharacter,undefined);
 pointer('pointerdown');pointer('pointerup');let after=await state();assert.equal(typeof after.surfaceCharacter,'string');assert.equal(after.version,9,'the dial needs no new schema');
 const bytes=Uint8Array.from(atob(after.surfaceCharacter),c=>c.charCodeAt(0));assert.equal(Math.max(...bytes),255);
 $('undo').click();assert.equal((await state()).surfaceCharacter,undefined);$('redo').click();assert.equal((await state()).surfaceCharacter,after.surfaceCharacter);
 shiftErase=true;wider(()=>{pointer('pointerdown');pointer('pointerup');});shiftErase=false;assert.equal((await state()).surfaceCharacter,undefined,'erasing the paint eases the dial back to neutral');
 clickTool('raise');assert.equal($('character-label').hidden,true);});
test('[ and ] step the Paint character dial and Forest density without touching Opacity',async()=>{clickTool('paint');doc.querySelector('#palette [data-material="8"]').click();$('opacity').value='60';const start=+$('character').value;
 key(']');assert.equal(+$('character').value,start+5);assert.equal($('characterout').value,$('character').value+'%');key('[',{code:'BracketLeft'});key('[',{code:'BracketLeft'});assert.equal(+$('character').value,start-5);
 key('}',{code:'BracketRight',shiftKey:true});assert.equal(+$('character').value,start+15);assert.equal($('opacity').value,'60');assert.match($('toolkeys').textContent,/\[ \] busyness/);
 for(let i=0;i<10;i++)key(']');assert.equal($('character').value,'100');
 doc.querySelector('#palette [data-material="4"]').click();const density=+$('forest-density').value;key('[');assert.equal(+$('forest-density').value,density-5);assert.equal($('forest-densityout').value,$('forest-density').value+'%');
 clickTool('raise');const strength=$('strength').value;key(']');assert.equal($('strength').value,strength);assert.equal(+$('forest-density').value,density-5);});

test('Paint palette: four headed groups, one-click selection, density only for Forest, tips on hover and keyboard focus',()=>{
 clickTool('paint');
 const groups=[...doc.querySelectorAll('#palette .paint-group')];
 assert.deepEqual(groups.map(g=>g.querySelector('.paint-group-title').textContent),['Earth & Sediment','Rock & Stone','Land Cover','Biomes']);
 for(const g of groups){assert.equal(g.getAttribute('role'),'group');assert.equal(doc.getElementById(g.getAttribute('aria-labelledby')).textContent,g.querySelector('.paint-group-title').textContent);}
 const names=g=>[...g.querySelectorAll('button')].map(b=>b.getAttribute('aria-label'));
 assert.deepEqual(groups.map(names),[['Loam','Clay','Mud','Sand'],['Bedrock','Metamorphic Rock','Scree','Lava'],['Grass','Moss','Snow','Forest'],['Jungle','Volcanic Field','Alpine Tundra','Appalachian Cove']]);
 assert.equal(doc.querySelectorAll('#palette [title]').length,0,'names come from the shared tooltip, not native titles');
 const cove=doc.querySelector('[data-biome-brush="cove"]');
 assert.equal(cove.dataset.tip,'Sheltered hardwood forest, mossy ground, and exposed rock.');
 doc.querySelector('#palette [data-material="4"]').click();
 assert.equal($('forest-settings').hidden,false);
 assert.equal(doc.querySelector('#palette [data-material="4"]').getAttribute('aria-pressed'),'true');
 cove.click();
 assert.equal($('forest-settings').hidden,true);
 assert.equal(cove.getAttribute('aria-pressed'),'true');
 assert.equal(doc.querySelectorAll('#palette [aria-pressed="true"]').length,1,'exactly one brush is selected');
 assert.match($('paint-name').textContent,/Appalachian Cove/);
 const tip=$('swatch-tip'),scree=doc.querySelector('#palette [data-material="8"]');
 scree.dispatchEvent(new w.FocusEvent('focusin',{bubbles:true}));
 assert.equal(tip.hidden,false);
 assert.equal(tip.querySelector('strong').textContent,'Scree');
 assert.equal(scree.getAttribute('aria-describedby'),'swatch-tip');
 scree.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 assert.equal(tip.hidden,true);
 assert.equal(scree.hasAttribute('aria-describedby'),false);
 cove.dispatchEvent(new w.MouseEvent('mouseover',{bubbles:true}));
 assert.equal(tip.querySelector('strong').textContent,'Appalachian Cove');
 assert.match(tip.textContent,/Sheltered hardwood forest/);
 cove.dispatchEvent(new w.MouseEvent('mouseout',{bubbles:true,relatedTarget:doc.body}));
 assert.equal(tip.hidden,true);
 doc.querySelector('#palette [data-material="1"]').click();
});

test('Paint tour points at the palette groups that exist at runtime',()=>{
 const tour=TOURS.find(t=>/paint/i.test(t.title));
 assert.ok(tour,'a Paint tour exists');
 const targets=tour.steps.map(s=>Array.isArray(s.target)?s.target[0]:s.target).filter(Boolean);
 for(const selector of ['#palette','[data-group="cover"]','[data-group="biomes"]'])assert.ok(targets.includes(selector),selector);
 for(const selector of targets)assert.ok(doc.querySelector(selector),`${selector} resolves`);
});

test('Appalachian Cove paints ground and canopy in one undo, leaves height alone, and Shift erases it',async()=>{
 await flatTestWorld();
 clickTool('paint');
 brush('sharp');
 $('opacity').value='100';
 const before=await state();
 doc.querySelector('[data-biome-brush="cove"]').click();
 pointer('pointerdown',480,380);pointer('pointermove',560,380);pointer('pointerup',560,380);
 const cove=await state();
 assert.deepEqual(cove.heights,before.heights);
 assert.ok(cove.paint.some(m=>[6,10,1].includes(m)),'woodland ground');
 assert.ok(cove.forest.some(d=>d>.3),'canopy');
 $('undo').click();
 assert.ok(same(await state(),before),'one undo removes the whole stroke');
 $('redo').click();
 assert.ok(same(await state(),cove));
 shiftErase=true;
 pointer('pointerdown',480,380);pointer('pointermove',560,380);pointer('pointerup',560,380);
 shiftErase=false;
 const erased=await state();
 assert.ok(erased.forest.reduce((s,d)=>s+d,0)<cove.forest.reduce((s,d)=>s+d,0)*.5,'canopy cleared');
 assert.deepEqual(erased.heights,before.heights);
 $('undo').click();
 doc.querySelector('#palette [data-material="1"]').click();
});
test('height shows beside the cursor for Raise, Lower and Flatten only; Alt + click sets the Flatten target',async()=>{
 $('mode2d').click();await flatTestWorld();const box=$('cursor-height'),move=(t,x=520,y=390,more={})=>$('map')['on'+t](new w.MouseEvent(t,{clientX:x,clientY:y,button:0,bubbles:true,...more}));
 clickTool('raise');move('pointermove');assert.equal(box.hidden,false,'Raise shows the height');
 assert.equal(box.querySelector('b').textContent,$('heightstatus').textContent.replace('Height: ',''));assert.equal(box.querySelector('span').hidden,true,'only Flatten shows the target line');
 clickTool('flatten');move('pointermove');assert.equal(box.hidden,false);assert.equal(box.querySelector('span').hidden,false);assert.match(box.querySelector('span').textContent,/target/);
 const before=await state();$('target').value='150';$('target').oninput();
 move('pointerdown',520,390,{altKey:true});move('pointerup',520,390,{altKey:true});
 assert.equal($('target').value,'80','Alt + click takes the target from the flat ground');assert.deepEqual((await state()).heights,before.heights,'Alt + click does not flatten');
 assert.match(box.querySelector('span').textContent,/at target/);
 clickTool('paint');assert.equal(box.hidden,true,'switching to Paint hides it');move('pointermove');assert.equal(box.hidden,true,'Paint never shows it');
 clickTool('lower');move('pointermove');assert.equal(box.hidden,false);move('pointerleave');assert.equal(box.hidden,true,'leaving the map hides it');
});
test('tool buttons use one plain mark each and keep their names and keys',()=>{
 const marks=[...doc.querySelectorAll('#tools [data-tool]')].map(b=>[b.dataset.tool,b.querySelector('svg.tool-icon')?.innerHTML.length>0,b.textContent.trim().replace(/[A-Z]$/,'')]);
 assert.deepEqual(marks.map(m=>m[0]),['land','raise','lower','smooth','flatten','river','path','paint']);
 assert.ok(marks.every(m=>m[1]),'every tool has an icon');
 assert.match(doc.querySelector('[data-tool="raise"] svg').innerHTML,/m5 16 7-8 7 8/,'Raise is a caret up');assert.match(doc.querySelector('[data-tool="lower"] svg').innerHTML,/m5 8 7 8 7-8/,'Lower is a caret down');assert.match(doc.querySelector('[data-tool="flatten"] svg').innerHTML,/M4 18h16/,'Flatten is a line');
});

test('3D sculpt cursor shows height and hides during orbit and on a miss',async()=>{
 await flatTestWorld();
 clickTool('flatten');
 $('mode3d').click();
 $('orbit-reset').click();
 const p=projectTerrain(64,64,80,224,165,{size:128,yaw:-.65,pitch:.65,zoom:1});
 event3('pointermove',p);
 assert.equal($('cursor-height').hidden,false);
 assert.equal($('cursor-height').querySelector('b').textContent,'80');
 assert.match($('cursor-height').querySelector('span').textContent,/target/);
 event3('pointerdown',p,{button:2});
 assert.equal($('cursor-height').hidden,true);
 event3('pointerup',p,{button:2});
 event3('pointermove',p);
 event3('pointermove',{x:-500,y:-500});
 assert.equal($('cursor-height').hidden,true);
 $('mode2d').click();
});

test('redo restores fractional sculpt elevations exactly in memory',async()=>{
 await flatTestWorld();
 clickTool('raise');
 $('size').value='23';
 doc.querySelector('[data-brush="soft"]').click();
 pointer('pointerdown');pointer('pointerup');
 const raw=app.liveBed().slice();
 assert.ok(raw.some(value=>value!==Math.round(value*1000)/1000));
 assert.match($('undo').title,/1 step available/);
 $('undo').click();
 assert.match($('redo').title,/1 step available/);
 $('redo').click();
 assert.ok(raw.every((value,i)=>value===app.liveBed()[i]));
});


test('Straight line previews the bed without saving, then lays one line as a single undo step',async()=>{
 $('mode2d').click();
 await flatTestWorld();
 $('fit').click();
 const wobble=[510,430],level=()=>app.liveBed().every(value=>value===80);
 for(const tool of ['raise','flatten']){
  clickTool(tool);
  $('size').value='10';
  $('strength').value='35';
  $('target').value='120';
  const before=(await state()).heights;
  brush('soft');pointer('pointerdown',460,380);pointer('pointerup',460,380);$('undo').click();
  assert.equal($('redo').disabled,false);
  brush('soft',{straight:true});
  assert.equal(doc.querySelector(`[data-tool="${tool}"]`).getAttribute('aria-pressed'),'true');
  pointer('pointerdown',460,380);
  pointer('pointermove',...wobble);
  assert.ok(app.liveBed().some(value=>value>80),'drag previews the terrain before release');
  assert.ok(same((await state()).heights,before),'the line being aimed stays out of the saved world');
  key('Escape');
  pointer('pointerup',560,380);
  assert.ok(level(),'Escape restores the rendered terrain');
  assert.ok(same((await state()).heights,before),'cancel leaves terrain unchanged');
  assert.equal($('redo').disabled,false,'cancel preserves redo');
  pointer('pointerdown',460,380);
  pointer('pointermove',560,380);
  pointer('pointerup',560,380);
  const direct=(await state()).heights;
  assert.ok(!same(direct,before),tool);
  $('undo').click();
  assert.ok(same((await state()).heights,before),'line is one undo step');
  pointer('pointerdown',460,380);
  pointer('pointermove',...wobble);
  pointer('pointermove',560,380);
  pointer('pointerup',560,380);
  const touched=heights=>heights.map((h,i)=>h===80?-1:i).filter(i=>i>=0);
  assert.deepEqual(touched((await state()).heights),touched(direct),'where it was aimed on the way leaves no trail');
  $('undo').click();
 }
 brush('soft');
});

test('Square and Straight line work in 3D and undo across both views',async()=>{
 await flatTestWorld();
 $('mode3d').click();
 $('orbit-reset').click();
 const at=(x,y)=>projectTerrain(x,y,80,224,165,{yaw:-.65,pitch:.65,zoom:1,size:128});
 const start=at(45,64),finish=at(84,64),level=()=>app.liveBed().every(h=>h===80);
 const reach=bed=>bed.reduce((cells,h)=>cells+(h>80),0);
 for(const tool of ['raise','flatten']){
  clickTool(tool);
  $('size').value='18';
  $('strength').value='40';
  $('target').value='120';
  const drag=(kind,ways={},detour=false)=>{
   brush(kind,ways);
   const what=[tool,kind,...Object.keys(ways)].join(' ');
   assert.equal(doc.querySelector('[data-tool="'+tool+'"]').getAttribute('aria-pressed'),'true');
   event3('pointerdown',start);
   if(detour)event3('pointermove',at(63,95));
   event3('pointermove',finish);
   assert.ok(app.liveBed().some(h=>h>80),what+' moves terrain while dragging in 3D');
   event3('pointerup',finish);
   const result=app.liveBed().slice();
   assert.ok(result[64*128+64]>80,what+' reaches the middle');
   $('undo').click();
   assert.ok(level(),'one undo restores the flat bed');
   return result;
  };
  for(const kind of ['sharp','soft'])assert.ok(reach(drag(kind,{square:true}))>reach(drag(kind)),kind+' reaches its corners when square');
  const straight=drag('soft',{straight:true}),aimed=drag('soft',{straight:true},true);
  assert.ok(straight.every((h,i)=>(h>80)===(aimed[i]>80)),'the detour leaves no trail');
  event3('pointerdown',start);
  event3('pointermove',finish);
  event3('pointercancel',finish);
  assert.ok(level());
  assert.equal($('redo').disabled,false);
 }
 $('mode2d').click();
 $('redo').click();
 assert.ok(app.liveBed()[64*128+64]>80,'redo in 2D restores the 3D edit');
 $('undo').click();
 brush('soft');
});


test('Flatten brackets control strength independently from the target and respect focus',async()=>{
 await flatTestWorld();
 clickTool('flatten');
 $('target').value='120';
 $('strength').value='35';
 const before=await state();
 key(']');
 assert.equal($('strengthout').value,'40%');
 key('{',{code:'BracketLeft',shiftKey:true});
 assert.equal($('strength').value,'20');
 key('e');
 assert.equal($('target').value,'121');
 assert.equal($('strength').value,'20');
 $('worldname').dispatchEvent(new w.KeyboardEvent('keydown',{key:'[',bubbles:true}));
 key(']',{altKey:true});
 key('[',{metaKey:true});
 $('help').click();key('[');$('helpdialog').close();
 assert.equal($('strength').value,'20');
 $('strength').value='10';key('[');
 assert.equal($('strength').value,'9');
 for(let i=0;i<16;i++)key('[');
 assert.equal($('strength').value,'1');
 for(let i=0;i<10;i++)key('}',{shiftKey:true});
 assert.equal($('strength').value,'100');
 assert.equal($('target').value,'121');
 clickTool('raise');
 assert.equal($('strength-keys').textContent,'D/E');
 assert.deepEqual(await state(),before);
});

function scrollAt(canvas,x,y,deltaY,count){
 for(let i=0;i<count;i++)$(canvas).dispatchEvent(new w.WheelEvent('wheel',{
  clientX:x,clientY:y,deltaY,cancelable:true,bubbles:true
 }));
}

test('2D wheel zoom keeps the hovered cell and brush aligned up to 1600% and Fit recenters',async()=>{
 await flatTestWorld();
 clickTool('raise');
 $('size').value='8';
 const before=await state();
 pointer('pointermove',620,312);
 const cell=$('coords').textContent,diameter=parseFloat($('brush').style.width);
 scrollAt('map',620,312,-100,33);
 assert.equal($('zoomtext').textContent,'1600%');
 assert.equal(parseFloat($('brush').style.width),diameter*16);
 const scale=doc.querySelector('.map-scale');
 assert.equal(scale.textContent,'1 block');
 assert.equal(parseFloat(scale.querySelector('span').style.width),diameter*16/8);
 pointer('pointermove',620,312);
 assert.equal($('coords').textContent,cell);
 $('minus').click();$('plus').click();
 assert.equal($('zoomtext').textContent,'1600%');
 scrollAt('map',620,312,100,42);
 assert.equal($('zoomtext').textContent,'40%');
 $('fit').click();
 assert.equal($('zoomtext').textContent,'100%');
 assert.ok(parseInt(scale.textContent)>1);
 assert.equal(parseFloat(scale.querySelector('span').style.width),parseInt(scale.textContent)*diameter/8);
 pointer('pointermove',620,312);
 assert.equal($('coords').textContent,cell);
 assert.deepEqual(await state(),before);
});

test('3D wheel zoom holds a terrain point, reaches 12x, and resets without editing',async()=>{
 await flatTestWorld();
 clickTool('flatten');
 $('mode3d').click();$('orbit-reset').click();
 const before=await state(),p={x:116,y:94};
 const read=point=>{event3('pointermove',point);return $('coords').textContent.match(/\d+/g).map(Number);};
 const cell=read(p);
 scrollAt('preview',p.x,p.y,-100,36);
 assert.deepEqual(read(p),cell);
 const camera={size:128,yaw:-.65,pitch:.65,zoom:12,panX:(116-112)*(1-12),panY:(94-165*.57)*(1-12)};
 const hit=pickTerrain(140,94,224,165,camera,before.heights,62,false);
 assert.deepEqual(read({x:140,y:94}),[Math.floor(hit.x),Math.floor(hit.y)]);
 event3('pointerdown',p,{button:2});
 event3('pointermove',{x:208,y:112});
 event3('pointerup',{x:208,y:112},{button:2});
 assert.deepEqual(read(p),cell,'close orbit keeps the original terrain pivot in place');
 $('orbit-reset').click();
 assert.deepEqual(read(p),cell);
 assert.deepEqual(await state(),before);
 $('mode2d').click();
});

test('Shift Land cuts through dry land to the floor with a basin in the same undo step',async()=>{
 await levelMap(256);$('fit').click();clickTool('land');$('size').value='24'
 const before=await state()
 shiftErase=true;pointer('pointerdown');pointer('pointerup');shiftErase=false
 const cut=await state()
 assert.equal(Math.min(...cut.heights),before.floor)
 assert.equal(cut.waterDrops?.length,1)
 assert.equal(cut.waterDrops[0].level,62)
 $('undo').click()
 const restored=await state()
 assert.ok(same(restored.heights,before.heights))
 assert.equal(restored.waterDrops?.length??0,0)
 $('redo').click()
 assert.ok(same((await state()).waterDrops,cut.waterDrops))
})
test('Rough Flatten down to 62 supplies a shallow basin at sea 62',async()=>{
 await levelMap(256);$('fit').click();clickTool('flatten');brush('rough')
 $('size').value='28';$('strength').value='100';$('target').value='62'
 pointer('pointerdown');turn(160);pointer('pointerup')
 const after=await state()
 assert.ok(Math.abs(Math.min(...after.heights)-61.85)<.01)
 assert.equal(after.waterDrops?.[0].level,62)
})

test('the page threw no errors through all of this',()=>assert.deepEqual(errors,[]));

test('Water springs round-trip, erode a slope in one undoable pass and stay out of new maps',async()=>{
 const size=128,center=64*size+64;
 const fixture={version:1,size,heights:Array.from({length:size*size},(_,i)=>150-i%size*.6),paint:Array(size*size).fill(0),sea:62};
 async function open(world){
  Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'spring.json',size:100,text:async()=>JSON.stringify(world)}]});
  await $('file').onchange();$('mode2d').click();$('fit').click();clickTool('river');$('spring-mode').click();
 }
 await open(fixture);
 pointer('pointermove',512,378);pointer('pointerdown',512,378);pointer('pointerup');
 const source=await state();assert.deepEqual(source.waterSources,[center]);
 pointer('pointerdown',512,378);pointer('pointermove',545,378);pointer('pointerup',545,378);
 assert.deepEqual((await state()).waterSources,[center+6]);
 $('undo').click();assert.deepEqual((await state()).waterSources,[center]);
 await open(source);
 const before=await state();assert.deepEqual(before.waterSources,[center]);
 $('water-power').value='gentle';$('water-power').onchange();
 $('wear-bed').click();turn(420);
 assert.equal($('wear-bed').textContent,'Erode waterways');
 assert.ok(!same((await state()).heights,before.heights));
 $('undo').click();assert.ok(same((await state()).heights,before.heights));
 shiftErase=true;pointer('pointerdown',512,378);pointer('pointerup');shiftErase=false;
 assert.equal((await state()).waterSources,undefined);
 $('undo').click();assert.deepEqual((await state()).waterSources,[center]);
 $('new').click();$('newdialog').close('land');assert.equal((await state()).waterSources,undefined);
 assert.deepEqual(errors,[]);
});

test('Lake crosses the spill elevation, lowers and drains',async()=>{
 const size=128,center=64*size+64,heights=Array(size*size).fill(80);
 for(let y=59;y<70;y++)for(let x=59;x<70;x++)heights[y*size+x]=70;
 const fixture={version:1,size,heights,paint:Array(size*size).fill(0),sea:62};
 Object.defineProperty($('file'),'files',{configurable:true,value:[{name:'lake.json',size:100,text:async()=>JSON.stringify(fixture)}]});
 await $('file').onchange();$('mode2d').click();$('fit').click();clickTool('river');$('basin-fill').click();
 $('river-depth').value='12';pointer('pointerdown',512,378);pointer('pointerup');
 assert.deepEqual((await state()).waterDrops,[{cell:center,level:82}]);
 assert.equal($('river-depthout').value,'Overflow');
 $('river-depth').value='3';$('river-depth').onchange();
 assert.deepEqual((await state()).waterDrops,[{cell:center,level:73}]);
 shiftErase=true;pointer('pointerdown',512,378);pointer('pointerup');shiftErase=false;
 assert.equal((await state()).waterDrops,undefined);
 assert.deepEqual(errors,[]);
});
