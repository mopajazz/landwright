import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {openStudio} from './support/studio.mjs';

const studio=await openStudio(),{$,settle,state,turn}=studio;
const choose=async kind=>{$('new').click();$('newdialog').close(kind);await settle();turn(1200);await settle()};
const {open}=studio;

test('a new world asks for Land or Water and nothing about size, shape or theme',()=>{
 const dialog=$('newdialog'),starts=[...dialog.querySelectorAll('button:not([type=button])')];
 assert.deepEqual(starts.map(b=>[b.value,b.textContent.trim()]),[['land','Land'],['water','Water']]);
 assert.deepEqual([...dialog.querySelectorAll('input')].map(i=>i.id),['newname']);
 assert.doesNotMatch(dialog.textContent,/\d/);
 assert.equal(dialog.querySelectorAll('p').length,0,'nothing to read first');
});

test('every new world is the same square, level and either side of the sea, and no tour starts by itself',async()=>{
 for(const [kind,dry] of [['land',true],['water',false]]){
  await choose(kind);
  const s=state();
  assert.equal(s.size,256);assert.equal(s.heights.length,256*256);
  assert.ok(s.heights.every(h=>h===s.heights[0]),kind+' is level');
  assert.equal(s.heights[0]>s.sea,dry,kind);
  assert.equal(s.routes.length,0);assert.ok(s.forest.every(v=>!v));
  assert.equal(studio.app.guidedTours().active(),null);
 }
});

test('closing the window makes no new world',async()=>{
 const before=studio.app.libraryState().worlds.length;
 await choose('cancel');await choose('');
 assert.equal(studio.app.libraryState().worlds.length,before);
});

test('downloads and the page have no 1K to 8K and no grid sizes',async()=>{
 const page=(await fs.readFile(new URL('../app/studio.html',import.meta.url),'utf8')).replace(/<style[\s\S]*?<\/style>/g,'');
 assert.doesNotMatch(page,/\b[1248]K\b|\d+ × \d+/);
 const words=await fs.readFile(new URL('../app/lw/tours.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(words,/\b[1248]K\b|ten starts/);
});

test('maps of other sizes still open, also those from when the map could grow',async()=>{
 await choose('land');const small=state();delete small.size;
 for(const [width,height] of [[128,96],[640,700],[769,769]]){
  const cells=width*height,at=300%height*width+90;
  const heights=Array(cells).fill(44);heights[at]=90;
  await open({...small,version:11,size:width,width,height,heights,paint:Array(cells).fill(0),paintAlpha:Array(cells).fill(0),paintColors:Array(cells*3).fill(0),
   forest:Array(cells).fill(0),surfaceMaterials:'',world:{x:0,y:0,open:44,home:{x:0,y:0,w:width,h:height}}});
  const s=state();
  assert.deepEqual([s.width,s.height],[width,height]);
  assert.equal(s.heights[at],90);
 }
});

test('land drawn on Water comes out dry, and then the page comes to rest',async()=>{
 await choose('water');studio.motion.matches=false;
 studio.tool('land');studio.set('size',42);
 studio.pointer('pointerdown',80,128);
 for(let x=84;x<=170;x+=4){studio.pointer('pointermove',x,128+Math.round(Math.sin(x/16)*12));turn()}
 studio.pointer('pointerup',170,128);turn(9000);
 const bed=studio.app.liveBed(),depth=studio.app.waterDepth();let land=0,wet=0;
 for(let i=0;i<bed.length;i++)if(bed[i]>63){land++;if(depth[i]>.05)wet++}
 assert.ok(land>1000,`${land} cells of land`);assert.equal(wet,0);
 assert.equal(studio.pending(),0,'nothing left to animate');
 studio.motion.matches=true;
});
