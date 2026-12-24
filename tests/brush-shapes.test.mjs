import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {sweepRidge}=await import('../app/lw/sculpt.mjs');
const {brushWeight,scaledStrength,strengthStroke}=await import('./support/earlier-brushes.mjs');
const {BRUSHES,brushOutline,brushPatches,brushShape,carryOver,drift,flattenGround,raiseGround,smoothGround,SOFT,sweep}=await import('../app/lw/brush-shapes.mjs');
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

// What the brushes do to the ground. A step is one unit of height.
const N=256,cell=(x,y)=>y*N+x,flat=(h=84)=>new Float32Array(N*N).fill(h),MIDDLE={x:128,y:128};
const STEEPEST=2.5/.325+.1; // about 68 degrees
const raise=(a,p,r,more)=>raiseGround(a,N,p,r,{brush:{kind:'soft'},push:45,floor:20,ceiling:190,...more});
// Holding a brush down adds six dabs a second, at the default strength of 45.
function hold(kind,{r=12,seconds=1,p=MIDDLE,...more}={}){
  const a=flat(),pre=a.slice();
  for(let t=0;t<seconds*60;t++)raise(a,p,r,{brush:{kind},push:4.5,pre,from:null,...more});
  return a;
}
function drag(kind,r,seconds){
  const a=flat(),pre=a.slice(),frames=seconds*60;
  for(let t=0;t<=frames;t++)raise(a,{x:98+60*t/frames,y:128},r,{brush:{kind},push:4.5,pre,from:null});
  return a[cell(128,128)]-84;
}
// The largest drop between neighbours anywhere the ground was changed.
function steepest(a,x0=1,y0=1,x1=N-2,y1=N-2){
  let most=0;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const h=a[cell(x,y)];most=Math.max(most,Math.abs(h-a[cell(x+1,y)]),Math.abs(h-a[cell(x,y+1)]))}
  return most;
}

