import test from 'node:test';
import assert from 'node:assert/strict';
import {openStudio} from './support/studio.mjs';
const studio=await openStudio(),{$,w,doc,settle,turn,state,motion}=studio;
const {TOURS}=await import('../app/lw/tours.mjs');

// What the browser would have done: files saved, sites opened, pictures copied.
const saved=[],opened=[],copied=[],shared=[];let files=new Map;
URL.createObjectURL=blob=>{const url='blob:'+files.size;files.set(url,blob);return url};
URL.revokeObjectURL=()=>{};
w.HTMLAnchorElement.prototype.click=function(){saved.push({name:this.download,blob:files.get(this.href)})};
globalThis.ClipboardItem=class{constructor(items){Object.assign(this,items)}};
let touch=false;w.matchMedia=query=>query.includes('coarse')?{matches:touch}:motion;
function browser({copies=true,opens=true,shares=false,finger=false}={}){
 for(const list of [saved,opened,copied,shared])list.length=0;
 files=new Map;touch=finger;
 w.open=url=>{opened.push(url);return opens?{opener:w}:null};
 const has=(name,value)=>Object.defineProperty(w.navigator,name,{configurable:true,value});
 has('clipboard',copies?{write:async([item])=>{copied.push(item['image/png'])}}:undefined);
 has('canShare',shares?data=>data.files?.[0]?.type==='image/png':undefined);
 has('share',shares?async data=>{shared.push(data);if(shares instanceof Error)throw shares}:undefined);
}
const finish=async()=>{for(let i=0;i<3;i++){turn(100);await settle()}};
const file=async kind=>{$('download').click();doc.querySelector(`#download-menu [data-file="${kind}"]`).click();await finish();return saved.at(-1)};
const share=async()=>{if($('sharedialog').open)$('sharedialog').close();$('share').click();await finish()};
const site=name=>[...$('share-sites').children].find(b=>b.textContent===name);
const post=async name=>{site(name).click();await finish()};
const says=()=>$('share-status').textContent;

test('Share and Download stand in the header, and Print is gone',()=>{
 const names=[...doc.querySelectorAll('.header-actions button')].map(b=>b.id);
 assert.deepEqual(names,['theme-toggle','share','download','help','worlds']);
 assert.equal($('share').textContent.trim(),'Share');assert.equal($('download').textContent.trim(),'Download');
 assert.equal($('printdialog'),null);
});

test('every tour step still points at something in Studio',()=>{
 for(const tour of TOURS)for(const step of tour.steps)if(step.target){
  const found=[].concat(step.target).map(t=>typeof t==='function'?t(doc):doc.querySelector(t)).filter(Boolean);
  assert.ok(found.length,`${tour.id}: ${step.title}`);
 }
});

test('Download offers a picture, a PDF and a heightmap, without sizes to choose from',()=>{
 browser();
 assert.equal($('download-menu').hidden,true);
 $('download').click();
 assert.equal($('download-menu').hidden,false);assert.equal($('download').getAttribute('aria-expanded'),'true');
 assert.deepEqual([...$('download-menu').querySelectorAll('small')].map(s=>s.textContent),['PNG','PDF','JSON']);
 assert.doesNotMatch($('download-menu').textContent,/\d/);
 $('download').click();assert.equal($('download-menu').hidden,true);
});

test('the list closes on Escape, on a press elsewhere and once something is picked',async()=>{
 browser();
 $('download').click();
 $('download-menu').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 assert.equal($('download-menu').hidden,true);assert.equal(doc.activeElement,$('download'));
 $('download').click();
 doc.body.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));
 assert.equal($('download-menu').hidden,true);assert.equal($('download').getAttribute('aria-expanded'),'false');
 await file('png');assert.equal($('download-menu').hidden,true);
});

test('each file comes out under the name of the map',async()=>{
 browser();$('worldname').value='North: Isle';
 assert.equal((await file('png')).name,'North Isle-map.png');
 const pdf=await file('pdf');
 assert.equal(pdf.name,'North Isle-map.pdf');assert.equal(pdf.blob.type,'application/pdf');
 const page=Buffer.from(await pdf.blob.arrayBuffer()).toString('latin1');
 assert.match(page,/^%PDF/);assert.match(page,/\/Width 2250 \/Height 2250/);
 const json=await file('json');
 assert.equal(json.name,'North Isle-heightmap.json');assert.equal(json.blob.type,'application/json');
});

