// What becomes of the opening's island for each shape and each start.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';
import {CANVASES} from '../app/lw/grid.mjs';

const FRONT='https://example.test/';
const ONE=[[120,420],[160,380],[210,360],[260,390]],TWO=[[200,500],[240,520]];
function stroke(page,points){
 page.touch('down',...points[0]);page.turn(20);
 for(const p of points.slice(1)){page.touch('move',...p);page.turn(20)}
 page.touch('up',...points.at(-1));page.turn(20);
}
async function begin(tag,{name='',shape='square',kind='region',start='Water',strokes=[ONE],wait=2000,...more}={}){
 const page=await openPocket({tag:'world '+tag,url:FRONT,...more});
 for(const points of strokes)stroke(page,points);
 page.turn(4000);const before={land:page.land(),view:page.view()};
 const box=page.$('newworld');page.$('inPocket').click();
 box.querySelector('input[type=text]').value=name;
 for(const value of [shape,kind])box.querySelector(`[value=${value}]`).click();
 page.press('Start with '+start,box);page.turn(wait);await page.settle();
 return {...page,before};
}
const list=page=>JSON.parse(page.w.localStorage.pocketMaps).maps.map(m=>m.name);
const world=page=>{const maps=JSON.parse(page.w.localStorage.pocketMaps).maps;return JSON.parse(page.w.localStorage['pocketWorld'+maps.at(-1).id])};
const heights=page=>{const b=Buffer.from(world(page).cells,'base64');return Float32Array.from({length:b.length/5},(_,i)=>b.readUInt16LE(5*i)/100)};
const land=h=>h.reduce((n,z)=>n+(z>62),0);

