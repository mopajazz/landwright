// The river a drawn line will make, worked out before anything is carved: which
// way it runs, where it goes, how deep it has to dig and where its water would
// collect. Studio shows it as a ribbon while you draw and carves the same course
// when you let go. Nothing here knows about the page, and nothing here changes
// the ground it is given.
import {dims} from 'lw/grid.mjs';
import {wandDab,creekRoute,GRADE_DROP,CREEK_BANK} from 'lw/river-wand.mjs';
import {WET} from 'lw/water-field.mjs';

export const LEVEL=1;     // ends closer in height than this are level
export const AMBER=3;     // digging this far beyond the carve depth shows
export const SHORTEST=4;  // a shorter line is a slip of the hand
export const FAR=64;      // how far the river may drift when it follows the terrain fully
const NEAR=25;            // the setting at which it may drift by its own width
const STEP=2,ACROSS=1.5;  // how closely the line, and the ground beside it, are looked at

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// The water is narrower than the brush, which also shapes the banks.
export const waterWidth=width=>clamp(Math.round(width*.6),2,32);
export const autoDepth=width=>clamp(width/16,.5,4);
// How far to either side of the line the river may go.
export function driftReach(width,follow){
 const near=waterWidth(width);
 return follow<=NEAR?near*follow/NEAR:near+(FAR-near)*(follow-NEAR)/(100-NEAR);
}
export function lineLength(line){
 let length=0;
 for(let i=1;i<line.length;i++)length+=Math.hypot(line[i].x-line[i-1].x,line[i].y-line[i-1].y);
 return length;
}
// How far apart the brush is set down along the river.
export const courseStep=width=>clamp(width/8,1,15);

// ---- which way it runs ------------------------------------------------------
// Which end of the line is the mouth: 'start' or 'end'. The sea always is.
// Otherwise it is the lower end, where water counts at its surface, so that a
// river can leave a lake as well as enter one. Level ends leave it to the water,
// to `before` (the last answer, while drawing) and then to the hand.
export function mouthOf(line,heights,n,{width,sea,water=null,before=null}){
 const a=endOf(line[0],heights,n,width,sea,water),b=endOf(line.at(-1),heights,n,width,sea,water);
 if(a.sea!==b.sea)return a.sea?'start':'end';
 if(Math.abs(a.level-b.level)>LEVEL)return a.level<b.level?'start':'end';
 if(a.wet!==b.wet)return a.wet?'start':'end';
 return before??'end';
}
// An end is as high as the ground around it, so that one bump doesn't decide.
function endOf(p,heights,n,width,sea,water){
 const {w,h}=dims(n),r=Math.max(1,waterWidth(width)/2),cx=clamp(Math.round(p.x),0,w-1),cy=clamp(Math.round(p.y),0,h-1),c=cy*w+cx;
 let sum=0,count=0;
 for(let y=Math.max(0,Math.ceil(cy-r));y<=Math.min(h-1,cy+r);y++)for(let x=Math.max(0,Math.ceil(cx-r));x<=Math.min(w-1,cx+r);x++){
  if(Math.hypot(x-cx,y-cy)>r)continue;
  const i=y*w+x;sum+=heights[i]+(water?.[i]??0);count++;
 }
 const wet=(water?.[c]??0)>WET;
 return {level:sum/count,wet,sea:wet&&heights[c]<sea&&Math.abs(heights[c]+water[c]-sea)<.5};
}

