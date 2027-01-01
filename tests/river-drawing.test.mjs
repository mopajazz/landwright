import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStudio,difference} from './support/studio.mjs';
import {pageErrors} from './support/page-clock.mjs';

const studio=await openStudio();
const {$,doc,w,app,key,set,tool,turn,press,lift,pointer,state,motion}=studio,errors=pageErrors(w);
const n=128;
// High ground in the north, a winding valley, the sea in the south.
const floorAt=y=>64+14*Math.sin(y/15);
const heights=Array.from({length:n*n},(_,i)=>{const x=i%n,y=(i-x)/n;return y>112?50:Math.round(1000*(116-y*.45+24*(1-Math.exp(-(((x-floorAt(y))/18)**2)))))/1000;});
const zeros=c=>Array(c).fill(0);
const open=(more={})=>studio.open({version:11,size:n,width:n,height:n,name:'Valley',sea:62,floor:20,ceiling:190,heights,paint:zeros(n*n),paintColors:zeros(3*n*n),paintAlpha:zeros(n*n),forest:zeros(n*n),surfaceMaterials:'',...more});
const hand=Array.from({length:35},(_,i)=>{const y=14+i*3;return[64+7*Math.sin(y/15+.3),y];});
const drag=(line,more)=>{press(...line[0],more);for(const p of line.slice(1)){pointer('pointermove',...p,more);turn();}};
const draw=(line,more)=>{drag(line,more);lift(...line.at(-1),more);};
const same=(a,b,why)=>assert.equal(JSON.stringify(a)===JSON.stringify(b),true,why);
const shown=el=>!el.closest('[hidden]')&&!el.closest('details:not([open])');
const fresh=async level=>{await open();tool('river');set('size',24);set('follow-terrain',25);motion.matches=true;$('erosion-level').value=level??'off';$('erosion-level').dispatchEvent(new w.Event('change'));};

