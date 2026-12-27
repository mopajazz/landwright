// The 3D ground is drawn in blocks; level ones as a sheet of few triangles.
import './support/app-modules.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const {meshBlocks}=await import('../app/lw/terrain-mesh.mjs')
const area=(index,start,count,n)=>{let sum=0;for(let k=start;k<start+count;k+=3){const [a,b,c]=[index[k],index[k+1],index[k+2]].map(i=>[i%n,i/n|0]);sum+=((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2}return Math.abs(sum)}

for(const [w,h] of [[769,769],[200,141],[17,65]])test(`a ${w} by ${h} mesh is covered by its blocks and by its sheets`,()=>{
 const {index,blocks}=meshBlocks(w,h);let cells=0
 for(const b of blocks){const size=(b.x1-b.x0)*(b.y1-b.y0);cells+=size;assert.equal(area(index,b.start,b.count,w),size);assert.equal(area(index,b.sheet,b.sheetCount,w),size);assert.ok(b.sheetCount<=b.count)}
 assert.equal(cells,(w-1)*(h-1));assert.ok(index.every(i=>i<w*h))
})

test('a sheet meets its neighbours in every point along its edge, so no seam can show',()=>{
 const n=769,{index,blocks}=meshBlocks(n,n)
 for(const b of blocks){const used=new Set(index.subarray(b.sheet,b.sheet+b.sheetCount))
  for(let x=b.x0;x<=b.x1;x++)assert.ok(used.has(b.y0*n+x)&&used.has(b.y1*n+x));for(let y=b.y0;y<=b.y1;y++)assert.ok(used.has(y*n+b.x0)&&used.has(y*n+b.x1))}
})

test('an open sea takes few triangles',()=>{
 const {blocks}=meshBlocks(769,769);assert.ok(blocks.reduce((sum,b)=>sum+b.sheetCount/3,0)<40000)
})