// ---- lines ------------------------------------------------------------------
function resample(line,step){
 const out=[{x:line[0].x,y:line[0].y}];
 let need=step;
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],length=Math.hypot(b.x-a.x,b.y-a.y);
  let at=need;
  for(;at<=length;at+=step)out.push({x:a.x+(b.x-a.x)*at/length,y:a.y+(b.y-a.y)*at/length});
  need=at-length;
 }
 const last=line.at(-1),tip=out.at(-1);
 if(out.length>1&&Math.hypot(last.x-tip.x,last.y-tip.y)<step/2)out.pop();
 out.push({x:last.x,y:last.y});
 return out;
}
function smooth(line,times){
 for(;times>0;times--)line=line.map((p,i)=>i&&i<line.length-1?{x:(line[i-1].x+2*p.x+line[i+1].x)/4,y:(line[i-1].y+2*p.y+line[i+1].y)/4}:p);
 return line;
}
// Cuts off every loop where the line crosses itself. Pieces are looked up by
// where they are, so that a long scribble stays quick.
function uncross(line){
 const out=[line[0]],near=new Map,size=4;
 const cells=(a,b,f)=>{for(let y=Math.floor(Math.min(a.y,b.y)/size);y<=Math.floor(Math.max(a.y,b.y)/size);y++)for(let x=Math.floor(Math.min(a.x,b.x)/size);x<=Math.floor(Math.max(a.x,b.x)/size);x++)f(y*4096+x);};
 const add=b=>{
  const piece={i:out.length-1,a:out.at(-1),b};
  out.push(b);
  cells(piece.a,b,key=>{const list=near.get(key);if(list)list.push(piece);else near.set(key,[piece]);});
 };
 for(let k=1;k<line.length;k++){
  const a=out.at(-1),b=line[k];
  let first=null;
  cells(a,b,key=>{for(const piece of near.get(key)??[]){
   if(piece.i>=out.length-2||out[piece.i]!==piece.a||out[piece.i+1]!==piece.b||first&&piece.i>=first.i)continue;
   const at=crossing(piece.a,piece.b,a,b);
   if(at)first={i:piece.i,at};
  }});
  if(first){out.length=first.i+1;add(first.at);}
  add(b);
 }
 return out;
}
function crossing(a,b,c,d){
 const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,across=rx*sy-ry*sx;
 if(Math.abs(across)<1e-12)return null;
 const t=((c.x-a.x)*sy-(c.y-a.y)*sx)/across,u=((c.x-a.x)*ry-(c.y-a.y)*rx)/across;
 return t>=0&&t<=1&&u>=0&&u<=1?{x:a.x+rx*t,y:a.y+ry*t}:null;
}

