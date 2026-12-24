import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mapStore} from '../app/lw/pocket-maps.mjs';

function memory(seed={}){
  const data=new Map(Object.entries(seed));
  return {data,getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
}

test('a first visit has no maps and nothing open',()=>{
  const maps=mapStore(memory());
  assert.deepEqual(maps.list(),[]);
  assert.equal(maps.active(),null);
});

test('maps from before the update are listed, keep their keys, and the last one stays open',()=>{
  const store=memory({twinWatersMobile:'a',pocketWorld3:'b',pocketActive:'3'}),maps=mapStore(store);
  assert.deepEqual(maps.list().map(m=>[m.id,m.name,m.key]),[[0,'Twin Waters','twinWatersMobile'],[3,'Island','pocketWorld3']]);
  assert.equal(maps.active(),3);
  assert.equal(store.data.get('twinWatersMobile'),'a');
});

test('old maps with an unsaved active slot open a map that exists',()=>{
  assert.equal(mapStore(memory({twinWatersMobile:'a',pocketActive:'2'})).active(),0);
});

test('new maps never reuse an old map key, even after deleting',()=>{
  const store=memory({pocketWorld4:'old'}),maps=mapStore(store);
  const a=maps.add();assert.ok(a.id>=6);assert.equal(maps.active(),a.id);
  maps.remove(a.id);
  const b=maps.add();assert.notEqual(b.key,a.key);
  assert.equal(store.data.get('pocketWorld4'),'old');
});

test('deleting an old map does not bring it back, and rename is kept',()=>{
  const store=memory({twinWatersMobile:'a',pocketWorld1:'b'});
  mapStore(store).remove(0);mapStore(store).rename(1,'  Home  ');
  assert.deepEqual(mapStore(store).list().map(m=>m.name),['Home']);
  mapStore(store).rename(1,'   ');
  assert.equal(mapStore(store).list()[0].name,'Home');
});

test('a map from before keeps its text until it is deleted, also once it has moved',()=>{
  const store=memory({pocketMaps:JSON.stringify({next:8,maps:[{id:7,name:'Home'}]}),pocketWorld7:'whole map'}),maps=mapStore(store);
  assert.equal(maps.list()[0].vault,undefined);assert.equal(maps.data(7),'whole map');
  assert.equal(maps.moved(7),true);assert.equal(maps.list()[0].vault,true);assert.equal(maps.data(7),'whole map');
  assert.equal(maps.add().vault,true,'new maps start there');
  maps.remove(7);assert.equal(maps.data(7),null);
});
test('a full store reports failure and leaves the list alone',()=>{
  const store=memory({twinWatersMobile:'a'});mapStore(store).rename(0,'Lakes');
  const set=store.setItem;store.setItem=(k,v)=>{if(k==='pocketMaps')throw Error('QuotaExceededError');set(k,v);};
  const maps=mapStore(store);
  assert.equal(maps.add(),null);
  assert.deepEqual(maps.list().map(m=>m.id),[0]);
});
test('blocked storage and a damaged list do not break the app',()=>{
  const blocked={getItem(){throw Error('no');},setItem(){throw Error('no');},removeItem(){throw Error('no');}};
  assert.deepEqual(mapStore(blocked).list(),[]);assert.equal(mapStore(blocked).add(),null);
  assert.deepEqual(mapStore(memory({pocketMaps:'{oops',pocketWorld1:'b'})).list().map(m=>m.id),[1]);
});

test('Pocket shows no sizes, seeds or file extensions, and Land comes first',async()=>{
  const src=await readFile(new URL('../app/lw/pocket.mjs',import.meta.url),'utf8');
  for(const word of ['256 × 256','Shuffle seed','name="relief"','Open .world.json','Bank','Channel\''])assert.ok(!src.includes(word),word);
  assert.match(src,/groups=\{Land:\['Add','Remove'\],Sculpt:/);
});
test('Flatten in Pocket works right up to the edge and leaves no rim standing',async()=>{
  const [page,src]=await Promise.all(['../app/pocket.html','../app/lw/pocket.mjs'].map(f=>readFile(new URL(f,import.meta.url),'utf8')));
  assert.doesNotMatch(page,/Protect edges|id="edges"/);assert.doesNotMatch(src,/#edges|\bedges:/);
});
