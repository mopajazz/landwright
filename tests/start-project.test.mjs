// A new map in Studio: a file like any other, whose sea joins the open sea around it.
import './support/app-modules.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const {startProject}=await import('../app/lw/generation.mjs')
const {newTerrain}=await import('../app/lw/generation.mjs')
const N=256,SEA=62,OPEN=44

test('land and shores of a start are as they were drawn',()=>{
 const made=startProject({shape:'heartland',seed:42,name:'A'}),was=newTerrain(N,42,'heartland',1).heights
 for(let i=0;i<N*N;i++)if(was[i]>=OPEN)assert.ok(Math.abs(made.heights[i]-was[i])<.001)
})

test('deep water rises to the depth of the open sea before the edge, and stays deep farther in',()=>{
 for(const shape of ['heartland','archipelago','blank']){
  const {heights}=startProject({shape,seed:42,name:'A'})
  for(let k=0;k<N;k++)for(const i of [k,(N-1)*N+k,k*N,k*N+N-1])assert.ok(heights[i]>=OPEN-.01,`${shape}: ${heights[i]}`)
 }
 assert.ok(Math.min(...startProject({shape:'heartland',seed:42,name:'A'}).heights)<36)
})

test('without a shape there is still a map, for when nothing has been made yet',()=>{
 const made=startProject({seed:42,name:'Landwright'})
 assert.equal(made.heights.length,N*N);assert.ok(made.heights.every(Number.isFinite));assert.ok(made.heights.some(z=>z>SEA))
})
