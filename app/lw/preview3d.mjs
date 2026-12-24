import {dims} from 'lw/grid.mjs';
// Small 3D overview of the world for the right panel. It reuses the Canvas 2D
// terrain renderer at a coarse step so it stays cheap while you edit in 2D. It
// reads the same surface heights and map rasters as the main view and writes
// nothing back: it is a picture of the world, never part of it.
import{renderTerrain}from'lw/terrain3d.mjs';

export const PREVIEW_INTERVAL=140;
export const previewStep=n=>{const{w,h}=dims(n);return Math.max(2,Math.round(Math.max(w,h)/64));};
// terrainScale() is tuned for the main workspace; pick a zoom that makes the
// whole map fill a small panel canvas instead.
export function previewZoom(w,h){const base=Math.max(.1,Math.min((w-50)/365,(h-100)/290)),target=Math.min(w/352,h/222);return Math.max(.2,target/base);}

// Hills keep their height on a map that grew, so its width no longer follows from it.
const fill=n=>{const{w,h}=dims(n);return n.hills?n.hills/Math.max(w,h):1;};

export function createTerrainPreview(canvas,{scene,open,now=()=>performance.now(),later=(fn,ms)=>setTimeout(fn,ms)}){
 const context=canvas.getContext('2d'),colors=canvas.ownerDocument.createElement('canvas'),colorContext=colors.getContext('2d',{willReadFrequently:true});
 const view={yaw:-.65,pitch:.74};
 // `part` is the piece of each layer to show, as fractions of its width and height.
 const lay=(c,layer,{x,y,w,h}={x:0,y:0,w:1,h:1},...to)=>c.drawImage(layer,x*layer.width,y*layer.height,w*layer.width,h*layer.height,...to);
 let enabled=true,pending=false,lastRender=-Infinity,drag=null,pixels=null,colorsDirty=true;
 function frame(){
  pending=false;lastRender=now();
  const s=scene();
  if(!enabled||!s||!canvas.isConnected)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const d=Math.min(2,canvas.ownerDocument.defaultView?.devicePixelRatio||1),width=Math.round(w*d),height=Math.round(h*d);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  context.setTransform(d,0,0,d,0,0);
  if(s.top){drawTopDown(context,w,h,s,lay);return;}
  if(colorsDirty||!pixels){
   const {w:gw,h:gh}=dims(s.n);
   if(colors.width!==gw||colors.height!==gh){colors.width=gw;colors.height=gh;}
   colorContext.clearRect(0,0,gw,gh);
   for(let layer of s.layers)if(layer)lay(colorContext,layer,s.part,0,0,gw,gh);
   pixels=colorContext.getImageData(0,0,gw,gh).data;colorsDirty=false;
  }
  const camera={yaw:view.yaw,pitch:view.pitch,zoom:previewZoom(w,h)*fill(s.n),panX:0,panY:0,size:s.n},p=pixels;
  renderTerrain(context,w,h,s.heights,i=>[p[i*4],p[i*4+1],p[i*4+2]],s.sea,false,camera,previewStep(s.n));
  if(s.around){context.globalCompositeOperation='destination-over';fillAll(context,w,h,s.around);context.globalCompositeOperation='source-over';}
 }
 // Coalesce edits: at most one render per interval, always ending on the latest state.
 function schedule({colors:changed=true,immediate=false}={}){
  if(changed)colorsDirty=true;
  if(!enabled||pending)return;
  pending=true;
  const wait=immediate?0:Math.max(0,PREVIEW_INTERVAL-(now()-lastRender));
  later(frame,wait);
 }
 canvas.addEventListener('pointerdown',e=>{if(e.button!==0||scene()?.top)return;drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture?.(e.pointerId);canvas.classList.add('dragging');});
 canvas.addEventListener('pointermove',e=>{if(!drag)return;view.yaw+=(e.clientX-drag.x)*.012;view.pitch=Math.max(.25,Math.min(1.1,view.pitch+(e.clientY-drag.y)*.006));drag={x:e.clientX,y:e.clientY};schedule({colors:false,immediate:true});});
 const release=()=>{if(!drag)return;drag=null;canvas.classList.remove('dragging');schedule({colors:false,immediate:true});};
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
 canvas.addEventListener('dblclick',()=>open?.());
 canvas.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();open?.();}else if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!scene()?.top){e.preventDefault();view.yaw+=e.key==='ArrowLeft'?-.2:.2;schedule({colors:false,immediate:true});}});
 return{
  schedule,
  setEnabled(on){enabled=!!on;if(enabled)schedule({immediate:true});},
  get enabled(){return enabled;},
  view
 };
}

