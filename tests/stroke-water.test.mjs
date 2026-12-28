import test from 'node:test'
import assert from 'node:assert/strict'
import './support/app-modules.mjs'
const {createRelief}=await import('../app/lw/relief.mjs')
const {sculpt}=await import('../app/lw/strokes.mjs')
const {updateLevels}=await import('../app/lw/studio-landscape.mjs')
for(const tool of ['raise','lower','smooth'])test(tool+' stays dry between terrain uploads',()=>{
 const n=256,bed=Float32Array.from({length:n*n},(_,i)=>112+Math.sin(i*.7)*6)
 const spring=createRelief(n),surface=bed.slice(),depth=new Float32Array(n*n),levels=depth.slice()
 const stroke={tool,brush:{kind:'rough'},pre:bed.slice(),r:14,strength:65,floor:0,ceiling:255}
 let flashes=0
 for(let frame=0;frame<72;frame++){
  const x=42+frame*2
  sculpt(spring.begin(bed),n,stroke,{x,y:128},1,{x:x-2,y:128})
  spring.touch(x-20,110,x+20,146)
  spring.step(bed,16)
  if(frame%3===0)surface.set(bed)
  updateLevels(levels,surface,depth,62,true)
  if(levels.some((v,i)=>v>=surface[i]))flashes++
 }
 assert.notDeepEqual(bed,stroke.pre)
 assert.equal(flashes,0)
})
test('hidden rivers, shallow residue and dry basins respect water visibility',()=>{
 const levels=new Float32Array(4)
 updateLevels(levels,[50,50,80,90],[12,0,5,.001],62,false)
 assert.deepEqual([...levels],[62,46,62,62])
})
