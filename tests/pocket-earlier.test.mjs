import test from 'node:test';
import assert from 'node:assert/strict';
import {readEarlier} from '../app/lw/pocket-earlier.mjs';
const L=65536;
function text({bare,coats=[],extra=[]}={}){
  let cells='';for(let i=0;i<L;i++){const h=i===700?12345:7100,p=i===700?0x9304C8:0;cells+=String.fromCharCode(h&255,h>>8,p&255,p>>8&255,p>>16)}
  return JSON.stringify({v:3,bare,cells:btoa(cells),coats:btoa(coats.map(([i,a,c])=>String.fromCharCode(i&255,i>>8,a,c&255,c>>>8&255,c>>>16&255,c>>>24)).join('')),extra});
}
test('a saved map comes back with its heights, paint and layers',()=>{
  const map=readEarlier(text({bare:true,coats:[[700,140,0xF0000312]],extra:[[700,[5,6]]]}),9);
  assert.equal(map.h[0],71);assert.ok(Math.abs(map.h[700]-123.45)<1e-4);assert.equal(map.p[700],0x9304C8);
  assert.equal(map.alpha[700],140);assert.equal(map.base[700],0xF0000312);assert.equal(map.alpha[0],255);assert.deepEqual(map.extra.get(700),[5,6]);assert.equal(map.bare,true);
});
test('maps saved before woods were a choice: only the two empty ones are bare',()=>{
  assert.equal(readEarlier(text(),0).bare,false);assert.equal(readEarlier(text(),2).bare,true);
});
test('the oldest maps are plain lists with materials by number',()=>{
  const map=readEarlier(JSON.stringify({h:Array(L).fill(80),p:Array(L).fill(1)}),3);
  assert.equal(map.h[9],80);assert.equal(map.p[9],4*256+240);assert.equal(map.bare,false);
  assert.equal(readEarlier(JSON.stringify({v:2,h:Array(L).fill(80),p:Array(L).fill(300)}),3).p[9],300);
});
test('anything else is no map',()=>{
  for(const bad of [null,'','{','{"v":3,"cells":"AAAA"}','{"h":[1],"p":[1]}','7'])assert.equal(readEarlier(bad,1),null);
});
