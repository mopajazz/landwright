import {test} from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {planCourse,mouthOf,waterWidth,driftReach,autoDepth}=await import('../app/lw/river-course.mjs');

const n=128,sea=62;
const ground=f=>{const h=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)h[y*n+x]=f(x,y);return h;};
// Standing water up to `level` wherever `inside` says, as the water field holds it.
const standing=(h,level,inside=()=>true)=>{const d=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x;if(inside(x,y)&&h[i]<level)d[i]=level-h[i];}return d;};
const from=(a,b,step=3)=>{const c=Math.max(1,Math.round(Math.hypot(b.x-a.x,b.y-a.y)/step));return Array.from({length:c+1},(_,i)=>({x:a.x+(b.x-a.x)*i/c,y:a.y+(b.y-a.y)*i/c}));};
const plan=(h,line,more={})=>planCourse(line,h,n,{width:24,follow:25,sea,water:null,floor:20,ceiling:190,...more});
const away=(p,line)=>{let best=Infinity;for(let i=1;i<line.length;i++){const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy));}return best;};
const farthest=(course,line)=>Math.max(...course.points.map(p=>away(p,line)));
const crosses=points=>{const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 for(let i=1;i<points.length;i++)for(let j=i+2;j<points.length;j++){const [a,b,c,d]=[points[i-1],points[i],points[j-1],points[j]];
  if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)return true;}
 return false;};

// A valley that winds from high ground in the north down to the sea.
const floorAt=y=>64+16*Math.sin(y/15);
const valley=ground((x,y)=>Math.max(40,118-y*.5+26*(1-Math.exp(-(((x-floorAt(y))/18)**2)))+1.4*Math.sin(x/5)*Math.cos(y/6)));
const careless=Array.from({length:33},(_,i)=>{const y=12+i*3;return{x:64+9*Math.sin(y/15+.3),y};});
const hillside=ground((x,y)=>150-x*.3-y*.5);