test('Water on a square keeps the island cell for cell, and its undo',async()=>{
 const page=await begin('square',{strokes:[ONE,TWO]}),all=heights(page);
 assert.equal(all.length,65536);assert.ok(Math.abs(land(all)-page.before.land)<5);
 assert.deepEqual(['shape','making'].filter(key=>key in world(page)),[]);
 page.$('undo').click();page.turn(50);const less=land(heights(page));assert.ok(less>0&&less<land(all));
 page.$('undo').click();page.turn(50);assert.equal(land(heights(page)),0);assert.equal(page.$('undo').disabled,true);
});
for(const shape of ['wide','tall'])test(`Water on ${shape} keeps the same island in the middle of more sea, and its undo`,async()=>{
 const square=heights(await begin(shape+' beside',{strokes:[ONE,TWO]})),page=await begin(shape,{shape,strokes:[ONE,TWO]}),{w,h}=CANVASES[shape];
 const all=heights(page),x=w-256>>1,y=h-256>>1;assert.equal(all.length,w*h);assert.equal(world(page).shape,shape);
 const same=(a,b)=>{for(let j=0;j<h;j++)for(let i=0;i<w;i++){const inside=i>=x&&i<x+256&&j>=y&&j<y+256;assert.ok(Math.abs(a[j*w+i]-(inside?b[(j-y)*256+i-x]:44))<.02,`${i},${j}`)}};
 same(all,square);
 page.$('undo').click();page.turn(50);const less=land(heights(page));assert.ok(less>0&&less<land(all));
 page.$('undo').click();page.turn(50);assert.ok(heights(page).every(z=>z===44));assert.equal(page.$('undo').disabled,true);
 page.$('redo').click();page.$('redo').click();page.turn(50);assert.deepEqual(heights(page),all);
});
test('land that ran off the square goes on when there is more map, and never ends in a wall',async()=>{
 // Close over the water on a screen this wide, the left of the window is the edge of the map.
 const off={wide:1280,high:640,strokes:[[[500,300],[300,310],[120,320],[20,330],[-30,332]]]};
 const cut=heights(await begin('edge square',off)),whole=heights(await begin('edge wide',{...off,shape:'wide'}));
 const rows=[...Array(256).keys()].filter(y=>cut[y*256]>62),row=rows[rows.length>>1];assert.ok(rows.length>6,'on the square it is cut by the edge');
 const line=whole.slice(row*375,row*375+120);assert.equal(line[0],44);assert.ok(line[54]>62,'on Wide it carries on');
 for(let i=1;i<line.length;i++)assert.ok(Math.abs(line[i]-line[i-1])<4,`${i}: ${line[i-1]} to ${line[i]}`);
});
test('the block doesn’t jump when the map grows: the flight starts from the same picture',async()=>{
 for(const shape of ['square','wide','tall']){
  // Four numbers for how it is turned, the middle of the map from the middle of the window,
  // and the size of a cell, all in window widths.
  const page=await begin('still '+shape,{shape,still:false,wait:0}),[was,now]=[page.before.view,page.view()].map(v=>v.split(' ').map(Number)),cell=was[6];
  assert.deepEqual(now.slice(0,4),was.slice(0,4));assert.ok(Math.abs(now[6]/cell-1)<1e-3,`${shape}: cells of ${now[6]}, not ${cell}`);
  // The square is put down on whole cells, so its middle is half a cell from the new one.
  const [cos,sin,tilt]=was,x=shape==='wide'?-.5:0,y=shape==='tall'?-.5:0,at=[now[4]+(x*cos-y*sin)*cell,now[5]+(x*sin+y*cos)*tilt*cell];
  for(const i of [0,1])assert.ok(Math.abs(at[i]-was[4+i])<5e-6,`${shape}: from ${was[4+i]} to ${at[i]}`);
 }
});
for(const shape of ['square','wide','tall'])test(`Land on ${shape} is level ground, ready to let the water in`,async()=>{
 const page=await begin('land '+shape,{shape,start:'Land'}),{w,h}=CANVASES[shape],all=heights(page);
 assert.equal(all.length,w*h);assert.ok(all.every(z=>z===71));assert.equal(page.land(),w*h);
 assert.equal(page.$('undo').disabled,true,'there is nothing to go back to');
 const remove=[...page.doc.querySelectorAll('#quick button, aside button')].find(b=>b.textContent.trim()==='Remove');assert.match(remove.className+remove.getAttribute('aria-pressed'),/sel|true/);
});
test('the ground rises out of the sea on the way in, but is stored finished',async()=>{
 const page=await begin('rise',{start:'Land',still:false,wait:0}),seen=[page.land()];
 assert.ok(heights(page).every(z=>z===71),'a reload in the middle finds the whole of it');
 for(let i=0;i<12;i++){page.turn(100);seen.push(page.land())}
 assert.ok(seen[0]<20000,`first ${seen[0]}`);assert.equal(seen.at(-1),65536);
 for(let i=1;i<seen.length;i++)assert.ok(seen[i]>=seen[i-1]);
});
test('turning the phone while the ground rises finishes it',async()=>{
 const page=await begin('rise turned',{start:'Land',shape:'tall',still:false,wait:300});
 [globalThis.innerWidth,globalThis.innerHeight]=[innerHeight,innerWidth];globalThis.onresize();page.turn(50);
 assert.equal(page.land(),256*375);assert.equal(page.$('first'),null);
});
test('a world goes by the name it was given; without one it is Untitled world, and never two the same',async()=>{
 const named=await begin('named',{name:'  The Long Coast '});assert.deepEqual(list(named),['The Long Coast']);assert.equal(named.doc.title,'The Long Coast · Landwright Pocket');
 const first=await begin('blank',{name:'   '});assert.deepEqual(list(first),['Untitled world']);
 const second=await begin('blank again',{storage:{...first.w.localStorage}});assert.deepEqual(list(second),['Untitled world','Untitled world 2']);
});
test('what is being made sets the brush and is remembered with the map; the visitor’s own brushes stay as they were',async()=>{
 const own='{"Land":{"kind":"soft","size":60},"Raise":{"kind":"rough","grass":2}}';
 const page=await begin('kind',{kind:'local',shape:'wide',storage:{pocketBrushes:own}}),{$}=page;
 assert.equal(world(page).making,'local');assert.equal($('quickSize').value,'44');assert.equal(page.w.localStorage.pocketBrushes,own);
 const again=await openPocket({tag:'world kind again',storage:{...page.w.localStorage}});
 again.press('Raise',again.doc.querySelector('nav'));assert.equal($('ceiling')&&again.$('ceiling').value,'250');
 const region=await begin('own',{storage:{pocketBrushes:own}});assert.equal(region.$('quickSize').value,'60');
});
test('with no room to keep it, the world is still there to work on',async()=>{
 const page=await begin('refused',{name:'Arden',shape:'wide',storage:null});
 assert.equal(page.$('first'),null);assert.ok(Math.abs(page.land()-page.before.land)<40);assert.match(page.$('msg').textContent,/can’t save/);assert.match(page.doc.title,/^Arden/);
});
