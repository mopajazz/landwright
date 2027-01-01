import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openStudio} from './support/studio.mjs';
import {normalizePreferences} from '../app/lw/ui.mjs';

const studio=await openStudio();
const {MATERIAL_CHARACTER}=await import('../app/lw/material-character.mjs');
const {$,doc,key,set,tool,w}=studio;
// In view: not hidden, and not inside a row that has to be opened first.
const shown=el=>!el.closest('[hidden]')&&!el.closest('details');
const material=id=>doc.querySelector(`#palette [data-material="${id}"]`).click();
const biome=id=>doc.querySelector(`[data-biome-brush="${id}"]`).click();
const usual=()=>{for(const [id,value] of [['opacity',100],['forest-density',65]])set(id,value)};
const dials=()=>[...doc.querySelectorAll('#brush-controls .dial')].filter(shown).map(d=>d.querySelector('.dial-name').textContent);
await studio.newMap();

test('Raise and Lower start at 25% Strength, Smooth and Flatten at 45%, and each pair keeps its own',()=>{
  const at=t=>{tool(t);return [+$('strength').value,$('strengthout').value]};
  for(const [t,percent] of [['raise',25],['lower',25],['smooth',45],['flatten',45],['raise',25]])assert.deepEqual(at(t),[percent,percent+'%'],t);
  tool('lower');set('strength',12);
  assert.equal(at('raise')[0],12);assert.equal(at('smooth')[0],45);
  tool('raise');set('strength',25);
});
test('Paint shows Size, Opacity and the paint’s own dial, then brushes and paints',()=>{
  tool('paint');material(5);
  assert.deepEqual(dials(),['Size','Opacity','Depth']);
  for(const id of ['opacity','character','brush-presets','palette'])assert.ok(shown($(id)),id);
  const order=['size','opacity','character','brush-presets','palette'].map($);
  for(let i=1;i<order.length;i++)assert.ok(order[i-1].compareDocumentPosition(order[i])&w.Node.DOCUMENT_POSITION_FOLLOWING,order[i].id);
});
test('only River’s Carve depth waits behind a closed row',()=>{
  const rows=[...doc.querySelectorAll('#left-panel details')];
  assert.deepEqual(rows.map(r=>r.id),['river-advanced']);assert.equal(rows[0].open,false);
  assert.deepEqual([...rows[0].querySelectorAll('input')].map(i=>i.id),['wand-depth','wand-auto']);
});
test('every ground has its own dial, Forest has Density, and biomes have Opacity alone',()=>{
  tool('paint');
  for(const [id,dial] of Object.entries(MATERIAL_CHARACTER)){
    material(id);assert.deepEqual(dials(),['Size','Opacity',dial.name],dial.name);
    assert.equal($('character-low').textContent,dial.low);assert.equal($('character-high').textContent,dial.high);
  }
  assert.equal(Object.keys(MATERIAL_CHARACTER).length,11);
  material(4);assert.deepEqual(dials(),['Size','Opacity','Density']);
  for(const id of ['jungle','volcanic','alpine','cove']){biome(id);assert.deepEqual(dials(),['Size','Opacity'],id)}
});
test('Opacity takes the place of Strength, and each tool shows only its own dials',()=>{
  for(const t of ['raise','lower','smooth']){tool(t);assert.deepEqual(dials(),['Size','Strength'],t)}
  tool('flatten');assert.deepEqual(dials(),['Size','Strength','Target height']);
  tool('river');assert.deepEqual(dials(),['Width','Follow terrain']);
  tool('land');assert.deepEqual(dials(),['Size']);
  tool('path');assert.deepEqual(dials(),['Size','Opacity']);
});
test('each paint keeps its own setting, and Opacity is shared',()=>{
  tool('paint');usual();material(5);set('character',80);set('opacity',60);
  material(1);assert.equal($('character').value,'50');assert.equal($('opacityout').value,'60%');
  material(5);assert.equal($('characterout').value,'80%');
  set('character',50);usual();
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
test('the keys move the dials you see',()=>{
  tool('paint');material(5);usual();
  key('d');assert.equal($('opacity').value,'95');assert.equal($('opacityout').value,'95%');
  key('e');assert.equal($('opacityout').value,'100%');
  key(']');assert.equal($('characterout').value,'55%');key('[');assert.equal($('characterout').value,'50%');
  tool('path');key('d');assert.equal($('opacityout').value,'95%');key('e');
});
test('what Shift erases is only a choice when there is one',async()=>{
  await studio.fresh('paint');usual();material(5);
  assert.equal(shown($('erase-target')),false,'no trees yet');assert.match($('toolkeys').textContent,/Shift erases paint/);
  material(4);studio.brush('sharp');studio.press(64,64);studio.lift(64,64);
  assert.match($('toolkeys').textContent,/Shift erases trees/);
  material(5);assert.ok(shown($('erase-target')));assert.equal($('erase-target').value,'surface');assert.match($('toolkeys').textContent,/Shift erases paint/);
  assert.deepEqual([...$('erase-target').options].map(o=>o.textContent),['Paint','Trees']);assert.match($('erase-description').textContent,/ground/);
  $('erase-target').value='forests';$('erase-target').dispatchEvent(new w.Event('change'));
  assert.match($('toolkeys').textContent,/Shift erases trees/);
  assert.ok(studio.state().forest[64*128+64]>.5);studio.press(64,64,{shiftKey:true});studio.lift(64,64,{shiftKey:true});assert.ok(studio.state().forest[64*128+64]<.1,'and it does');
  biome('jungle');assert.equal(shown($('erase-target')),false);assert.match($('toolkeys').textContent,/Shift clears paint and trees/);
  tool('raise');assert.equal(shown($('erase-target')),false);
});
test('a browser that remembers the old More row opens as usual',()=>{
  assert.deepEqual(normalizePreferences({more:true}),normalizePreferences({}));
});
test('the paint tour points at things that are in view, the dials among them',async()=>{
  const {TOURS}=await import('../app/lw/tours.mjs');tool('paint');material(1);
  const steps=TOURS.find(t=>t.id==='paint').steps,at=step=>[step.target].flat().map(q=>doc.querySelector(q)).find(Boolean);
  for(const step of steps)assert.ok(at(step)&&shown(at(step)),step.title);
  for(const id of ['opacity-label','character-label'])assert.ok(steps.some(s=>at(s)===$(id)),id);
});
