// Opens Studio in a page of its own. Its clock only moves when a test turns it,
// so a brush can be held down for seconds in no time. Drawing is left out.
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import './app-modules.mjs';
const {placeOf}=await import('../../app/lw/pocket-surround.mjs');
const {WORLD}=await import('../../app/lw/studio-world.mjs');

const FRAME=1000/60;
export async function openStudio(){
 const dom=new JSDOM(await fs.readFile(new URL('../../app/studio.html',import.meta.url),'utf8'),{url:'https://example.test/studio.html'});
 const w=dom.window,doc=w.document,$=id=>doc.getElementById(id),pictures=[];
 const context=new Proxy({createImageData:(x,y)=>({width:x,height:y,data:new Uint8ClampedArray(x*y*4)}),getImageData:(x,y,a,b)=>({data:new Uint8ClampedArray(a*b*4)})},{get:(o,k)=>k in o?o[k]:()=>{}});
 w.HTMLCanvasElement.prototype.getContext=function(type){return type!=='2d'?null:this.closest('button')?{...context,createImageData:context.createImageData,putImageData:image=>pictures.push({button:this.closest('button'),image})}:context};
 w.HTMLCanvasElement.prototype.toBlob=cb=>cb(new Blob(['image']));
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/png;base64,'+'A'.repeat(80);
 w.HTMLCanvasElement.prototype.setPointerCapture=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(value){this.open=false;if(value!==undefined)this.returnValue=value;this.dispatchEvent(new w.Event('close'))};
 for(const [id,wide,high] of [['map',1024,768],['preview',1024,768]]){
  Object.defineProperty($(id),'clientWidth',{value:wide});Object.defineProperty($(id),'clientHeight',{value:high});
 }
 // Ground that eases is only drawn for someone who sees it, so it lands at once
 // here unless a test asks to see it move.
 const motion={matches:true,addEventListener(){}};
 w.matchMedia=()=>motion;
 Object.defineProperty(doc,'hidden',{get:()=>false});
 let now=1000,asked=0,frames=new Map;
 Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
 Object.assign(globalThis,{requestAnimationFrame:f=>{frames.set(++asked,f);return asked},cancelAnimationFrame:id=>frames.delete(id),
  document:doc,localStorage:w.localStorage,devicePixelRatio:1,ResizeObserver:class{observe(){}},
  ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height})}}});
 const app=await import('../../app/lw/app.mjs');
 const settle=async()=>{for(let i=0;i<4;i++){await new Promise(r=>setTimeout(r,0));await app.worldsReady()}};
 // Lets time pass, one frame after the other.
 function turn(ms=FRAME){
  for(const end=now+ms;now<end-1e-6;){
   now=Math.min(end,now+FRAME);
   const run=[...frames.values()];frames=new Map;
   for(const f of run)f(now);
  }
 }
 await settle();turn(100);
 const state=()=>app.projectState();
 // The map as it was made: its size, and where it lies in the world. Tests count
 // from its first cell.
 let home={x:0,y:0,w:0,h:0};
 const size=()=>home;
 // Where a point of the map is in the window, before any zooming.
 function at(x,y){
  const {w:n,h}=size(),s=Math.min((1024-70)/n,(768-96)/h);
  return {clientX:(1024-n*s)/2+x*s,clientY:(768-h*s)/2-4+y*s};
 }
 const pointer=(type,x,y,more={})=>$('map')['on'+type](Object.assign(new w.MouseEvent(type,{button:0,bubbles:true,...at(x,y),...more}),{pointerId:1,pointerType:'mouse',...more.touch}));
 const studio={dom,w,doc,$,app,pictures,motion,settle,turn,state,size,at,pointer,
  pending:()=>frames.size,
  tool:t=>doc.querySelector(`[data-tool="${t}"]`).click(),
  set(id,value){$(id).value=String(value);$(id).dispatchEvent(new w.Event('input'))},
  // The brush in hand, and how it draws.
  brush(kind,{square=false,straight=false}={}){
   doc.querySelector(`[data-brush="${kind}"]`).click();
   for(const [id,on] of [['square',square],['straight',straight]])if(($(id).getAttribute('aria-pressed')==='true')!==on)$(id).click();
  },
  key:(key,type='keydown',more={})=>doc.body.dispatchEvent(new w.KeyboardEvent(type,{key,bubbles:true,...more})),
  press:(x,y,more)=>pointer('pointerdown',x,y,more),
  // Moves in a straight line, taking its time.
  move(from,to,{ms=500,...more}={}){
   const steps=Math.max(1,Math.round(ms/FRAME));
   for(let i=1;i<=steps;i++){pointer('pointermove',from[0]+(to[0]-from[0])*i/steps,from[1]+(to[1]-from[1])*i/steps,more);turn()}
  },
  lift:(x,y,more)=>pointer('pointerup',x,y,more),
  // Opens a file as someone would, and waits until it is there.
  async open(project){
   Object.defineProperty($('file'),'files',{configurable:true,value:[new File([typeof project==='string'?project:JSON.stringify(project)],'map.world.json')]});
   await $('file').onchange();await settle();turn(200);
   const {width:w,height:h,world}=state();home=world?.home??{...placeOf({w,h}),w,h};
  },
  // Level grass. Maps were once made in many sizes and shapes, and still open.
  async newMap({size=128,shape='square'}={}){
   const short=Math.round(size/Math.SQRT2),w=shape==='tall'?short:size,h=shape==='wide'?short:size,none=Array(w*h).fill(0);
   await studio.open({version:11,size:w,width:w,height:h,name:'Untitled world',heights:Array(w*h).fill(80),paint:none,paintAlpha:none,paintColors:Array(w*h*3).fill(0),forest:none,surfaceMaterials:'',sea:62,water:true,shade:true,floor:20,ceiling:190});
  },
  undo:()=>$('undo').click(),
  // The ground as it is shown. Reading it is much quicker than saving the map.
  ground(){
   const {x,y,w,h}=size(),bed=app.liveBed(),heights=new Float32Array(w*h);
   for(let row=0;row<h;row++)heights.set(bed.subarray((y+row)*WORLD+x,(y+row)*WORLD+x+w),row*w);
   return {heights};
  },
  height:(x,y)=>app.liveBed()[(size().y+y)*WORLD+size().x+x],
  // Level ground, one tool and the usual brush.
  async fresh(t='raise',options){
   await studio.newMap(options);studio.tool(t);studio.set('size',24);
   if(!$('strength-label').hidden)studio.set('strength',45);
   if(!$('opacity-label').hidden)studio.set('opacity',100);
   studio.brush('soft');
   return state();
  }
 };
 return studio;
}
// What differs between two states of a map: which cells, and by how much at most.
export function difference(a,b,key='heights',per=1){
 const cells=[];let most=0;
 for(let i=0;i<a[key].length;i++)if(a[key][i]!==b[key][i]){cells.push(Math.floor(i/per));most=Math.max(most,Math.abs(a[key][i]-b[key][i]))}
 return {cells:[...new Set(cells)],most};
}
