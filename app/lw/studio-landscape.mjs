import {WET} from 'lw/water-field.mjs'
import {createLandscape} from 'lw/landscape.mjs'
import {landscapeCoats} from 'lw/world-bridge.mjs'
import {terrainScale} from 'lw/pocket-camera.mjs'

export function overhead(t,w,h){
 return {size:256,yaw:0,pitch:Math.PI/2,zoom:t.scale/terrainScale(w,h,{zoom:1,size:256}),
  panX:t.x+128*t.scale-w/2,panY:t.y+128*t.scale-h*.57}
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

// Extend a real inland surface one sample into its bank, never across dry
// ground. Keep the dry endpoint below the bed even on a thin divide.
// Only positive depth can seed this pass, so padding cannot spread.
export function shoreLevels(levels,bed,width,sea){
 let inland=false
 for(let i=0;i<levels.length;i++){
  const level=levels[i]
  if(level<=sea||level<=bed[i])continue
  inland=true
  const x=i%width
  for(let row=i-width;row<=i+width;row+=width){
   if(row<0||row>=bed.length)continue
   for(let j=row-(x>0?1:0);j<=row+(x<width-1?1:0);j++){
    if(bed[j]<=sea||levels[j]>bed[j])continue
    levels[j]=Math.max(levels[j],Math.min(level,bed[j]-.65))
   }
  }
 }
 return inland
}

export function studioLandscape(){
 let canvas,gl,renderer,failed=false,dirty=true,waterDirty=true,data
 const renderedBed=new Float32Array(65536),levels=new Float32Array(65536),trees=new Float32Array(65536)
 const fixed={levels,source:{src:{forest:trees}},forestField:new Float32Array(65536),
  hand:{kind:'soft'},bare:true,hover:null,bordered:true,step:2}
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
     renderer=createLandscape(gl)
    }
    if(gl.isContextLost())return false
    if(canvas.width!==ctx.canvas.width)canvas.width=ctx.canvas.width
    if(canvas.height!==ctx.canvas.height)canvas.height=ctx.canvas.height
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
     fixed.step=shoreLevels(levels,renderedBed,256,s.sea)?1:2
    }
    renderer.draw({...fixed,...data,W:w,H:h,D:canvas.width/w,cam:s.cam,viewID:s.flat?1:0,
     contours:s.contours,grid:s.grid,still:s.still,sea:s.sea,bed:renderedBed,
     dirty,refreshMaterials:dirty,waterDirty},performance.now())
    dirty=waterDirty=false
    ctx.drawImage(canvas,0,0,w,h)
    return true
   }catch(error){
    console.warn('Studio landscape unavailable',error)
    failed=true
    return false
   }
  }
 }
}
