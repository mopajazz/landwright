import {dims} from 'lw/grid.mjs';
// River wand: draw a river and watch it carve. A stroke lowers the ground a
// little under the brush, grades it downhill and releases water; the water
// field and erosion.mjs do the rest (the water runs, cuts its bed and drops
// sediment where it slows). Everything here works on the
// authoritative bed and the poured-water depth field; nothing is derived-only.
import {heightStroke} from 'lw/terrain.mjs';

// Every River stroke releases the same small amount of water: enough to show
// which way the channel runs, never enough to flood a meadow. More water is a
// deliberate act with the droplet.
export const WAND_DEFAULTS={depth:1.5,water:15},STROKE_WATER=WAND_DEFAULTS.water,GORGE=16;

// One dab: carve under the brush (bounded per stroke, like Lower) and add water
// at the center. `stroke` holds {pre, reach} for the whole gesture, and may hold
// `standing`, the surface of the water that was there, per cell (-Infinity where
// it was dry). `limit` is how far below the ground the grading may cut.
export function wandDab(heights,water,n,cx,cy,r,{depth=WAND_DEFAULTS.depth,flow=WAND_DEFAULTS.water,stroke,floor,ceiling,preset='soft',limit=Math.max(GORGE,depth*8)}){const{w:gw,h:gh}=dims(n);
 heightStroke(heights,n,cx,cy,r,{dir:-1,budget:depth,pre:stroke.pre,reach:stroke.reach,floor,ceiling,preset});
 const x=Math.round(cx),y=Math.round(cy);if(x<0||y<0||x>=gw||y>=gh)return;
 // A drawn river cuts through rises up to GORGE below the ground, so water
 // follows the line instead of turning aside at a ridge (the user prefers too
 // much carving to a gap the water will not cross).
 gradeChannel(heights,n,x,y,r,stroke,{floor,limit,depth});
 // water scales with brush area so wide strokes are not starved
 water[y*gw+x]+=flow/100*.35*Math.max(1,r*.5);
}

// Keep the drawn channel running downhill along the stroke: each new point's
// bed is held a little below the previous one, cutting through rises (at most
// `limit` below the ground there before the stroke), so the water follows the
// line you drew instead of spilling over the lower bank. Cuts are feathered
// across the channel so the sides stay smooth. Through standing water the bed
// counts from its surface: a river that leaves a lake must not be dug as deep as
// the lake.
export const GRADE_DROP=.08;
const through=(bed,standing,c,depth)=>standing?Math.max(bed,standing[c]-depth):bed;
function gradeChannel(heights,n,x,y,r,stroke,{floor=0,limit=6,depth=0}){const{w:gw,h:gh}=dims(n);
 const c=y*gw+x,inner=Math.max(1.5,r*.55);
 // grade only as the stroke moves on; holding still must not dig a pit
 if(stroke.lastCell!==undefined&&Math.hypot(x-stroke.lastCell%gw,y-Math.floor(stroke.lastCell/gw))<1)return;
 if(stroke.lastBed!==undefined){
  const target=Math.max(floor,stroke.pre[c]-limit,stroke.lastBed-GRADE_DROP);
  if(heights[c]>target)for(let yy=Math.max(0,Math.floor(y-inner));yy<=Math.min(gh-1,Math.ceil(y+inner));yy++)for(let xx=Math.max(0,Math.floor(x-inner));xx<=Math.min(gw-1,Math.ceil(x+inner));xx++){
   const d=Math.hypot(xx-x,yy-y)/inner;if(d>1)continue;const i=yy*gw+xx,goal=target+(heights[c]-target)*d*d;if(heights[i]>goal)heights[i]=Math.max(floor,goal);}
 }
 const bed=through(heights[c],stroke.standing,c,depth);
 stroke.lastBed=bed>heights[c]&&stroke.lastBed!==undefined?Math.min(stroke.lastBed,bed):bed;stroke.lastCell=c;
}

// While a stroke is held, the whole drawn trail stays wet so the channel fills
// as you draw and erosion works along all of it, not only under the cursor.
// `add(cell, amount)` puts water into the world's water field; `scale` adjusts
// for how often the caller ticks (1 = every 90 ms).
export function feedTrail(add,trail,flow,scale=1){if(!trail.length)return;const each=flow/100*.10*scale/trail.length;for(const i of trail)add(i,each);}
// A short-lived spring keeps a stroke flowing after release. A reopened world
// replays each spring's full supply, because water itself is not saved.
export const springSupply=rate=>rate/50;
export function feedSprings(add,springs,scale=1){
 let fed=false;
 for(const spring of springs){
  const dose=Math.min(spring.remaining,spring.rate/100*.025*scale);
  if(dose<=0)continue;
  add(spring.cell,dose);
  spring.remaining-=dose;
  fed=true;
 }
 return fed;
}
// Shift + River: dry an area. Removes springs and standing water under the brush.
export function dryArea(water,springs,n,cx,cy,r){const{w:gw,h:gh}=dims(n);const r2=r*r;for(let y=Math.max(0,Math.floor(cy-r));y<=Math.min(gh-1,Math.ceil(cy+r));y++)for(let x=Math.max(0,Math.floor(cx-r));x<=Math.min(gw-1,Math.ceil(cx+r));x++)if((x-cx)**2+(y-cy)**2<=r2)water[y*gw+x]=0;
 return springs.filter(({cell})=>((cell%gw)-cx)**2+(Math.floor(cell/gw)-cy)**2>r2);}


