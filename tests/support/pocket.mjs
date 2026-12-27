// Opens Pocket in a phone of its own, in place of the graphics card a stand-in that
// draws nothing. Its clock only moves when a test turns it.
import fs from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import './app-modules.mjs';

const FRAME=1000/60;
// `wide` and `high` are the phone's screen. `storage` is what the browser kept from before,
// or null for a browser that refuses to keep anything. `still` turns animations off, and
// `webgl` is false for a device without WebGL 2, and
// `database` is its IndexedDB. A test file that opens Pocket more than
// once gives each its own `tag`.
export async function openPocket({wide=390,high=844,url='https://example.test/pocket.html',storage={},still=true,webgl=true,tag='',database}={}){
 const dom=new JSDOM(await fs.readFile(new URL('../../app/pocket.html',import.meta.url),'utf8'),{url,runScripts:'outside-only'});
 const w=dom.window,doc=w.document,$=id=>doc.getElementById(id),drawn=[];
 // The page's own short scripts, which run before Pocket does.
 for(const script of doc.querySelectorAll('script:not([type])'))w.eval(script.textContent);
 for(const [key,value] of Object.entries(storage||{}))w.localStorage.setItem(key,value);
 w.SVGElement.prototype.getTotalLength=()=>500;
 w.SVGElement.prototype.getPointAtLength=long=>({x:100+long/10,y:400});
 const paper=new Proxy({createImageData:(x,y)=>({width:x,height:y,data:new Uint8ClampedArray(x*y*4)}),getImageData:(x,y,a,b)=>({data:new Uint8ClampedArray(a*b*4)}),
  drawImage(from){drawn.push({from,wide:from.width,high:from.height})}},{get:(o,k)=>k in o?o[k]:()=>{}});
 // What the page asked the graphics card for, by name, while a test listens.
 let heard=null,ground=null;
 const card=new Proxy({getParameter:()=>4,getError:()=>0,getExtension:()=>null,getUniformLocation:(made,name)=>name},{get:(o,k)=>k in o?o[k]:typeof k==='string'&&k===k.toUpperCase()?k:(...sent)=>{
  heard?.push([k,...sent]);
  if(k==='texSubImage2D'&&sent.includes('RGBA')&&sent.includes('FLOAT'))ground=sent.find(v=>v instanceof Float32Array);
  return {};
 }});
 const listen=what=>{
  heard=[];const done=()=>{const all=heard;heard=null;return all},going=what();
  return going?.then?going.then(done):done();
 };
 w.HTMLCanvasElement.prototype.getContext=type=>type==='2d'?paper:type==='webgl2'&&webgl?card:null;
 w.HTMLCanvasElement.prototype.toBlob=function(give){give(new Blob(['image'],{type:'image/png'}))};
 w.HTMLElement.prototype.setPointerCapture=()=>{};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 w.matchMedia=query=>({matches:query.includes('coarse')||still&&query.includes('reduced-motion'),addEventListener(){}});
 let now=1000,asked=0,frames=new Map,redraw=false;
 Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
 const has=(name,value)=>Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
 for(const [name,value] of Object.entries({window:w,document:doc,localStorage:w.localStorage,location:w.location,matchMedia:w.matchMedia,devicePixelRatio:3,innerWidth:wide,innerHeight:high,onresize:null,onkeydown:null,indexedDB:database,
  requestAnimationFrame:f=>{frames.set(++asked,f);return asked},cancelAnimationFrame:id=>frames.delete(id)}))has(name,value);
 if(!storage)Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('Storage is refused')}});
 // A message fading or a saved file being tidied away must not keep a finished test open.
 const later=globalThis.setTimeout;
 has('setTimeout',(run,ms,...more)=>{const timer=later(run,ms,...more);if(ms>500)timer.unref();return timer});
 const loading=import('../../app/lw/pocket.mjs'+(tag&&'?'+tag));
 if(webgl)await loading;else await loading.catch(()=>{});
 const settle=async()=>{for(let i=0;i<4;i++)await new Promise(r=>setTimeout(r,0))};
 function turn(ms=FRAME){
  for(const end=now+ms;now<end-1e-6;){now=Math.min(end,now+FRAME);const run=[...frames.values()];frames=new Map;for(const f of run)f(now)}
 }
 const world=doc.querySelector('canvas');
 const touch=(type,x,y,{id=1,...more}={})=>world['onpointer'+type]({type:'pointer'+type,pointerId:id,pointerType:'touch',button:0,clientX:x,clientY:y,shiftKey:false,isPrimary:id===1,...more});
 const press=(name,within=doc)=>{
  const button=[...within.querySelectorAll('button')].find(b=>b.textContent.trim()===name||b.getAttribute('aria-label')===name);
  if(!button)throw Error('No button called '+name);
  button.click();return button;
 };
 await settle();turn(50);
 return {w,doc,$,world,drawn,settle,turn,touch,press,listen,
  // How much of the sea has become land, in cells, by what the graphics card was last given.
  land:()=>ground?ground.reduce((n,h,i)=>n+(i%4===0&&h>62),0):0,
  // Where the map is seen from, whatever the sharpness of the picture.
  view(){
   redraw=!redraw;
   const said=listen(()=>{world.onpointermove({pointerId:99,clientX:wide/2+redraw,clientY:high/2});turn(20)});
   const [turned,placed,near]=['view','screen','scale'].map(name=>said.find(c=>c[1]===name&&c[0].startsWith('uniform')).slice(2));
   return [...turned,...placed.slice(2).map(v=>v/placed[0]),near[0]/placed[0]].map(v=>+v.toFixed(6)).join(' ');
  },
  // A new map of level land or open water, and a tool in hand.
  start(kind,group,tool){press(kind,$('maps'));press(group,doc.querySelector('nav'));if(tool)press(tool,doc.querySelector('aside'));turn(50)}};
}
