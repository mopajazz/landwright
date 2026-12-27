import {dims, origin} from 'lw/grid.mjs';
import {grow, whole} from 'lw/windows.mjs';
import{pathField,riverField}from'lw/routes.mjs';
// Committed route arrays are replaced, never mutated in place. Brush edits and
// layer toggles reuse the masks; route replacement/load/size changes rebuild.
export function createForestHabitatCache(){let previous=null,size=0,cached;return{get(routes,n){const k=JSON.stringify(dims(n));if(previous!==routes||size!==k){cached={paths:pathField(routes,n),riverWater:riverField(routes,n)};previous=routes;size=k;}return cached;}};}

const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{let t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
function hash(x,y){let h=Math.imul(x,374761393)^Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
function valueNoise(x,y){let ix=Math.floor(x),iy=Math.floor(y),u=smooth(0,1,x-ix),v=smooth(0,1,y-iy);return(hash(ix,iy)*(1-u)+hash(ix+1,iy)*u)*(1-v)+(hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u)*v;}
function patchNoise(x,y){return .58*valueNoise(x/13,y/13)+.28*valueNoise(x/5,y/5)+.14*valueNoise(x/2,y/2);}
// Interlocking crowns: irregular lobes, rather than a repeated symbol or grid.
function crown(x,y){let ix=Math.floor(x/1.8),iy=Math.floor(y/1.8),nearest=12;for(let yy=iy-1;yy<=iy+1;yy++)for(let xx=ix-1;xx<=ix+1;xx++){let px=(xx-.12+hash(xx+91,yy)*1.24)*1.8,py=(yy-.12+hash(xx,yy+47)*1.24)*1.8,rx=.65+hash(xx+13,yy+7)*1.1,ry=.6+hash(xx+59,yy+71)*1.05,dx=(x-px)/rx,dy=(y-py)/ry;nearest=Math.min(nearest,dx*dx+dy*dy);}return .73*Math.exp(-nearest*1.4)+.27*valueNoise(x*1.3,y*1.3);}
// The look of the crowns, worked out in tiles of 32 cells where trees stand:
// how thick (patch) and tall each cell is, and tone and tint at four pixels a cell.
const TILE=32,PER=4,KEPT=640,tiles=new Map();
function crowns(tx,ty){
 const key=tx+','+ty;let tile=tiles.get(key);
 if(tile){tiles.delete(key);tiles.set(key,tile);return tile;}
 tile={patch:new Float32Array(TILE*TILE),height:new Float32Array(TILE*TILE),leaves:null};
 for(let v=0;v<TILE;v++)for(let u=0;u<TILE;u++){const x=tx*TILE+u,y=ty*TILE+v,i=v*TILE+u;tile.patch[i]=clamp((patchNoise(x,y)-.22)*1.5+.12*valueNoise(x/2,y/2));tile.height[i]=.4+1.7*crown(x,y);}
 if(tiles.size>=KEPT)tiles.delete(tiles.keys().next().value);
 tiles.set(key,tile);return tile;
}
function leaves(tx,ty){
 const tile=crowns(tx,ty);if(tile.leaves)return tile.leaves;
 const size=TILE*PER,wide=size+2,x0=tx*size,y0=ty*size,h=new Float32Array(wide*wide),tone=new Float32Array(size*size),tint=new Float32Array(size*size);
 for(let v=0;v<wide;v++)for(let u=0;u<wide;u++)h[v*wide+u]=crown((x0+u-.5)/PER,(y0+v-.5)/PER);
 for(let v=0;v<size;v++)for(let u=0;u<size;u++){
  const i=v*size+u,j=(v+1)*wide+u+1,dx=h[j+1]-h[j-1],dy=h[j+wide]-h[j-wide];
  // Reuse the crown samples and tile border for shoulder light and contact shade.
  const peak=h[j],ring=(h[j-1]+h[j+1]+h[j-wide]+h[j+wide])*.25;
  const grain=hash(x0+u,y0+v)-.5;
  const direct=clamp((dx+dy)*1.34,-.42,.46);
  tone[i]=clamp(.52+peak*.62+direct+(peak-ring)*.97+grain*.11,.38,1.48);
  tint[i]=clamp(.5+(valueNoise((x0+u)/PER/7,(y0+v)/PER/7)-.5)*1.25+(peak-.48)*.34);
 }
 return tile.leaves={tone,tint};
}
export function buildWoodland({n,heights,forest,sea,riverWater,paths,shade=true}){
 const{w:gw,h:gh}=dims(n),{x:ox,y:oy}=origin(n),coverage=new Float32Array(gw*gh),height=new Float32Array(gw*gh),allowed=new Uint8Array(gw*gh),light=new Float32Array(gw*gh).fill(1);
 for(let y=2;y<gh-2;y++)for(let x=2;x<gw-2;x++){let i=y*gw+x,h=heights[i],dx=heights[i+1]-heights[i-1],dy=heights[i+gw]-heights[i-gw];if(h<sea+2||riverWater?.[i]>h+.01||paths?.[i]||Math.max(Math.abs(h-heights[i-1]),Math.abs(h-heights[i+1]),Math.abs(h-heights[i-gw]),Math.abs(h-heights[i+gw]))>6)continue;
  allowed[i]=1;light[i]=shade?clamp(1+(dx+dy)*.04,.58,1.25):1;if(!forest[i])continue;
  const px=x+ox,py=y+oy,tile=crowns(px>>5,py>>5),at=(py&31)*TILE+(px&31),patch=tile.patch[at];
  let edge=clamp((Math.min(x,y,gw-1-x,gh-1-y)-1)/3),c=smooth(patch-.14,patch+.14,forest[i])*Math.min(1,forest[i]*2)*edge;coverage[i]=c;height[i]=c*tile.height[at];
 }
 return{n,coverage,height,allowed,light};
}
function sample(a,gw,gh,x,y){x=clamp(x,0,gw-1);y=clamp(y,0,gh-1);let ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,j=iy*gw+ix,k=Math.min(gh-1,iy+1)*gw+ix,r=ix<gw-1?1:0;return(a[j]*(1-u)+a[j+r]*u)*(1-v)+(a[k]*(1-u)+a[k+r]*u)*v;}
// The trees of one area, four pixels a cell, clear where there are none.
export function renderWoodland(woodland,area=whole(woodland.n)){
 const {n,coverage,allowed,light}=woodland,{w:gw,h:gh}=dims(n),{x:ox,y:oy}=origin(n),width=(area.x1-area.x0)*PER,height=(area.y1-area.y0)*PER,data=new Uint8ClampedArray(width*height*4);
 const near=grow(area,2,n);let any=false;
 for(let y=near.y0;y<near.y1&&!any;y++)for(let x=near.x0;x<near.x1;x++)if(coverage[y*gw+x]>0){any=true;break;}
 if(!any)return{width,height,data};
 const size=TILE*PER,mask=size-1;
 for(let row=0;row<height;row++)for(let col=0;col<width;col++){
  const wx=(area.x0*PER+col+.5)/PER-.5,wy=(area.y0*PER+row+.5)/PER-.5,ix=Math.round(clamp(wx,0,gw-1)),iy=Math.round(clamp(wy,0,gh-1));if(!allowed[iy*gw+ix])continue;
  const c=sample(coverage,gw,gh,wx,wy),shadow=sample(coverage,gw,gh,wx-.65,wy-.65)*.17*(1-c),alpha=c*.97+shadow;if(alpha<.002)continue;
  const px=(area.x0+ox)*PER+col,py=(area.y0+oy)*PER+row,look=leaves(px>>7,py>>7),i=(py&mask)*size+(px&mask),t=look.tone[i]*sample(light,gw,gh,wx,wy),v=look.tint[i],j=(row*width+col)*4;
  // Warm the tops and cool the understory without changing the painted edge.
  const sunlit=Math.max(0,look.tone[i]-.92);
  data[j]=((37+v*69+sunlit*37)*t*c*.97+24*shadow)/alpha;
  data[j+1]=((77+v*48+sunlit*15)*t*c*.97+40*shadow)/alpha;
  data[j+2]=((62-v*18)*t*c*.97+23*shadow)/alpha;
  data[j+3]=alpha*255;
 }return{width,height,data};
}
