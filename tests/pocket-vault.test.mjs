import test from 'node:test';
import assert from 'node:assert/strict';
import {fakeIndexedDB} from './support/fake-indexeddb.mjs';
import {openVault} from '../app/lw/pocket-vault.mjs';
function memory(room=Infinity){
  const data=new Map(),used=()=>[...data].reduce((sum,[k,v])=>sum+k.length+v.length,0);
  return {data,getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k),
    setItem(k,v){const was=data.get(k);data.set(k,String(v));if(used()>room){was===undefined?data.delete(k):data.set(k,was);throw Error('QuotaExceededError')}}};
}
const bytes=(n,v)=>new Uint8Array(n).fill(v),blockedDB={open(){throw Error('SecurityError')}};
const kinds={
  database:()=>openVault(fakeIndexedDB(),memory()),
  'the older text store':()=>openVault(undefined,memory()),
};
for(const [name,open] of Object.entries(kinds)){
  test(`${name}: a map comes back as it was saved, and later saves only add what changed`,async()=>{
    const vault=await open();
    assert.equal(await vault.read(7),null);
    await vault.write(7,new Map([[3,bytes(20,1)],[40,bytes(9,2)]]),{picture:bytes(4,5),bare:true});
    await vault.write(7,new Map([[40,bytes(9,8)],[41,bytes(2,3)]]),{picture:bytes(4,6),bare:true});
    await vault.write(8,new Map([[3,bytes(5,9)]]),{picture:bytes(4,1),bare:true});
    const {blocks,picture,bare}=await vault.read(7);
    assert.deepEqual([...blocks].sort((a,b)=>a[0]-b[0]),[[3,bytes(20,1)],[40,bytes(9,8)],[41,bytes(2,3)]]);
    assert.deepEqual(picture,bytes(4,6));assert.equal(bare,true);assert.deepEqual(await vault.picture(8),bytes(4,1));
  });
  test(`${name}: what is open sea again is forgotten, and a deleted map leaves nothing behind`,async()=>{
    const vault=await open();
    await vault.write(7,new Map([[3,bytes(20,1)],[40,bytes(9,2)]]),{picture:bytes(4,5),bare:true});
    await vault.write(7,new Map([[3,null],[50,null]]),{picture:bytes(4,5),bare:true});
    assert.deepEqual([...(await vault.read(7)).blocks.keys()],[40]);
    await vault.write(70,new Map([[1,bytes(1,1)]]),{picture:bytes(1,1),bare:true});
    await vault.remove(7);assert.equal(await vault.read(7),null);assert.equal(await vault.picture(7),null);
    assert.ok(await vault.read(70),'nor is any other map lost');
  });
}
test('a blocked database falls back to the text store, and both blocked says so',async()=>{
  const storage=memory(),vault=await openVault(blockedDB,storage);
  await vault.write(7,new Map([[3,bytes(2,1)]]),{picture:bytes(1,1),bare:true});assert.ok(storage.data.size);
  for(const none of [null,{getItem(){throw Error('no')},setItem(){throw Error('no')},removeItem(){throw Error('no')}}]){
    const blocked=await openVault(blockedDB,none);
    assert.equal(await blocked.read(7),null);await assert.rejects(blocked.write(7,new Map([[3,bytes(2,1)]]),{picture:bytes(1,1),bare:true}));
    await blocked.remove(7);
  }
});
test('a full text store keeps the map as it was last saved, with no half of the new one',async()=>{
  const storage=memory(400),vault=await openVault(undefined,storage);
  await vault.write(7,new Map([[3,bytes(60,1)]]),{picture:bytes(4,5),bare:true});
  await assert.rejects(vault.write(7,new Map([[3,bytes(60,2)],[4,bytes(60,2)],[5,bytes(300,2)]]),{picture:bytes(4,6),bare:true}));
  assert.deepEqual(await vault.read(7),{blocks:new Map([[3,bytes(60,1)]]),picture:bytes(4,5),bare:true});
});
test('a map with a missing or damaged part is not opened as if it were whole',async()=>{
  const storage=memory(),vault=await openVault(undefined,storage);
  await vault.write(7,new Map([[3,bytes(60,1)],[4,bytes(60,1)]]),{picture:bytes(4,5),bare:true});
  storage.data.delete('pocketWorld7/4');await assert.rejects(vault.read(7));
});