test('while drawing, a course shows and nothing changes; it runs downhill from either hand',async()=>{
 await fresh();const before=state(),undo=$('undo').disabled;
 for(const line of [hand,[...hand].reverse()]){
  drag(line);
  const {points}=app.riverCourse();
  assert.ok(points[0].y<20&&points.at(-1).y>110,'from the mountains to the sea');
  same(state(),before,'the map is as it was');
  key('Escape');
  assert.equal(app.riverCourse(),null);same(state(),before);assert.equal($('undo').disabled,undo);
  lift(...line.at(-1));same(state(),before,'letting go after Escape does nothing');
 }
 drag(hand);key('z','keydown',{ctrlKey:true});assert.equal(app.riverCourse(),null,'undo drops it too');same(state(),before);lift(...hand.at(-1));same(state(),before);
});
test('a tap and a tiny line do nothing',async()=>{
 await fresh();const before=state();
 press(60,40);turn(100);lift(60,40);same(state(),before);
 draw([[60,40],[62,41]]);same(state(),before);assert.equal($('undo').disabled,true);
});
test('letting go makes the river that was shown, and one undo takes it back',async()=>{
 for(const line of [hand,[...hand].reverse()]){
  await fresh();const before=state();
  drag(line);const course=app.riverCourse(),cuts=course.points.map(p=>p.cut);lift(...line.at(-1));
  const after=state(),river=after.routes.at(-1);
  assert.equal(after.routes.length,1);
  assert.ok(river.points[0].y<20&&river.points.at(-1).y>105,'its source is in the mountains');
  const cell=p=>Math.round(p.y)*n+Math.round(p.x);
  // finishSeaCut may take ground just above the sea a little lower.
  course.points.forEach((p,i)=>{if(after.heights[cell(p)]>63)assert.ok(Math.abs(before.heights[cell(p)]-after.heights[cell(p)]-cuts[i])<.01,`${i}`);});
  $('undo').click();same(state().heights,before.heights);assert.equal(state().routes.length,0);
  $('redo').click();same(state().heights,after.heights);
 }
});
test('with motion it carves itself from the source within about a second, and water goes on carving',async()=>{
 await fresh('lively');motion.matches=false;turn(200);
 const before=studio.ground();drag([...hand].reverse());const {points}=app.riverCourse();lift(...hand[0]);
 const cut=p=>{const i=Math.round(p.y)*n+Math.round(p.x);return before.heights[i]-app.liveBed()[i];};
 turn(300);assert.ok(cut(points[3])>.5,'it starts at the source');assert.ok(Math.abs(cut(points.at(-8)))<.05,'and has not reached the mouth');
 turn(900);assert.ok(cut(points.at(-8))>.5,'the mouth is cut');
 const done=studio.ground();turn(600);
 assert.ok(difference(done,studio.ground()).most>.001,'the water keeps working');
 turn(7000);const rest=studio.ground();turn(1000);assert.ok(difference(rest,studio.ground()).most<1e-6,'and comes to rest');
 // The film runs beside the middle line here and there, so look across the channel.
 const depth=app.waterDepth(),wet=p=>{for(let y=Math.round(p.y)-6;y<=p.y+6;y++)for(let x=Math.round(p.x)-6;x<=p.x+6;x++)if(depth[y*n+x]>.005)return true;return false;};
 assert.ok(points.every(wet),'water runs all the way down');
 motion.matches=true;
});
test('whatever comes next finds the river finished',async()=>{
 const next={
  'a new stroke':()=>draw([[20,20],[20,60]]),'another tool':()=>{tool('raise');tool('river');},'undo and redo':()=>{$('undo').click();$('redo').click();},
  'saving':()=>state(),'Escape':()=>key('Escape'),'a window that loses focus':()=>w.dispatchEvent(new w.Event('blur')),
 };
 for(const [name,act] of Object.entries(next)){
  await fresh();motion.matches=false;turn(100);
  const before=studio.ground();drag(hand);const {points}=app.riverCourse();lift(...hand.at(-1));turn(200);
  act();
  const cut=p=>{const i=Math.round(p.y)*n+Math.round(p.x);return before.heights[i]-app.liveBed()[i];};
  assert.ok(points.slice(2,-10).every(p=>cut(p)>.5),name);
  assert.ok(state().routes.length>=1,name);turn(8000);
  motion.matches=true;
 }
});
test('the dials change the river while it is drawn',async()=>{
 await fresh();drag(hand);const first=app.riverCourse();
 key('w');turn(100);assert.ok(app.riverCourse().width>first.width);
 key('e');turn(100);assert.equal($('follow-terrain').value,'30');
 const now=app.riverCourse();set('follow-terrain',0);turn(100);
 assert.notDeepEqual(app.riverCourse().points.map(p=>p.x),now.points.map(p=>p.x));
 key('Escape');lift(...hand.at(-1));
});
test('River has Width and Follow terrain; Carve depth is automatic under Advanced',async()=>{
 await fresh();
 assert.equal($('size-label').querySelector('.dial-name').textContent,'Width');
 assert.ok(shown($('follow-terrain')));assert.equal($('follow-terrainout').value,'25%');
 key('e');assert.equal($('follow-terrainout').value,'30%');key('d');key('D',"keydown",{shiftKey:true});assert.equal($('follow-terrainout').value,'5%');
 assert.equal(shown($('wand-depth')),false);assert.equal($('wand-auto').checked,true);assert.match($('wand-depthout').value,/Automatic/);
 drag(hand);assert.equal(app.riverCourse().depth,1.5);key('Escape');lift(...hand.at(-1));
 set('size',48);drag(hand);assert.equal(app.riverCourse().depth,3);key('Escape');lift(...hand.at(-1));
 set('wand-depth',.75);assert.equal($('wand-auto').checked,false);assert.equal($('wand-depthout').value,'0.75 blocks');
 drag(hand);assert.equal(app.riverCourse().depth,.75);key('Escape');lift(...hand.at(-1));
 $('wand-auto').click();assert.match($('wand-depthout').value,/Automatic/);
 tool('raise');assert.equal($('size-label').querySelector('.dial-name').textContent,'Size');assert.equal(shown($('follow-terrain')),false);
});
test('Shift dries at once without a ribbon, and a locked or hidden Relief still blocks',async()=>{
 await fresh();draw(hand);const made=state();assert.equal(made.routes.length,1);
 drag(hand,{shiftKey:true});assert.equal(app.riverCourse(),null);lift(...hand.at(-1),{shiftKey:true});
 assert.equal(state().routes.length,0);same(state().heights,made.heights,'the channel stays');
 const lock=()=>doc.querySelector('[data-layer="elevation"][data-action="locked"]').click();
 lock();const before=state();drag(hand);assert.equal(app.riverCourse(),null);lift(...hand.at(-1));same(state(),before);lock();
});
test('a line that leaves the map ends at its edge',async()=>{
 await fresh();drag([[64,20],[40,40],[10,50],[-12,54],[-14,90],[-12,100]]);
 const {points}=app.riverCourse();assert.ok(points.every(p=>p.x>=0&&p.y<=60),'it does not run along the edge');
 lift(-12,100);assert.equal(state().routes.length,1);
});
test('a second finger drops the line and pans',async()=>{
 await fresh();const before=state(),finger=(id,primary)=>({touch:{pointerId:id,pointerType:'touch',isPrimary:primary}});
 press(60,20,finger(1,true));for(let y=23;y<60;y+=3){pointer('pointermove',60,y,finger(1,true));turn();}
 assert.ok(app.riverCourse());press(80,40,finger(2,false));assert.equal(app.riverCourse(),null);
 lift(60,60,finger(1,true));lift(80,40,finger(2,false));same(state(),before);assert.equal($('undo').disabled,true);$('fit').click();
});
test('no errors in the page',()=>assert.deepEqual(errors,[]));
