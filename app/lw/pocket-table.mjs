// The map is a model on a table: a block of ground cut clean on all four sides.
//
// The cut shows what the land is made of, and the table shows where the map
// ends, so nothing on screen looks like ground that can't be drawn on. All of
// it is only drawn. None of it is saved with the map.
import {terrainScale} from './pocket-camera.mjs'
import {SUN} from './pocket-forest.mjs'
export const BASE=-6 // height of the table, a little under the deepest ground there can be
const UP=.325 // map cells per unit of height
const real=v=>v.toFixed(3)
const thick=(62-BASE)*UP,flat=thick/SUN[2]

// The view that shows the whole model, clear of the bars. On a wide screen the
// tools lie along the bottom too. Very low screens can't spare all of that.
export function wholeMap(w,h,pitch){
 const top=Math.min(68,h*.14),bottom=Math.min(w<h?84:152,h*.32),side=thick*Math.cos(pitch)
 const scale=Math.min((w-24)/255,(h-top-bottom)/(255*Math.sin(pitch)+side))
 return{zoom:scale/terrainScale(w,h,{zoom:1,size:256}),panX:0,panY:(top+h-bottom)/2-h*.57-side/2*scale}
}

// Sides 0 to 3 are strips along the top, right, bottom and left of the map, with
// a pair of points for every point along its edge. 4 is the table itself.
export const tableVs=`#version 300 es
precision highp float;
uniform highp sampler2D map;
uniform highp sampler2D relief;
uniform vec4 view;
uniform vec4 screen;
uniform float scale;
uniform int stride;
uniform float seaLevel;
uniform int side;
out vec3 at; // place on the map, and height
out float ground; // height of the ground at the top of the cut
invariant gl_Position;
void main(){
 mat2 turn=mat2(view.x,view.y,-view.y,view.x);
 if(side==4){
  // One triangle covers the whole screen and lies flat on the table.
  vec2 s=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  vec2 q=(s*screen.xy*vec2(.5,-.5)-screen.zw)/scale;
  q.y=(q.y-${real(thick)}*view.w)/view.z;
  at=vec3(q*turn+128.,${real(BASE)});ground=0.;
  gl_Position=vec4(s,.99999,1.);
  return;
 }
 int t=gl_VertexID/2*stride;
 ivec2 grid=side==0?ivec2(t,0):side==1?ivec2(510,t):side==2?ivec2(t,510):ivec2(0,t);
 ground=stride==2?texelFetch(map,grid/2,0).x:texelFetch(relief,grid,0).x;
 float h=(gl_VertexID&1)==0?max(seaLevel,ground):${real(BASE)};
 vec2 p=vec2(grid)*.5;
 at=vec3(p,h);
 float z=(h-62.)*.325;
 vec2 q=turn*(p-128.);
 vec2 xy=vec2(q.x,q.y*view.z-z*view.w)*scale+screen.zw;
 gl_Position=vec4(xy/screen.xy*vec2(2,-2),-(q.y*view.w+z*view.z)/400.,1);
}`
export const tableFs=noise=>`#version 300 es
precision highp float;
precision highp int;
in vec3 at;
in float ground;
uniform float seaLevel;
uniform int side;
out vec4 color;
${noise}
void main(){
 vec2 p=at.xy;
 vec3 col;
 if(side==4){
  // A pool of light around the model, and its shade thrown away from the sun.
  vec2 far=vec2(${real(-SUN[0]*flat)},${real(-SUN[1]*flat)}),out4=max(max(-p,p-255.),0.);
  float away=length(out4);
  float d=max(max(-p.x,-p.y),max(p.x-255.-far.x,p.y-255.-far.y));
  vec2 across=normalize(vec2(far.y,-far.x));
  d=max(d,max(dot(across,p-vec2(255.,0.)),-dot(across,p-vec2(0.,255.))));
  float blur=1.5+.42*away,shade=1.-smoothstep(-blur,blur,d);
  col=vec3(.196,.224,.198)*mix(1.22,.62,smoothstep(90.,430.,length(p-127.5)));
  col*=(1.-.52*shade)*(1.-.30*exp(-away*.28));
  col+=(hash(gl_FragCoord.xy)-.5)/200.;
 }else{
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
  float dry=smoothstep(.6,4.,ground-seaLevel),edge=n(p*.31)+.5*fine*(n(vec2(along*1.3,v))-.5);
  vec3 soil=mix(vec3(.80,.70,.49),vec3(.25,.18,.12),dry);
  vec3 under=mix(vec3(.66,.55,.38),vec3(.43,.30,.19),dry);
  col=mix(under,col,smoothstep(2.2,3.6,deep+1.3*edge));
  col=mix(soil,col,smoothstep(.75,1.25,deep+.7*(edge-.5)));
  // Lit from the same side as the land, and darker towards the table.
  float lit=side==0?.93:side==1?.60:side==2?.76:1.06;
  col*=lit*mix(.62,1.,smoothstep(0.,9.,v+${real(-BASE*UP)}));
  // The sea is cut too, like glass: pale at the top, darker with depth.
  if(ground<seaLevel){
   float down=(seaLevel-at.z)*.325,line=max(.10,fwidth(down));
   vec3 sea=mix(vec3(.33,.68,.68),vec3(.06,.27,.36),1.-exp(-down*.42));
   sea*=mix(1.,lit,.55)*(1.+.10*(n(vec2(along*.16,down*.5))-.5));
   sea=mix(sea,vec3(.74,.92,.89),.75*(1.-smoothstep(line,2.2*line,down)));
   col=mix(sea,col,smoothstep(-.5,.5,(ground-at.z)*.325/max(.02,fwidth(v))));
  }
 }
 color=vec4(col,1.);
}`