// Where the top-down map sits inside a w×h canvas.
// `aspect` is the map's width / height; `size` is the shorter side.
export function topDownRect(w,h,pad=8,aspect=1){const aw=Math.max(1,w-pad*2),ah=Math.max(1,h-pad*2),rw=Math.min(aw,ah*aspect),rh=rw/aspect;return{x:(w-rw)/2,y:(h-rh)/2,w:rw,h:rh,size:Math.min(rw,rh)};}
// Map-space direction the 3D camera looks along (inverse of projectTerrain's
// rotation for "into the screen"). The camera sits on the opposite side.
export function viewDirection(yaw){return{x:-Math.sin(yaw),y:-Math.cos(yaw)};}
// While the workspace is in 3D, the preview becomes a north-up overview of the
// whole map with a marker for where the 3D camera stands and looks.
// The sea goes on around the map, in its own colour.
function fillAll(c,w,h,colour){c.fillStyle=`rgb(${colour})`;c.fillRect(0,0,w,h);}
function drawTopDown(c,w,h,s,lay){
 c.clearRect(0,0,w,h);if(s.around)fillAll(c,w,h,s.around);
 const {w:gw,h:gh}=dims(s.n),r=topDownRect(w,h,8,gw/gh);
 if(!s.around){c.save();c.imageSmoothingEnabled=true;c.shadowColor='#0006';c.shadowBlur=10;c.fillStyle='#000';c.fillRect(r.x,r.y,r.w,r.h);c.restore();}
 for(let layer of s.layers)if(layer)lay(c,layer,s.part,r.x,r.y,r.w,r.h);
 if(!s.around){c.strokeStyle='#ffffff30';c.lineWidth=1;c.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);}
 const cx=r.x+r.w/2,cy=r.y+r.h/2;
 c.font='600 9px system-ui,sans-serif';c.fillStyle='#f4f8e6cc';c.textAlign='center';c.fillText('N',cx,r.y+11);
 const v=s.viewer;if(!v)return;
 // The orbit camera stands outside the map, looking at its centre.
 const {ex,ey}=viewerPoint(v,r),angle=Math.atan2(v.dir.y,v.dir.x),spread=.42,len=r.size*.42;
 c.save();
 c.beginPath();c.moveTo(ex,ey);c.arc(ex,ey,len,angle-spread,angle+spread);c.closePath();
 const g=c.createRadialGradient(ex,ey,0,ex,ey,len);g.addColorStop(0,'#fffbe0e6');g.addColorStop(.7,'#fffbe055');g.addColorStop(1,'#fffbe010');c.fillStyle=g;c.fill();
 c.beginPath();for(let side of[-spread,spread]){c.moveTo(ex,ey);c.lineTo(ex+Math.cos(angle+side)*len*.85,ey+Math.sin(angle+side)*len*.85);}c.strokeStyle='#fffbe0b0';c.lineWidth=1.2;c.stroke();
 c.beginPath();c.arc(ex,ey,4.5,0,Math.PI*2);c.fillStyle='#f4f8e6';c.fill();c.lineWidth=1.5;c.strokeStyle='#1d241e';c.stroke();
 c.restore();
}
export function viewerPoint(v,r){const reach=r.size*.43,rw=r.w??r.size,rh=r.h??r.size;return{ex:r.x+rw/2-v.dir.x*reach,ey:r.y+rh/2-v.dir.y*reach};}
