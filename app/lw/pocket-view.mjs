// How much of the map is in view, and what that means for the brush. Zoom is the
// scale: a brush stays as big under the finger as it was, so from afar one drag
// draws a continent and from close by it draws a cove.
import {projectTerrain,terrainScale} from 'lw/pocket-camera.mjs'
import {CAMERA,HOME,N,OLD,SEA} from 'lw/pocket-world.mjs'

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
// Screen pixels per cell of the map when a map opens.
export const openingScale=(W,H)=>Math.max(W/187,H/168)
const unit=(W,H)=>terrainScale(W,H,{...CAMERA,zoom:1})
// From the whole map on screen to a few cells across it.
export const scaleLimits=(W,H)=>({least:Math.min(openingScale(W,H),W/(N+24),H*.86/(N+24)),most:Math.max(openingScale(W,H),36*unit(W,H))})
export const zoomLimits=(W,H)=>{const {least,most}=scaleLimits(W,H);return {least:least/unit(W,H),most:most/unit(W,H)}}

// How many cells the brush reaches from its middle. Half of the size it is set
// to, when a map opens. Less than the smallest would fall between the cells.
const SMALLEST=1.2
export const WIDEST=170
export const brushReach=(size,scale,W,H)=>clamp(size/2*(openingScale(W,H)/scale),SMALLEST,WIDEST)
export const timesFarther=(scale,W,H)=>Math.max(1,openingScale(W,H)/scale)

// Where to look from to see all of the land. A map that fits in the space maps
// used to have opens as it always did.
const NEAR=48
export function homeView(land,W,H,pitch){
 const {middle}=CAMERA,least=HOME-NEAR,most=HOME+OLD-1+NEAR
 // On a screen held upright the tools stand on the left.
 const left=W<H?78:0
 let scale=openingScale(W,H),x=middle,y=middle,to=W/2
 if(land&&(land.x0<least||land.y0<least||land.x1>most||land.y1>most)){
  x=(land.x0+land.x1)/2;y=(land.y0+land.y1)/2;to=(left+W)/2
  scale=clamp(Math.min(scale,(left?.96:.9)*(W-left)/(land.x1-land.x0+16),.74*H/((land.y1-land.y0+16)*Math.sin(pitch))),scaleLimits(W,H).least,scale)
 }
 const zoom=scale/unit(W,H),p=projectTerrain(x,y,SEA,W,H,{...CAMERA,yaw:0,pitch,panX:0,panY:0,zoom})
 return {zoom,panX:to-p.x,panY:.51*H-p.y}
}
