// Land drawn on a Water start in the Pages editor, frame by frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';

const N=256,SEA=62,FRAME=1000/60;
const dom=new JSDOM(await fs.readFile(new URL('./support/original-editor.html',import.meta.url),'utf8'),{url:'https://example.test/'});
const w=dom.window,doc=w.document,$=id=>doc.getElementById(id);
w.HTMLCanvasElement.prototype.getContext=type=>type!=='2d'?null:new Proxy({createImageData:(x,y)=>({width:x,height:y,data:new Uint8ClampedArray(x*y*4)}),getImageData:(x,y,a,b)=>({data:new Uint8ClampedArray(a*b*4)})},{get:(o,k)=>o[k]??(()=>{})});
w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/png;base64,'+'A'.repeat(80);
w.HTMLCanvasElement.prototype.setPointerCapture=()=>{};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(value){this.open=false;if(value!==undefined)this.returnValue=value;this.dispatchEvent(new w.Event('close'));};
Object.defineProperties($('map'),{clientWidth:{value:1024},clientHeight:{value:768}});
const motion={matches:false,addEventListener(){}};w.matchMedia=()=>motion;
Object.defineProperty(doc,'hidden',{get:()=>false});
// A real computer has time for only a few steps of water in each frame, which is
// when puddles used to stay. So looking at the clock takes a little time here.
let now=1000,spent=0,asked=0,frames=new Map;
Object.defineProperty(performance,'now',{configurable:true,value:()=>now+(spent+=2.5)});
Object.assign(globalThis,{requestAnimationFrame:f=>{frames.set(++asked,f);return asked;},cancelAnimationFrame:id=>frames.delete(id),document:doc,localStorage:w.localStorage,devicePixelRatio:1,ResizeObserver:class{observe(){}}});
const app=await import('../app.mjs?water-start');
await app.worldsReady();
function turn(ms){for(const end=now+ms;now<end-1e-6;){now=Math.min(end,now+FRAME);spent=0;const run=[...frames.values()];frames=new Map;for(const f of run)f(now);}}
const scale=(768-96)/N,pointer=(type,x,y)=>$('map')['on'+type](Object.assign(new w.MouseEvent(type,{button:0,bubbles:true,clientX:(1024-N*scale)/2+x*scale,clientY:(768-N*scale)/2-4+y*scale}),{pointerId:1,pointerType:'mouse'}));
function drawLand(size){
 $('new').click();$('newdialog').close('water');turn(200);
 doc.querySelector('[data-tool="land"]').click();
 $('size').value=String(size);$('size').dispatchEvent(new w.Event('input'));
 pointer('pointerdown',80,128);
 for(let x=84;x<=170;x+=4){pointer('pointermove',x,128+Math.round(Math.sin(x/16)*12));turn(FRAME);}
 pointer('pointerup',170,128);
}
// Cells well above the sea, and how many of them still have water on them.
function land(){const bed=app.liveBed(),depth=app.waterDepth();let dry=0,wet=0;for(let i=0;i<bed.length;i++)if(bed[i]>SEA+1)depth[i]>.05?wet++:dry++;return{dry,wet};}

test('new land comes out of the sea dry, without a puddle left in it',()=>{
 for(const size of [42,90]){
  drawLand(size);turn(3000);
  const {dry,wet}=land();
  assert.ok(dry>2000,`${dry} cells of land with a brush of ${size}`);
  assert.equal(wet,0,`${wet} of ${dry+wet} cells under water with a brush of ${size}`);
 }
});

test('the sea around it stays at its level, and the page comes to rest',()=>{
 drawLand(42);turn(20000);
 const bed=app.liveBed(),depth=app.waterDepth();
 for(const [x,y] of [[20,20],[128,40],[240,200]])assert.ok(Math.abs(bed[y*N+x]+depth[y*N+x]-SEA)<.01,`${x},${y}`);
 assert.equal(frames.size,0,'nothing left to animate');
});

test('it is dry at once for people who prefer less motion',()=>{
 motion.matches=true;drawLand(42);turn(100);
 assert.equal(land().wet,0);motion.matches=false;
});

test('both editors use the same water',async()=>{
 const read=async file=>(await fs.readFile(new URL(file,import.meta.url),'utf8')).replace(/(['"])(?:lw|\.)\/([a-z0-9-]+\.mjs)(?:\?v=[\d.]+)?\1/g,'$2');
 assert.equal(await read('../water-field.mjs'),await read('../app/lw/water-field.mjs'));
});
