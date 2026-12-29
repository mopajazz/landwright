import test from 'node:test'
import assert from 'node:assert/strict'
import './support/app-modules.mjs'
const {shoreLevels,updateLevels}=await import('../app/lw/studio-landscape.mjs')
const {mapBeds,createForest,PLANT}=await import('../app/lw/pocket-forest.mjs')

function render(bed,depth,w,inland=true){
 const levels=new Float32Array(bed.length)
 updateLevels(levels,bed,depth,62,inland)
 return {fine:shoreLevels(levels,bed,w,62),levels:[...levels]}
}

test('the apparent bank crosses between samples at the local lake elevation',()=>{
 const bed=[110,92,88,81,106],depth=[0,0,2,9,0]
 const {fine,levels}=render(bed,depth,5)
 assert.equal(fine,true)
 assert.deepEqual(levels,[62,90,90,90,90])
 assert.equal((bed[1]-levels[1])/(bed[1]-bed[2]),.5)
 assert.deepEqual(bed,[110,92,88,81,106])
 assert.deepEqual(depth,[0,0,2,9,0])
})
test('different lakes retain a dry divide, with no spread to a dry hollow or across a row boundary',()=>{
 const bed=[93,89,110,74,100, 30,110,110,110,80, 121,100,120,110,108]
 const d=[0,7,0,4,0, 0,0,0,0,3, 0,0,0,0,0]
 const {levels}=render(bed,d,5)
 assert.ok(levels[0]<93)
 assert.deepEqual([levels[1],levels[2],levels[3]],[96,96,78])
 assert.equal(levels[5],26)
 assert.equal(levels[10],62)
 assert.equal(levels[14],83)
 assert.deepEqual(levels.map((v,i)=>Math.max(v,bed[i])),bed.map((z,i)=>z+d[i]))
})
test('a narrow stream keeps its gradient and hiding rivers clears the bank',()=>{
 const bed=[101,101,101,94,93,91,101,101,101],d=[0,0,0,.25,.5,1,0,0,0]
 assert.deepEqual(render(bed,d,3).levels.slice(3,6),[94.25,93.5,92])
 assert.deepEqual(render(bed,d,3,false),{fine:false,levels:Array(9).fill(62)})
 assert.deepEqual(render([50,48,80],[12,0,0],3),{fine:false,levels:[62,44,62]})
})
test('flooding removes only submerged roots and draining restores the same trees and shadows',()=>{
 const n=256,ground=new Float32Array(n*n*4),cover=new Uint8Array(ground.length)
 const mask=new Uint8Array(n*n),box={x0:0,y0:0,x1:255,y1:255}
 const forest=createForest(mapBeds(n))
 for(let y=110;y<144;y++)for(let x=110;x<144;x++)ground.set([90,.9,.95,0],4*(y*n+x))
 const run=()=>{forest.grow(ground,cover,62,box,mask)
  return Array.from({length:forest.count},(_,i)=>Math.round(forest.data[i*PLANT+1])*n+Math.round(forest.data[i*PLANT]))}
 const before=run(),shade=forest.shade.slice()
 assert.ok(before.length>50)
 for(let y=100;y<150;y++)mask.fill(1,y*n+100,y*n+127)
 const after=run()
 assert.ok(after.length>0&&after.length<before.length)
 assert.deepEqual(after,before.filter(i=>!mask[i]))
 assert.ok(forest.shade.some((v,i)=>v!==shade[i]))
 mask.fill(0)
 assert.deepEqual(run(),before)
 assert.ok(forest.shade.every((v,i)=>v===shade[i]))
})
