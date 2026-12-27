import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStudio} from './support/studio.mjs';
import {normalizePreferences} from '../app/lw/ui.mjs';

const studio=await openStudio();
const {$,doc,key,set,tool,w}=studio;
const more=()=>$('more-settings'),holds=()=>$('more-holds').textContent;
const shown=el=>!el.closest('[hidden]');
const material=id=>doc.querySelector(`#palette [data-material="${id}"]`).click();
const biome=id=>doc.querySelector(`[data-biome-brush="${id}"]`).click();
const usual=()=>{for(const [id,value] of [['opacity',100],['forest-density',65]])set(id,value)};
await studio.newMap();

test('Paint keeps size, brush and paints in view, and puts the rest behind More',()=>{
  tool('paint');material(5);
  assert.equal(more().open,false,'closed at first');
  for(const id of ['size','brush-presets','palette'])assert.ok(shown($(id))&&!more().contains($(id)),id);
  for(const id of ['opacity','character','forest-density','erase-target'])assert.ok(more().contains($(id)),id);
  assert.ok(shown(more()));
});
test('only the tools that use it show More',()=>{
  for(const t of ['raise','lower','smooth','flatten','river','land']){tool(t);assert.equal(shown(more()),false,t)}
  tool('path');usual();assert.ok(shown(more()));assert.equal(holds(),'Opacity');
});
test('the heading names the paint in hand',()=>{
  tool('paint');
  for(const [id,name] of [[5,'Snow'],[4,'Forest'],[12,'Metamorphic Rock']]){material(id);assert.equal($('paint-name').textContent,name)}
  biome('cove');assert.equal($('paint-name').textContent,'Appalachian Cove');
  doc.querySelector('[data-view="parchment"]').click();const ink=doc.querySelector('[data-ink]');ink.click();
  assert.equal($('ink-name').textContent,ink.getAttribute('aria-label'));assert.equal($('paint-name').textContent,'','one name at a time');
  material(2);assert.equal($('ink-name').textContent,'');assert.equal($('paint-name').textContent,'Sand');
  doc.querySelector('[data-view="terrain"]').click();
});
test('the closed row says what it holds, and what is not as usual',()=>{
  tool('paint');usual();
  material(5);assert.equal(holds(),'Opacity, depth');
  material(4);assert.equal(holds(),'Opacity, density');
  biome('alpine');assert.equal(holds(),'Opacity');
  material(5);set('opacity',60);assert.equal(holds(),'Opacity 60%, depth');
  set('character',80);assert.equal(holds(),'Opacity 60%, depth 80%');
  assert.deepEqual([...$('more-holds').querySelectorAll('b')].map(b=>b.textContent),['Opacity 60%','depth 80%']);
  material(1);assert.equal(holds(),'Opacity 60%, growth','each paint keeps its own');
  material(4);set('forest-density',20);assert.equal(holds(),'Opacity 60%, density 20%');
  material(5);set('character',50);usual();assert.equal(holds(),'Opacity, depth');
});
test('the keys work while More is closed, and the row follows',()=>{
  tool('paint');material(5);usual();more().open=false;
  key('d');assert.equal($('opacity').value,'95');assert.equal($('opacityout').value,'95%');assert.equal(holds(),'Opacity 95%, depth');
  key('e');assert.equal(holds(),'Opacity, depth');
  key(']');assert.equal(holds(),'Opacity, depth 55%');key('[');assert.equal(holds(),'Opacity, depth');
  tool('path');key('d');assert.equal(holds(),'Opacity 95%');key('e');
});
test('what Shift erases is only a choice when there is one, and the row says when it was changed',async()=>{
  await studio.fresh('paint');usual();material(5);
  assert.equal(shown($('erase-target')),false,'no trees yet');assert.match($('toolkeys').textContent,/Shift erases paint/);
  material(4);studio.brush('sharp');studio.press(64,64);studio.lift(64,64);
  assert.match($('toolkeys').textContent,/Shift erases trees/);assert.equal(holds(),'Opacity, density');
  material(5);assert.ok(shown($('erase-target')));assert.equal($('erase-target').value,'surface');assert.match($('toolkeys').textContent,/Shift erases paint/);
  assert.deepEqual([...$('erase-target').options].map(o=>o.textContent),['Paint','Trees']);assert.match($('erase-description').textContent,/ground/);
  $('erase-target').value='forests';$('erase-target').dispatchEvent(new w.Event('change'));
  assert.equal(holds(),'Opacity, depth, Shift erases trees');assert.match($('toolkeys').textContent,/Shift erases trees/);
  assert.ok(studio.state().forest[64*128+64]>.5);studio.press(64,64,{shiftKey:true});studio.lift(64,64,{shiftKey:true});assert.ok(studio.state().forest[64*128+64]<.1,'and it does');
  material(1);assert.equal(holds(),'Opacity, growth');
  biome('jungle');assert.equal(shown($('erase-target')),false);assert.match($('toolkeys').textContent,/Shift clears paint and trees/);
});
test('Studio remembers whether More was open',async()=>{
  const saved=()=>JSON.parse(w.localStorage.getItem('landwright-ui')??'{}').more;
  tool('paint');more().querySelector('summary').click();await studio.settle();
  assert.equal(more().open,true);assert.equal(saved(),true);
  tool('raise');tool('paint');assert.equal(more().open,true);
  more().querySelector('summary').click();await studio.settle();assert.equal(saved(),false);
  assert.equal(normalizePreferences({}).more,false);assert.equal(normalizePreferences({more:true}).more,true);assert.equal(normalizePreferences({more:'yes'}).more,false);
});
test('opening More brings its settings into view, and nothing else does',async()=>{
  const seen=[];w.Element.prototype.scrollIntoView=function(how){seen.push([this.id,how?.block])};
  tool('paint');material(5);await studio.settle();assert.deepEqual(seen,[]);
  more().querySelector('summary').click();await studio.settle();assert.deepEqual(seen,[['more-settings','nearest']]);
  more().querySelector('summary').click();await studio.settle();assert.equal(seen.length,1);
});
test('the paint tour points at things that are in view',async()=>{
  const {TOURS}=await import('../app/lw/tours.mjs');tool('paint');more().open=false;
  for(const step of TOURS.find(t=>t.id==='paint').steps){
    const el=[step.target].flat().map(q=>doc.querySelector(q)).find(Boolean),fold=el?.closest('details');
    assert.ok(el&&shown(el)&&(!fold||fold.open||fold===el),step.title);
  }
});