// ---- drifting toward low ground ---------------------------------------------
// The best way down within reach of the line, found in one pass from source to
// mouth. At every step along the line each place beside it remembers the best
// way to get there, and how deep the bed is by then. Digging costs; lying in a
// hollow pays; leaving the line and turning cost a little. A plain slope is no
// hollow, so a river drawn across a hillside stays where it was drawn.
const DIG=1,HOLLOW=1,DEEP=12,STRAY=3,TURN=1;
function drift(raw,line,top,n,{reach,half,depth,floor}){
 const count=line.length,side=Math.max(2,Math.round(reach/ACROSS)),gap=reach/side,wide=2*side+1;
 const look=side+Math.ceil(Math.max(6,half+2,reach*.5)/gap),all=2*look+1,bank=Math.max(1,Math.round((half+1.5)/gap));
 const shift=Math.max(1,Math.ceil(STEP*1.2/gap)),{w,h}=dims(n);
 const ground=(x,y)=>{
  x=clamp(x,0,w-1);y=clamp(y,0,h-1);
  const X=Math.min(w-2,Math.floor(x)),Y=Math.min(h-2,Math.floor(y)),u=x-X,v=y-Y,i=Y*w+X;
  return (top[i]*(1-u)+top[i+1]*u)*(1-v)+(top[i+w]*(1-u)+top[i+w+1]*u)*v;
 };
 const row=new Float64Array(all),level=new Float64Array(all),left=new Float64Array(all),right=new Float64Array(all);
 let cost=new Float64Array(wide).fill(Infinity),bed=new Float64Array(wide),xs=new Float64Array(wide),ys=new Float64Array(wide);
 let cost2=new Float64Array(wide),bed2=new Float64Array(wide),xs2=new Float64Array(wide),ys2=new Float64Array(wide);
 const came=new Int16Array(count*wide),where=[];
 for(let i=0;i<count;i++){
  const p=line[i],a=line[Math.max(0,i-3)],b=line[Math.min(count-1,i+3)],length=Math.hypot(b.x-a.x,b.y-a.y)||1;
  const tx=(b.x-a.x)/length,ty=(b.y-a.y)/length;
  where.push({nx:-ty,ny:tx});
  for(let s=0;s<all;s++){const o=(s-look)*gap;row[s]=ground(p.x-ty*o,p.y+tx*o);}
  for(let s=0;s<all;s++)level[s]=(row[Math.max(0,s-1)]+2*row[s]+row[Math.min(all-1,s+1)])/4;
  for(let s=0,m=-Infinity;s<all;s++)left[s]=m=Math.max(m,level[s]);
  for(let s=all-1,m=-Infinity;s>=0;s--)right[s]=m=Math.max(m,level[s]);
  // Free to leave the line, but not at its ends.
  const free=Math.min(reach-Math.hypot(p.x-raw[i].x,p.y-raw[i].y),i*STEP*.9,(count-1-i)*STEP*.9);
  cost2.fill(Infinity);
  for(let k=0;k<wide;k++){
   const o=(k-side)*gap,s=look+k-side;
   if(k!==side&&Math.abs(o)>free)continue;
   const x=xs2[k]=p.x-ty*o,y=ys2[k]=p.y+tx*o,g=level[s];
   const lowest=Math.min(g-depth,Math.min(level[s-bank]??g,level[s+bank]??g)-CREEK_BANK);
   const lies=STRAY*(o/reach)**2-HOLLOW*Math.min(DEEP,Math.min(left[s],right[s])-g);
   if(!i){cost2[k]=lies;bed2[k]=Math.max(floor,lowest);continue;}
   for(let j=Math.max(0,k-shift);j<=Math.min(wide-1,k+shift);j++){
    if(cost[j]===Infinity||(x-xs[j])*tx+(y-ys[j])*ty<=.2)continue;// never backward along the line
    const down=Math.max(floor,Math.min(bed[j]-GRADE_DROP*STEP/3,lowest));
    const total=cost[j]+lies+DIG*Math.max(0,g-down-depth)+TURN*((k-j)*gap/STEP)**2;
    if(total<cost2[k]){cost2[k]=total;bed2[k]=down;came[i*wide+k]=j;}
   }
  }
  if(cost2.every(c=>c===Infinity)){// a turn too tight to follow: go on along the line
   cost2[side]=Math.min(...cost);bed2[side]=bed[side];xs2[side]=p.x;ys2[side]=p.y;came[i*wide+side]=side;
  }
  [cost,cost2,bed,bed2,xs,xs2,ys,ys2]=[cost2,cost,bed2,bed,xs2,xs,ys2,ys];
 }
 const out=[];
 for(let i=count-1,k=side;i>=0;k=came[i*wide+k],i--){
  const o=(k-side)*gap;
  out.push({x:clamp(line[i].x+where[i].nx*o,0,w-1),y:clamp(line[i].y+where[i].ny*o,0,h-1)});
 }
 return out.reverse();
}

// ---- where the water would collect ------------------------------------------
// Follows the water on from the mouth over the carved ground. Where it has to
// rise to get on, in a hollow that was there before, it will make a lake.
const POOL_CELLS=12,POOL_DEPTH=.5;
function poolAt(c,carved,before,standing,n,scratch){
 const {w,h}=dims(n),seen=scratch.seen.fill(0),heap=[];
 const push=i=>{let k=heap.length;heap.push(i);while(k){const up=(k-1)>>1;if(carved[heap[up]]<=carved[i])break;heap[k]=heap[up];k=up;}heap[k]=i;};
 const pop=()=>{const first=heap[0],i=heap.pop();if(heap.length){let k=0;for(;;){let next=2*k+1;if(next>=heap.length)break;if(next+1<heap.length&&carved[heap[next+1]]<carved[heap[next]])next++;if(carved[heap[next]]>=carved[i])break;heap[k]=heap[next];k=next;}heap[k]=i;}return first;};
 let level=carved[c],flat=[c],basin=[];
 seen[c]=1;
 const lake=()=>{
  const cells=basin.filter(i=>carved[i]<level-.05);
  let hollow=0,deepest=0;
  for(const i of cells)if(before[i]<level-.05){hollow++;deepest=Math.max(deepest,level-before[i]);}
  return hollow>=POOL_CELLS&&deepest>=POOL_DEPTH?{cells,level,depths:cells.map(i=>level-carved[i])}:null;
 };
 while(flat.length||heap.length){
  let i;
  if(flat.length)i=flat.pop();else{i=pop();level=Math.max(level,carved[i]);}
  const x=i%w,y=(i-x)/w;
  if(!x||!y||x===w-1||y===h-1||standing[i]>before[i])return lake();
  basin.push(i);
  let lower=-1;
  for(const j of [i-1,i+1,i-w,i+w]){
   if(seen[j])continue;
   if(carved[j]<level-.05){if(lower<0||carved[j]<carved[lower])lower=j;continue;}
   seen[j]=1;
   if(carved[j]<=level)flat.push(j);else push(j);
  }
  if(lower<0)continue;
  const found=lake();
  if(found)return found;
  // It runs on from here.
  seen[lower]=1;level=carved[lower];flat=[lower];basin=[];heap.length=0;
 }
 return null;
}

