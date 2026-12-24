import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {feathered,keepSculpting,linePass,raises,sculpt,sculptAlong}=await import('../app/lw/strokes.mjs');

const N=128,cell=(x,y)=>y*N+x,flat=(h=84)=>new Float32Array(N*N).fill(h),MIDDLE={x:64,y:64},FRAME=1000/60;
const bumpy=()=>Float32Array.from({length:N*N},(_,i)=>84+9*Math.sin(i%N*1.3)*Math.cos(Math.floor(i/N)*1.1));
// A stroke that went down at time 0 and has not moved, on its own piece of ground.
function begin(tool,{a=flat(),...more}={}){
  return {tool,brush:{kind:'soft'},r:12,strength:45,pre:a.slice(),floor:20,ceiling:190,target:100,edges:true,start:0,q:MIDDLE,a,...more};
}
const dabs=stroke=>(p,amount,from)=>sculpt(stroke.a,N,stroke,p,amount,from);
function turn(stroke,from,to,dab=dabs(stroke)){for(let t=from;t<to;t+=FRAME)keepSculpting(stroke,t,FRAME,dab)}
const top=stroke=>stroke.a[cell(64,64)];

test('Raise and Lower go on for as long as they are held',()=>{
  for(const kind of ['soft','sharp','rough','scattered']){
    const up=begin('raise',{brush:{kind}}),down=begin('lower',{brush:{kind}}),most=s=>s.a.reduce((m,h)=>Math.max(m,Math.abs(h-84)),0);
    turn(up,0,1000);turn(down,0,1000);
    const one=most(up);
    assert.ok(one>10,`${kind} rose ${one}`);
    assert.ok(Math.abs(one-most(down))<.01,`${kind}: up ${one}, down ${most(down)}`);
    turn(up,1000,2000);
    assert.ok(most(up)>1.8*one,`${kind}: ${one} after one second, ${most(up)} after two`);
  }
});
test('a brush in motion adds as much a second as one at rest, evenly along its way',()=>{
  for(const speed of [0,.2,3,11]){
    const stroke=begin('raise',{dragged:speed>0});
    let sum=0,gap=0,last=null;
    for(let t=100;t<1100;t+=FRAME){
      if(speed){stroke.q={x:10+speed*(t-100)/FRAME,y:64};stroke.moved=t}
      keepSculpting(stroke,t,FRAME,(p,amount,from)=>{assert.equal(from,null);sum+=amount;if(last)gap=Math.max(gap,p.x-last.x);last=p});
    }
    assert.ok(Math.abs(sum-6)<.15,`at ${speed} cells a frame it added ${sum} dabs' worth`);
    assert.ok(gap<=3.01,`dabs ${gap} cells apart`);
  }
});
test('Smooth and Flatten go on once the pointer rests',()=>{
  for(const tool of ['smooth','flatten']){
    const stroke=begin(tool,{a:bumpy()}),before=stroke.a.slice();
    let count=0;
    turn(stroke,0,170,()=>count++);assert.equal(count,0,'too soon');
    turn(stroke,170,1180,()=>count++);assert.ok(count>50&&count<=61,`${count} dabs in a second`);
    stroke.dragged=true;stroke.moved=2000;count=0;
    turn(stroke,2000,2170,()=>count++);assert.equal(count,0,'it had only just moved');
    turn(stroke,2200,3000);assert.ok(stroke.a.some((h,i)=>Math.abs(h-before[i])>1),tool);
  }
});
test('off the map nothing is added, and coming back does not draw a line across it',()=>{
  const stroke=begin('raise',{q:{x:20,y:20}});
  turn(stroke,0,500);
  stroke.q=null;turn(stroke,500,1500,()=>assert.fail('it went on off the map'));
  const between=stroke.a[cell(64,64)];
  stroke.q={x:108,y:108};stroke.dragged=true;stroke.moved=1500;turn(stroke,1500,1600);
  assert.equal(stroke.a[cell(64,64)],between);
  assert.ok(stroke.a[cell(108,108)]>84);
});
test('a slow computer sculpts as much in the same time',()=>{
  for(const tool of ['raise','smooth'])for(const moving of [false,true]){
    if(moving&&tool==='smooth')continue;
    const add=fps=>{
      const stroke=begin(tool,{dragged:moving,moved:0}),dt=1000/fps;let sum=0;
      for(let t=1000;t<4000-1e-6;t+=dt){if(moving)stroke.moved=t-1;keepSculpting(stroke,t,dt,(p,amount=1)=>{sum+=amount})}
      return sum;
    };
    for(const fps of [20,10,5])assert.ok(Math.abs(add(fps)/add(60)-1)<.02,`${tool}: ${add(fps)} at ${fps} frames a second, ${add(60)} at 60`);
  }
});
test('a frame that comes very late does not jump',()=>{
  for(const tool of ['raise','smooth']){
    const add=dt=>{let sum=0;keepSculpting(begin(tool),5000,dt,(p,amount=1)=>{sum+=amount});return sum};
    assert.equal(add(4000),add(250));
  }
});
test('Soft grows gently behind the pointer, the others act right at it',()=>{
  const drag=kind=>{
    const stroke=begin('raise',{brush:{kind}}),dab=dabs(stroke);
    for(let x=30;x<90;x+=2)sculptAlong(stroke,{x,y:64},{x:x+2,y:64},dab);
    return x=>stroke.a[cell(x,64)]-84;
  };
  const soft=drag('soft'),sharp=drag('sharp');
  assert.ok(soft(60)>4&&soft(89)<.6*soft(60),`Soft: ${soft(60)} along the way, ${soft(89)} at the pointer`);
  assert.ok(Math.abs(sharp(89)-sharp(60))<.01,`Sharp: ${sharp(60)} along the way, ${sharp(89)} at the pointer`);
  assert.ok(feathered(begin('raise'))&&feathered(begin('lower',{brush:{kind:'soft',square:true}})));
  assert.ok(!feathered(begin('raise',{line:true}))&&!feathered(begin('smooth'))&&!feathered(begin('raise',{brush:{kind:'rough'}})));
  assert.ok(raises(begin('lower'))&&!raises(begin('flatten')));
});
test('a straight line does at least what a pass by hand does, and not twice as much',()=>{
  const from={x:30,y:64},to={x:98,y:64};
  for(const [tool,a] of [['raise',flat()],['flatten',flat()],['smooth',bumpy()]]){
    const hand=begin(tool,{a:a.slice(),brush:{kind:'sharp'}}),line=begin(tool,{a:a.slice(),brush:{kind:'sharp'},line:true});
    for(let x=30;x<98;x+=2)sculptAlong(hand,{x,y:64},{x:x+2,y:64},dabs(hand));
    sculpt(line.a,N,line,to,linePass(line),from);
    let byHand=0,byLine=0;
    for(let y=60;y<=68;y++)for(let x=50;x<=78;x++){const i=cell(x,y);byHand+=Math.abs(hand.a[i]-a[i]);byLine+=Math.abs(line.a[i]-a[i])}
    assert.ok(byHand>200&&byLine>.99*byHand&&byLine<2*byHand,`${tool}: by hand ${byHand}, the line ${byLine}`);
  }
});
test('Flatten keeps within the height limits and can leave the edge of the map alone',()=>{
  const high=begin('flatten',{target:250,ceiling:150}),edge=begin('flatten',{q:{x:1,y:64}}),open=begin('flatten',{q:{x:1,y:64},edges:false});
  for(const s of [high,edge,open])turn(s,0,6000);
  assert.ok(Math.abs(top(high)-150)<1,`${top(high)}`);
  assert.equal(edge.a[cell(0,64)],84);assert.ok(open.a[cell(0,64)]>95);
});
test('a stroke may say how steep its ground can get, for a map whose hills do not depend on its size',()=>{
  const n=600,steepest=7.7,pre=new Float32Array(n*n).fill(60);
  const rise=extra=>{const a=pre.slice();for(let k=0;k<14;k++)sculpt(a,n,{tool:'raise',brush:{kind:'sharp'},r:14,strength:100,pre,floor:20,ceiling:190,...extra},{x:300,y:300},1,null);let most=0;for(let x=280;x<320;x++)most=Math.max(most,Math.abs(a[300*n+x]-a[300*n+x-1]));return most};
  assert.ok(rise({})<4,`by its size ${rise({})}`);
  assert.ok(rise({steepest})>6&&rise({steepest})<8,`as told ${rise({steepest})}`);
});
test('from afar, a drag across the screen takes no more dabs than up close and does as much to each spot',()=>{
  const drag=(grain)=>{let dabs=0,sum=0;sculptAlong({tool:'smooth',brush:{kind:'soft',grain},r:12*grain},{x:0,y:0},{x:60*grain,y:0},(p,amount)=>{dabs++;sum+=amount});return {dabs,sum}};
  const near=drag(1),far=drag(10);assert.equal(far.dabs,near.dabs);assert.ok(Math.abs(far.sum-near.sum)<1e-9);
  assert.equal(linePass({tool:'smooth',brush:{kind:'soft',grain:10},r:120}),linePass({tool:'smooth',brush:{kind:'soft'},r:12}));
});
// The sharpest bend along a raised ridge, next to its crest, for a drag of twenty
// moves with a frame of building after each. Relative to how high the ridge is.
function roughness(grain){
  const n=640,r=12*grain,long=5*r,y0=320,a=new Float32Array(n*n).fill(71),pre=a.slice();
  const s={tool:'raise',brush:{kind:'soft',grain},r,strength:45,pre,floor:20,ceiling:190,steepest:7.7,start:0,dragged:true};
  const dab=(p,amount=1,from=p)=>sculpt(a,n,s,p,amount,from);
  let last=s.q={x:320-long/2,y:y0},t=100;
  for(let k=1;k<=20;k++){
    const q={x:320-long/2+long*k/20,y:y0+r*.4*Math.sin(k/5)};
    sculptAlong(s,last,q,dab);last=s.q=q;s.moved=t;t+=16;keepSculpting(s,t,16,dab);
  }
  let worst=0,top=0;const row=(y0-Math.round(r*.4))*n;
  for(let x=Math.round(320-long/2+r*.5);x<320+long/2-r*1.2;x++){worst=Math.max(worst,Math.abs(a[row+x-1]-2*a[row+x]+a[row+x+1]));top=Math.max(top,a[row+x]-71)}
  return worst/top;
}
test('a ridge drawn from afar has no ledges across it: it is as smooth as one drawn close by',()=>{
  const near=roughness(1);
  for(const grain of [3,6])assert.ok(roughness(grain)<near*.8,`${grain} times farther: ${roughness(grain).toFixed(4)}, close by ${near.toFixed(4)}`);
});