test('the heightmap holds the ground that was sculpted, and opens again as a new world',async()=>{
 browser();await studio.newMap();
 studio.tool('raise');studio.set('size',30);studio.press(64,64);turn(1500);studio.lift(64,64);turn(2000);
 $('sea').value='70';$('sea').dispatchEvent(new w.Event('input'));$('worldname').value='Hill';
 const before=state(),text=await (await file('json')).blob.text(),map=JSON.parse(text);
 assert.equal(map.seaLevel,70);
 assert.ok(map.heights[64][64]>81,'the hill is in the file');
 map.heights.flat().forEach((h,i)=>assert.ok(Math.abs(h-before.heights[i])<=.001));
 $('sea').value='62';$('sea').dispatchEvent(new w.Event('input'));
 const worlds=studio.app.libraryState().worlds.length;
 await studio.open(map);
 const after=state();
 assert.equal(after.name,'Hill');assert.equal(after.sea,70);
 assert.ok(after.heights.every((h,i)=>Math.abs(h-before.heights[i])<=.001));
 assert.equal(studio.app.libraryState().worlds.length,worlds+1,'beside the others');
});

test('Share shows the picture and the sites to post it on',async()=>{
 browser();await share();
 assert.equal($('sharedialog').open,true);
 assert.match($('share-picture').src,/^blob:/);assert.equal($('share-picture').hidden,false);
 assert.deepEqual([...$('share-sites').children].map(b=>b.textContent),['Facebook','Instagram','Reddit','X (Twitter)']);
 assert.equal($('share-sites').hidden,false);
 assert.equal($('share-apps').hidden,true,'this browser has no share menu for pictures');
 assert.match(says(),/pick a site/i);
 assert.equal(copied.length+opened.length+saved.length,0,'nothing happens before a choice is made');
});

test('picking a site copies the picture, opens the site and says to paste it',async()=>{
 browser();await share();await post('Reddit');
 assert.equal(copied.length,1);assert.equal(saved.length,0);
 assert.equal(opened.length,1);assert.equal(new URL(opened[0]).hostname,'www.reddit.com');
 assert.match(says(),/copied/i);assert.match(says(),/paste/i);
});

test('a map full of detail is made smaller until a site will take it',async()=>{
 browser();const made=[],real=w.HTMLCanvasElement.prototype.toBlob;
 // More bytes for each dot than any map made so far.
 w.HTMLCanvasElement.prototype.toBlob=function(give){made.push(this.width);give({size:this.width*this.width*1.6,type:'image/png'})};
 try{await share();await post('X (Twitter)')}finally{w.HTMLCanvasElement.prototype.toBlob=real}
 assert.equal(made[0],2048,'as large as it can be');
 assert.ok(made.at(-1)<2048);assert.ok(copied[0].size<5e6,copied[0].size+' bytes');
 assert.ok(copied[0].size>4e6,'and no smaller than it has to be: '+copied[0].size+' bytes');
});

test('a picture the browser cannot make is owned up to',async()=>{
 browser();const real=w.HTMLCanvasElement.prototype.toBlob;
 w.HTMLCanvasElement.prototype.toBlob=give=>give(null);
 try{await share()}finally{w.HTMLCanvasElement.prototype.toBlob=real}
 assert.match(says(),/could not be made/);assert.equal($('share-picture').hidden,true);
 await share();assert.equal($('share-picture').hidden,false,'the next try is not spoiled');
});

test('Instagram asks for a file, so the picture is saved for it',async()=>{
 browser();$('worldname').value='Hill';await share();await post('Instagram');
 assert.equal(copied.length,0);assert.deepEqual(saved.map(s=>s.name),['Hill-map.png']);
 assert.equal(new URL(opened[0]).hostname,'www.instagram.com');
 assert.match(says(),/downloads/i);
});

test('where the picture cannot be copied it is saved instead',async()=>{
 browser({copies:false});await share();await post('Facebook');
 assert.equal(saved.length,1);assert.equal(opened.length,1);
 assert.match(says(),/downloads/i);assert.doesNotMatch(says(),/copied/i);
});

test('a site the browser would not open is named',async()=>{
 browser({opens:false});await share();await post('X (Twitter)');
 assert.match(says(),/open X \(Twitter\)/i);
});

test('the picture can be copied or saved without a site',async()=>{
 browser();await share();
 $('share-copy').click();await finish();assert.equal(copied.length,1);assert.match(says(),/copied/i);
 $('share-save').click();await finish();assert.equal(saved.length,1);assert.match(says(),/downloads/i);
 assert.equal(opened.length,0);
 browser({copies:false});await share();$('share-copy').click();await finish();
 assert.equal(saved.length,0);assert.match(says(),/save/i,'says what to do instead');
});

