import test from 'node:test'
import assert from 'node:assert/strict'
import './support/app-modules.mjs'
const {coastStroke}=await import('../app/lw/brushes.mjs')
const {updateLevels,shoreLevels}=await import('../app/lw/studio-landscape.mjs')
const n=256,center=128*n+128
const flat=z=>new Float32Array(n*n).fill(z)

test('a shallow sea cut at 39 respects the 38 floor and keeps a graded margin',()=>{
 const bed=flat(61),draw=()=>coastStroke(bed,n,128,128,12,39,1,true,38)
 draw()
 assert.equal(bed[center],38)
 assert.ok(bed.every(z=>z>=38&&z<=61))
 assert.ok(bed.some(z=>z>38&&z<39))
 assert.ok(bed.some(z=>z>39&&z<61))
 const once=bed.slice()
 draw()
 assert.deepEqual(bed,once)
 const depth=bed.map(z=>Math.max(0,39-z)),levels=flat(0)
 updateLevels(levels,bed,depth,39)
 assert.equal(shoreLevels(levels,bed,n,39),false)
 assert.ok(levels.every((z,i)=>depth[i]>.005?z===39:z<=bed[i]))
})
test('Land raises a sloping shore within the footprint and never lowers dry peaks',()=>{
 const bed=flat(38)
 bed[center-1]=122
 coastStroke(bed,n,128,128,10,39,1,false,38)
 assert.equal(bed[center-1],122)
 assert.equal(bed[center],61)
 assert.ok(bed.some(z=>z>39&&z<60))
 assert.ok(bed.every((z,i)=>z>=38&&(Math.hypot(i%n-128,(i>>8)-128)<10||z===38)))
})
test('overlapping coastline dabs commute on a rectangular page, including its corners',()=>{
 const shape={w:42,h:20}
 function run(points){
  const a=new Float32Array(840).fill(85)
  for(const [x,y] of points)coastStroke(a,shape,x,y,6,39,1,true,38)
  return a
 }
 const line=[[0,0],[5,3],[10,2],[41,19]]
 const a=run(line)
 assert.equal(a[0],38)
 assert.equal(a.at(-1),38)
 assert.equal(a[41],85)
 assert.deepEqual(a,run(line.reverse()))
})
test('small stamps and low sea levels retain a wet center and the old absolute bounds',()=>{
 const a=flat(99)
 coastStroke(a,n,128,128,1,10,1,true,20)
 assert.equal(a[center],5)
 assert.equal(a[center+1],99)
})

const {finishSeaCut}=await import('../app/lw/terrain.mjs')
const {flattenGround}=await import('../app/lw/brush-shapes.mjs')
test('Rough Flatten at 62 does not break through sea level when released',()=>{
 const pre=flat(80),bed=pre.slice()
 for(let k=0;k<100;k++)flattenGround(bed,n,{x:128,y:128},14,{brush:{kind:'rough'},target:62,push:100})
 const regular=bed.slice()
 assert.ok(finishSeaCut(regular,pre,{tool:'lower',sea:62})>0)
 const before=bed.slice()
 assert.equal(finishSeaCut(bed,pre,{tool:'flatten',sea:62}),0)
 assert.deepEqual(bed,before)
 assert.ok(bed.every(z=>z>=62))
 const levels=flat(0)
 updateLevels(levels,bed,flat(0),62)
 assert.ok(levels.every((v,i)=>bed[i]-v>=1.24))
})
test('dry ground at the target stays outside the shader blend but actual water remains visible',()=>{
 const levels=new Float32Array(5)
 updateLevels(levels,[62,62.05,62,61,63],[0,.001,1,1,0],62)
 assert.ok(levels[0]<61&&levels[1]<61&&levels[4]<62)
 assert.equal(levels[2],63)
 assert.equal(levels[3],62)
})
