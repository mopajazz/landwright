// Shows the river a line will make (see river-course.mjs) before it is carved:
// blue where the water runs by itself, amber where it has to dig, ripples that run
// with the water and a pale pool where a lake will form. Draws on a canvas of its
// own, which the page shows half see-through, and reaches the map or the 3D view
// through `project`.
import {dims} from 'lw/grid.mjs';

const WATER=[124,201,238],DIG=[245,183,80],DEEP=[222,122,22],EDGE='#0c3547',POOL='#cdeefb99';
const LEAST=.35,DEEPEST=15;      // where amber starts, and the blocks past the limit at which it is strongest
const SPEED=16,FILL_MS=1400;     // ripples in blocks a second; how long a pool takes to fill

// How much every point has to dig, from 0 (blue) to 1. The colours run into each
// other, but always over the blue side: nothing looks easier than it is.
export function digging({points,limit}){
 const own=points.map(p=>p.cut>limit?LEAST+(1-LEAST)*Math.min(1,(p.cut-limit)/DEEPEST):0);
 let tones=own;
 for(let k=0;k<2;k++)tones=tones.map((t,i)=>Math.max(own[i],((tones[i-1]??t)+2*t+(tones[i+1]??t))/4));
 return tones;
}
const mix=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const colour=t=>`rgb(${(t<LEAST?mix(WATER,DIG,t/LEAST):mix(DIG,DEEP,(t-LEAST)/(1-LEAST))).join(',')})`;

// `time` in ms, or null for no motion. `shownAt` is when the pool first showed.
// `n` is the size of the map.
export function drawRibbon(context,project,course,{time,shownAt=0,n}){
 const {points}=course,start=project(points[0]),east=project({x:points[0].x+1,y:points[0].y}),south=project({x:points[0].x,y:points[0].y+1});
 const scale=Math.max(.01,Math.hypot(east.x-start.x,east.y-start.y),Math.hypot(south.x-start.x,south.y-start.y));
 const half=Math.max(course.half,2.5/scale);
 context.save();
 context.lineJoin=context.lineCap='round';
 if(course.pool)drawPool(context,project,course.pool,time===null?1:Math.min(1,Math.max(0,(time-shownAt)/FILL_MS)),n);
 // Every stretch is a strip with a round end, so that bends and both tips are
 // round and nothing folds over. First all the edges, then all the water.
 const sides=Math.max(20,Math.min(72,Math.ceil(half*scale))),shapes=[];
 const shape=corners=>shapes.at(-1).push(corners.map(project));
 points.forEach((p,i)=>{
  shapes.push([]);
  if(i){
   const a=points[i-1],length=Math.hypot(p.x-a.x,p.y-a.y)||1,x=-(p.y-a.y)/length*half,y=(p.x-a.x)/length*half;
   shape([{x:a.x+x,y:a.y+y},{x:p.x+x,y:p.y+y},{x:p.x-x,y:p.y-y},{x:a.x-x,y:a.y-y}]);
  }
  shape(Array.from({length:sides},(_,k)=>({x:p.x+Math.cos(k/sides*2*Math.PI)*half,y:p.y+Math.sin(k/sides*2*Math.PI)*half})));
 });
 const trace=corners=>{context.beginPath();corners.forEach((p,k)=>k?context.lineTo(p.x,p.y):context.moveTo(p.x,p.y));context.closePath();};
 context.strokeStyle=EDGE;context.lineWidth=2.5;
 for(const pieces of shapes)for(const corners of pieces){trace(corners);context.stroke();}
 const tones=digging(course);
 shapes.forEach((pieces,i)=>{
  context.fillStyle=colour(tones[i]);
  for(const corners of pieces){trace(corners);context.fill();}
 });
 drawRipples(context,project,points,half,scale,time);
 context.restore();
}
function drawRipples(context,project,points,half,scale,time){
 const along=[0];
 for(let i=1;i<points.length;i++)along.push(along[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));
 const length=along.at(-1),gap=Math.max(9,half*2.4,22/scale),wing=Math.max(half*.5,3.5/scale);
 let i=1;
 const at=s=>{
  s=Math.max(0,Math.min(length,s));
  while(i<points.length-1&&along[i]<s)i++;
  while(i>1&&along[i-1]>s)i--;
  const a=points[i-1],b=points[i],t=(s-along[i-1])/(along[i]-along[i-1]||1);
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
 };
 context.strokeStyle=EDGE;context.lineWidth=Math.max(1.6,Math.min(3.5,wing*scale*.28));
 for(let s=time===null?gap/2:time/1000*SPEED%gap;s<length;s+=gap){
  const a=at(s-wing*.5),b=at(s+wing*.5),far=Math.hypot(b.x-a.x,b.y-a.y)||1,x=(b.x-a.x)/far,y=(b.y-a.y)/far,c=at(s);
  const left=project({x:c.x-x*wing*.5-y*wing,y:c.y-y*wing*.5+x*wing}),right=project({x:c.x-x*wing*.5+y*wing,y:c.y-y*wing*.5-x*wing});
  const tip=project({x:c.x+x*wing*(time===null?.5:1.3),y:c.y+y*wing*(time===null?.5:1.3)});
  // They come up at the source and fade out at the mouth.
  context.globalAlpha=Math.min(1,2*s/gap,2*(length-s)/gap);
  context.beginPath();context.moveTo(left.x,left.y);
  if(time===null){context.lineTo(tip.x,tip.y);context.lineTo(right.x,right.y);}
  else context.quadraticCurveTo(tip.x,tip.y,right.x,right.y);
  context.stroke();
 }
 context.globalAlpha=1;
}
// The lake rises from its deepest place. Each row is drawn in whole pieces.
function drawPool(context,project,{cells,depths,level},risen,n){
 const {w}=dims(n),deepest=depths.reduce((a,b)=>Math.max(a,b),0),rows=new Map;
 for(let k=0;k<cells.length;k++){
  if(depths[k]<deepest*(1-risen))continue;
  const x=cells[k]%w,y=(cells[k]-x)/w;
  if(rows.has(y))rows.get(y).push(x);else rows.set(y,[x]);
 }
 context.beginPath();
 for(const [y,xs] of rows){
  xs.sort((a,b)=>a-b);
  for(let a=0,b=0;a<xs.length;a=b){
   for(b=a+1;xs[b]===xs[b-1]+1;)b++;
   [[xs[a],y],[xs[b-1]+1,y],[xs[b-1]+1,y+1],[xs[a],y+1]].forEach(([px,py],k)=>{const p=project({x:px,y:py,z:level});if(k)context.lineTo(p.x,p.y);else context.moveTo(p.x,p.y);});
   context.closePath();
  }
 }
 context.fillStyle=POOL;context.fill();
}
