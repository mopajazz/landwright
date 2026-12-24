import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {BRUSHES,brushShape,carryOver}=await import('../app/lw/pocket-brushes.mjs');
const KINDS=BRUSHES.map(([id])=>id),ROUND_AND_SQUARE=[false,true];
// Every cell a brush can reach, as {x, y, d, w}: where, how far out (1 is the edge), how strongly.
function marks(kind,{r=12,square=false,relief=false,cx=128,cy=128}={}){
  const at=brushShape({kind,square},r,relief),cells=[];
  for(let y=Math.floor(cy-r-1);y<=cy+r+1;y++)for(let x=Math.floor(cx-r-1);x<=cx+r+1;x++){
    const dx=x-cx,dy=y-cy,d=(square?Math.max(Math.abs(dx),Math.abs(dy)):Math.hypot(dx,dy))/r;
    cells.push({x,y,d,w:at(x,y,dx,dy)});
  }
  return cells;
}
const along=(kind,r,relief)=>{const at=brushShape({kind},r,relief);return d=>at(128+d*r,128,d*r,0)};

test('there are four brushes, named and in this order',()=>{
  assert.deepEqual(BRUSHES.map(([,name])=>name),['Soft','Sharp','Rough','Scattered']);
});
test('every brush acts inside its outline only, and really does act there',()=>{
  for(const kind of KINDS)for(const square of ROUND_AND_SQUARE)for(const relief of [false,true])for(const r of [2,3.5,12,60]){
    const cells=marks(kind,{r,square,relief}),what=`${kind} ${r} square ${square} relief ${relief}`;
    for(const {d,w} of cells){assert.ok(w>=0&&w<=1,`${what}: ${w}`);if(d>=1)assert.equal(w,0,what)}
    if(r>=12)assert.ok(Math.max(...cells.map(c=>c.w))>=.5,`${what} hardly acts`);
  }
});
test('Soft raises a hill: it falls away steadily from the middle',()=>{
  const at=along('soft',24,true);
  for(let d=.05;d<1;d+=.05)assert.ok(at(d)<=at(d-.05),`rises at ${d}`);
  assert.ok(at(0)>.99);assert.ok(at(.7)<.5,`still ${at(.7)} most of the way out`);
});
test('Sharp is level right up to its edge, and the edge itself is not a staircase',()=>{
  for(const relief of [false,true])assert.equal(along('sharp',12,relief)(.8),1);
  const edge=marks('sharp',{r:11.6}).filter(c=>c.d<1&&c.d>1-1/11.6);
  assert.ok(edge.filter(c=>c.w>.05&&c.w<.95).length>edge.length*.8,'the last cell is partly covered');
});
test('Rough is different in different places, and the same whenever it returns to one',()=>{
  const seen=(cx,cy,relief)=>marks('rough',{cx,cy,relief}).map(c=>c.w);
  for(const relief of [false,true]){
    assert.deepEqual(seen(90,70,relief),seen(90,70,relief));
    const a=seen(90,70,relief),b=seen(150,170,relief),differ=a.filter((w,i)=>Math.abs(w-b[i])>.2).length;
    assert.ok(differ>a.length*.05,`only ${differ} of ${a.length} cells differ`);
  }
});
test('Rough paint is solid inside, with an edge that wanders',()=>{
  const at=brushShape({kind:'rough'},24),edge=[];
  for(let a=0;a<360;a+=10){
    const u=Math.cos(a*Math.PI/180),v=Math.sin(a*Math.PI/180);let d=0;
    while(d<1&&at(128+u*d*24,128+v*d*24,u*d*24,v*d*24)>.5)d+=.02;
    edge.push(d);
  }
  assert.ok(Math.min(...edge)>.3,`a hole near the middle: ${Math.min(...edge)}`);
  assert.ok(Math.max(...edge)-Math.min(...edge)>.2,'the edge is nearly round');
});
test('Scattered makes patches with bare ground between them, not single specks',()=>{
  for(const relief of [false,true])for(const r of [12,24]){
    let on=0,alone=0,all=0;
    for(let cy=40;cy<220;cy+=30)for(let cx=40;cx<220;cx+=30){
      const cells=marks('scattered',{r,cx,cy,relief}).filter(c=>c.d<1),marked=new Set(cells.filter(c=>c.w>.03).map(c=>c.x+','+c.y));
      all+=cells.length;on+=marked.size;
      for(const k of marked){const [x,y]=k.split(',').map(Number);if(![[1,0],[-1,0],[0,1],[0,-1]].some(([u,v])=>marked.has((x+u)+','+(y+v))))alone++}
    }
    assert.ok(on/all>.12&&on/all<.5,`covers ${(on/all).toFixed(2)}`);
    assert.ok(alone<on/50,`${alone} of ${on} stand alone`);
  }
});
test('a tap with Scattered leaves something, even with a small brush',()=>{
  for(const [r,allowed] of [[2,.06],[4,.02],[8,.005]]){
    let taps=0,nothing=0;
    for(let cy=20;cy<236;cy+=9)for(let cx=20;cx<236;cx+=9){taps++;if(Math.max(...marks('scattered',{r,cx,cy}).map(c=>c.w))<.25)nothing++}
    assert.ok(nothing<=taps*allowed,`size ${2*r}: ${nothing} of ${taps} taps did nothing`);
  }
});
test('settings from the seven old brushes carry over',()=>{
  const now=tip=>{const {kind,square=false,straight=false,size}=carryOver({tip,size:30});assert.equal(size,30);return [kind,square,straight]};
  assert.deepEqual(now('soft'),['soft',false,false]);
  assert.deepEqual(now('hard'),['sharp',false,false]);
  assert.deepEqual(now('soft-square'),['soft',true,false]);
  assert.deepEqual(now('hard-square'),['sharp',true,false]);
  assert.deepEqual(now('grain'),['scattered',false,false]);
  assert.deepEqual(now('coast'),['rough',false,false]);
  assert.deepEqual(now('line'),['soft',false,true]);
  assert.ok(!('tip' in carryOver({tip:'hard'})),'the old name is gone, so it carries over once');
});
test('settings that are already new, damaged or missing are safe',()=>{
  const mine={kind:'rough',square:true,straight:true,size:8};
  assert.deepEqual(carryOver({...mine}),mine);
  assert.equal(carryOver({tip:'toString'}).kind,'soft');assert.equal(carryOver({kind:'fluffy'}).kind,'soft');
  for(const broken of [null,undefined,7,'soft',[]])assert.equal(typeof carryOver(broken),'object');
  assert.ok(brushShape({kind:'fluffy'},12)(128,128,0,0)>.5,'an unknown brush draws as Soft');
});