test('the width of the water, the drift and the depth come from the two dials',()=>{
 assert.equal(waterWidth(24),14);assert.equal(waterWidth(4),2);assert.equal(waterWidth(120),32);
 assert.equal(driftReach(24,0),0);assert.equal(driftReach(24,25),14);assert.equal(driftReach(24,100),64);
 assert.ok(driftReach(24,10)>0&&driftReach(24,10)<14&&driftReach(24,60)>14&&driftReach(24,60)<64);
 assert.equal(autoDepth(24),1.5);assert.equal(autoDepth(4),.5);assert.equal(autoDepth(120),4);
});
test('a line makes the same river from either end',()=>{
 for(const [h,line] of [[hillside,from({x:20,y:20},{x:90,y:100})],[valley,careless]]){
  const one=plan(h,line),other=plan(h,[...line].reverse());
  assert.equal(one.points.length,other.points.length);
  one.points.forEach((p,i)=>assert.ok(Math.hypot(p.x-other.points[i].x,p.y-other.points[i].y)<1e-6&&Math.abs(p.cut-other.points[i].cut)<1e-6));
  assert.equal(one.mouth,'end');assert.equal(other.mouth,'start');
  const at=p=>h[Math.round(p.y)*n+Math.round(p.x)];
  assert.ok(at(one.points[0])>at(one.points.at(-1)),'from high ground to low');
 }
});
test('the sea is the mouth, whatever lies lower; otherwise the lower end is',()=>{
 // The sea in the west, and dry land behind it that lies below the sea.
 const low=ground(x=>x<30?50:x<60?90:55),water=standing(low,sea,x=>x<30);
 const line=from({x:15,y:64},{x:100,y:64});
 assert.equal(mouthOf(line,low,n,{width:24,sea,water}),'start');
 assert.equal(mouthOf([...line].reverse(),low,n,{width:24,sea,water}),'end');
 assert.equal(mouthOf(line,low,n,{width:24,sea,water:null}),'start');
 assert.equal(mouthOf(from({x:40,y:64},{x:100,y:64}),low,n,{width:24,sea,water}),'end');
});
// A lake 20 deep in the mountains, and a slope that leaves it.
const inLake=(x,y)=>Math.hypot(x-34,y-64)<18;
const tarn=ground((x,y)=>inLake(x,y)?100:x<56?122:122-(x-56)*.5),tarnWater=standing(tarn,120,inLake);
test('a lake counts at its surface, so a river can leave it',()=>{
 const line=from({x:34,y:64},{x:110,y:64});
 const out=plan(tarn,[...line].reverse(),{water:tarnWater});
 assert.ok(Math.hypot(out.points[0].x-34,out.points[0].y-64)<.01,'the source is in the lake');
 // Ground lower than the surface but higher than the bottom is still lower ground.
 assert.equal(mouthOf(line,tarn,n,{width:24,sea,water:tarnWater}),'end');
});
test('level ends: the one in water, then the last answer, then where the hand stopped',()=>{
 const pond=ground((x,y)=>Math.hypot(x-30,y-64)<16?74:80),water=standing(pond,79.6,(x,y)=>Math.hypot(x-30,y-64)<16);
 const line=from({x:30,y:64},{x:100,y:64}),opts={width:24,sea};
 assert.equal(mouthOf(line,pond,n,{...opts,water}),'start');
 const level=ground(()=>80);
 assert.equal(mouthOf(line,level,n,{...opts,water:null}),'end');
 assert.equal(mouthOf(line,level,n,{...opts,water:null,before:'start'}),'start');
 const step=d=>ground(x=>x<64?80:80-d);
 assert.equal(mouthOf(line,step(.9),n,{...opts,water:null,before:'start'}),'start','not yet');
 assert.equal(mouthOf(line,step(1.1),n,{...opts,water:null,before:'start'}),'end','now');
});
test('a small bump under one end does not decide',()=>{
 const h=ground((x,y)=>100-x*.1+(Math.hypot(x-110,y-64)<2.5?14:0));
 assert.equal(mouthOf(from({x:10,y:64},{x:110,y:64}),h,n,{width:24,sea,water:null}),'end');
});
test('the river stays near the line, and both ends stay put',()=>{
 for(const [h,line] of [[valley,careless],[hillside,from({x:20,y:20},{x:90,y:100})]])for(const width of [8,24,48]){
  const course=plan(h,line,{width});
  assert.ok(farthest(course,line)<=waterWidth(width)+1e-6,`${width}: ${farthest(course,line)}`);
  for(const follow of [0,25,60,100]){
   const c=plan(h,line,{width,follow}),[a,b]=[line[0],line.at(-1)];
   assert.ok(Math.hypot(c.points[0].x-a.x,c.points[0].y-a.y)<.01&&Math.hypot(c.points.at(-1).x-b.x,c.points.at(-1).y-b.y)<.01);
  }
  assert.ok(farthest(plan(h,line,{width,follow:0}),line)<2);
 }
});
test('it finds the floor of a valley beside the line, and the dial says from how far',()=>{
 const beside=off=>ground((x,y)=>130-y*.3+22*(1-Math.exp(-(((x-60-off)/12)**2))));
 // Starts and ends in the valley, and swings out to `off` blocks beside it.
 const swing=off=>Array.from({length:39},(_,i)=>({x:60+off-off*Math.sin(i/38*Math.PI),y:6+i*3})),middle=c=>c.points[c.points.length>>1].x;
 assert.ok(Math.abs(middle(plan(beside(12),swing(12)))-72)<4,`near: ${middle(plan(beside(12),swing(12)))}`);
 assert.ok(middle(plan(beside(45),swing(45)))<60+14+.1,'too far at 25%');
 assert.ok(Math.abs(middle(plan(beside(45),swing(45),{follow:100}))-105)<4,`far: ${middle(plan(beside(45),swing(45),{follow:100}))}`);
});
test('a plain hillside and level ground do not pull the river aside',()=>{
 for(const h of [hillside,ground(()=>80)])for(const follow of [25,100]){
  const line=from({x:20,y:30},{x:110,y:60});
  assert.ok(farthest(plan(h,line,{follow}),line)<1.5,`${follow}: ${farthest(plan(h,line,{follow}),line)}`);
 }
});
test('a bend drawn on purpose survives',()=>{
 const line=Array.from({length:40},(_,i)=>({x:14+i*2.5,y:64+20*Math.sin(i/5)}));
 const sides=points=>Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y));
 assert.ok(farthest(plan(ground(()=>80),line),line)<2&&line.every(p=>away(p,plan(ground(()=>80),line).points)<2),'on level ground it is the line');
 const course=plan(hillside,line);// up and down a steep slope, it may cut the corners a little
 assert.ok(sides(course.points)>.75*sides(line),`${sides(course.points)} of ${sides(line)}`);
});
test('the river never crosses itself',()=>{
 const eight=Array.from({length:60},(_,i)=>{const t=i/59*Math.PI*1.9+.4;return{x:64+40*Math.sin(t),y:64+34*Math.sin(2*t)};});
 const hairpin=[...from({x:20,y:60},{x:100,y:60}),...from({x:101,y:66},{x:20,y:72})];
 const scribble=Array.from({length:90},(_,i)=>({x:30+i*.7+14*Math.sin(i*.9),y:64+22*Math.sin(i*.55)}));
 for(const line of [eight,hairpin,scribble])for(const h of [valley,hillside])for(const follow of [0,25,100]){
  const course=plan(h,line,{follow});
  assert.ok(course.points.length>1);assert.equal(crosses(course.points),false);
 }
});
test('a careless line through a valley needs little digging, whichever way it was drawn',()=>{
 const deepest=course=>Math.max(...course.points.map(p=>p.cut));
 const near=plan(valley,[...careless].reverse()),exact=plan(valley,careless,{follow:0});
 assert.ok(deepest(near)<12,`${deepest(near)}`);
 assert.ok(deepest(near)<=deepest(exact)+.5,'no worse than the line itself');
});
test('ridges are cut, whatever their height, and the bed never rises',()=>{
 const ridge=ground((x,y)=>100-x*.08+60*Math.exp(-(((x-64)/10)**2)));
 const line=from({x:8,y:64},{x:120,y:64}),course=plan(ridge,line,{follow:0});
 let low=Infinity;
 for(const p of course.points){const bed=course.bed(p);assert.ok(bed<=low+.15,`${p.x}: ${bed} after ${low}`);low=Math.min(low,bed);}
 assert.ok(Math.max(...course.points.map(p=>p.cut))>50);
 assert.ok(course.points.filter(p=>p.cut>course.limit).length>10,'and it shows');
});
test('a river that crosses or leaves a lake does not dig as deep as the lake',()=>{
 const line=from({x:34,y:64},{x:110,y:64}),out=plan(tarn,line,{water:tarnWater,follow:0});
 for(const p of out.points)if(p.x>56)assert.ok(p.cut<=out.depth+6,`${p.x}: ${p.cut}`);
 const h=ground((x,y)=>Math.hypot(x-64,y-64)<20?84:110-x*.06),water=standing(h,105,(x,y)=>Math.hypot(x-64,y-64)<20);
 const through=plan(h,from({x:10,y:64},{x:118,y:64}),{water,follow:0});
 for(const p of through.points)if(p.x>88)assert.ok(p.cut<=through.depth+6,`${p.x}: ${p.cut}`);
});
test('the seabed floor holds',()=>{
 const h=ground(x=>30-x*.05),course=plan(h,from({x:8,y:64},{x:120,y:64}),{floor:24});
 for(const p of course.points)assert.ok(course.bed(p)>=24-1e-6);
});
test('a pool shows where the river ends in a hollow, and only there',()=>{
 const bowl=(x,y)=>Math.hypot(x-90,y-64)<16;
 const h=ground((x,y)=>{const d=Math.hypot(x-90,y-64);return d<20?84+d*.6:110-x*.1;});
 const course=plan(h,from({x:12,y:64},{x:90,y:64}));
 assert.ok(course.pool,'a lake will form');
 assert.ok(course.pool.cells.includes(64*n+90)&&course.pool.cells.length>200);
 assert.ok([...course.pool.cells].every(i=>Math.hypot(i%n-90,Math.floor(i/n)-64)<24||Math.abs(Math.floor(i/n)-64)<14));
 assert.equal(plan(h,from({x:12,y:64},{x:90,y:64}),{water:standing(h,95,bowl)}).pool,null,'there is a lake already');
 const coast=ground(x=>110-x*.6);
 assert.equal(plan(coast,from({x:10,y:64},{x:110,y:64}),{water:standing(coast,sea)}).pool,null,'to the sea');
 assert.equal(plan(ground(()=>80),from({x:20,y:64},{x:100,y:64})).pool,null,'level ground');
});
test('a tap and a very short line are no river; wide and tall maps work too',()=>{
 assert.equal(plan(hillside,[{x:20,y:20}]),null);
 assert.equal(plan(hillside,from({x:20,y:20},{x:23,y:20},1)),null);
 assert.ok(plan(hillside,from({x:20,y:20},{x:25,y:20},1)));
 const size={w:160,h:96},h=new Float32Array(160*96);for(let i=0;i<h.length;i++)h[i]=120-(i%160)*.3;
 const course=planCourse(from({x:150,y:90},{x:10,y:88}),h,size,{width:24,follow:25,sea,water:null,floor:20,ceiling:190});
 assert.equal(course.mouth,'start');assert.ok(course.points.every(p=>p.x>=0&&p.y>=0&&p.x<=159&&p.y<=95));
});
test('planning leaves the ground and the line alone',()=>{
 const h=valley.slice(),line=careless.map(p=>({...p})),scratch={};
 const first=plan(h,line,{scratch}),again=plan(h,line,{scratch});
 assert.deepEqual(h,valley);assert.deepEqual(line,careless);
 assert.deepEqual(first.points,again.points);
});
