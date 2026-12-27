// Pocket's toolbar stands at the left, along the bottom or at the right, wherever you put it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';
const phone=await openPocket(),{w,doc,$,turn,listen,press}=phone;
const {carried,sideOf,usualPlace}=await import('../app/lw/pocket-tools.mjs');
const {wholeMap}=await import('../app/lw/pocket-edge.mjs'),{terrainScale}=await import('../app/lw/pocket-camera.mjs');
phone.start('Land','Land');
const toolbar=doc.querySelector('section'),spots=$('spots'),place=()=>doc.body.dataset.tools;
const tool=name=>[...doc.querySelectorAll('nav button')].find(b=>b.textContent===name);
const finger=(type,on,x,y,id=7)=>on.dispatchEvent(Object.assign(new w.MouseEvent('pointer'+type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0}),{pointerId:id,pointerType:'touch'}));
const tap=on=>{finger('down',on,40,400);finger('up',on,40,400);on.click()};
function drag(on,from,...to){
  finger('down',on,...from);
  let at=from;
  for(const next of to){for(let i=1;i<=5;i++)finger('move',on,at[0]+(next[0]-at[0])*i/5,at[1]+(next[1]-at[1])*i/5);at=next}
  return {drop(){finger('up',on,...at);on.click()},cancel(){finger('cancel',on,...at)}};
}
// Where the map is on screen, left to right, from what the graphics card was told.
const across=()=>{
  const said=Object.fromEntries(listen(()=>{phone.world.onpointermove({pointerId:99,clientX:200,clientY:422});turn(50)}).filter(c=>c[0].startsWith('uniform')).map(([,name,...v])=>[name,v]));
  const [scale]=said.scale,[W,,px]=said.screen,k=390/W;return [(px+W/2-128*scale)*k,(px+W/2+127*scale)*k];
};