test('holding Soft makes a hill and holding Sharp makes a flat top with cliffs',()=>{
  const soft=hold('soft'),sharp=hold('sharp'),up=(a,d)=>a[cell(128+Math.round(12*d),128)]-84;
  assert.ok(up(soft,.5)>.4*up(soft,0)&&up(soft,.5)<.9*up(soft,0),`half way out it is ${up(soft,.5)} of ${up(soft,0)}`);
  assert.ok(up(sharp,.6)>.98*up(sharp,0),'level most of the way');
  assert.equal(up(soft,1),0);assert.equal(up(sharp,1),0);
});
// One stroke just as Pocket draws it, with either set of brushes: first what the
// pointer passes, then what this frame adds. Returns how high it built.
function rise(dab,r,seconds,length,soft,y=128){
  const a=new Float32Array(N*N).fill(100),pre=a.slice(),stroke={r},frames=Math.round(seconds*30),at=t=>({x:128-length/2+length*t,y});
  const stamp=(p,amount=1,from=p)=>dab(a,p,r,amount,from,pre);
  let last=at(0);
  if(!soft)stamp(last);
  for(let f=1;f<=frames;f++){
    const q=at(f/frames),n=Math.max(1,Math.ceil((q.x-last.x)/Math.max(1,r*.25)));
    if(length&&soft)sweepRidge(stroke,last,q,stamp);else if(length)stamp(q,1,last);
    for(let j=1;j<=n;j++)stamp({x:last.x+(q.x-last.x)*j/n,y},.2/n,null);
    last=q;
  }
  return a.reduce((m,h)=>Math.max(m,h),0)-100;
}
test('Raise is at least as strong as it was, at any size, pressed or dragged',()=>{
  // Rough is higher in some places than in others, so it is judged by the average of a few.
  for(const [preset,kind] of [['soft','soft'],['hard','sharp'],['coast','rough']])for(const r of [4,8,12,17,30,60])for(const [seconds,length] of r>30?[[1,0],[1.5,60]]:[[1,0],[1,20],[2.2,28],[.4,60],[4,60]]){
    const soft=kind==='soft',places=kind==='rough'?[78,128,178]:[128];
    const mean=dab=>places.reduce((sum,y)=>sum+rise(dab,r,seconds,length,soft,y),0)/places.length;
    const was=mean((a,p,r,amount,from,pre)=>strengthStroke(a,N,p.x,p.y,r,{dir:1,strength:scaledStrength(45,r,amount),from,pre,floor:0,ceiling:1000,preset}));
    const now=mean((a,p,r,amount,from,pre)=>raiseGround(a,N,p,r,{brush:{kind},push:45*amount,pre,floor:0,ceiling:1000,from,taper:soft}));
    assert.ok(now>was*.97,`${kind} size ${2*r}, ${seconds} s over ${length} cells: ${now.toFixed(1)}, it was ${was.toFixed(1)}`);
  }
});
test('a small brush leaves a real mark: a smaller hill, not a scratch',()=>{
  const small=drag('soft',4,4),middle=drag('soft',12,4);
  assert.ok(small>5,`size 8 rose ${small}`);assert.ok(middle<small*4.5,`size 24 rose ${middle}, size 8 only ${small}`);
});
test('Lower digs exactly what Raise builds',()=>{
  for(const [kind] of BRUSHES){const up=hold(kind),down=hold(kind,{dir:-1});for(let i=0;i<up.length;i++)assert.ok(Math.abs(up[i]+down[i]-168)<1e-3,kind)}
});
test('no brush passes the height limits, however long it is held',()=>{
  for(const [kind] of BRUSHES)for(const dir of [1,-1]){
    const a=hold(kind,{r:40,seconds:20,dir}),most=a.reduce((m,h)=>Math.max(m,h),0),least=a.reduce((m,h)=>Math.min(m,h),255);
    assert.ok(most<=190&&least>=20,`${kind} reached ${least} to ${most}`);
    // Scattered's outcrops are too narrow to get that high without becoming needles.
    if(kind!=='scattered')assert.ok(dir>0?most>185:least<25,`${kind} only reached ${dir>0?most:least}`);
  }
});
test('no brush makes needles',()=>{
  for(const [kind] of BRUSHES)for(const r of [2,5,12,30])assert.ok(steepest(hold(kind,{r,seconds:3}))<=STEEPEST,`${kind} size ${2*r}: ${steepest(hold(kind,{r,seconds:3}))}`);
});
test('a tall straight wall laid at once is as steep on one side as on the other',()=>{
  for(const [kind] of BRUSHES)for(const [from,to] of [[{x:108,y:128},{x:148,y:128}],[{x:110,y:104},{x:146,y:152}],[{x:150,y:110},{x:110,y:146}]]){
    const a=flat();raise(a,to,12,{brush:{kind},push:450,pre:a.slice(),from});
    assert.ok(steepest(a)<=STEEPEST,`${kind}: ${steepest(a)}`);
  }
  const a=flat();raise(a,{x:148,y:128},12,{brush:{kind:'sharp'},push:450,pre:a.slice(),from:{x:108,y:128}});
  for(let k=1;k<13;k++)assert.ok(Math.abs(a[cell(128,128-k)]-a[cell(128,128+k)])<.01,`${k} from the middle: ${a[cell(128,128-k)]} and ${a[cell(128,128+k)]}`);
  assert.ok(a[cell(128,128)]-84>35,'and it is tall');
});
test('cliffs that were already there stay as they were',()=>{
  const a=flat();for(let y=0;y<N;y++)for(let x=128;x<N;x++)a[cell(x,y)]=150;
  const pre=a.slice();raise(a,{x:122,y:128},8,{pre,from:null});
  for(let i=0;i<a.length;i++)assert.ok(a[i]>=pre[i]);
});
test('drawing over the same ground in one sweep adds nothing the second time',()=>{
  const a=flat(),pre=a.slice(),go=()=>raise(a,{x:150,y:128},12,{pre,from:{x:106,y:128}});
  go();const once=a.slice();go();assert.deepEqual(a,once);
});

