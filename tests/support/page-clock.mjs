// Gives a jsdom page what Studio needs to run in it: pictures, no easing, and a
// clock that only moves when a test turns it. Studio's brushes work for as long as
// they are held, so with a clock of its own the page would never come to rest.
const FRAME=1000/60;
// jsdom only prints an error in a page's own handlers, and the test goes on.
// Collects them, so that a test can check there were none.
export function pageErrors(w){
 const errors=[];
 w.addEventListener('error',e=>errors.push(e.message));
 return errors;
}
export function pageClock(w){
 let now=1000,asked=0,frames=new Map;
 Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
 w.matchMedia=()=>({matches:true,addEventListener(){}});
 Object.defineProperty(w.document,'hidden',{configurable:true,get:()=>false});
 Object.assign(globalThis,{
  requestAnimationFrame:f=>{frames.set(++asked,f);return asked},cancelAnimationFrame:id=>frames.delete(id),
  ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height})}}
 });
 // Draws up to so many frames, fewer if the page comes to rest.
 return function turn(count=3){
  for(let i=0;i<count&&frames.size;i++){
   now+=FRAME;
   const run=[...frames.values()];frames=new Map;
   for(const f of run)f(now);
  }
 };
}
