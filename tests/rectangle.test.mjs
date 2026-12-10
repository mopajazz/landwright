import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dims} from '../grid.mjs';
import {generate,heightStroke,removeSpikes} from '../terrain.mjs';
import {createWaterField,seaConnected} from '../water-field.mjs';
import {normalizeProject,isWorldDims} from '../editor.mjs';
import {rasterFrame} from '../raster-cache.mjs';
import {makeRoute,riverField} from '../routes.mjs';
import {projectTerrain,pickTerrain,sampleTerrain} from '../terrain3d.mjs';
import {bootApp} from './support/boot-app.mjs';
import {fakeIndexedDB} from './support/fake-indexeddb.mjs';

const A4={w:64,h:45};

test('a grid size is a number (square) or {w, h}',()=>{
 assert.deepEqual(dims(32),{w:32,h:32});
 assert.deepEqual(dims({w:64,h:45}),{w:64,h:45});
 assert.throws(()=>dims({w:1.5,h:2}));
 assert.ok(isWorldDims(256,181)&&isWorldDims(181,256)&&!isWorldDims(600,200)&&!isWorldDims(8,64));
});

test('generated terrain fills a rectangle and keeps square worlds unchanged',()=>{
 assert.equal(generate(A4,7).length,64*45);
 assert.deepEqual(Array.from(generate({w:48,h:48},7)),Array.from(generate(48,7)));
});

test('brushes stay inside a rectangle and index rows by its width',()=>{
 const a=new Float32Array(64*45).fill(80),pre=a.slice(),reach=new Float32Array(a.length);
 heightStroke(a,A4,60,42,8,{dir:1,budget:5,pre,reach});
 assert.ok(a[42*64+60]>80,'raised under the brush, near the bottom-right corner');
 assert.equal(a.length,64*45);
 a[20*64+30]=200;assert.ok(removeSpikes(a,A4)>0);assert.ok(a[20*64+30]<200);
});

test('the sea enters from all four edges of a rectangle',()=>{
 const bed=new Float32Array(64*45).fill(80);
 for(let y=10;y<35;y++)for(let x=10;x<54;x++)bed[y*64+x]=40;   // a basin…
 for(let y=10;y<35;y++)bed[y*64+63]=40;for(let x=54;x<64;x++)bed[22*64+x]=40; // …open to the east edge
 const open=seaConnected(bed,A4,62);
 assert.equal(open[22*64+30],1);assert.equal(open[5*64+5],0);
 const field=createWaterField(A4,{sea:62});field.fillSea(bed);
 assert.ok(field.depth[22*64+30]>20);assert.equal(field.depth[5*64+5],0);
 for(let k=0;k<20;k++)field.step(bed);
 assert.ok(field.depth.every(Number.isFinite));
});

test('rivers and rasters follow the rectangle',()=>{
 const heights=new Float32Array(64*45).fill(90);
 const river=makeRoute('river',[{x:4,y:40},{x:60,y:40}],{width:4,depth:2},heights,A4);
 assert.ok(river,'a river along the bottom of a wide map is valid');
 assert.ok(riverField([river],A4)[40*64+30]>0);
 assert.equal(makeRoute('river',[{x:4,y:50},{x:60,y:50}],{width:4,depth:2},heights,A4),null,'points below the last row are rejected');
 const frame=rasterFrame(null,A4,256,[heights]);
 assert.equal(frame.height,180);assert.equal(frame.data.length,256*180*4);
});

test('3D picking finds the same cell it projected on a rectangle',()=>{
 const w=64,h=45,heights=new Float32Array(w*h).map((_,i)=>80+(i%w)%9),camera={yaw:-.65,pitch:.65,zoom:1,panX:0,panY:0,size:{w,h}};
 for(const [x,y] of [[3,3],[32,22],[60,40],[5,41]]){
  const p=projectTerrain(x,y,sampleTerrain(x,y,heights,0,false,{w,h}),900,700,camera),hit=pickTerrain(p.x,p.y,900,700,camera,heights,0,false);
  assert.ok(Math.abs(hit.x-x)<.01&&Math.abs(hit.y-y)<.01,`${x},${y} → ${hit?.x},${hit?.y}`);
 }
});

test('rectangular projects round-trip with their width, height and page',()=>{
 const n=64*45,project={version:11,width:64,height:45,size:64,paper:'a4',name:'Wide',heights:Array(n).fill(90),paint:Array(n).fill(0),paintColors:Array(n*3).fill(0),paintAlpha:Array(n).fill(0),forest:Array(n).fill(0),surfaceMaterials:'',sea:62,water:true,marks:[{type:'tree',x:60,y:40,size:8}]};
 const s=normalizeProject(project);
 assert.equal(s.width,64);assert.equal(s.height,45);assert.equal(s.paper,'a4');assert.equal(s.version,11);
 assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(s))).heights,s.heights);
 assert.throws(()=>normalizeProject({...project,heights:Array(64*64).fill(90)}),/Invalid/,'heights must match width × height');
 assert.throws(()=>normalizeProject({...project,marks:[{type:'tree',x:10,y:50,size:8}]}),/Invalid/,'landmarks below the last row are rejected');
 const square=normalizeProject({version:2,size:128,name:'Old',heights:Array(128*128).fill(70),paint:Array(128*128).fill(0),sea:62,water:true});
 assert.equal(square.width,128);assert.equal(square.height,128);assert.equal(square.size,128);assert.equal(square.paper,undefined);
});

test('New world Wide and Tall make A4-shaped worlds, saves it and prints it',async()=>{
 const {$,doc,app,settle}=await bootApp({indexedDB:fakeIndexedDB(),tag:'rect'});
 $('worlds').click();$('new').click();
 doc.querySelector('[data-frame="wide"]').click();
 assert.match($('new-world-summary').textContent,/4K · Wide · 256 × 181 blocks/);
 assert.match($('page-note').textContent,/4096 × 2896 pixels/);
 doc.querySelector('[data-frame="tall"]').click();
 assert.match($('new-world-summary').textContent,/Tall · 181 × 256/);
 assert.equal($('world-preview').width,181);assert.equal($('world-preview').height,256);
 doc.querySelector('[data-frame="square"]').click();
 assert.match($('new-world-summary').textContent,/Square · 256 × 256/);
 assert.equal(doc.querySelector('[data-frame="square"]').getAttribute('aria-pressed'),'true');
 doc.querySelector('[data-frame="tall"]').click();
 doc.querySelector('[data-detail="128"]').click();assert.equal($('world-size').value,'128');assert.match($('new-world-summary').textContent,/^1K · Tall/);
 doc.querySelector('[data-shape="flat"]').click();$('newdialog').close('generate');await settle();
 const s=app.projectState();
 assert.equal(s.width,91);assert.equal(s.height,128);assert.equal(s.heights.length,91*128);assert.equal(s.paper,'a4');
 assert.equal($('map-dimensions').textContent,'91 × 128');
 // print: A4 portrait with the chosen margin
 $('print').click();assert.equal($('print-paper'),null,'A4 is the only paper');
 doc.querySelector('[data-margin="20"]').click();assert.match($('print-summary').textContent,/A4 portrait · 20 mm margin/);
 let printed=false;doc.defaultView.print=()=>{printed=true;};
 $('printdialog').close('print');await new Promise(r=>setTimeout(r,5));
 assert.ok(printed);assert.equal($('print-page').textContent,'@page{size:210mm 297mm;margin:20mm}');
 assert.equal($('print-sheet').querySelector('canvas').height>$('print-sheet').querySelector('canvas').width,true,'the printed map is portrait');
});