test('until someone moves it, it stands where the map comes out largest: at the bottom upright, at the left on a wide screen',()=>{
  assert.equal(place(),'bottom');
  innerWidth=844;innerHeight=390;onresize();assert.equal(place(),'left');
  innerWidth=390;innerHeight=844;onresize();assert.equal(place(),'bottom');
  assert.equal(w.localStorage.pocketTools,undefined,'nothing is remembered until it is moved');
  for(const [wide,high] of [[390,844],[360,740],[820,1180],[844,390],[667,375],[1180,820],[1280,800]]){
    const size=tools=>{const camera={size:256,...wholeMap(wide,high,wide<high?1.05:.88,tools)};return terrainScale(wide,high,camera)},usual=usualPlace(wide,high);
    for(const other of ['left','bottom','right'])assert.ok(size(usual)>=size(other)-1e-9,`${wide}x${high}: ${other} would give a larger map than ${usual}`);
  }
  // The tests below begin with it at the left.
  drag($('grip'),[60,800],[20,400]).drop();assert.equal(place(),'left');
});
test('the nearest side is the one the finger is closest to',()=>{
  for(const [x,y,side] of [[40,430,'left'],[350,430,'right'],[195,800,'bottom'],[60,810,'bottom'],[340,820,'bottom'],[30,600,'left'],[180,300,'left'],[210,300,'right']])
    assert.equal(sideOf(x,y,390,844),side,x+','+y);
  for(const [x,y,side] of [[40,340,'left'],[820,300,'right'],[422,350,'bottom']])assert.equal(sideOf(x,y,844,390),side,x+','+y);
});
test('the finger keeps hold of the same tool while the toolbar turns, and none of it leaves the screen',()=>{
  const tall={width:62,height:300},flat={width:320,height:66},paint={along:.7,across:.5};
  assert.deepEqual(carried({x:200,y:400},paint,tall,390,844),{x:200-31,y:400-210});
  assert.deepEqual(carried({x:230,y:700},paint,flat,390,844),{x:230-224,y:700-33});
  const grip={along:.03,across:.5}; // held by the end, and pulled into the corners
  for(const box of [tall,flat])for(const x of [2,195,388])for(const y of [2,420,842]){
    const at=carried({x,y},grip,box,390,844);
    assert.ok(at.x>=0&&at.x+box.width<=390&&at.y>=0&&at.y+box.height<=844,JSON.stringify([x,y,box,at]));
  }
});
test('it takes the shape of the place it is nearest to, before it is let go',()=>{
  const held=drag($('grip'),[40,300],[195,790]);assert.equal(place(),'bottom');
  finger('move',$('grip'),380,400);assert.equal(place(),'right');
  held.cancel();assert.equal(place(),'left');
});
test('the grip says what it is for',()=>{
  const grip=$('grip');
  assert.ok(toolbar.contains(grip));assert.equal(grip.getAttribute('aria-label'),'Move the tools');
});
test('while it is dragged the three places show, and the nearest one is lit',()=>{
  assert.equal(spots.hidden,true);
  const held=drag($('grip'),[40,300],[195,790]);
  assert.equal(spots.hidden,false);
  assert.deepEqual([...spots.children].map(s=>s.textContent),['Left','Bottom','Right']);
  assert.deepEqual([...spots.querySelectorAll('.near')].map(s=>s.textContent),['Bottom']);
  assert.notEqual(toolbar.style.translate,'');
  held.cancel();
  assert.equal(place(),'left','a call coming in puts it back');assert.equal(spots.hidden,true);assert.equal(toolbar.style.translate,'');
});
test('dropped at the bottom it stays there, and the whole map takes the full width',()=>{
  const narrow=across();assert.ok(narrow[0]>=80);
  drag($('grip'),[40,300],[195,790]).drop();
  assert.equal(place(),'bottom');assert.equal(spots.hidden,true);assert.equal(toolbar.style.translate,'');
  const full=across();assert.ok(full[0]<=14&&full[1]>=376,JSON.stringify(full));
  assert.equal(w.localStorage.pocketTools,'bottom');
});
test('it can be picked up by any tool, without choosing that tool or drawing on the map',()=>{
  drag(tool('Paint'),[200,800],[360,420]).drop();
  assert.equal(place(),'right');assert.equal(tool('Land').className,'sel');assert.equal($('undo').disabled,true);
  const beside=across();assert.ok(beside[0]<=14&&beside[1]<=310,JSON.stringify(beside));
});
test('a tap that slips a little still chooses the tool',()=>{
  finger('down',tool('Raise'),350,400);finger('move',tool('Raise'),354,404);finger('up',tool('Raise'),354,404);tool('Raise').click();
  assert.equal(tool('Raise').className,'sel');assert.equal(place(),'right');
  tap(tool('Land'));assert.equal(tool('Land').className,'sel');
});
test('a tap on the grip offers the other two places, for anyone who would rather not drag',()=>{
  tap($('grip'));
  assert.equal(spots.hidden,false);
  assert.deepEqual([...spots.children].filter(s=>!s.hidden).map(s=>s.textContent),['Left','Bottom']);
  spots.click();assert.equal(spots.hidden,true);assert.equal(place(),'right','a tap anywhere else changes nothing');
  tap($('grip'));press('Left',spots);assert.equal(place(),'left');assert.equal(spots.hidden,true);
});
test('close up, moving the tools does not move the map',()=>{
  for(let i=0;i<6;i++)phone.world.onwheel({preventDefault(){},clientX:200,clientY:422,deltaY:-200});
  const before=across();drag($('grip'),[40,300],[195,790]).drop();
  assert.equal(place(),'bottom');assert.deepEqual(across(),before);
  $('home').onclick();
});
test('it stays where you put it when the phone is turned',()=>{
  innerWidth=844;innerHeight=390;onresize();assert.equal(place(),'bottom');
  drag($('grip'),[300,360],[820,200]).drop();assert.equal(place(),'right');
  tap($('grip'));innerWidth=390;innerHeight=844;onresize();assert.equal(place(),'right');
  assert.equal(spots.hidden,true,'the places offered were for the other way up');
});
test('settings that were open are open again after a move',()=>{
  tap(tool('Raise'));$('adjust').click();assert.ok($('bar').classList.contains('open'));
  const held=drag($('grip'),[350,300],[195,790]);assert.ok(!$('bar').classList.contains('open'));
  held.drop();assert.ok($('bar').classList.contains('open'));$('close').click();
  drag($('grip'),[195,800],[30,400]).drop();assert.ok(!$('bar').classList.contains('open'));
});
test('a slider in the settings is a slider, not a way to move the tools',()=>{
  $('adjust').click();drag($('size'),[150,400],[195,790]).drop();
  assert.equal(place(),'left');assert.equal(spots.hidden,true);$('close').click();
});
test('the tools cannot be moved while a finger is drawing',()=>{
  phone.touch('down',200,430);const held=drag($('grip'),[40,300],[195,790]);
  assert.equal(spots.hidden,true);held.drop();assert.equal(place(),'left');phone.touch('up',200,430);
});