// ---- the whole river --------------------------------------------------------
// One dab of the brush along the course, on any ground. `stroke` is from beginCourse.
export const beginCourse=(course,pre,reach)=>({pre,reach,standing:course.standing.slice(),trail:[],seen:new Set});
export function dabCourse(course,i,heights,water,n,stroke,flow=0){
 const p=course.dabs[i];
 wandDab(heights,water,n,p.x,p.y,course.width/2,{depth:course.depth,flow,stroke,floor:course.floor,ceiling:course.ceiling,limit:Infinity});
 const c=Math.round(p.y)*dims(n).w+Math.round(p.x);
 if(!stroke.seen.has(c)){stroke.seen.add(c);stroke.trail.push(c);}
}
// `water` is the depth of water in every cell, or null. With the same `scratch`
// every time, its big arrays are made once: a course's `bed` and `standing` then last until
// the next one, and beginCourse keeps a copy of what carving needs.
export function planCourse(line,heights,n,{width,follow,depth=autoDepth(width),sea,water=null,floor,ceiling,before=null,scratch={}}){
 const {w,h}=dims(n),size=w*h;
 if(line.length<2||lineLength(line)<SHORTEST)return null;
 if(scratch.carved?.length!==size)Object.assign(scratch,{carved:new Float32Array(size),reach:new Float32Array(size),none:new Float32Array(size),top:new Float32Array(size),standing:new Float32Array(size),seen:new Uint8Array(size)});
 const {carved,reach,none,top,standing}=scratch;
 for(let i=0;i<size;i++){const wet=water&&water[i]>WET;standing[i]=wet?heights[i]+water[i]:-Infinity;top[i]=wet?standing[i]:heights[i];}
 // From source to mouth, whichever way it was drawn: both ways make one river.
 const mouth=mouthOf(line,heights,n,{width,sea,water,before});
 const drawn=line.map(p=>({x:clamp(p.x,0,w-1),y:clamp(p.y,0,h-1)}));
 if(mouth==='start')drawn.reverse();
 const half=waterWidth(width)/2,wander=driftReach(width,follow);
 const raw=resample(uncross(resample(drawn,STEP)),STEP),base=smooth(raw,6);
 let points=wander>=1&&base.length>2?drift(raw,base,top,n,{reach:wander,half,depth,floor}):base;
 points=uncross(smooth(uncross(smooth(points,4)),2));
 const course={points,dabs:resample(points,courseStep(width)),mouth,width,depth,half,limit:depth+AMBER,standing,floor,ceiling,pool:null};
 // Carve a copy just as letting go will, and see how deep it went.
 carved.set(heights);reach.fill(0);
 const stroke={pre:heights,reach,standing,trail:[],seen:new Set};
 for(let i=0;i<course.dabs.length;i++)dabCourse(course,i,carved,none,n,stroke);
 creekRoute(stroke.trail,carved,n,creekOf(course));
 const cell=p=>Math.round(p.y)*w+Math.round(p.x);
 course.bed=p=>carved[cell(p)];
 course.points=points.map(p=>({...p,cut:heights[cell(p)]-carved[cell(p)]}));
 const end=cell(points.at(-1));
 if(standing[end]===-Infinity)course.pool=poolAt(end,carved,heights,standing,n,scratch);
 return course;
}
// What the river leaves when it is done (see creekRoute).
export const creekOf=course=>({diameter:course.width,depth:course.depth,standing:course.standing,floor:course.floor});