// The creek a stroke leaves behind: its trail becomes a river route record
// (the same kind older maps use) whose water sits CREEK_FILL above the carved
// bed and never rises downstream. Static water shows the course; it cannot
// spread, so one pass never floods.
// Extra flow comes from the droplet.
export const CREEK_FILL=.35,TRIM_LIMIT=16;
function trimDisc(h,n,x,y,r,bed){const{w:gw,h:gh}=dims(n);for(let yy=Math.max(0,Math.floor(y-r));yy<=Math.min(gh-1,Math.ceil(y+r));yy++)for(let xx=Math.max(0,Math.floor(x-r));xx<=Math.min(gw-1,Math.ceil(x+r));xx++){const d=Math.hypot(xx-x,yy-y)/r;if(d>1)continue;const i=yy*gw+xx,goal=bed+(h[i]-bed)*d*d;if(h[i]>goal)h[i]=goal;}}
// Banks: flowing water leaves a channel wherever a bank is lower than its bed,
// so keep the drawn line's center CREEK_BANK below the lower of the two banks
// (sampled across the stroke, just outside the creek's width) and running
// downhill along the stroke. Bounded by TRIM_LIMIT; part of the stroke's undo.
export const CREEK_BANK=.4;
export function containChannel(trail,heights,n,half,{standing=null,depth=0,floor=0}={}){const{w:gw,h:gh}=dims(n);
 const at=(x,y)=>{const i=Math.max(0,Math.min(gh-1,Math.round(y)))*gw+Math.max(0,Math.min(gw-1,Math.round(x)));return through(heights[i],standing,i,0);};
 let prev=Infinity;
 for(let k=0;k<trail.length;k++){
  const c=trail[k],x=c%gw,y=Math.floor(c/gw),a=trail[Math.max(0,k-2)],b=trail[Math.min(trail.length-1,k+2)];
  let dx=b%gw-a%gw,dy=Math.floor(b/gw)-Math.floor(a/gw);const len=Math.hypot(dx,dy)||1;dx/=len;dy/=len;
  const reach=half+1.5,bank=Math.min(at(x-dy*reach,y+dx*reach),at(x+dy*reach,y-dx*reach));
  const want=Math.max(floor,Math.min(bank-CREEK_BANK,prev-.02));
  if(heights[c]>want&&heights[c]-want<=TRIM_LIMIT)trimDisc(heights,n,x,y,Math.max(1,half*.75),want);
  prev=Math.min(prev,through(heights[c],standing,c,depth));
 }
}
export function creekRoute(trail,heights,n,{diameter=8,depth=1.5,standing=null,floor=0}={}){const{w:gw,h:gh}=dims(n);
 if(trail.length<3)return null;const points=[];let level=Infinity;
 // Trim bumps so the creek is continuous: where the bed rises above the water
 // arriving from upstream (a scour upstream or settled sediment), lower the
 // channel's center to just under that water, feathered across the creek's
 // width and by at most TRIM_LIMIT. Part of the same stroke for undo.
 const half=Math.max(1,Math.min(16,Math.round(diameter*.6))/2);
 containChannel(trail,heights,n,half,{standing,depth,floor});
 for(const c of trail){const x=c%gw,y=Math.floor(c/gw);
  if(level<Infinity&&heights[c]+CREEK_FILL>level){const want=Math.max(floor,level-CREEK_FILL-.02);if(heights[c]-want<=TRIM_LIMIT)trimDisc(heights,n,x,y,half,want);}
  level=Math.min(level,through(heights[c]+CREEK_FILL,standing,c,0));
  if(points.length&&Math.hypot(x-points.at(-1).x,y-points.at(-1).y)<1.5)continue;// thin the trail; `level` keeps falling for later points
  points.push({x,y,level:Math.max(0,Math.min(255,level))});}
 for(let i=1;i<points.length;i++)points[i].level=Math.min(points[i].level,points[i-1].level);
 if(points.length<2)return null;
 const every=Math.ceil(points.length/4096),sampled=every>1?points.filter((p,i)=>i%every===0||i===points.length-1):points;
 return {type:'river',width:Math.max(2,Math.min(32,Math.round(diameter*.6))),opacity:1,depth:Math.max(1,Math.min(16,depth)),points:sampled};}
