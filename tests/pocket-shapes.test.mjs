// Pocket with a Wide or Tall map open, and with something other than a region being made.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';
import {CANVASES} from '../app/lw/grid.mjs';

// A saved map as Pocket writes it: level land, with whatever `cells` says laid on top.
function saved(shape,{making,cells={},coats=[]}={}){
 const {w,h}=CANVASES[shape],L=w*h,bytes=Buffer.alloc(5*L);
 for(let i=0;i<L;i++){bytes.writeUInt16LE(7100,5*i);bytes.writeUIntLE(4*256+240,5*i+2,3)}
 for(const [i,height] of Object.entries(cells))bytes.writeUInt16LE(height*100,5*i);
 const coat=Buffer.concat(coats.map(([i,cover,under])=>{const b=Buffer.alloc(L>65536?8:7),n=b.length-5;b.writeUIntLE(i,0,n);b[n]=cover;b.writeUInt32LE(under,n+1);return b}));
 return JSON.stringify({v:3,bare:true,labels:[],cells:bytes.toString('base64'),coats:coat.toString('base64'),extra:[],...(shape!=='square'&&{shape}),...(making&&{making})});
}
const kept=(...maps)=>Object.assign({pocketMaps:JSON.stringify({next:6+maps.length,maps:maps.map((_,i)=>({id:6+i,name:'Map '+(i+1)}))}),pocketActive:'6'},...maps.map((data,i)=>({['pocketWorld'+(6+i)]:data})));
const world=(page,id=6)=>JSON.parse(page.w.localStorage.getItem('pocketWorld'+id));
const heights=page=>{const b=Buffer.from(world(page).cells,'base64');return Float32Array.from({length:b.length/5},(_,i)=>b.readUInt16LE(5*i)/100)};
const drag=(page,...points)=>{page.touch('down',...points[0]);page.turn(20);for(const p of points.slice(1)){page.touch('move',...p);page.turn(20)}page.touch('up',...points.at(-1));page.turn(60)};
const land=(page,tool)=>{page.press('Land',page.doc.querySelector('nav'));page.press(tool,page.doc.querySelector('aside'));page.turn(50)};
const sculpt=page=>{page.press('Raise',page.doc.querySelector('nav'));page.turn(50)};

test('a wide map opens wide, and every part of it can be drawn on',async()=>{
 const page=await openPocket({tag:'wide',wide:1280,high:800,storage:kept(saved('wide'))});
 const {w,h}=CANVASES.wide;
 land(page,'Remove');
 drag(page,[1120,300],[1130,420]);
 const after=heights(page);assert.equal(after.length,w*h);
 const cut=[...after].flatMap((z,i)=>z<62?[i%w]:[]);
 assert.ok(cut.length>200&&Math.min(...cut)>256,`sea from column ${Math.min(...cut)} to ${Math.max(...cut)}`);
 page.$('undo').click();page.turn(50);assert.ok(heights(page).every(z=>z===71));
 page.$('redo').click();page.turn(50);assert.deepEqual(heights(page),after);
});

test('paint far down a wide map is still there after closing and opening it',async()=>{
 const {w,h}=CANVASES.wide,last=w*h-5,coats=[[300,120,0x40030080],[65536,90,0xff030080],[last,200,0xff040090]];
 const first=await openPocket({tag:'coats',storage:kept(saved('wide',{making:'continent',cells:{[last]:133},coats}))});
 const before=first.w.localStorage.getItem('pocketWorld6');
 // Renaming a place writes the whole map again.
 first.press('Text',first.doc.querySelector('nav'));first.touch('down',195,420);first.touch('up',195,420);
 first.$('labeler').querySelector('input').value='Far Shore';first.$('labeler').querySelector('form').onsubmit({preventDefault(){}});
 const again=world(first);assert.equal(again.labels.length,1);
 assert.deepEqual({...again,labels:[]},JSON.parse(before));
 const second=await openPocket({tag:'coats again',storage:{...first.w.localStorage}});
 land(second,'Add');drag(second,[195,300],[200,310]);
 const now=world(second);assert.equal(now.shape,'wide');assert.equal(now.making,'continent');assert.equal(now.coats,again.coats);
});

test('a square map of a region is saved exactly as it always was',async()=>{
 const page=await openPocket({tag:'square'});page.start('Water','Land');drag(page,[150,420],[220,400]);
 assert.deepEqual(Object.keys(world(page)),['v','bare','labels','cells','coats','extra']);
 assert.equal(world(page).cells.length,Math.ceil(5*65536/3)*4);
});

test('going between maps of different shapes leaves nothing of one in the other',async()=>{
 const page=await openPocket({tag:'between',storage:kept(saved('tall'),saved('square'),saved('wide'))}),{$}=page;
 const cells=()=>{page.view();return page.listen(()=>{page.world.onpointermove({pointerId:99,clientX:Math.random()*300,clientY:400});page.turn(20)}).find(c=>c[0]==='uniform2i'&&c[1]==='cells').slice(2)};
 const open=name=>{$('logo').click();page.press(name,$('maps'));page.turn(50)};
 const {wide,tall,square}=CANVASES;
 assert.deepEqual(cells(),[tall.w,tall.h]);
 for(const [name,id,{w,h}] of [['Map 2',7,square],['Map 3',8,wide],['Map 1',6,tall],['Map 2',7,square]]){
  const before=[6,7,8].filter(other=>other!==id).map(other=>page.w.localStorage.getItem('pocketWorld'+other));
  open(name);assert.deepEqual(cells(),[w,h],name);
  land(page,'Add');drag(page,[190,420],[200,430]);
  assert.equal(Buffer.from(world(page,id).cells,'base64').length,5*w*h);
  assert.deepEqual([6,7,8].filter(other=>other!==id).map(other=>page.w.localStorage.getItem('pocketWorld'+other)),before);
 }
 $('logo').click();page.press('New map',$('maps'));page.press('Land',$('maps'));page.turn(50);
 assert.deepEqual(cells(),[256,256],'a new map from this window is the square it always was');
});

test('each kind of world starts with its own brushes, and a valley’s don’t follow into a region',async()=>{
 const own='{"Raise":{"kind":"rough","grass":2,"size":31}}';
 const page=await openPocket({tag:'local',storage:{...kept(saved('square',{making:'local'})),pocketBrushes:own}}),{$}=page,{localStorage}=page.w;
 sculpt(page);
 assert.equal(+$('size').value,44);assert.equal(+$('ceiling').value,250);
 $('size').value=70;$('size').dispatchEvent(new page.w.Event('input'));$('size').dispatchEvent(new page.w.Event('change'));page.turn(50);
 assert.equal(JSON.parse(localStorage.getItem('pocketBrushes-local')).Raise.size,70);assert.equal(localStorage.getItem('pocketBrushes'),own);
 const region=await openPocket({tag:'region',storage:{...kept(saved('square')),pocketBrushes:own}});
 sculpt(region);assert.equal(+region.$('size').value,31);assert.equal(+region.$('ceiling').value,190);
 for(const [making,size,ceiling] of [['world',12,120],['continent',18,155]]){
  const other=await openPocket({tag:making,storage:{...kept(saved('wide',{making})),pocketBrushes:own}});
  sculpt(other);assert.equal(+other.$('size').value,size);assert.equal(+other.$('ceiling').value,ceiling);
 }
});