// Lumps about 7 cells across: broad enough that a short-sighted Smooth misses them.
const bumpy=()=>Float32Array.from({length:N*N},(_,i)=>84+20*(drift(i%N/7,Math.floor(i/N)/7)-.5));
// How far the ground strays from its own surroundings, along the way of the brush.
function bumps(a,half){
  let sum=0,count=0;
  for(let y=128-half;y<=128+half;y++)for(let x=90;x<=166;x++){let near=0;for(let v=-8;v<=8;v++)for(let u=-8;u<=8;u++)near+=a[cell(x+u,y+v)];sum+=Math.abs(a[cell(x,y)]-near/289);count++}
  return sum/count;
}
function onePass(r,dab){
  const a=bumpy(),half=Math.min(6,Math.floor(r/2));
  for(let x=60;x<=196;x+=Math.min(3,r*.6))dab(a,{x,y:128});
  return bumps(a,half)/bumps(bumpy(),half);
}
const smoothPass=r=>onePass(r,(a,p)=>smoothGround(a,N,p,r,{push:45}));
test('one pass of Smooth shows, and a bigger brush smooths more',()=>{
  assert.ok(smoothPass(12)<.85,`size 24 leaves ${smoothPass(12)}`);
  assert.ok(smoothPass(30)<.4,`size 60 leaves ${smoothPass(30)}`);
  assert.ok(smoothPass(30)<smoothPass(12)&&smoothPass(12)<smoothPass(5));
});
test('a small Smooth and a small Flatten still do something in one pass',()=>{
  // Small enough to touch up a detail, so judged on small lumps.
  const lumps=()=>Float32Array.from({length:N*N},(_,i)=>84+20*(drift(i%N/3,Math.floor(i/N)/3)-.5)),a=lumps(),b=lumps();
  for(let x=60;x<=196;x+=2.4){smoothGround(a,N,{x,y:128},4,{push:45});flattenGround(b,N,{x,y:128},4,{brush:{kind:'soft'},push:45,target:84})}
  const along=(h,off)=>{let sum=0;for(let x=90;x<=166;x++)sum+=Math.abs(off(h,x));return sum},before=lumps();
  const rough=h=>along(h,(h,x)=>h[cell(x,128)]-(h[cell(x-1,128)]+h[cell(x+1,128)])/2),stray=h=>along(h,(h,x)=>h[cell(x,128)]-84);
  assert.ok(rough(a)<.8*rough(before),`Smooth leaves ${rough(a)/rough(before)}`);
  assert.ok(stray(b)<.88*stray(before),`Flatten leaves ${stray(b)/stray(before)}`);
});
test('Smooth keeps its soft edge, however long it is held in a straight line',()=>{
  // On ground that curves everywhere, what Smooth took away should fade out towards the rim.
  const curved=()=>Float32Array.from({length:N*N},(_,i)=>90+.02*((i%N)-128)**2),a=curved(),was=curved(),r=24;
  smoothGround(a,N,{x:128,y:160},r,{push:45*16*60,from:{x:128,y:96}});
  const change=d=>Math.abs(a[cell(128+d,128)]-was[cell(128+d,128)]);
  assert.ok(change(0)>.5,`the middle moved ${change(0)}`);
  assert.ok(change(r-1)<.12*change(0)&&change(r-3)<.4*change(0),`3 cells from the rim it moved ${change(r-3)}, 1 cell from it ${change(r-1)}`);
});
test('Smooth leaves level ground and the average height alone',()=>{
  const a=flat();smoothGround(a,N,MIDDLE,30,{push:45});for(const h of a)assert.ok(Math.abs(h-84)<1e-3);
});
test('Flatten brings the ground to its height, with the edge of the brush in hand',()=>{
  const level=kind=>{const a=bumpy();for(let k=0;k<200;k++)flattenGround(a,N,MIDDLE,12,{brush:{kind},push:45,target:90});return a};
  for(const kind of ['soft','sharp','rough'])assert.ok(Math.abs(level(kind)[cell(128,128)]-90)<.05,kind);
  const before=bumpy(),after=level('scattered');let kept=0,moved=0;
  for(let y=118;y<=138;y++)for(let x=118;x<=138;x++)Math.abs(after[cell(x,y)]-before[cell(x,y)])<.01?kept++:moved++;
  assert.ok(kept>40&&moved>40,`Scattered kept ${kept} and moved ${moved}`);
});
test('Flatten can leave the edge of the map alone',()=>{
  const run=edges=>{const a=flat();for(let k=0;k<40;k++)flattenGround(a,N,{x:4,y:128},12,{brush:{kind:'sharp'},push:45,target:120,edges});return a};
  assert.equal(run(true)[cell(0,128)],84);assert.ok(run(false)[cell(0,128)]>100);
});
test('every brush is safe at the corners of the map and past them',()=>{
  for(const [kind] of BRUSHES)for(const square of ROUND_AND_SQUARE)for(const r of [2,12,60])for(const p of [{x:0,y:0},{x:255,y:255},{x:-1.4,y:256.2},{x:255.7,y:.3}]){
    const a=bumpy(),brush={kind,square},pre=a.slice();
    raise(a,p,r,{brush,pre,from:null});raise(a,p,r,{brush,pre,from:{x:128,y:128}});raise(a,p,r,{brush,pre,dir:-1,from:null});
    smoothGround(a,N,p,r,{push:45});flattenGround(a,N,p,r,{brush,push:45,target:80});flattenGround(a,N,p,r,{brush,push:45,target:80,edges:true});
    assert.equal(a.length,N*N);assert.ok(a.every(h=>h>=0&&h<=255),`${kind} ${r} at ${p.x}, ${p.y}`);
  }
});
// Everything the tools do in one sweep, compared with many dabs along the way.
const A={x:70.3,y:92.6},B={x:171.8,y:149.1};
test('one sweep covers just what the brush would cover on its way',()=>{
  for(const [kind] of BRUSHES)for(const square of [false,true])for(const r of [3,14]){
    const brush={kind,square},weigh=brushShape(brush,r),along=new Float32Array(N*N),swept=new Float32Array(N*N);
    // Close enough together that the dabs miss next to nothing between them.
    for(let t=0,step=r/200/Math.hypot(B.x-A.x,B.y-A.y);t<=1;t+=step){
      const px=A.x+(B.x-A.x)*t,py=A.y+(B.y-A.y)*t;
      for(let y=Math.floor(py-r);y<=py+r;y++)for(let x=Math.floor(px-r);x<=px+r;x++)along[cell(x,y)]=Math.max(along[cell(x,y)],weigh(x,y,x-px,y-py));
    }
    sweep(N,A,B,r,brush,(i,w)=>{swept[i]=w});
    let worst=0;
    for(let i=0;i<swept.length;i++)worst=Math.max(worst,Math.abs(swept[i]-along[i]));
    assert.ok(worst<.06,`${kind} square ${square} size ${2*r} is off by ${worst}`);
  }
});
// Heights at points spaced along the line from A to B, clear of its ends.
function onLine(a,count=30){
  return Array.from({length:count},(_,k)=>{const t=.15+.7*k/(count-1);return a[cell(Math.round(A.x+(B.x-A.x)*t),Math.round(A.y+(B.y-A.y)*t))]});
}
test('Flatten in a straight line is even all along, and about as strong as a pass by hand',()=>{
  const line=new Float32Array(N*N).fill(100),hand=line.slice(),d=Math.hypot(B.x-A.x,B.y-A.y);
  flattenGround(line,N,B,12,{brush:{kind:'soft'},push:45*8,target:80,from:A});
  for(let t=0;t<=d;t+=3)flattenGround(hand,N,{x:A.x+(B.x-A.x)*t/d,y:A.y+(B.y-A.y)*t/d},12,{brush:{kind:'soft'},push:45,target:80});
  const heights=onLine(line),byHand=onLine(hand),mean=v=>v.reduce((x,y)=>x+y,0)/v.length;
  assert.ok(Math.max(...heights)-Math.min(...heights)<.2,`uneven: ${heights}`);
  assert.ok(Math.abs(mean(heights)-mean(byHand))<1.5,`line ${mean(heights)}, by hand ${mean(byHand)}`);
});
test('Smooth in a straight line works, and goes further the longer it is held',()=>{
  const rest=[8,24,64].map(dabs=>{const a=bumpy();smoothGround(a,N,{x:196,y:128},12,{push:45*dabs,from:{x:60,y:128}});return bumps(a,6)/bumps(bumpy(),6)});
  assert.ok(rest[0]<.9&&rest[1]<rest[0]-.1&&rest[2]<rest[1]-.05,`leaves ${rest}`);
});
test('a push of any size is safe',()=>{
  const a=bumpy(),b=bumpy();
  smoothGround(a,N,B,30,{push:1e6,from:A});flattenGround(b,N,B,30,{brush:{kind:'sharp'},push:1e6,target:60,from:A});
  for(const v of a)assert.ok(v>=74&&v<=94);
  for(const v of b)assert.ok(v>=60-1e-3&&v<=94);
  assert.ok(Math.abs(b[cell(121,121)]-60)<.01);
});
test('rivers and lakes keep the brush they had',()=>{
  for(const r of [2,5,12,30,60]){
    const now=new Map;
    sweep(N,A,A,r,SOFT,(i,w)=>now.set(i,w));
    for(let i=0;i<N*N;i++)assert.ok(Math.abs((now.get(i)||0)-brushWeight(i%N,i>>8,A.x,A.y,r,'soft'))<1e-6,`size ${2*r}, cell ${i}`);
  }
});

