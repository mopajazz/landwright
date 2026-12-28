import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const read=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');

test('nothing in the original editor offers 1K to 8K, a grid size or a premade world',async()=>{
 for(const name of ['tests/support/original-editor.html','tours.mjs','library-view.mjs','app.mjs']){
  const text=await read(name);
  assert.doesNotMatch(text,/\b[1248]K\b|ten starts|Narnia|Sky Brim|data-shape|data-detail/,name);
 }
 assert.doesNotMatch(await read('tests/support/original-editor.html'),/\d+ × \d+/);
});

test('both editors start a new world on the same ground',async()=>{
 assert.equal(await read('new-world.mjs'),await read('app/lw/new-world.mjs'));
});