test('the share menu of the computer or phone gets the picture itself',async()=>{
 browser({shares:true});$('worldname').value='Hill';await share();
 assert.equal($('share-apps').hidden,false);assert.equal($('share-sites').hidden,false);
 $('share-apps').click();await finish();
 assert.equal(shared.length,1);assert.equal(shared[0].files[0].name,'Hill-map.png');assert.equal(shared[0].files[0].type,'image/png');
 assert.match(says(),/pick a site/i,'nothing new to say');
});

test('on a touch screen that menu holds the apps, so the sites are left out',async()=>{
 browser({shares:true,finger:true});await share();
 assert.equal($('share-apps').hidden,false);assert.equal($('share-sites').hidden,true);
 assert.equal($('share-apps').textContent,'Choose an app');assert.doesNotMatch(says(),/site|paste/i);
 browser({finger:true});await share();
 assert.equal($('share-sites').hidden,false,'without such a menu the sites stay');
 browser({shares:true});await share();
 assert.equal($('share-apps').textContent,'Other apps','beside the sites');
});

test('changing your mind in the share menu is not an error, a menu that fails is',async()=>{
 browser({shares:Object.assign(new Error,{name:'AbortError'})});await share();$('share-apps').click();await finish();
 assert.match(says(),/pick a site/i);
 browser({shares:Object.assign(new Error,{name:'NotAllowedError'})});await share();$('share-apps').click();await finish();
 assert.match(says(),/save/i);
});

test('sharing again starts afresh, with the map as it is now',async()=>{
 browser();await share();await post('Reddit');const first=$('share-picture').src;
 await share();
 assert.match(says(),/pick a site/i);assert.notEqual($('share-picture').src,first);
});

test('in 3D Share sends the view you have turned to, and the flat map again in 2D',async()=>{
 const made=[],real=w.HTMLCanvasElement.prototype.toBlob,screen=()=>[$('preview').width,$('preview').height];
 w.HTMLCanvasElement.prototype.toBlob=function(give){made.push(this);give(new Blob(['image'],{type:'image/png'}))};
 try{
  $('mode3d').click();turn(100);const before=screen();
  browser();await share();
  assert.deepEqual([made[0].width,made[0].height],[2048,1536],'the shape of the window, large');
  assert.deepEqual(screen(),before,'the view on screen is as it was');
  $('share-save').click();assert.equal(saved[0].name,$('worldname').value+'-3d.png');
  $('sharedialog').close();$('mode2d').click();turn(100);made.length=0;
  browser();await share();
  assert.equal(made[0].width,made[0].height);
  $('share-save').click();assert.equal(saved[0].name,$('worldname').value+'-map.png');
 }finally{w.HTMLCanvasElement.prototype.toBlob=real;$('sharedialog').close();$('mode2d').click();turn(100)}
});

test('a 3D view full of detail is made smaller too, without changing its shape',async()=>{
 browser();const made=[],real=w.HTMLCanvasElement.prototype.toBlob;
 w.HTMLCanvasElement.prototype.toBlob=function(give){made.push([this.width,this.height]);give({size:this.width*this.height*2.4,type:'image/png'})};
 try{$('mode3d').click();turn(100);await share();$('share-copy').click();await finish()}
 finally{w.HTMLCanvasElement.prototype.toBlob=real;$('sharedialog').close();$('mode2d').click();turn(100)}
 assert.deepEqual(made[0],[2048,1536]);assert.ok(copied[0].size<5e6&&copied[0].size>4e6,copied[0].size+' bytes');
 assert.ok(Math.abs(made.at(-1)[0]/made.at(-1)[1]-4/3)<.002,made.at(-1).join(' by '));
});

test('printing from the browser itself still gives the map alone',()=>{
 w.dispatchEvent(new w.Event('beforeprint'));
 assert.equal($('print-sheet').querySelectorAll('canvas').length,1);
 w.dispatchEvent(new w.Event('afterprint'));
 assert.equal($('print-sheet').children.length,0);
});

test('downloads from Worlds say what they made without counting its pixels',async()=>{
 browser();$('worlds').click();await finish();
 for(const kind of ['map-1024','heightmap','heightmap16']){
  doc.querySelector('.world-more').click();doc.querySelector(`#world-menu [data-action="${kind}"]`).click();
  assert.doesNotMatch($('library-body').textContent,/pixel/i,kind);
  await finish();
  assert.match($('library-toast').textContent,/downloaded/);assert.doesNotMatch($('library-toast').textContent,/\d/,kind);
 }
 assert.equal(saved.length,3);
 $('library').close();
});
