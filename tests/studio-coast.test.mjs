import test from 'node:test'
import assert from 'node:assert/strict'
import './support/app-modules.mjs'
const {coastStroke}=await import('../app/lw/brushes.mjs')
const {updateLevels,shoreLevels,displayLevels}=await import('../app/lw/studio-landscape.mjs')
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
test('Flatten leaves the target alone unless a sea-level finish is requested',()=>{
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

const {createWaterField}=await import('../app/lw/water-field.mjs')
const {floodCuts}=await import('../app/lw/water-dropper.mjs')
test('Shift Land reaches the chosen floor from a peak and supplies an inland lake',()=>{
 const bed=flat(190),field=createWaterField(n,{sea:62}),drops=[],seeds=new Set()
 bed[500]=17
 coastStroke(bed,n,128,128,12,62,1,true,20,seeds)
 assert.equal(bed[center],20)
 floodCuts(bed,n,62,seeds,field,drops,flat(0))
 assert.equal(field.depth[center],42)
 assert.equal(field.depth[500],0)
 assert.equal(drops.length,1)
 assert.equal(drops[0].level,62)
 floodCuts(bed,n,62,seeds,field,drops,flat(0))
 assert.equal(drops.length,1)
})
test('a sea-level Flatten cut fills shallowly and a connected cut needs no saved basin',()=>{
 const bed=flat(80),a=bed.slice(),field=createWaterField(n,{sea:62}),drops=[]
 for(let k=0;k<100;k++)flattenGround(a,n,{x:128,y:128},14,{brush:{kind:'rough'},target:62,push:100})
 assert.ok(finishSeaCut(a,bed,{tool:'flatten',target:62,sea:62})>0)
 floodCuts(a,n,62,[center],field,drops,flat(0))
 assert.ok(Math.abs(field.depth[center]-.15)<.001)
 assert.equal(drops.length,1)
 const open=flat(80);open.fill(20,0,7)
 const sea=createWaterField(n,{sea:62}),saved=[]
 floodCuts(open,n,62,[5],sea,saved,flat(0))
 assert.equal(saved.length,0)
})

for(const direction of [-1,1])test(`a settling coast after ${direction<0?'lowering':'raising'} keeps one terrain mesh`,()=>{
 const bed=flat(0),levels=flat(0)
 for(let i=0;i<bed.length;i++)bed[i]=Math.max(40,Math.min(90,62+(i%n-130.25)*1.8+Math.sin((i>>8)*.21)))
 const field=createWaterField(n,{sea:62,calmSea:true})
 field.restart(bed,62)
 let moved=false
 for(let frame=0;frame<70;frame++){
  if(frame<10){
   for(let y=100;y<158;y++)for(let x=90;x<149;x++)
    bed[y*n+x]+=direction*1.3*Math.max(0,1-Math.hypot(x-119,y-128)/27)
   field.wake(90,100,149,158)
  }
  for(let k=0;k<4&&field.awake;k++)field.step(bed)
  updateLevels(levels,bed,field.depth,62)
  if(!moved)moved=levels.some((v,i)=>v>bed[i]&&bed[i]<62&&Math.abs(v-62)>.12)
  assert.equal(shoreLevels(levels,bed,n,62),false,'frame '+frame)
 }
 assert.ok(moved,'the test wave must cross the former shoreline threshold')
})

test('a residual wave does not redraw dry banks or cover a dry hollow',()=>{
 const bed=[62.1,61,59],levels=new Float32Array(3)
 updateLevels(levels,bed,[0,1.002,0],62)
 const original=levels.slice()
 assert.equal(shoreLevels(levels,bed,3,62),false)
 assert.deepEqual(levels,original)
})

test('thin films ease through the visibility threshold without losing sea-level Flatten water',()=>{
 const bed=Float32Array.from([61.99,62,62.01,61.85,90])
 const render=d=>{
  const levels=bed.slice()
  updateLevels(levels,bed,[d,d,d,.15,.02],62)
  const out=bed.slice(),exact=levels.slice()
  displayLevels(out,levels,bed,62)
  assert.deepEqual(levels,exact)
  return out
 }
 const dry=render(.0049),film=render(.0051)
 assert.deepEqual(film,dry)
 assert.equal(film[3],62)
 assert.ok(film[4]>90,'a shallow stream uphill remains visible')
 let prev=dry
 for(let j=6;j<=150;j++){
  const next=render(j/1000)
  for(let i=0;i<3;i++){
   assert.ok(next[i]>=prev[i])
   assert.ok(next[i]-prev[i]<.03,'the display level must change continuously')
  }
  prev=next
 }
})

test('rough Flatten near the sea never flashes a full cell as residue settles',()=>{
 const width=96
 for(const target of [61,61.85,62,62.15,63]){
  const bed=Float32Array.from({length:width**2},(_,i)=>
   Math.max(48,Math.min(80,62+(i%width-48.25)*.82+Math.sin(Math.floor(i/width)*.21))))
  const field=createWaterField(width,{sea:62,calmSea:true})
  field.restart(bed,62)
  const levels=bed.slice(),out=bed.slice(),previous=bed.slice(),depth=field.depth.slice()
  let crossings=0,worst=0
  for(let frame=0;frame<100;frame++){
   if(frame<35){
    flattenGround(bed,width,{x:48,y:48},23,{brush:{kind:'rough'},target,push:100})
    field.wake(20,20,76,76)
   }
   for(let k=0;k<4&&field.awake;k++)field.step(bed)
   updateLevels(levels,bed,field.depth,62)
   shoreLevels(levels,bed,width,62)
   displayLevels(out,levels,bed,62)
   if(frame>=35)for(let i=0;i<bed.length;i++){
    if(Math.abs(bed[i]-62)>1||Math.max(depth[i],field.depth[i])>.04)continue
    if((depth[i]>.005)!==(field.depth[i]>.005))crossings++
    worst=Math.max(worst,Math.abs(out[i]-previous[i]))
   }
   previous.set(out)
   depth.set(field.depth)
  }
  assert.ok(crossings>0,'the wave must actually cross the wet threshold at '+target)
  assert.ok(worst<.2,'largest display jump at '+target+' was '+worst)
 }
})
