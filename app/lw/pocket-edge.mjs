// Where the map ends. A border runs along everything that can be drawn on, the
// ground is cut clean beneath it, and beyond it there is nothing.
//
// All of it is only drawn. None of it is saved with the map.
import {dims} from './grid.mjs'
import {projectTerrain,terrainScale} from './pocket-camera.mjs'
export const BACKDROP=[0,0,0] // the colour of that nothing; pocket.html has it once more, for the page
export const BASE=-6 // the foot of the cut, a little under the deepest ground there can be
const UP=.325 // map cells per unit of height
const real=v=>v.toFixed(3)
const thick=(62-BASE)*UP

// The view that shows all four sides of the map, clear of the bars. The size bar is at
// the bottom, above the tools if they stand there too.
export function wholeMap(w,h,pitch,tools,size=256){
 const {w:across,h:down}=dims(size)
 const top=Math.min(68,h*.2),bottom=Math.min(tools==='bottom'?152:84,h*.46)
 const left=tools==='left'?84:12,right=tools==='right'?84:12,side=thick*Math.cos(pitch)
 const scale=Math.min((w-left-right)/(across-1),(h-top-bottom)/((down-1)*Math.sin(pitch)+side))
 return{zoom:scale/terrainScale(w,h,{zoom:1,size}),panX:(left-right+scale)/2,panY:(top+h-bottom)/2-h*.57-side/2*scale}
}

// The part of the screen with the map in it, for a picture without the nothing
// around it. In 3D that is the block with its peaks and a little room.
export function mapOnScreen(w,h,camera,heights,sea,flat){
 let x0=1/0,y0=1/0,x1=-1/0,y1=-1/0
 const {w:n,h:rows}=dims(camera.size),cell=2*terrainScale(w,h,camera)
 const add=(x,y,z)=>{
  const p=projectTerrain(x,y,z,w,h,camera);x0=Math.min(x0,p.x);x1=Math.max(x1,p.x)
  // How high and low it goes counts only where it can be seen.
  if(flat||p.x>-cell&&p.x<w+cell){y0=Math.min(y0,p.y);y1=Math.max(y1,p.y)}
 }
 for(let y=0;y<rows;y+=flat?rows-1:1)for(let x=0;x<n;x+=flat?n-1:1)add(x,y,Math.max(sea,heights[y*n+x]))
 if(!flat){
  for(let x=0;x<n;x++){add(x,0,BASE);add(x,rows-1,BASE)}
  for(let y=0;y<rows;y++){add(0,y,BASE);add(n-1,y,BASE)}
 }
 const room=flat?0:Math.min(w,h)*.04
 x0=Math.max(0,Math.round(x0-room));y0=Math.max(0,Math.round(y0-room));x1=Math.min(w,Math.round(x1+room));y1=Math.min(h,Math.round(y1+room))
 return{x:x0,y:y0,w:x1-x0,h:y1-y0}
}

