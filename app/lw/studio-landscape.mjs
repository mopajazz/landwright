import {dims} from 'lw/grid.mjs'
import {WET} from 'lw/water-field.mjs'
import {createLandscape} from 'lw/landscape.mjs'
import {landscapeCoats} from 'lw/world-bridge.mjs'
import {terrainScale} from 'lw/pocket-camera.mjs'

export function overhead(t,w,h,size=256){
 const map=dims(size)
 return {size,yaw:0,pitch:Math.PI/2,zoom:t.scale/terrainScale(w,h,{zoom:1,size}),
  panX:t.x+map.w/2*t.scale-w/2,panY:t.y+map.h/2*t.scale-h*.57}
}

// A cached pick surface can be older than the moving ground. Only actual
// simulated depth can make a cell wet. Match writeWater's visibility rule.
export function updateLevels(levels,bed,depth,sea,inland=true){
 for(let i=0;i<bed.length;i++){
  const h=bed[i],d=depth[i]
  // Sea level is a valid dry Flatten target. Keep dry samples outside
  // the shader's water blend, even at exactly zero height difference.
  levels[i]=d>WET&&(inland||h<sea)?h+d:h<sea?h-4:Math.min(sea,h-1.25)
 }
}

// Build the texture in a display-only buffer. Never feed a fading film
// back into bank extension, the water simulation, or the pick surface.
export function displayLevels(out,levels,bed,sea){
 for(let i=0;i<levels.length;i++){
  const h=bed[i],level=levels[i],d=level-h,distance=Math.abs(h-sea)
  if(distance>=2||d>=.12){out[i]=level;continue}
  // Keep the dry margin continuous as the bed passes through sea level.
  const dry=h<sea?h-1.25-2.75*Math.min(1,sea-h):Math.min(sea,h-1.25)
  if(d<=0){out[i]=h<sea?dry:level;continue}
  // A flat beach can cross WET repeatedly. Leave a quiet band for residue,
  // then ease into full coverage before Flatten's .15 block shallows.
  const t=Math.max(0,(d-.025)/.095)
  const fade=(1-t*t*(3-2*t))*Math.min(1,2-distance)
  out[i]=level+(dry-level)*fade
 }
}

// Extend a real inland surface one sample into its bank, never across dry
// ground. Keep the dry endpoint below the bed even on a thin divide.
// Only positive depth can seed this pass, so padding cannot spread.
export function shoreLevels(levels,bed,width,sea){
 let fine=false
 for(let i=0;i<levels.length;i++){
  const level=levels[i]
  const rise=level-sea
  if(rise<=.01||level<=bed[i])continue
  // One small breaker must not change the triangulation of every coast.
  // Keep the finer mesh for elevated rivers and lakes. Near sea level
  // fade in bank padding as the wave reaches previously dry ground.
  if(rise>2)fine=true
  const blend=Math.min(1,(rise-.01)/.49)
  const x=i%width
  for(let row=i-width;row<=i+width;row+=width){
   if(row<0||row>=bed.length)continue
   for(let j=row-(x>0?1:0);j<=row+(x<width-1?1:0);j++){
    if(bed[j]<=sea||levels[j]>bed[j])continue
    const dry=Math.min(sea,bed[j]-1.25)
    const padded=Math.min(level,bed[j]-.65)
    levels[j]=Math.max(levels[j],dry+(padded-dry)*blend)
   }
  }
 }
 return fine
}

// Use one small GPU buffer even for an 8192px download. Clip the final row
// and column on the destination canvas. Every tile shares the same world scale.
export function pictureTiles(ctx,canvas,scale,render,size=256){
 const side=canvas.width
 for(let y=0;y<ctx.canvas.height;y+=side){
  for(let x=0;x<ctx.canvas.width;x+=side){
   render(overhead({x:-x,y:-y,scale},side,side,size))
   ctx.drawImage(canvas,x,y)
  }
 }
}

export function studioLandscape(){
 let canvas,gl,renderer,failed=false,dirty=true,waterDirty=true,data
 let map={},renderedBed,levels,trees,fixed
 // Everything here is as large as the open map.
 function lay({w,h}){
  const cells=()=>new Float32Array(w*h)
  map={w,h};renderedBed=cells();levels=cells();trees=cells();dirty=true
  fixed={levels:cells(),source:{src:{forest:trees}},forestField:cells(),
   hand:{kind:'soft'},bare:true,hover:null,bordered:true,step:2}
  renderer?.resize(map)
 }
 return {
  invalidate(){dirty=true},
  waterChanged(){waterDirty=true},
  draw(ctx,w,h,s){
   if(failed||!w||!h||!ctx.canvas.width||!ctx.canvas.height)return false
   try{
    if(!renderer){
     canvas=document.createElement('canvas')
     gl=canvas.getContext('webgl2',{alpha:false,antialias:true})
     if(!gl?.texStorage3D){failed=true;return false}
     canvas.addEventListener('webglcontextlost',e=>e.preventDefault())
     canvas.addEventListener('webglcontextrestored',()=>{renderer=null;dirty=true})
     renderer=createLandscape(gl,s.size)
    }
    const size=dims(s.size)
    if(size.w!==map.w||size.h!==map.h)lay(size)
    if(gl.isContextLost())return false
    const side=s.picture?Math.min(1024,w):0
    const width=side||ctx.canvas.width,height=side||ctx.canvas.height
    if(canvas.width!==width)canvas.width=width
    if(canvas.height!==height)canvas.height=height
    if(gl.drawingBufferWidth!==width||gl.drawingBufferHeight!==height)return false
    gl.viewport(0,0,canvas.width,canvas.height)
    if(dirty){
     // Water can update between mesh uploads. Use the last uploaded bed.
     renderedBed.set(s.bed)
     const {p,base,alpha,extra}=landscapeCoats(s,s.weights,s.character)
     data={paint:p,baseCoat:base,coverage:alpha,extraCoats:extra}
     for(let i=0;i<trees.length;i++)trees[i]=s.forest&&s.allowed?.[i]?s.forest[i]:0
    }
    if(dirty||waterDirty){
     updateLevels(levels,renderedBed,s.depth,s.sea,s.inland)
     fixed.step=shoreLevels(levels,renderedBed,map.w,s.sea)?1:2
     displayLevels(fixed.levels,levels,renderedBed,s.sea)
    }
    const time=performance.now()
    const render=cam=>{
     renderer.draw({...fixed,...data,W:side||w,H:side||h,D:side?1:canvas.width/w,cam,viewID:s.flat?1:0,
      bordered:!s.picture,contours:s.contours,grid:s.grid,still:s.still,sea:s.sea,bed:renderedBed,
      dirty,refreshMaterials:dirty,waterDirty},time)
     dirty=waterDirty=false
    }
    if(s.picture)pictureTiles(ctx,canvas,terrainScale(w,h,s.cam),render,s.size)
    else{
     render(s.cam)
     ctx.drawImage(canvas,0,0,w,h)
    }
    return true
   }catch(error){
    console.warn('Studio landscape unavailable',error)
    failed=true
    return false
   }
  }
 }
}
