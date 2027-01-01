import {test} from 'node:test'
import assert from 'node:assert/strict'
import './support/app-modules.mjs'
const {castShadowRow}=await import('../app/lw/landscape.mjs')

test('a single peak casts a continuous diagonal shadow on a flat beach',()=>{
 const bed=new Float32Array(256*256).fill(63),row=new Float32Array(256)
 bed[10*256+10]=190
 for(let y=12;y<=33;y++){
  const x=10+2*(y-10)
  castShadowRow(bed,y,x-1,x+1,row)
  assert.ok(row[x]>0)
  assert.equal(row[x-1]+row[x+1],row[x])
 }
 bed[10*256+10]=63
 castShadowRow(bed,33,56,57,row)
 assert.equal(row[56]+row[57],0)
})

test('broad ridge shadows retain full contrast and stop at map boundaries',()=>{
 const bed=new Float32Array(256*256).fill(63),row=new Float32Array(256)
 bed.fill(190,256,512)
 castShadowRow(bed,3,0,255,row)
 assert.equal(row[0],0)
 assert.equal(row[128],1)
 assert.equal(row[255],1)
 castShadowRow(bed,0,0,255,row)
 assert.ok(row.every(v=>v===0))
})