// Sides 0 to 3 are strips along the top, right, bottom and left of the map, with a
// pair of points for every point along its edge. With `line` at 0 a strip is the cut
// side, from the ground down to the foot. Otherwise it is the border: that many dots
// wide on screen, close or far, just outside the map.
// Studio supplies local levels for lakes and dry basins. Pocket uses one sea.
export const waterVertex=`
uniform highp ivec2 cells; // the map, across and down
uniform float seaLevel;
uniform highp sampler2D levels;
uniform bool localWater;
out float waterline;
float levelAt(ivec2 grid){
 if(!localWater)return seaLevel;
 ivec2 lo=grid/2,hi=min(lo+1,cells-1);
 vec2 f=fract(vec2(grid)*.5);
 float a=texelFetch(levels,lo,0).r;
 if(f.x+f.y==0.)return a;
 return mix(mix(a,texelFetch(levels,ivec2(hi.x,lo.y),0).r,f.x),
            mix(texelFetch(levels,ivec2(lo.x,hi.y),0).r,texelFetch(levels,hi,0).r,f.x),f.y);
}`
export const edgeVs=`#version 300 es
precision highp float;
uniform highp sampler2D map;
uniform highp sampler2D relief;
uniform vec4 view;
uniform vec4 screen;
uniform float scale;
uniform int stride;
${waterVertex}
uniform int side;
uniform float line;
out vec3 at; // place on the map, and height
out float ground; // height of the ground at the top of the cut
ivec2 along(int t){ivec2 end=2*(cells-1);return side==0?ivec2(t,0):side==1?ivec2(end.x,t):side==2?ivec2(t,end.y):ivec2(0,t);}
float height(ivec2 grid){return stride==2?texelFetch(map,grid/2,0).x:texelFetch(relief,grid,0).x;}
vec2 turned(vec2 p){return mat2(view.x,view.y,-view.y,view.x)*p;}
vec2 spot(vec3 p){vec2 q=turned(p.xy-.5*vec2(cells));return vec2(q.x,q.y*view.z-(p.z-62.)*.325*view.w)*scale+screen.zw;}
vec3 rim(int t){ivec2 grid=along(t);return vec3(vec2(grid)*.5,max(levelAt(grid),height(grid)));}
void main(){
 int t=gl_VertexID/2*stride,last=2*(side==0||side==2?cells.x-1:cells.y-1);
 bool top=(gl_VertexID&1)==0;
 waterline=levelAt(along(t));at=rim(t);ground=height(along(t));
 if(line==0.&&!top)at.z=${real(BASE)};
 vec2 xy=spot(at);
 float near=0.;
 if(line>0.){
  vec2 way=spot(rim(min(t+stride,last)))-spot(rim(max(t-stride,0)));
  vec2 level=turned(side==0||side==2?vec2(1,0):vec2(0,1))*vec2(1,view.z);
  way=length(way)>.01?normalize(way):normalize(level);
  vec2 off=turned(side==0?vec2(0,-1):side==1?vec2(1,0):side==2?vec2(0,1):vec2(-1,0))*vec2(1,view.z);
  vec2 across=vec2(-way.y,way.x);
  if(dot(across,off)<0.)across=-across;
  xy+=across*line*(top?-.2:1.);
  if(t==0)xy-=way*line; // so that the corners close
  if(t==last)xy+=way*line;
  near=.0015;
 }
 vec2 q=turned(at.xy-.5*vec2(cells));
 gl_Position=vec4(xy/screen.xy*vec2(2,-2),-(q.y*view.w+(at.z-62.)*.325*view.z)/400.-near,1);
}`
export const edgeFs=noise=>`#version 300 es
precision highp float;
precision highp int;
in vec3 at;
in float ground;
in float waterline;
uniform int side;
uniform float line;
uniform float strength;
out vec4 color;
${noise}
void main(){
 vec2 p=at.xy;
 vec3 col;
 if(line>0.)col=vec3(.961,.957,.933); // --ink
 else{
  float v=at.z*.325,deep=(ground-at.z)*.325; // both in map cells
  // Layers that lean and fold a little. They depend on the place alone, so they
  // meet at every corner.
  float fold=v+.018*p.x-.011*p.y+4.2*(n(p*.021+5.)-.5)+1.1*(n(p*.09+31.)-.5);
  float along=p.x+p.y,pixel=max(fwidth(along),fwidth(v));
  float fine=1.-smoothstep(.25,.9,pixel);
  // A few broad beds of clay, sandstone and grey rock, not many thin ones: thin
  // lines all the way down look like the grain of a plank.
  float kind=n(vec2(fold*.30,3.5)),stone=smoothstep(.50,.60,n(vec2(fold*.21+7.,21.5)));
  col=mix(vec3(.47,.35,.25),vec3(.67,.55,.40),smoothstep(.36,.60,kind));
  col=mix(col,vec3(.47,.46,.44),stone);
  float seam=n(vec2(fold*.62,11.5));
  col*=1.-.26*(1.-smoothstep(.03,.03+.10*max(.4,pixel),abs(seam-.5)));
  // Broken rock and pebbles, once they are large enough to see.
  vec2 face=vec2(along,v);
  float lumps=n(face*.55+fold*.2)*.6+n(face*1.4+9.)*.4,grit=n(face*4.3);
  col*=1.+fine*(.34*(lumps-.5)+.16*(grit-.5));
  col*=1.-.22*fine*stone*(1.-smoothstep(.02,.07,abs(n(face*vec2(.8,1.3)+fold)-.5)));
  // Under the grass, dark soil that thins out downwards. Under a beach or the
  // sea, sand.
  float dry=smoothstep(.6,4.,ground-waterline),edge=n(p*.31)+.5*fine*(n(vec2(along*1.3,v))-.5);
  vec3 soil=mix(vec3(.80,.70,.49),vec3(.25,.18,.12),dry);
  vec3 under=mix(vec3(.66,.55,.38),vec3(.43,.30,.19),dry);
  col=mix(under,col,smoothstep(2.2,3.6,deep+1.3*edge));
  col=mix(soil,col,smoothstep(.75,1.25,deep+.7*(edge-.5)));
  // Lit from the same side as the land, and darker towards the foot.
  float lit=side==0?.93:side==1?.60:side==2?.76:1.06;
  col*=lit*mix(.62,1.,smoothstep(0.,9.,v+${real(-BASE*UP)}));
  // The sea is cut too, like glass: pale at the top, darker with depth.
  if(ground<waterline){
   float down=(waterline-at.z)*.325,line=max(.10,fwidth(down));
   vec3 sea=mix(vec3(.33,.68,.68),vec3(.06,.27,.36),1.-exp(-down*.42));
   sea*=mix(1.,lit,.55)*(1.+.10*(n(vec2(along*.16,down*.5))-.5));
   sea=mix(sea,vec3(.74,.92,.89),.75*(1.-smoothstep(line,2.2*line,down)));
   col=mix(sea,col,smoothstep(-.5,.5,(ground-at.z)*.325/max(.02,fwidth(v))));
  }
 }
 color=vec4(col,line>0.?strength:1.);
}`
