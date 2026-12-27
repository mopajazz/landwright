import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const dir=new URL('../app/lw/',import.meta.url);

test('nothing on screen talks about where the map ends',async()=>{
 for(const name of await fs.readdir(dir)){
  const text=await fs.readFile(new URL(name,dir),'utf8');
  assert.doesNotMatch(text,/(say|notify)\([^)]*(as far as|past the edge|end of the map)/i,name);
 }
});
