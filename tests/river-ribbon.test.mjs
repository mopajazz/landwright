import {test} from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {drawRibbon,digging}=await import('../app/lw/river-ribbon.mjs');

// A river running east, with a cut that deepens in the middle.
const points=Array.from({length:41},(_,i)=>({x:10+i*2,y:40,cut:i>14&&i<26?[8,16,40][Math.min(2,Math.floor((i-15)/4))]:1.5}));
const pool={cells:Int32Array.from([64*40+20,64*40+21,64*41+20]),depths:[1,4,2],level:80};
const course=(more={})=>({points,half:7,limit:4.5,width:24,pool:null,...more});
function canvas(){
 const calls=[];
 const context=new Proxy({},{get:(o,k)=>k in o?o[k]:(...a)=>{calls.push([k,...a]);},set:(o,k,v)=>{o[k]=v;calls.push([k,v]);return true;}});
 return {context,calls,of:name=>calls.filter(c=>c[0]===name)};
}
const draw=(c,options)=>{const page=canvas();drawRibbon(page.context,p=>({x:p.x*3,y:p.y*3}),c,{time:0,shownAt:0,n:64,...options});return page;};

test('blue where it runs by itself, and amber that deepens with the cut',()=>{
 const tones=digging(course());
 assert.equal(tones.length,41);assert.equal(tones[3],0);assert.equal(tones[38],0);
 assert.ok(tones[16]>=.35&&tones[20]>tones[16]&&tones[24]>tones[20]&&tones[24]<=1,'deeper is stronger');
 assert.ok(tones[14]>0&&tones[14]<.35&&tones[14]>tones[13],'and the colours run into each other');
 assert.ok(digging(course({points:points.map(p=>({...p,cut:4.5}))})).every(t=>t===0),'as deep as blue allows');
 // One deep place may not fade away among shallow ones.
 const spike=digging(course({points:points.map((p,i)=>({...p,cut:i===20?12:1}))}));
 assert.ok(spike[20]>=.35&&spike[19]>.1&&spike[21]>.1);
});
test('the colours it paints go from blue to amber and back',()=>{
 const fills=draw(course(),{time:null}).of('fillStyle').map(c=>c[1]),red=c=>+c.match(/\d+/)[0];
 assert.ok(red(fills[0])<150&&red(fills.at(-1))<150&&fills.some(c=>red(c)>200),fills.join(' '));
});
test('the ripples move toward the mouth, and stand still without motion',()=>{
 const one=draw(course(),{time:200}).calls,later=draw(course(),{time:300}).calls;
 const first=calls=>calls.filter(c=>c[0]==='quadraticCurveTo').map(c=>c[1]);
 const [a,b]=[first(one),first(later)];
 assert.ok(a.length>3);assert.ok(b[1]>a[1]&&b[1]-a[1]<12,'a little farther east');
 assert.deepEqual(draw(course(),{time:null}).calls,draw(course(),{time:null,shownAt:999}).calls);
 assert.equal(draw(course(),{time:null}).of('quadraticCurveTo').length,0,'arrowheads instead');
 assert.ok(draw(course(),{time:null}).of('stroke').length>3);
});
test('the pool lies under the ribbon and fills from its deepest place',()=>{
 const rects=options=>{const page=draw(course({pool}),options),ends=page.calls.findIndex(c=>c[0]==='fill');// the pool is filled first
  return page.calls.slice(0,ends).filter(c=>c[0]==='moveTo').length;};
 assert.equal(rects({time:5000}),2,'one piece per row');
 assert.equal(rects({time:200}),1,'the deepest first');
 assert.equal(rects({time:null}),2,'all at once without motion');
});
test('a thin river stays visible from far away, and canvas state is left as it was',()=>{
 const page=draw(course({half:1}),{}),ys=page.calls.filter(c=>c[0]==='lineTo').map(c=>c[2]);
 assert.ok(Math.max(...ys)-Math.min(...ys)>=4);
 assert.equal(page.of('save').length,page.of('restore').length);
});