// Studio's maps come in several sizes, wide and tall ones too.
const spread=(w,h)=>Float32Array.from({length:w*h},(_,i)=>80+6*Math.sin((i%w)/9)+5*Math.cos(Math.floor(i/w)/7));
const works={
  raise:(a,n,p,q,pre)=>raiseGround(a,n,p,14,{brush:{kind:'rough'},push:45,pre,floor:20,ceiling:190,from:q,steepest:9}),
  smooth:(a,n,p,q)=>smoothGround(a,n,p,14,{push:90,from:q}),
  flatten:(a,n,p,q)=>flattenGround(a,n,p,14,{brush:{kind:'sharp',square:true},push:90,target:100,from:q})
};
test('a wide or tall map takes a stroke just as a square one does',()=>{
  for(const [w,h] of [[200,120],[120,200]])for(const [name,work] of Object.entries(works)){
    // The same ground cut out of a square map that has room on every side of the stroke.
    const n=200,big=spread(n,n),cut=a=>Float32Array.from({length:w*h},(_,i)=>a[Math.floor(i/w)*n+i%w]),small=cut(big),was=small.slice(),from={x:40,y:50},to={x:75,y:62};
    work(big,n,to,from,big.slice());work(small,{w,h},to,from,small.slice());
    const want=cut(big);let changed=0;
    for(let i=0;i<want.length;i++){assert.ok(Math.abs(want[i]-small[i])<1e-4,`${name} on ${w} by ${h}, cell ${i%w}, ${Math.floor(i/w)}`);if(Math.abs(want[i]-was[i])>1e-3)changed++}
    assert.ok(changed>500,`${name} hardly changed anything`);
  }
});
test('strokes reach the far edges of a wide or tall map and stop there',()=>{
  for(const [w,h] of [[200,120],[120,200]])for(const [name,work] of Object.entries(works)){
    for(const p of [{x:w-1,y:h/2},{x:w/2,y:h-1},{x:w-1,y:h-1},{x:0,y:h-1},{x:w+300,y:20}]){
      const a=spread(w,h),pre=a.slice();
      work(a,{w,h},p,{x:p.x-3,y:p.y-3},pre);
      assert.ok(a.every(Number.isFinite),name);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(a[y*w+x]!==pre[y*w+x])assert.ok(Math.hypot(x-p.x,y-p.y)<14*1.5+5,`${name} changed ${x}, ${y} from ${p.x}, ${p.y}`);
      if(p.x<w)assert.ok(a.some((v,i)=>v!==pre[i]),`${name} did nothing at ${p.x}, ${p.y}`);
    }
  }
});
test('a cliff is as steep as the size of the map allows, and no steeper',()=>{
  for(const n of [128,256,512,{w:256,h:180}]){
    const {w,h}=typeof n==='number'?{w:n,h:n}:n,a=new Float32Array(w*h).fill(84),pre=a.slice();
    for(let k=0;k<200;k++)raiseGround(a,n,{x:w/2,y:h/2},12,{brush:{kind:'sharp'},push:45,pre,floor:20,ceiling:190,from:null});
    let most=0;
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)most=Math.max(most,Math.abs(a[y*w+x]-a[y*w+x+1]),Math.abs(a[y*w+x]-a[y*w+x+w]));
    const limit=2.5/(.65*Math.max(w,h)/512);
    assert.ok(most<=limit+.1,`${w} by ${h}: ${most}, the limit is ${limit}`);
    assert.ok(most>limit*.6,`${w} by ${h}: only ${most} of ${limit}`);
  }
});
test('the outline is where the brush begins to act',()=>{
  for(const [kind] of BRUSHES)for(const square of [false,true])for(const relief of [false,true])for(const r of [2,5,17,60]){
    const brush={kind,square},at={x:63.4,y:41.8},shape=brushShape(brush,r,relief),line=brushOutline(brush,r,relief,at.x,at.y),name=`${kind} ${square} ${relief} ${r}`;
    assert.ok(line.length>=48,name);
    for(const {x,y} of line){
      const acts=k=>shape(at.x+x*k,at.y+y*k,x*k,y*k);
      if(kind!=='rough'){assert.ok(Math.abs((square?Math.max(Math.abs(x),Math.abs(y)):Math.hypot(x,y))-r)<1e-6,name);continue}
      const reach=square?Math.max(Math.abs(x),Math.abs(y)):Math.hypot(x,y);
      assert.ok(reach<=r&&reach>r*.2,`${name}: ${reach}`);
      for(let k=1.03;k*reach<r;k+=.02)assert.ok(acts(k)<.1,`${name}: acts ${acts(k)} outside its line`);
    }
  }
});
test('the outline of Rough stays with the ground as the brush moves on',()=>{
  // Coming closer from the left, the ragged edge on the far side keeps its bays.
  const far=x=>brushOutline({kind:'rough'},17,false,x,64).map(p=>Math.hypot(p.x,p.y)),a=far(64),b=far(64.05);
  assert.ok(a.every((d,i)=>Math.abs(d-b[i])<1.5));
  assert.ok(Math.max(...a)-Math.min(...a)>2,'it is as good as round');
});
test('the patches are where Scattered acts, smooth, and only on the map',()=>{
  const inside=(shape,x,y)=>{let odd=false;for(let i=0,j=shape.length-1;i<shape.length;j=i++){const a=shape[i],b=shape[j];if(a.y>y!==b.y>y&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)odd=!odd}return odd};
  for(const n of [128,{w:128,h:80}])for(const relief of [false,true])for(const r of [3,17,60])for(const [x,y] of [[64,40],[2.5,77.2]]){
    const brush={kind:'scattered',square:r===17},act=brushShape(brush,r,relief),{w,h}=typeof n==='number'?{w:n,h:n}:n,name=`${JSON.stringify(n)} ${relief} ${r} at ${x}`;
    // Just off the cells themselves, so that a point is never right on a line.
    const seen=new Set,patches=brushPatches(n,brush,r,relief,x,y),e=.013,f=.027;let slanted=0;
    for(const patch of patches){
      assert.ok(patch.length>=3&&patch.every(p=>p.x>=0&&p.y>=0&&p.x<=w-1&&p.y<=h-1),name);
      patch.forEach((p,i)=>{const q=patch[(i+1)%patch.length];if(p.x!==q.x&&p.y!==q.y)slanted++});
      const xs=patch.map(p=>p.x),ys=patch.map(p=>p.y);
      for(let j=Math.floor(Math.min(...ys));j<=Math.max(...ys);j++)for(let i=Math.floor(Math.min(...xs));i<=Math.max(...xs);i++)
        if(inside(patch,i+e,j+f)){assert.ok(!seen.has(j*w+i),`${name}: two patches on one spot`);seen.add(j*w+i)}
    }
    let strong=0,shown=0,none=0;
    for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
      const v=act(i+e,j+f,i+e-x,j+f-y);
      if(v>.35){strong++;if(seen.has(j*w+i))shown++}
      if(v===0&&seen.has(j*w+i))none++;
    }
    // Wide brushes are drawn a little coarser.
    assert.ok(shown>=strong*.9,`${name}: ${shown} of ${strong}`);assert.ok(none<=seen.size*(r>32?.2:.08),`${name}: ${none} of ${seen.size} do nothing`);
    if(r>3&&x===64)assert.ok(slanted>patches.length*.3,`${name}: blocky`);
  }
});
// Pocket's brush keeps its size on screen. Zoomed out it covers more ground, and
// `grain` says how many times more.
test('zoomed out, the patches of Scattered grow with the brush instead of turning to dust',()=>{
  const patches=(r,grain)=>{
    const shape=brushShape({kind:'scattered',grain},r),step=r/60;let edges=0,cells=0;
    for(let v=-.6;v<.6;v+=.05)for(let u=-.6,was=null;u<.6;u+=1/60){const on=shape(u*r+300,v*r+300,u*r,v*r)>.5;if(was!==null&&on!==was)edges++;was=on;cells++}
    return edges/cells;
  };
  const near=patches(12,1),far=patches(120,10);
  assert.ok(far<near*1.6&&far>near*.4,`${near} edges close up, ${far} from afar`);
  assert.ok(patches(120,1)>near*2.5,'without it they would be fine dust');
});
test('zoomed out, Smooth reaches as far as the brush does',()=>{
  const n=400,bumps=()=>Float32Array.from({length:n*n},(_,i)=>90+20*Math.sin(i%n/16)),left=grain=>{
    const a=bumps();for(let k=0;k<12;k++)smoothGround(a,n,{x:200,y:200},120,{push:45,grain});
    let most=0;for(let x=170;x<230;x++)most=Math.max(most,Math.abs(a[200*n+x]-90));return most;
  };
  assert.ok(left(10)<left(1)*.5,`${left(10)} with, ${left(1)} without`);
});
