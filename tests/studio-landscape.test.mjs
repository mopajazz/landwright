import {test} from 'node:test'
import assert from 'node:assert/strict'
import './support/app-modules.mjs'
const {overhead,updateLevels}=await import('../app/lw/studio-landscape.mjs')
const {projectTerrain}=await import('../app/lw/pocket-camera.mjs')

test('overhead terrain stays under the Studio brush when panned and zoomed',()=>{
 const t={x:-45,y:103,scale:4.5},cam=overhead(t,1024,768)
 for(const [x,y,z] of [[0,0,0],[255,255,255],[97,131,83]]){
  const p=projectTerrain(x,y,z,1024,768,cam)
  assert.ok(Math.abs(p.x-(t.x+x*t.scale))<1e-6)
  assert.ok(Math.abs(p.y-(t.y+y*t.scale))<1e-6)
 }
})
test('Studio water follows the pick surface in ocean, dry basin, lake and upland',()=>{
 const levels=new Float32Array(4),bed=[12,44,84,100],surface=[62,44,99,100]
 updateLevels(levels,bed,[50,0,15,0],62)
 assert.deepEqual(bed.map((z,i)=>Math.max(z,levels[i])),surface)
 assert.ok(levels[1]<bed[1])
})

import {openPocket} from './support/pocket.mjs'
test('Pocket starts Raise with Rough and respects a saved brush',async()=>{
 for(const kind of ['rough','sharp']){
  const storage=kind==='rough'?{}:{pocketBrushes:JSON.stringify({Raise:{kind}})}
  const page=await openPocket({tag:kind,storage})
  page.start('Land','Raise')
  assert.equal(page.$('tips').querySelector('[aria-pressed="true"]').value,kind)
  page.w.close()
 }
})
test('a zero-sized backing canvas skips the frame without disabling the renderer',async()=>{
 const {studioLandscape}=await import('../app/lw/studio-landscape.mjs')
 const renderer=studioLandscape()
 for(const canvas of [{width:0,height:300},{width:300,height:0}])
  assert.equal(renderer.draw({canvas},300,300,{}),false)
 assert.throws(()=>renderer.draw({get canvas(){throw Error("retry")}},300,300,{}),/retry/)
})
