// Shows the river a line will make (see river-course.mjs) before it is carved:
// blue where the water runs by itself, amber where it has to dig, ripples that run
// with the water and a pale pool where a lake will form. Draws on any canvas
// through `project`, so the map and the 3D view share it.
import {dims} from 'lw/grid.mjs';

const WATER='#8fd2f2cc',EDGE='#0c3547a6',MARK='#0c3547',POOL='#c4ebfb99';
const DIGS=['#f6c163','#ee9f27','#d4700c']; // the deeper the cut, the stronger
const DEEPER=[5,15];                        // blocks past the limit
const SPEED=16,FILL_MS=1400;                // ripples in blocks a second; how long a pool takes to fill

// Pieces of the river in one colour, from source to mouth: 0 is blue, 1 to 3 are
// amber. Each starts where the last one ends. A short dig is drawn a little
// longer than it is, or nobody would see it.
export function ribbonRuns({points,limit}){
 const deep=points.map(p=>p.cut-limit),runs=[];
 for(let i=0;i<points.length;i++){
  const over=Math.max(deep[i],deep[i-1]??-1,deep[i+1]??-1),tone=over<=0?0:over<=DEEPER[0]?1:over<=DEEPER[1]?2:3;
  if(runs.at(-1)?.tone===tone)runs.at(-1).to=i;
  else{const from=runs.length?i-1:0;runs.push({from,to:i,tone});}
 }
 return runs;
}
// `time` in ms, or null for no motion. `shownAt` is when the pool first showed.
// `n` is the size of the map.
export function drawRibbon(context,project,course,{time,shownAt=0,n}){
 const {points}=course,start=project(points[0]),next=project({x:points[0].x+1,y:points[0].y}),below=project({x:points[0].x,y:points[0].y+1});
 const scale=Math.max(.01,Math.hypot(next.x-start.x,next.y-start.y),Math.hypot(below.x-start.x,below.y-start.y));
 const half=Math.max(course.half,2/scale);
 const ways=points.map((p,i)=>{
  const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],length=Math.hypot(b.x-a.x,b.y-a.y)||1;
  return {x:(b.x-a.x)/length,y:(b.y-a.y)/length};
 });
 const beside=(i,o)=>project({x:points[i].x-ways[i].y*o,y:points[i].y+ways[i].x*o});
 const outline=(from,to)=>{
  context.beginPath();
  for(let i=from;i<=to;i++){const p=beside(i,half);if(i===from)context.moveTo(p.x,p.y);else context.lineTo(p.x,p.y);}
  for(let i=to;i>=from;i--){const p=beside(i,-half);context.lineTo(p.x,p.y);}
  context.closePath();
 };
 context.save();
 context.lineJoin=context.lineCap='round';
 if(course.pool)drawPool(context,project,course.pool,time===null?1:Math.min(1,Math.max(0,(time-shownAt)/FILL_MS)),n);
 outline(0,points.length-1);
 context.fillStyle=WATER;context.fill();
 for(const {from,to,tone} of ribbonRuns(course))if(tone){outline(from,to);context.fillStyle=DIGS[tone-1];context.fill();}
 outline(0,points.length-1);
 context.strokeStyle=EDGE;context.lineWidth=1;context.stroke();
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
 context.strokeStyle=MARK;context.lineWidth=Math.max(1.4,Math.min(3,wing*scale*.28));
 for(let s=time===null?gap/2:time/1000*SPEED%gap;s<length;s+=gap){
  const a=at(s-wing*.5),b=at(s+wing*.5),far=Math.hypot(b.x-a.x,b.y-a.y)||1,x=(b.x-a.x)/far,y=(b.y-a.y)/far,c=at(s);
  const left=project({x:c.x-x*wing*.5-y*wing,y:c.y-y*wing*.5+x*wing}),right=project({x:c.x-x*wing*.5+y*wing,y:c.y-y*wing*.5-x*wing});
  const tip=project({x:c.x+x*wing*(time===null?.5:1.3),y:c.y+y*wing*(time===null?.5:1.3)});
  // They come up at the source and fade out at the mouth.
  context.globalAlpha=.75*Math.min(1,2*s/gap,2*(length-s)/gap);
  context.beginPath();context.moveTo(left.x,left.y);
  if(time===null){context.lineTo(tip.x,tip.y);context.lineTo(right.x,right.y);}
  else context.quadraticCurveTo(tip.x,tip.y,right.x,right.y);
  context.stroke();
 }
 context.globalAlpha=1;
}
// The lake rises from its deepest place. Each row is drawn in whole pieces.
function drawPool(context,project,{cells,depths,level},risen,n){
 const {w}=dims(n),deepest=Math.max(...depths),rows=new Map;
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
