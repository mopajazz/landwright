// How strong Pocket's sculpting tools are the first time someone picks them up.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';
import {openStudio} from './support/studio.mjs';
const at=(phone,tool)=>{[...phone.doc.querySelectorAll('nav button')].find(b=>b.textContent===tool).click();return +phone.$('strength').value};
const TOOLS=['Raise','Lower','Smooth','Flatten'];

test('Raise and Lower start at 25% Strength, Smooth and Flatten at 45%',async()=>{
  const phone=await openPocket({tag:'fresh'});phone.start('Land','Land');
  assert.deepEqual(TOOLS.map(t=>at(phone,t)),[25,25,45,45]);
});
test('a Strength someone chose before is kept',async()=>{
  const phone=await openPocket({tag:'kept',storage:{pocketBrushes:JSON.stringify({Raise:{kind:'soft',size:30,strength:60,grass:2}})}});phone.start('Land','Land');
  assert.deepEqual(TOOLS.map(t=>at(phone,t)),[60,25,45,45]);
});
test('Studio starts each of them the same',async()=>{
  const studio=await openStudio();await studio.newMap();
  assert.deepEqual(TOOLS.map(t=>{studio.tool(t.toLowerCase());return +studio.$('strength').value}),[25,25,45,45]);
});
