import {dims, origin} from 'lw/grid.mjs';
import{pathField,riverField}from'lw/routes.mjs';
// Committed route arrays are replaced, never mutated in place. Brush edits and
// layer toggles reuse the masks; route replacement/load/size changes rebuild.
export function createForestHabitatCache(){let previous=null,size=0,cached;return{get(routes,n){const k=JSON.stringify(dims(n));if(previous!==routes||size!==k){cached={paths:pathField(routes,n),riverWater:riverField(routes,n)};previous=routes;size=k;}return cached;}};}

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{let t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
function hash(x,y){let h=Math.imul(x,374761393)^Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
function valueNoise(x,y){let ix=Math.floor(x),iy=Math.floor(y),u=smooth(0,1,x-ix),v=smooth(0,1,y-iy);return(hash(ix,iy)*(1-u)+hash(ix+1,iy)*u)*(1-v)+(hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u)*v;}
function patchNoise(x,y){return .58*valueNoise(x/13,y/13)+.28*valueNoise(x/5,y/5)+.14*valueNoise(x/2,y/2);}
// Where woodland grows: how thick it stands in each cell (Parchment draws that),
// which cells trees may stand on at all, and how the ground there is lit. The
// trees themselves are in studio-woods.mjs.
export function buildWoodland({n,heights,forest,sea,riverWater,paths,shade=true}){
 const{w:gw,h:gh}=dims(n),{x:ox,y:oy}=origin(n),coverage=new Float32Array(gw*gh),allowed=new Uint8Array(gw*gh),light=new Float32Array(gw*gh).fill(1);
 for(let y=2;y<gh-2;y++)for(let x=2;x<gw-2;x++){let i=y*gw+x,h=heights[i],dx=heights[i+1]-heights[i-1],dy=heights[i+gw]-heights[i-gw];if(h<sea+2||riverWater?.[i]>h+.01||paths?.[i]||Math.max(Math.abs(h-heights[i-1]),Math.abs(h-heights[i+1]),Math.abs(h-heights[i-gw]),Math.abs(h-heights[i+gw]))>6)continue;
  allowed[i]=1;light[i]=shade?clamp(1+(dx+dy)*.04,.58,1.25):1;if(!forest[i])continue;
  const px=x+ox,py=y+oy,patch=clamp((patchNoise(px,py)-.22)*1.5+.12*valueNoise(px/2,py/2));
  let edge=clamp((Math.min(x,y,gw-1-x,gh-1-y)-1)/3),c=smooth(patch-.14,patch+.14,forest[i])*Math.min(1,forest[i]*2)*edge;coverage[i]=c;
 }
 return{n,coverage,allowed,light};
}
