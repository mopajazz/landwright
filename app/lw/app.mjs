import {renderTraces,links,distance,kinds,limit} from 'lw/traces.mjs';
import {studioLandscape,overhead} from 'lw/studio-landscape.mjs'
const landscape=studioLandscape()
let breeze
function drawLandscape(context,w,h,t,picture=false){
 if(!picture)clearTimeout(breeze)
 if(N!==256||H!==256||view!=='terrain'||!shade||!layers.elevation.visible||!layers.surface.visible||!water)return false
 const ok=landscape.draw(context,w,h,{
  bed:heights,depth:field.depth,inland:layers.rivers.visible,sea,paint,paintAlpha,weights:surfaceMaterials,character:surfaceCharacter,
  forest:visibleForest()?forest:null,allowed:woodland?.allowed,contours,grid:!t&&grid,flat:!!t,
  picture,cam:t?overhead(t,w,h):camera,still:picture?{matches:true}:motionQuery??{matches:false}
 })
 if(ok&&!picture&&!motionQuery?.matches&&!document.hidden&&!$('library')?.open)
  breeze=setTimeout(scheduleFrame,1000/24)
 return ok
}
import {initNames} from 'lw/place-names.mjs'
let namesPanel
import {CANVAS,startGround} from 'lw/new-world.mjs'
import {brushDefaults,holdAmount,startStrength} from 'lw/sculpt.mjs'
import {BRUSHES,brushOutline,brushPatches,SOFT,sweep} from 'lw/brush-shapes.mjs'
import {brushPictures} from 'lw/brush-pictures.mjs'
import {feathered,keepSculpting,linePass,sculpt,sculptAlong} from 'lw/strokes.mjs'
import {encodeHeightmap16, readHeightmap} from 'lw/heightmap.mjs';
import {groundFrom, heightmapText, mapPdf, printDots} from 'lw/map-files.mjs';
import {createShare} from 'lw/share-map.mjs';
import {INK_BRUSHES,parchmentRelief} from 'lw/parchment.mjs';
import {BIOME_BRUSHES,biomeCell,coveSetting} from 'lw/biome-paint.mjs';
import {paletteMarkup,attachSwatchTips} from 'lw/paint-palette.mjs';
import{wandDab,springSupply,dryArea,feedSprings,feedTrail,WAND_DEFAULTS,STROKE_WATER,creekRoute}from'lw/river-wand.mjs';
import{erodeField,slump,settleSuspended,talusSlope,EROSION_LEVELS,DEFAULT_EROSION}from'lw/erosion.mjs';
import{createRelief}from'lw/relief.mjs';
import {createMapPicture} from 'lw/map-picture.mjs';
import {cutOut,empty,gridOf,grow,join,putBack,whole} from 'lw/windows.mjs';
import {createMapDetail, packTerrainDetail} from 'lw/terrain-detail.mjs';
import {createBasinFill,MAX_WATER_DROPS,floodCuts} from 'lw/water-dropper.mjs';
import{EARTHEN_MATERIALS}from'lw/earthen.mjs';
import{MATERIAL_IDS,encodeProjectMaterials,loadProjectMaterials,applyMaterialCoverage}from'lw/material-paint.mjs';
import{MATERIAL_CHARACTER,NEUTRAL_CHARACTER,characterByte,applyCharacter,encodeCharacter,decodeCharacter}from'lw/material-character.mjs';
import{buildWoodland,createForestHabitatCache}from'lw/forests.mjs';
import{makeRoute,applyRoute,routeTouches,routeWork,PROJECT_WORK_LIMIT,routeRadius,routeFractions,reflowRivers,validRoute,MAX_ROUTES,MAX_ROUTE_POINTS}from'lw/routes.mjs';
import{removeSpikes,DEFAULT_FLOOR,DEFAULT_CEILING,FLOOR_MAX,CEILING_MIN,MIN_RANGE,finishSeaCut}from'lw/terrain.mjs';
import{brushDelta,resizeBrush,normalizeProject,defaultLayers,isWorldSize,isWorldDims}from'lw/editor.mjs';
import{openLibrary,worldMeta,activeWorlds,deletedWorlds,sortWorlds,copyName}from'lw/library.mjs';
import{renderWorldCards,renderTrash,renderWorldMenu,libraryFootText}from'lw/library-view.mjs';
import{drawLandmark,createLandmarkAtlas,ATLAS_TYPES}from'lw/landmarks.mjs';
import{MATERIALS,blendPaint,coastStroke}from'lw/brushes.mjs';
import{drawShape,drawProjectedShape}from'lw/shapes.mjs';
import{renderTerrain,projectTerrain,pickTerrain,sampleTerrain,terrainScale,verticalScale,createFrameScheduler}from'lw/terrain3d.mjs';
import{initUI}from'lw/ui.mjs';
import{createTerrainPreview,viewDirection}from'lw/preview3d.mjs';
import{toolIcon}from'lw/icons.mjs';
import{touchesShape}from'lw/eraser.mjs';
import {createWaterField, writeWater, seaConnected, SPILL_MARGIN, WET} from 'lw/water-field.mjs';
import{createGPUTerrain}from'lw/gpu-terrain.mjs';
import{createWoods,createCrownPictures}from'lw/studio-woods.mjs';
import{createTours}from'lw/tours.mjs';
// The brush in hand, for every tool that takes one, and whether it draws straight lines.
let brushChosen=false;
let inHand={kind:'soft',square:false},straight=false;
// The straight line being aimed, if any (see layLine).
let aimedLine=null;
let terrainPreview=null;let N=256,H=256,G=256;const $=id=>document.getElementById(id),map=$('map'),ctx=map.getContext('2d'),mini=$('preview'),mc=mini.getContext('2d');let heights=startGround('land'),paint=new Uint8Array(N*H),tool='land',material=1,view='terrain',sea=62,water=true,shade=true,contours=true,grid=false,zoom=1,pan={x:0,y:0},undo=[],redo=[],down=false,last=null,modified=false,rotation=0,saveTimer,marks=[],layers=defaultLayers(),selectedShape='heartland',brushPosition=null,nameEditSnapshot=null,paintColors=new Uint8ClampedArray(N*H*3),paintAlpha=new Float32Array(N*H),drawings=[],workspaceMode='2d',camera={yaw:-.65,pitch:.65,zoom:1},orbitPointer=null,paintStroke=null,sceneDirty=true,gpu=null,gpuFailed=false,gpuFailureReason='',orbitMode=false,lastFrameTime=0,averageFps=0,eraseTarget='surface',routes=[],routeDraft=null,routeHover=null,riverWater=new Float32Array(N*H).fill(-1),surfaceHeights=heights;
document.querySelectorAll('[data-tool]').forEach(button=>{button.querySelector('b').outerHTML=toolIcon(button.dataset.tool);button.title={path:'Place a path (J)',river:'Carve a river (V)',land:'Build a coast · Shift cuts channels from the ocean (C)',raise:'Raise terrain (R)',lower:'Lower terrain (L)',smooth:'Smooth terrain (Q)',flatten:'Flatten terrain (F)',paint:'Paint surface (B / P)'}[button.dataset.tool];button.setAttribute('aria-label',button.title);});
$('rail-settings').innerHTML=toolIcon('settings');
let surfaceMaterials=new Uint8Array(N*H*MATERIAL_IDS.length),surfaceCharacter=new Uint8Array(N*H).fill(NEUTRAL_CHARACTER),forest=new Float32Array(N*H),woodland=null;const forestHabitat=createForestHabitatCache();
let spacePan=false;
// What has changed since the last drawing, as boxes of cells: the surface (3D,
// picking, where trees stand), the picture of the map, and the water on it.
let surfaceBox=whole(G),pictureBox=whole(G),waterBox=whole(G);
// All that the stroke in hand has touched, and where water has been moving.
let strokeBox=null,flowBox=null;
const around=(a,b,r)=>({x0:Math.floor(Math.min(a.x,b.x)-r),y0:Math.floor(Math.min(a.y,b.y)-r),x1:Math.ceil(Math.max(a.x,b.x)+r)+1,y1:Math.ceil(Math.max(a.y,b.y)+r)+1});
// Relief and water give the last cell of a region, boxes the one after it.
const boxOf=region=>region&&{x0:region.x0,y0:region.y0,x1:region.x1+1,y1:region.y1+1};
const routeBox=route=>{const xs=route.points.map(p=>p.x),ys=route.points.map(p=>p.y),r=route.width*1.5+2;return around({x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)},r);};
function changed(box){namesPanel?.changed();if(!box)return;const b=grow(box,0,G);if(empty(b))return;surfaceBox=join(surfaceBox,b);pictureBox=join(pictureBox,b);sceneDirty=true;}
const wakeWater=box=>field.wake(box.x0,box.y0,box.x1-1,box.y1-1);
let surfaceBounds=null,uploadedSurfaceLayout,rendererOceanReady=false;
const oceanMap = document.createElement('canvas'), oceanContext = oceanMap.getContext('2d');
let field = createWaterField(G,{calmSea:true}), oceanImage;
let waterDrops=[], basinFill=createBasinFill(G), dropperEnabled=false, basinMode=false;
const droppingWater=()=>tool==='river'&&dropperEnabled;
const fillingBasin=()=>tool==='river'&&basinMode;
const waterTool=()=>droppingWater()||fillingBasin();
// Water itself is never saved. A reopened world places the sea at once and
// refills everything else, visibly, from its sources: what the droplet poured at
// each cell (pourLog), every spring a River stroke started (springLog, replayed
// with its full supply) and basin levels (waterDrops).
let pourLog=new Float32Array(N*H), springLog=[], releases=[], pouring=false, lastFlowFrame=null, terrainEdited=false;
const basinState=new Map();
// Water ticks every FLOW_TICK ms and takes as many steps as fit in FLOW_BUDGET
// ms (at most MAX_STEPS), so a small moving region runs fast and a whole-map
// surge slows down instead of stalling. Erosion runs a fixed EROSION_STEPS per
// tick so carving speed does not depend on the machine.
const FLOW_TICK=30,MAX_STEPS=8,STEADY_STEPS=2,FLOW_BUDGET=6,EROSION_STEPS=2;
// Sources are tuned per 90 ms, the original tick, so their totals are unchanged.
const SOURCE_SCALE=FLOW_TICK/90,addWater=(i,v)=>field.add(i,v);
// Saved pours are released over REFILL_MS when a world opens; a basin rises
// BASIN_RISE per tick until it reaches its level.
const REFILL_MS=1500,BASIN_RISE=.15,BASIN_SPRING=.3;
// Every creek (and every river from older maps) is a source that never runs
// dry: it feeds the field at the head of its route, CREEK_FLOW per 90 ms for a
// creek 8 blocks wide, more for wider ones. Its water runs down the carved
// channel; nothing is drawn along the route any more.
const CREEK_FLOW=.25;let creekCache=null;
function creekSources(){if(creekCache)return creekCache;creekCache=[];for(const r of routes){if(r.type!=='river'||!r.points?.length)continue;const p=r.points[0],x=Math.max(1,Math.min(N-2,Math.round(p.x))),y=Math.max(1,Math.min(H-2,Math.round(p.y))),cell=y*N+x;if(heights[cell]<sea)continue;creekCache.push({cell,rate:CREEK_FLOW*Math.max(2,Math.min(32,r.width||8))/8});}return creekCache;}
// Rebuilding the terrain texture is the expensive part, so carving redraws the
// ground at most every REDRAW_TICK ms however often the water steps.
const REDRAW_TICK=90,AFTER_REDRAW_TICK=600;let lastFlowRedraw=-Infinity;
// The edit window: erosion runs while a terrain, River or droplet edit is held
// and for a while after release, all inside that edit's undo step, until the
// water stops cutting or the time runs out. Outside it water flows but never
// carves, so running creeks do not keep reshaping a map on their own.
// Relief in motion (relief.mjs): terrain tools write a target and the bed eases
// toward it, so land heaves out of the sea and sinks into it. Instant on hidden
// tabs and under reduced motion. Ground that rises out of the water is wet for
// a few seconds (`wet`, drawn by writeWater), drying WET_DRY per 30 ms tick.
let relief=createRelief(G),reliefBox=null,lastReliefFrame=null,lastReliefRedraw=-Infinity,wet=new Float32Array(N*H),wetBox=null;
const RELIEF_REDRAW=33,WET_DRY=.01;
const easing=()=>!document.hidden&&!motionQuery?.matches;
function terrainBed(){return easing()?relief.begin(heights):heights;}
function landRelief(){const box=boxOf(relief.flush(heights));if(box){wakeWater(box);refresh(box);}}
function markWet(i){if(!aimedLine?.pre&&field.depth[i]>WET){wet[i]=1;const x=i%N,y=(i-x)/N;wetBox=wetBox?{x0:Math.min(wetBox.x0,x),y0:Math.min(wetBox.y0,y),x1:Math.max(wetBox.x1,x),y1:Math.max(wetBox.y1,y)}:{x0:x,y0:y,x1:x,y1:y};}}
// Ground still under water once the water has come to rest stays there: nothing to dry.
function dryWet(){if(!wetBox)return;let any=false;for(let y=wetBox.y0;y<=wetBox.y1;y++)for(let x=wetBox.x0,i=y*N+x;x<=wetBox.x1;x++,i++){const v=wet[i];if(v>0){wet[i]=field.depth[i]>WET?(field.awake?v:0):Math.max(0,v-WET_DRY);if(wet[i]>0)any=true;}}waterBox=join(waterBox,boxOf(wetBox));if(!any)wetBox=null;}
// One frame of easing: move the bed, let the water react, redraw the ground.
function stepRelief(time){
 if(!relief.active){lastReliefFrame=null;return;}
 // a hidden tab or reduced motion: land everything now, no animation
 if(!easing()){lastReliefFrame=null;if(document.hidden){const box=boxOf(relief.flush(heights));if(box){wakeWater(box);changed(box);}}else landRelief();return;}
 const dt=lastReliefFrame===null?16:Math.min(64,time-lastReliefFrame);lastReliefFrame=time;
 const box=relief.step(heights,dt,markWet);
 if(box){field.wake(box.x0,box.y0,box.x1,box.y1);reliefBox=join(reliefBox,boxOf(box));if(time-lastReliefRedraw>=RELIEF_REDRAW||!relief.active){lastReliefRedraw=time;refresh(reliefBox);reliefBox=null;}}
 if(relief.active)requestFrame();}
const AFTERCARVE_MS=4000,AFTERCARVE_QUIET=10,CARVE_EPS=.002;
// Closing the window: up to SETTLE_MS of settling (deposit only) until less than
// SETTLED is still carried, so the water clears gradually.
const SETTLE_MS=1200,SETTLED=.05;
function suspendedIn(box){if(!box||!field.carrying)return 0;let s=0;for(let y=box.y0;y<=box.y1;y++)for(let x=box.x0,i=y*N+x;x<=box.x1;x++,i++)s+=field.sediment[i];return s;}
let session=null,erosionLevel=DEFAULT_EROSION;
try{const saved=localStorage.getItem('landwright-erosion');if(saved in EROSION_LEVELS)erosionLevel=saved;}catch{}
const erosion=()=>EROSION_LEVELS[erosionLevel];
const carving=()=>!!session&&(down||session.after);
// How far beyond the brush erosion may act: a stroke's water runs on downhill.
const reachFor=t=>t==='river'||t==='pour'?24:8;
function startSession(kind){const e=erosion();session=e.power||e.slump?{kind,after:false,quiet:0,box:null}:null;}
function growSession(ax,ay,bx,by){if(!session)return;const r=reachFor(session.kind),b=session.box;session.box={x0:Math.max(0,Math.floor(Math.min(b?.x0??Infinity,ax-r))),y0:Math.max(0,Math.floor(Math.min(b?.y0??Infinity,ay-r))),x1:Math.min(N-1,Math.ceil(Math.max(b?.x1??-Infinity,bx+r))),y1:Math.min(H-1,Math.ceil(Math.max(b?.y1??-Infinity,by+r)))};}
// Each cell's angle of repose from its painted material.
const SANDY=new Set([2,5,8,9]),ROCKY=new Set([3,11,12]);
let talusCache=null;
const talusAt=i=>{talusCache??={sand:talusSlope(G,'sand'),soil:talusSlope(G,'soil'),rock:talusSlope(G,'rock')};const m=paint[i];return ROCKY.has(m)?talusCache.rock:SANDY.has(m)?talusCache.sand:talusCache.soil;};
function erodeSession(){
 const e=erosion(),box=session.box;if(!box)return 0;let changed=0;
 // while the ground is still easing, carry erosion's changes into its target
 let before=null;if(relief.active){const w=box.x1-box.x0+1;before=new Float32Array(w*(box.y1-box.y0+1));for(let y=box.y0;y<=box.y1;y++)before.set(heights.subarray(y*N+box.x0,y*N+box.x1+1),(y-box.y0)*w);}
 for(let k=0;k<EROSION_STEPS;k++)changed+=erodeField(heights,field,G,{power:e.power,floor:heightFloor,ceiling:heightCeiling,sea,settling:!!session.settling,region:box});
 // banks slump every other tick: they move slowly and it halves the cost
 if(e.slump&&!session.settling&&(session.tick=(session.tick||0)+1)%2===0)changed+=slump(heights,G,box,{rate:e.slump*2,floor:heightFloor,talusAt});
 if(before&&changed)relief.shift(box,before,heights);
 if(changed>CARVE_EPS)field.wake(box.x0,box.y0,box.x1,box.y1);
 return changed;}
// Release: keep the window open while the water works, unless motion should not play out.
function releaseSession(){if(!session){finishWand();return;}if(document.hidden||motionQuery?.matches){finishSession();return;}session.after=true;session.quiet=0;lastFlowFrame=null;requestFrame();}
// Close the window: drop what the water still carries, finish the River stroke
// (refit its creek to the carved bed) and save.
function finishSession(){const open=session;session=null;const box=join(boxOf(open?.box),settleSuspended(heights,field,{ceiling:heightCeiling,sea}));finishWand();if(open){if(box)wakeWater(box);refresh(join(box,flowBox));flowBox=null;if(open.after)persist();}}
const savedPours=()=>{const out=[];for(let i=0;i<pourLog.length;i++)if(pourLog[i]>=.00001)out.push([i,Math.round(pourLog[i]*1e5)/1e5]);return out;};
const hasInlandSources=()=>springLog.length>0||pourLog.some(v=>v>0);
function queueRefill(){releases=[];for(let i=0;i<pourLog.length;i++)if(pourLog[i]>0)releases.push({cell:i,left:pourLog[i],rate:Math.max(.02,pourLog[i]*FLOW_TICK/REFILL_MS)});}
// The cells a basin fills (cached until the bed changes), or null if it leaks.
function basinFor(drop){let b=basinState.get(drop);if(b)return b;const mark=new Float32Array(N*H).fill(-1),closed=basinFill(heights,drop.cell,drop.level,mark),cells=[];if(closed)for(let i=0;i<mark.length;i++)if(mark[i]>=0)cells.push(i);b={cells:closed?cells:null,full:false};basinState.set(drop,b);return b;}
function feedBasin(drop){const b=basinFor(drop);if(b.full)return false;let fed=false;
 if(b.cells){for(const i of b.cells){const room=drop.level-heights[i]-field.depth[i];if(room>.01){field.add(i,Math.min(BASIN_RISE,room));fed=true;}}}
 else{const room=drop.level-heights[drop.cell]-field.depth[drop.cell];if(room>.01){field.add(drop.cell,Math.min(BASIN_SPRING,room));fed=true;}}
 if(!fed)b.full=true;return fed;}
function drainBasin(drop){const b=basinFor(drop);for(const i of b.cells??[drop.cell])field.remove(i);basinState.delete(drop);}
function feedSources(){
 if(releases.length){for(const r of releases){const v=Math.min(r.left,r.rate);field.add(r.cell,v);r.left-=v;}releases=releases.filter(r=>r.left>1e-6);}
 if(springs.length){feedSprings(addWater,springs,SOURCE_SCALE);springs=springs.filter(spring=>spring.remaining>0);}
 if(layers.rivers.visible){for(const drop of waterDrops)feedBasin(drop);for(const c of creekSources())field.add(c.cell,c.rate*SOURCE_SCALE);}}
const sourcing=()=>pouring||!!wandStroke||!!session||!!wetBox||layers.rivers.visible&&creekSources().length>0||springs.length>0||releases.length>0||waterDrops.some(drop=>!basinFor(drop).full);
// Put every pending source in at once and let the water settle (map images of
// worlds that are not open, and reduced motion).
function primeWater(budget=1200){for(const r of releases)field.add(r.cell,r.left);releases=[];for(const drop of waterDrops){const b=basinFor(drop);for(const i of b.cells??[])field.add(i,Math.max(0,drop.level-heights[i]-field.depth[i]));}const t=performance.now();while(field.awake&&performance.now()-t<budget)field.step(heights);waterBox=whole(G);}
// Water changes where it moves, which is noted before and after each step.
function noteFlow(){if(!field.awake)return;const box=grow(boxOf(field.region()),2,G);waterBox=join(waterBox,box);flowBox=join(flowBox,box);}
function updateWater(time){
 if(document.hidden){lastFlowFrame=null;return waterBox?redrawWater():false;}
 if(field.awake||sourcing()){
  if(lastFlowFrame===null)lastFlowFrame=time-FLOW_TICK;
  if(time-lastFlowFrame>=FLOW_TICK){
   lastFlowFrame=time;const started=performance.now();
   if(pouring&&last?.hit&&layers.rivers.visible&&!layers.rivers.locked)addPour(last);
   feedSources();
   dryWet();
   if(wandStroke&&down&&!wandStroke.drying)feedTrail(addWater,wandStroke.trail,STROKE_WATER,SOURCE_SCALE);
   let carved=false;
   if(carving()&&erodeSession()>CARVE_EPS){carved=true;terrainEdited=true;}
   // Reduced motion: the sea takes any ground it newly reaches at once, and
   // everything else settles quickly instead of animating.
   if(motionQuery?.matches&&field.awake){const reached=field.settleSea(heights);waterBox=join(waterBox,reached);flowBox=join(flowBox,reached);}
   // Creeks running on their own need far fewer steps than an edit in progress.
   const steady=!session&&!pouring&&!wandStroke&&!releases.length;
   const steps=motionQuery?.matches?MAX_STEPS*6:steady?STEADY_STEPS:MAX_STEPS,budget=motionQuery?.matches?FLOW_BUDGET*2:FLOW_BUDGET;
   for(let k=0;k<steps&&field.awake;k++){noteFlow();field.step(heights);if(performance.now()-started>budget)break;}
   noteFlow();
   if(session?.after){
    if(session.settling){if(time>=session.settleUntil||suspendedIn(session.box)<SETTLED)finishSession();}
    else{session.afterUntil??=time+AFTERCARVE_MS;session.quiet=carved?0:session.quiet+1;
     // the carving is done: let the mud drop out over a moment, then close
     if(time>=session.afterUntil||session.quiet>=AFTERCARVE_QUIET){if(suspendedIn(session.box)<SETTLED)finishSession();else{session.settling=true;session.settleUntil=time+SETTLE_MS;}}}}
   // after release the bed changes slowly, so it can redraw less often
   const redrawDue=time-lastFlowRedraw>=(session?.after?AFTER_REDRAW_TICK:REDRAW_TICK);
   // while the pointer is down the stroke itself redraws the ground on every
   // move, so erosion only needs to once the stroke is released
   if(terrainEdited&&redrawDue&&!down){terrainEdited=false;lastFlowRedraw=time;refresh(boxOf(session?.box)??undefined);}
  }
  requestFrame();
 }
 return waterBox?redrawWater():false;
}
// Draw the water layer (2D overlay and 3D ocean texture) and the visible water
// surface for 3D, where the water or the ground has changed.
function redrawWater(){
 landscape.waterChanged();
 let box=waterBox;waterBox=null;
 if(!oceanImage||oceanMap.width!==N||oceanMap.height!==H){oceanMap.width=N;oceanMap.height=H;oceanImage=oceanContext.createImageData(N,H);oceanVisible=false;}
 if(!oceanSurface()){oceanVisible=false;surfaceHeights=baseSurface;return true;}
 if(visibleOceanSurface?.length!==heights.length){visibleOceanSurface=new Float32Array(heights.length);oceanVisible=false;}
 if(!oceanVisible)box=whole(G);
 if(!box)return true;
 const any=writeWater(heights,field,baseSurface,oceanImage.data,visibleOceanSurface,{inland:layers.rivers.visible,sea,wet:wetBox?wet:null,w:N,box});
 oceanVisible||=any;
 surfaceHeights=oceanVisible?visibleOceanSurface:baseSurface;
 oceanContext.putImageData(oceanImage,0,0,box.x0,box.y0,box.x1-box.x0,box.y1-box.y0);
 return true;
}

let baseSurface = heights, oceanVisible = false, visibleOceanSurface;
const isParchment = () => view==='parchment';
const oceanSurface = () => water && view !== 'height' && !isParchment();
const motionQuery = document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
let detailPixels, detailStamp=0, mapDetail, mapDetailCanvas, mapDetailFailed=false;
function drawMapDetail(t,w,h){
 if(view!=='terrain'||t.scale<=3||!detailPixels||!w||!h||mapDetailFailed)return;
 if(!mapDetail){
  mapDetailCanvas=document.createElement('canvas');
  try{mapDetail=createMapDetail(mapDetailCanvas);}catch{}
  if(!mapDetail){mapDetailFailed=true;return;}
  mapDetailCanvas.addEventListener('webglcontextlost',()=>{mapDetailFailed=true;});
 }
 mapDetail.render(detailPixels,detailStamp,G,t,w,h,map.width,map.height,shade&&layers.elevation.visible);
 ctx.drawImage(mapDetailCanvas,0,0,w,h);
}
const groundMap=document.createElement('canvas'),groundContext=groundMap.getContext('2d');groundMap.width=N;groundMap.height=H;
const forestMap=document.createElement('canvas');forestMap.width=forestMap.height=1024;const forestContext=forestMap.getContext('2d');
const materials=MATERIALS;
let biomeBrush=null,inkSelected=false;
// Character dial per ground material, remembered for the session (like Strength).
const characterSettings={};
const characterOf=id=>characterSettings[id]??50;
function syncCharacterDial(){
 const dial=MATERIAL_CHARACTER[material],show=tool==='paint'&&!!dial&&!paintingBiome()&&!(isParchment()&&inkSelected);
 $('character-label').hidden=!show;if(!dial)return;
 $('character-name').textContent=dial.name;$('character-low').textContent=dial.low;$('character-high').textContent=dial.high;
 $('character').value=characterOf(material);$('characterout').value=$('character').value+'%';
 $('character').setAttribute('aria-label',`${dial.name}: ${dial.low} to ${dial.high}`);
}
// Shift erases what the paint in hand puts down, until someone picks something else.
const ERASES={surface:'paint',forests:'trees',rivers:'river water',landmarks:'old landmarks',shapes:'old drawings'};
const ERASE_NOTES={surface:'Brings back the natural ground. Its shape stays.',forests:'Thins out or clears the trees. The ground stays.',rivers:'Takes the water out of a river. Its bed stays.',landmarks:'Removes every landmark the brush touches.',shapes:'Removes every drawing the brush touches.'};
const usualEraseTarget=()=>material===4?'forests':'surface';
const glCanvas=$('terrain-gl'),combined=document.createElement('canvas'),composite=combined.getContext('2d');combined.width=combined.height=1024;
const picture=createMapPicture(groundMap);
const landmarkAtlas=createLandmarkAtlas();
const tiny=document.createElement('canvas');tiny.width=N;tiny.height=H;const tinyCtx=tiny.getContext('2d');let fallbackPixels=null;
let grainNoise=Float32Array.from({length:N*H},(_,i)=>(Math.sin(i*78.233)*43758.5453)%1*4);
let frameRequested=false;
const requestFrame=createFrameScheduler(renderFrame);
function scheduleFrame(){frameRequested=true;requestFrame();}

// One palette, grouped by what is being painted (paint-palette.mjs). Selection
// state is applied by selectTool().
$('palette').innerHTML=paletteMarkup({materials:EARTHEN_MATERIALS,biomes:BIOME_BRUSHES});
let traces=[],traceKind=null,traceSeed=0,traceStroke=null,traceShift=false,network=null;
const tracing=()=>tool==='paint'&&!!traceKind;
const traceRow=document.createElement('div');
traceRow.className='paint-group';traceRow.setAttribute('role','group');traceRow.setAttribute('aria-labelledby','paint-group-traces');
traceRow.innerHTML='<span id="paint-group-traces" class="paint-group-title">Traces</span><span class="paint-swatches"></span>';
$('palette').append(traceRow);
for(const kind of kinds){
 const btn=document.createElement('button');
 btn.type='button';btn.dataset.trace=kind;btn.dataset.tip='Click to place · Drag to repeat';btn.setAttribute('aria-label',kind);
 const icon=document.createElement('canvas');icon.width=icon.height=80;icon.className='swatch';
 const c=icon.getContext('2d');c.fillStyle='#88915f';c.fillRect(0,0,80,80);
 renderTraces(c,[{x:0,y:0,kind,angle:-.28,size:60,seed:0}],(x,y,z)=>({x:40+x,y:53+y*.65-z*.75}),0,.7);
 btn.append(icon);traceRow.lastChild.append(btn);
 btn.onclick=()=>{traceKind=kind;biomeBrush=null;inkSelected=false;selectTool('paint');scheduleFrame()};
}
const tracePanel=document.createElement('div');
tracePanel.id='trace-options';tracePanel.hidden=true;
tracePanel.innerHTML=`<label>Size <output id="trace-size-out">12</output><input id="trace-size" type="range" min="4" max="26" value="12"></label>
<label>Density <output id="trace-density-out">55%</output><input id="trace-density" type="range" min="0" max="100" value="55"></label>
<label>Rotation <output id="trace-angle-out">0°</output><input id="trace-angle" type="range" min="0" max="345" step="15" value="0"></label>
<label><input type="checkbox" id="trace-align"> Follow slope</label>
<div><button id="trace-vary">Variation 1</button> <button id="trace-erase" aria-pressed="false">Erase</button></div>
<p>Drag empty ground to paint.<br>Drag a trace to move it.<br>Shift to erase · Shift + wheel to turn</p>`;
$('palette').after(tracePanel);
const traceStyle=document.createElement('style');
traceStyle.textContent='#trace-options{margin-top:10px;border-top:1px solid var(--border);padding-top:6px}#trace-options label{display:block;font-size:11px;margin:6px 0}#trace-options output{float:right;color:var(--accent)}#trace-options input[type=range]{display:block;width:100%;margin:4px 0}#trace-options button{padding:5px 8px;background:var(--surface);border:1px solid var(--border);border-radius:5px}#trace-options button[aria-pressed=true]{color:#ef9b80;border-color:currentColor}#trace-options p{font-size:11px;line-height:1.5;color:var(--secondary);margin:6px 0}';
document.head.append(traceStyle);
for(const [id,suffix] of [['size',''],['density','%'],['angle','°']]){
 const input=$('trace-'+id);
 input.oninput=()=>{$('trace-'+id+'-out').value=input.value+suffix;scheduleFrame()};
}
$('trace-vary').onclick=()=>{traceSeed=(traceSeed+1)%5;$('trace-vary').textContent='Variation '+(traceSeed+1);scheduleFrame()};
const removing=()=>traceShift||$('trace-erase').getAttribute('aria-pressed')==='true';
$('trace-erase').onclick=()=>{$('trace-erase').setAttribute('aria-pressed',String($('trace-erase').getAttribute('aria-pressed')!=='true'));scheduleFrame()};
function imprint({x,y},index=0){
 const size=+$('trace-size').value,seed=(traceSeed+index)%65536;
 let angle=+$('trace-angle').value*Math.PI/180;
 if($('trace-align').checked){
  const z=(u,v)=>sampleTerrain(u,v,heights,sea,false,G);
  const a=z(x-1,y)-z(x+1,y),b=z(x,y-1)-z(x,y+1);
  if(Math.hypot(a,b)>.05)angle+=Math.atan2(-a,b);
 }
 if(index&&traceKind==='Cottage')angle+=.18*Math.sin(seed*23);
 return {kind:traceKind,x,y,size,angle:angle%(2*Math.PI),seed};
}
function dabTrace(p){
 const m=imprint(p,traceStroke.count);
 if(!(p.x>=0&&p.y>=0&&p.x<N&&p.y<H))return;
 const erase=removing();
 let hit;
 if(erase){
  let d=Infinity;
  for(const t of traces){const gap=distance(t,p);if(gap<d&&gap<=.54*t.size){hit=t;d=gap}}
  if(!hit)return;
 }else{
  const r=m.size*.55;
  if(Math.min(m.x,m.y,N-1-m.x,H-1-m.y)<r)return;
  if(traces.length>=limit){if(!traceStroke.warned)notify('This world has reached 500 traces.');traceStroke.warned=true;return}
  if(traces.some(t=>distance(m,t)<.54*(t.size+m.size)))return;
 }
 if(!traceStroke.changed){snapshot();traceStroke.changed=true}
 if(erase)traces.splice(traces.indexOf(hit),1);
 else{traces.push(m);traceStroke.count++}
 network=null;scheduleFrame();
}
function sweepTraces(from,to){
 if(!from.hit||!to.hit)return;
 const {moving,dx,dy}=traceStroke;
 if(moving){
  const x=to.x+dx,y=to.y+dy;
  if(Math.min(x,y,N-1-x,H-1-y)<moving.size*.55||traces.some(t=>t!==moving&&distance(t,{x,y})<.54*(t.size+moving.size)))return;
  if(!traceStroke.changed){snapshot();traceStroke.changed=true}
  Object.assign(moving,{x,y});network=null;scheduleFrame();return;
 }
 const length=distance(from,to);
 if(!length)return;
 const gap=removing()?1:+$('trace-size').value*(2.9-.0175*+$('trace-density').value);
 for(let d=gap-traceStroke.tail;d<=length;d+=gap){
  if(d>0)dabTrace({x:from.x+(to.x-from.x)*d/length,y:from.y+(to.y-from.y)*d/length});
 }
 traceStroke.tail=(traceStroke.tail+length)%gap;
}
function finishTraces(){
 if(!traceStroke)return false;
 const changed=traceStroke.changed;
 traceStroke=null;down=false;last=null;
 if(changed){renderLayers();refresh();persist()}
 scheduleFrame();return true;
}
function traceView(c,t,w,h,exporting=false){
 if(!layers.traces.visible||view==='height')return;
 const hover=!exporting&&tracing()&&!layers.traces.locked&&!spacePan&&!orbitPointer&&(!orbitMode||t)&&!down&&brushPosition?.hit?imprint(brushPosition):null;
 if(!traces.length&&!hover)return;
 const project=t?(x,y)=>({x:t.x+x*t.scale,y:t.y+y*t.scale}):
  (x,y,z,m)=>projectTerrain(x,y,sampleTerrain(m.x,m.y,surfaceHeights,sea,false,G)+z/verticalScale(G),w,h,camera);
 c.save();
 if(t){c.beginPath();c.rect(t.x,t.y,N*t.scale,H*t.scale);c.clip()}
 renderTraces(c,traces,project,t?0:camera.yaw,t?Math.PI/2:camera.pitch,hover,removing(),network??=links(traces));
 c.restore();
}

attachSwatchTips($('palette-section'));

function notify(s,action){if($('library')?.open){libraryToast(s,action);return;}$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(notify.t);notify.t=setTimeout(()=>$('toast').classList.remove('show'),2400)}
// Brings the surface up to date where the ground, the trees or their creeks
// changed. Picking needs it at once; the picture can wait for the next frame.
let dampLand=false;
function updateSurface(){
 if(!surfaceBox)return;
 let near=grow(surfaceBox,1,G);surfaceBox=null;
 const habitat=forestHabitat.get(routes,G),isWet=i=>field.depth[i]>.05&&heights[i]>=sea;
 if(woodland?.coverage.length!==N*H){woodland={n:G,coverage:new Float32Array(N*H),allowed:new Uint8Array(N*H),light:new Float32Array(N*H)};baseSurface=new Float32Array(N*H);near=whole(G);}
 if(near.x1-near.x0===N&&near.y1-near.y0===H)dampLand=false;
 // Trees keep out of the water that is there, or else out of creek beds.
 if(!dampLand){
  for(let y=near.y0;y<near.y1&&!dampLand;y++)for(let i=y*N+near.x0,end=y*N+near.x1;i<end;i++)if(isWet(i)){dampLand=true;break;}
  if(dampLand&&routes.some(r=>r.type==='river'))pictureBox=near=whole(G);
 }
 const win=grow(near,6,G),n=gridOf(G,win),cut=a=>cutOut(a,G,win),bed=cut(heights);
 let keepOut;
 if(dampLand){keepOut=new Float32Array(bed.length).fill(-1);for(let y=win.y0,k=0;y<win.y1;y++)for(let x=win.x0;x<win.x1;x++,k++)if(isWet(y*N+x))keepOut[k]=bed[k]+1;}
 else keepOut=cut(habitat.riverWater);
 const made=buildWoodland({n,heights:bed,forest:cut(forest),sea,riverWater:keepOut,paths:cut(habitat.paths),shade:shade&&layers.elevation.visible});
 // Clear the rendered canopy only. Hiding Traces brings back the painted forest.
 if(layers.traces.visible)for(const m of traces){
  const r=.54*m.size;
  for(let y=Math.max(win.y0,Math.floor(m.y-r));y<Math.min(win.y1,m.y+r);y++)
   for(let x=Math.max(win.x0,Math.floor(m.x-r));x<Math.min(win.x1,m.x+r);x++){
    if(Math.hypot(x-m.x,y-m.y)>r)continue;
    const i=(y-win.y0)*(win.x1-win.x0)+x-win.x0;
    made.allowed[i]=made.coverage[i]=0;
   }
 }
 for(const key of ['coverage','allowed','light'])putBack(woodland[key],G,win,made[key],near);
 let top=bed;
 if(isParchment()){const ocean=new Uint8Array(bed.length);for(let y=win.y0,k=0;y<win.y1;y++)for(let x=win.x0;x<win.x1;x++,k++)ocean[k]=field.depth[y*N+x]>WET?1:0;top=parchmentRelief(bed,n,sea,water,ocean,cut(riverWater));}
 putBack(baseSurface,G,win,top,near);
 waterBox=join(waterBox,near);
 treeBox=join(treeBox,near);
}
// The trees (studio-woods.mjs) follow the ground, the paint and the water. Their
// crowns are pictures; forestMap holds only the shade and the floor beneath them.
// While a brush is down they may trail it by a moment, so that it stays quick.
const crowns=createCrownPictures(()=>document.createElement('canvas'));
let woods=null,treeBox=null,treesRest=0;
function growTrees(hurry){
 if(woods?.n!==G){woods=createWoods(G,crowns);treeBox=whole(G);forestMap.width=N*4;forestMap.height=H*4;surfaceBounds=whole(G);}
 const begin=performance.now();
 if(!treeBox)return;
 if(down&&!hurry&&begin<treesRest){scheduleFrame();return;}
 const box=treeBox;treeBox=null;
 const area=woods.update({heights,density:forest,allowed:woodland.allowed,light:woodland.light,sea},box);
 if(area){
  const {data,width,height}=woods.shade(area);
  forestContext.putImageData(new ImageData(data,width,height),area.x0*4,area.y0*4);
  surfaceBounds=join(surfaceBounds,grow(area,4,G));
 }
 const end=performance.now();treesRest=end+Math.max(70,3*(end-begin));
}
// The crowns seen from above, over everything else on the flat map. Where a tree
// is larger on screen than in the picture kept of them all, it is drawn afresh.
// That drawing reaches past the edges of the window, so that panning only moves it.
let closeUp=null,closeUpOf='',closeUpAt=null;
function drawCrowns(t,w,h){
 if(!woods?.count)return;
 const d=map.width/w,per=t.scale*d;
 if(per<=woods.per*1.4){ctx.save();if(per<woods.per*.45)ctx.imageSmoothingQuality='medium';ctx.drawImage(woods.picture(),t.x,t.y,N*t.scale,H*t.scale);ctx.restore();return;}
 const spare=Math.round(Math.min(map.width,map.height)*.25),x=Math.round(t.x*d),y=Math.round(t.y*d),look=[per,map.width,map.height,woods.stamp].join();
 if(look!==closeUpOf||Math.abs(x-closeUpAt.x)>spare||Math.abs(y-closeUpAt.y)>spare){
  closeUp??=document.createElement('canvas');closeUp.width=map.width+2*spare;closeUp.height=map.height+2*spare;closeUpOf=look;closeUpAt={x,y};
  const left=x+spare,top=y+spare,box=grow({x0:-left/per,y0:-top/per,x1:(closeUp.width-left)/per,y1:(closeUp.height-top)/per},0,G),c=closeUp.getContext('2d');
  c.beginPath();c.rect(left,top,N*per,H*per);c.clip();
  if(!empty(box))woods.paint(c,box,per,left,top);
 }
 ctx.drawImage(closeUp,(x-closeUpAt.x-spare)/d,(y-closeUpAt.y-spare)/d,closeUp.width/d,closeUp.height/d);
}
function flushTexture(hurry=true){
 updateSurface();
 growTrees(hurry);
 if(!pictureBox)return;
 landscape.invalidate();
 const box=pictureBox;pictureBox=null;
 const drawn=picture.draw({n:G,view,sea,water,shade:shade&&layers.elevation.visible,contours:contours&&layers.elevation.visible,surface:layers.surface.visible,forests:layers.forests.visible,oceanShown:oceanSurface(),
  heights,depth:field.depth,materials:surfaceMaterials,paintAlpha,paintColors,character:surfaceCharacter,beds:forestHabitat.get(routes,G).riverWater,grain:grainNoise,woodland},box);
 surfaceBounds=join(surfaceBounds,drawn);
 if(view!=='terrain'){detailPixels=null;return;}
 const fits=detailPixels?.length===heights.length*4;
 detailPixels=packTerrainDetail(heights,null,riverWater,water,{pixels:fits?detailPixels:undefined,w:N,...(fits?{box:grow(box,1,G)}:{})});
 detailStamp++;
}
function visibleForest(){return layers.forests.visible&&view!=='height'&&!isParchment();}
function sceneMarks(){return view==='height'||!layers.landmarks.visible?[]:marks.slice();}
const mapScale=document.querySelector('.map-scale');
let scalePixels=0;
function updateScaleBar(scale){
 if(scale===scalePixels)return;
 scalePixels=scale;
 const blocks=Math.max(1,Math.min(N,Math.round(95/scale)));
 mapScale.firstElementChild.style.width=(blocks*scale)+'px';
 mapScale.lastChild.nodeValue=blocks+(blocks===1?' block':' blocks');
}
function transform(){let w=map.clientWidth,h=map.clientHeight;let scale=Math.max(.05,Math.min((w-70)/N,(h-96)/H))*zoom;return{scale,x:(w-N*scale)/2+pan.x,y:(h-H*scale)/2+pan.y-4}}
function draw(){namesPanel?.schedule();if(workspaceMode==='3d'){sceneDirty=true;scheduleFrame();return;}let w=map.clientWidth,h=map.clientHeight;ctx.clearRect(0,0,w,h);let t=transform();updateScaleBar(t.scale);if(!drawLandscape(ctx,w,h,t)){ctx.save();ctx.shadowColor='#0005';ctx.shadowBlur=36;ctx.drawImage(groundMap,t.x,t.y,N*t.scale,H*t.scale);ctx.restore();if(visibleForest())ctx.drawImage(forestMap,t.x,t.y,N*t.scale,H*t.scale);drawMapDetail(t,w,h);if(oceanVisible)ctx.drawImage(oceanMap,t.x,t.y,N*t.scale,H*t.scale);if(visibleForest())drawCrowns(t,w,h);}if(layers.shapes.visible&&view!=='height'){ctx.save();ctx.translate(t.x,t.y);ctx.scale(t.scale,t.scale);ctx.beginPath();ctx.rect(0,0,N,H);ctx.clip();for(let shape of drawings)drawShape(ctx,shape);ctx.restore();}if(layers.landmarks.visible&&view!=='height'){ctx.save();ctx.translate(t.x,t.y);ctx.scale(t.scale,t.scale);for(let m of marks)drawLandmark(ctx,m);ctx.restore();}traceView(ctx,t,w,h);ctx.strokeStyle='#84988045';ctx.strokeRect(t.x,t.y,N*t.scale,H*t.scale);if(grid){ctx.strokeStyle='#dae5c62a';ctx.lineWidth=.5;for(let i=0;i<=N;i+=16){ctx.beginPath();ctx.moveTo(t.x+i*t.scale,t.y);ctx.lineTo(t.x+i*t.scale,t.y+H*t.scale);ctx.stroke()}for(let i=0;i<=H;i+=16){ctx.beginPath();ctx.moveTo(t.x,t.y+i*t.scale);ctx.lineTo(t.x+N*t.scale,t.y+i*t.scale);ctx.stroke()}}const project=p=>({x:t.x+p.x*t.scale,y:t.y+p.y*t.scale});drawRoutePreview(ctx,project);drawAimedLine(ctx,project);$('zoomtext').textContent=Math.round(zoom*100)+'%';terrainPreview?.schedule();}
function composeSurface(canvasFallback=false){
 const resolution=Math.max(1024,N*4),rows=Math.round(resolution*H/N);
 if(combined.width!==resolution||combined.height!==rows){combined.width=resolution;combined.height=rows;}
 composite.setTransform(1,0,0,1,0,0);
 composite.clearRect(0,0,resolution,rows);
 composite.drawImage(groundMap,0,0,resolution,rows);
 if(canvasFallback&&oceanVisible)composite.drawImage(oceanMap,0,0,resolution,rows);
 if(visibleForest()){composite.drawImage(forestMap,0,0,resolution,rows);if(canvasFallback||!gpu?.standsTrees)composite.drawImage(woods.picture(),0,0,resolution,rows);}
 if(canvasFallback){
  composite.scale(resolution/N,resolution/N);
  drawTerrainGrid(composite);
 }
}
let surfacePatch;
function surfaceUpload(){
 const resolution=Math.max(1024,N*4),forestVisible=visibleForest();
 const layout=[resolution,groundMap.width,groundMap.height,forestMap.width,forestMap.height,forestVisible].join('/');
 const bounds=surfaceBounds;
 surfaceBounds=null;
 if(uploadedSurfaceLayout!==layout||bounds&&(groundMap.width!==resolution||
     forestVisible&&forestMap.width!==resolution)){
  uploadedSurfaceLayout=layout;
  composeSurface();
  return {image:combined};
 }
 if(!bounds)return null;
 const x0=bounds.x0*4,y0=bounds.y0*4,width=bounds.x1*4-x0,height=bounds.y1*4-y0;
 if(!surfacePatch)surfacePatch=document.createElement('canvas');
 if(surfacePatch.width!==width||surfacePatch.height!==height){
  surfacePatch.width=width;
  surfacePatch.height=height;
 }
 const context=surfacePatch.getContext('2d');
 // Ground is opaque. Copy the same texels used by a full composite.
 context.drawImage(groundMap,x0,y0,width,height,0,0,width,height);
 if(forestVisible){
  context.drawImage(forestMap,x0,y0,width,height,0,0,width,height);
  if(!gpu?.standsTrees){const k=woods.per/4;context.drawImage(woods.picture(),x0*k,y0*k,width*k,height*k,0,0,width,height);}
 }
 return {image:surfacePatch,x:x0,y:y0};
}
function drawTerrainGrid(context){
 if(!grid)return;
 context.strokeStyle='#e1ebd43d';context.lineWidth=.25;context.beginPath();
 for(let i=0;i<=N;i+=16){context.moveTo(i,0);context.lineTo(i,H);}for(let i=0;i<=H;i+=16){context.moveTo(0,i);context.lineTo(N,i);}
 context.stroke();
}
let decals;
function terrainDecals(){
 const showDrawings=layers.shapes.visible&&view!=='height'&&drawings.length;
 if(!showDrawings&&!grid)return null;
 const rows=Math.round(1024*H/N);if(!decals)decals=document.createElement('canvas');if(decals.width!==1024||decals.height!==rows){decals.width=1024;decals.height=rows;}
 const context=decals.getContext('2d');
 context.setTransform(1,0,0,1,0,0);
 context.clearRect(0,0,1024,rows);
 context.scale(1024/N,1024/N);
 if(showDrawings)for(let shape of drawings)drawShape(context,shape);
 drawTerrainGrid(context);
 return decals;
}
// The brush at the pointer: its edge, and what Scattered would fill. River, Land
// and Smooth are always round.
function brushMark(p){
 const brush=takesBrush(tool)?inHand:SOFT,r=+$('size').value/2,relief=!!opposite[tool],scattered=brush.kind==='scattered';
 return {r,scattered,line:brushOutline(brush,r,relief,p.x,p.y),patches:scattered?brushPatches(G,brush,r,relief,p.x,p.y):[]};
}
function draw2DBrush(){
 const mark=$('brush'),p=brushPosition,hidden=tracing()||!p||workspaceMode==='3d'||isRouteTool()||spacePan||last?.pan;
 mark.style.display=hidden?'none':'block';
 if(hidden)return;
 const {r,scattered,line,patches}=brushMark(p),wide=2*r*transform().scale,near=v=>v.toFixed(2);
 mark.style.cssText=`display:block;left:${p.sx}px;top:${p.sy}px;width:${wide}px;height:${wide}px`;
 mark.setAttribute('viewBox',`${-r} ${-r} ${2*r} ${2*r}`);
 mark.classList.toggle('scattered',scattered);
 const path=points=>'M'+points.map(q=>near(q.x)+' '+near(q.y)).join('L')+'Z';
 for(const edge of mark.querySelectorAll('.edge'))edge.setAttribute('d',path(line));
 // A cell is drawn from its corner here, half a cell off its middle.
 mark.querySelector('.patches').setAttribute('d',patches.map(shape=>path(shape.map(q=>({x:q.x+.5-p.x,y:q.y+.5-p.y})))).join(''));
}
function draw3DBrush(){if(tracing())return;
 if(!brushPosition?.hit||spacePan||orbitPointer||isRouteTool()||orbitMode)return;
 const w=mini.clientWidth,h=mini.clientHeight,{x,y}=brushPosition,{scattered,line,patches}=brushMark(brushPosition);
 const trace=points=>{
  points.forEach((q,i)=>{
   const X=Math.max(0,Math.min(N-1,q.x)),Y=Math.max(0,Math.min(H-1,q.y));
   const p=projectTerrain(X,Y,sampleTerrain(X,Y,surfaceHeights,sea,false,G)+.7,w,h,camera);
   if(i)mc.lineTo(p.x,p.y);else mc.moveTo(p.x,p.y);
  });
  mc.closePath();
 };
 mc.beginPath();trace(line.map(q=>({x:x+q.x,y:y+q.y})));
 mc.fillStyle='#cfe9a512';mc.strokeStyle=scattered?'#e1f3bd66':'#e1f3bdcc';mc.lineWidth=1;mc.fill();mc.stroke();
 if(!scattered)return;
 mc.beginPath();patches.forEach(trace);
 mc.fillStyle='#e1f3bd50';mc.fill();
}
function drawProjectedOverlays(w,h){if(layers.shapes.visible&&view!=='height'){const project=(x,y)=>projectTerrain(x,y,sampleTerrain(x,y,surfaceHeights,sea,false,G)+.2,w,h,camera);for(let shape of drawings)drawProjectedShape(mc,shape,project);}for(let m of sceneMarks().sort((a,b)=>{let depth=m=>((m.x-N/2)*Math.sin(camera.yaw)+(m.y-H/2)*Math.cos(camera.yaw))*Math.cos(camera.pitch)+(sampleTerrain(m.x,m.y,surfaceHeights,sea,false,G)-62)*verticalScale(G)*Math.sin(camera.pitch);return depth(a)-depth(b);})){let p=projectTerrain(m.x,m.y,sampleTerrain(m.x,m.y,surfaceHeights,sea,false,G),w,h,camera),scale=terrainScale(w,h,camera);let size=m.size*64/44*scale,kind=ATLAS_TYPES.indexOf(m.type);mc.globalAlpha=m.opacity??1;mc.drawImage(landmarkAtlas,kind*64,0,64,64,p.x-size/2,p.y-size/2,size,size);mc.globalAlpha=1;}}
function renderFrame(time){
 if(exploring)return;
 const requested=frameRequested;frameRequested=false;
 workBrush(time);
 stepRelief(time);
 // Keep the readout in sync as the bed settles under a stationary brush.
 if(pictureBox&&brushPosition?.hit&&!$('cursor-height').hidden){
  const x=Math.floor(brushPosition.x),y=Math.floor(brushPosition.y);
  if(x>=0&&x<N&&y>=0&&y<H){
   const h=Math.round(heights[y*N+x]);
   if($('cursor-height').querySelector('b').textContent!==String(h)){
    $('heightstatus').textContent='Height: '+h;
    cursorHeight(brushPosition,h);
   }
  }
 }
 const changedScene=!!pictureBox||(workspaceMode==='3d'&&(sceneDirty||surfaceBounds!==null));
 flushTexture(false);
 // Wait for the final segment before it displaces water or starts erosion.
 const changedOcean=aimedLine?.pre?(!!waterBox&&redrawWater()):updateWater(time);
 if(!requested&&!changedOcean&&!changedScene)return;
 if(workspaceMode!=='3d'){draw();return;}
 let started=performance.now(),w=mini.clientWidth,h=mini.clientHeight;if(!w||!h)return;
 let renderer,fallbackReason;
 if(drawLandscape(mc,w,h,null)){
  glCanvas.hidden=true;renderer=true;sceneDirty=false;surfaceBounds=null;uploadedSurfaceLayout=undefined;
  drawProjectedOverlays(w,h);
 }else{
 if(!gpu&&!gpuFailed){try{gpu=createGPUTerrain(glCanvas);if(!gpu){gpuFailed=true;gpuFailureReason='WebGL context unavailable';}}catch(error){gpuFailed=true;gpuFailureReason=error.message;}}
 renderer=gpu?.supportsSize(G)?gpu:null;
 fallbackReason=gpu?'32-bit WebGL indices unavailable':gpuFailureReason;
 glCanvas.hidden=!renderer;
 if(changedScene||changedOcean){
  if(renderer){
   if(changedScene){
    renderer.updateDecals(terrainDecals());
    renderer.updateDetail(G,detailPixels);
   }
   renderer.update(surfaceHeights,changedScene?surfaceUpload():null,sceneMarks(),G);
   renderer.updateTrees(visibleForest()&&woods.count?woods.standing((x,y)=>sampleTerrain(x,y,surfaceHeights,sea,false,G)):null,crowns);
   if(changedOcean||!rendererOceanReady){renderer.updateOcean(G,oceanVisible?oceanImage.data:null);rendererOceanReady=true;}
  }else{
   composeSurface(true);
   surfaceBounds=null;uploadedSurfaceLayout=undefined;
   tinyCtx.clearRect(0,0,N,H);
   tinyCtx.drawImage(combined,0,0,N,H);
   fallbackPixels=tinyCtx.getImageData(0,0,N,H).data;
  }
  sceneDirty=false;
 }
 mc.clearRect(0,0,w,h);
 if(renderer)renderer.draw(w,h,camera,shade&&layers.elevation.visible&&!isParchment());
 else{renderTerrain(mc,w,h,surfaceHeights,i=>[fallbackPixels[i*4],fallbackPixels[i*4+1],fallbackPixels[i*4+2]],sea,false,camera,orbitPointer?6:3,orbitPointer||view!=='terrain'&&!isParchment()&&!visibleForest()?null:{image:combined,mask:new Float32Array(N*H).fill(1)});drawProjectedOverlays(w,h);}
 }
 traceView(mc,null,w,h);draw3DBrush();const project=p=>projectTerrain(p.x,p.y,sampleTerrain(p.x,p.y,surfaceHeights,sea,false,G)+.5,w,h,camera);drawRoutePreview(mc,project);drawAimedLine(mc,project);
 let duration=performance.now()-started,delta=time-lastFrameTime;if(lastFrameTime&&delta>0&&delta<200&&(orbitPointer||down)){let fps=1000/delta;averageFps=averageFps?averageFps*.8+fps*.2:fps;}lastFrameTime=time;
 terrainPreview?.schedule();$('render-stats').textContent=(renderer?'GPU':'Canvas')+(averageFps?' · '+Math.round(averageFps)+' fps':'');$('render-stats').dataset.renderMs=duration.toFixed(2);$('render-stats').dataset.fps=averageFps.toFixed(1);$('render-stats').dataset.renderer=renderer?'webgl':'canvas';$('render-stats').dataset.fallbackReason=renderer?'':fallbackReason;$('render-stats').title=renderer?'WebGL rendering':'Canvas fallback: '+fallbackReason;
}
function preview(){scheduleFrame();}
// Draws a box afresh, or the whole map; refresh(null) only what is already noted.
function refresh(box=whole(G)){basinState.clear();creekCache=null;changed(box);scheduleFrame();}
function resize(){let d=Math.min(2,devicePixelRatio||1);for(let c of[map,mini,glCanvas]){let width=Math.round((c===glCanvas?mini.clientWidth:c.clientWidth)*d),height=Math.round((c===glCanvas?mini.clientHeight:c.clientHeight)*d);if(c.width!==width||c.height!==height){c.width=width;c.height=height;}if(c!==glCanvas)c.getContext('2d').setTransform(d,0,0,d,0,0);}scheduleFrame();}new ResizeObserver(resize).observe(document.querySelector('.workspace'));
// A saved state records the ground the brushes asked for; any heave still in
// motion keeps playing (autosave used to land it 600 ms into the motion). A line
// that is still being aimed is left out.
const savedBed=()=>aimedLine?.pre??relief.target??heights;
const paintedMap=()=>({surfaceMaterials,surfaceCharacter,forest,paintColors,paintAlpha,paint});
function state({exactHeights=false}={}){const pouredWater=savedPours(),bed=savedBed(),{surfaceMaterials,surfaceCharacter,forest,paintColors,paintAlpha,paint}=aimedLine?.painted??paintedMap(),character=encodeCharacter(surfaceCharacter);return{...encodeProjectMaterials(surfaceMaterials,paint),...(character?{surfaceCharacter:character}:{}),floor:heightFloor,ceiling:heightCeiling,...(springLog.length?{springs:springLog.map(({cell,rate})=>[cell,rate])}:{}),...(pouredWater.length?{pouredWater}:{}),...(waterDrops.length?{waterDrops:structuredClone(waterDrops)}:{}),forest:Array.from(forest,v=>Math.round(v*10000)/10000),routes:structuredClone(routes),...(N===H&&isWorldSize(N)?{size:N}:{version:11,size:N,width:N,height:H}),...(paper!=='square'?{paper}:{}),name:$('worldname').value,heights:exactHeights?Array.from(bed):Array.from(bed,v=>Math.round(v*1000)/1000),paint:Array.from(paint),paintColors:Array.from(paintColors),paintAlpha:Array.from(paintAlpha,v=>Math.round(v*10000)/10000),sea,water,shade,traces:structuredClone(traces),marks:marks.map(m=>({...m})),shapes:structuredClone(drawings),layers:structuredClone(layers)}}
function persist(){modified=true;thumbDue=true;setSaveStatus('saving');clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,600)}
function snapshot(record){settleCarving();pushUndo(record??state({exactHeights:true}));}
function pushUndo(record){
 undo.push(record);
 if(undo.length>35)undo.shift();
 redo=[];
 historyUI();
}
function historyUI(){
 for(const [id,stack,shortcut] of [['undo',undo,'Ctrl+Z'],['redo',redo,'Ctrl+Shift+Z']]){
  const button=$(id);
  button.disabled=!stack.length;
  const label=id==='undo'?'Undo':'Redo';
  button.title=label+' ('+shortcut+') · '+stack.length+' '+(stack.length===1?'step':'steps')+' available';
 }
}
function restoreHistory(from,to){if(aimedLine||routeDraft){cancelStroke();return;}cancelStroke();if(!from.length)return;to.push(state({exactHeights:true}));load(from.pop(),{keepWater:true});refresh();historyUI();persist()}
function pointer(e){let canvas=workspaceMode==='3d'?mini:map,b=canvas.getBoundingClientRect(),sx=e.clientX-b.left,sy=e.clientY-b.top;
 if(workspaceMode==='3d'){updateSurface();
 if(waterBox)redrawWater();
 let hit=pickTerrain(sx,sy,mini.clientWidth,mini.clientHeight,camera,(aimedLine??sculptStroke)?.surface??surfaceHeights,sea,false,G);return hit?{...hit,sx,sy,hit:true}:{x:NaN,y:NaN,sx,sy,hit:false};}
 let t=transform();return{x:(sx-t.x)/t.scale,y:(sy-t.y)/t.scale,sx,sy,hit:true};}
function gestureTool(e){return tool==='paint'&&e?.shiftKey?'erase':tool;}
const paintingBiome=()=>tool==='paint'&&biomeBrush;
const editable=layer=>layer.visible&&!layer.locked;

// A New world start lays down biome regions as ordinary paint and forest, so
// every bit of it can be repainted or erased.
// Open water a biome leaves unpainted: the sea, lakes, and creek channels.
const isOpenWater=i=>field.depth[i]>WET||riverWater[i]>heights[i]+.01;
// Cove judges the lie of the land by its water surface, so a carved creek
// channel does not turn its own banks into steep, exposed ground. Built once
// per stroke; heights cannot change while painting.
function coveGround(){
 if(paintStroke.coveGround)return paintStroke.coveGround;
 const ground=Float32Array.from(heights);
 for(let i=0;i<ground.length;i++)if(isOpenWater(i))ground[i]=Math.max(ground[i],riverWater[i],heights[i]+field.depth[i]);
 return paintStroke.coveGround=ground;
}
// Lays the brush in hand over the map, all the way from one point to another. A
// cell takes the strongest paint of the whole stroke, so going over it again
// doesn't make it denser. Return false from act to leave a cell out.
function cover(from,to,radius,alpha,act){
 sweep(G,from,to,radius,inHand,(i,w,x,y)=>{
  if(w*alpha>paintStroke.coverage[i]&&act(i,w*alpha,x,y)!==false)paintStroke.coverage[i]=w*alpha;
 });
}
// Lays or takes away one material, over what was there before the stroke.
function layMaterial(i,id,weight,erase){
 paintAlpha[i]=paintStroke.paintAlpha[i];
 for(let k=0;k<3;k++)paintColors[i*3+k]=paintStroke.paintColors[i*3+k];
 blendPaint(paintColors,paintAlpha,i,materials[id-1][2],weight,erase);
 applyMaterialCoverage(surfaceMaterials,i,{id,amount:weight,erase,initial:paintStroke.surfaceMaterials,alpha:paintAlpha[i],channels:MATERIAL_IDS.length});
 paint[i]=paintAlpha[i]<.001?0:erase?paint[i]:id;
}
function paintBiome(from,to,radius,alpha,erase){
 const surface=editable(layers.surface),canopy=editable(layers.forests);
 cover(from,to,radius,alpha,(i,weight,x,y)=>{
  if(!erase&&isOpenWater(i))return false;
  const height=heights[i],left=heights[x?i-1:i],right=heights[x+1<N?i+1:i];
  const up=heights[y?i-N:i],below=heights[y+1<H?i+N:i];
  const slope=Math.min(1,Math.hypot(right-left,below-up)/25);
  const shelter=Math.max(0,Math.min(1,.45+(left+right+up+below-4*height)*.075));
  let setting=null,landSlope=slope;
  if(biomeBrush.key==='cove'){
   const ground=coveGround();
   setting=coveSetting(ground,G,x,y,isOpenWater);
   const gl=ground[x?i-1:i],gr=ground[x+1<N?i+1:i],gu=ground[y?i-N:i],gd=ground[y+1<H?i+N:i];
   landSlope=Math.min(1,Math.hypot(gr-gl,gd-gu)/25);
  }
  const sample=biomeCell(biomeBrush.key,x,y,height,landSlope,shelter,setting);
  if(surface){
   layMaterial(i,sample.material,weight,erase);
   applyCharacter(surfaceCharacter,i,{weight,erase:true,initial:paintStroke.surfaceCharacter});
  }
  if(canopy)forest[i]=paintStroke.forest[i]*(1-weight)+(erase?0:sample.density)*weight;
 });
}

function activeLayer(e){if(tracing())return layers.traces;if(paintingBiome())return editable(layers.forests)?layers.forests:layers.surface;return layers[gestureTool(e)==='erase'?eraseTarget:tool==='paint'&&material===4?'forests':tool==='path'||tool==='paint'?'surface':tool==='river'?'rivers':'elevation'];}
function usesOpacity(t=tool){return t==='paint'||t==='path';}
// Shift with Paint can also remove whole things: rivers, and what older projects hold.
const removesThings=e=>!paintingBiome()&&gestureTool(e)==='erase'&&!['surface','forests'].includes(eraseTarget);
function opacity(e){return removesThings(e)?1:usesOpacity()?+$('opacity').value/100:1;}
// Notes what a dab touches. Ground that eases is drawn as it moves.
function note(a,b,r){const box=around(a,b,r+4);strokeBox=join(strokeBox,box);if(!sculptsTerrain(tool)||terrainBed()===heights)changed(box);}
// Water reacts to any change of the ground under the brush. Terrain tools change
// the target, and the ground eases toward it. River's bed stays instant.
function disturb(a,b,r){
 const x0=Math.min(a.x,b.x)-r,y0=Math.min(a.y,b.y)-r,x1=Math.max(a.x,b.x)+r,y1=Math.max(a.y,b.y)+r;
 note(a,b,r);
 field.wake(x0-1,y0-1,x1+1,y1+1);growSession(x0,y0,x1,y1);
 if(!sculptsTerrain(tool)||terrainBed()===heights)return;
 relief.touch(x0-4,y0-4,x1+4,y1+4);requestFrame();
}
function keepRoutes(keep){const kept=routes.filter(keep);if(kept.length===routes.length)return;for(const route of routes)if(!kept.includes(route)){const box=routeBox(route);strokeBox=join(strokeBox,box);changed(box);}routes=kept;}
// One dab of the brush, or for paint a sweep from another point.
function apply(p,e,from=p){
 if(isRouteTool())return;
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return;let action=gestureTool(e),layer=activeLayer(e);if(layer.locked||!layer.visible||!opacity(e))return;
 const r=+$('size').value/2,alpha=opacity(e),erasing=action==='erase';
 if(tool==='land'||tool==='river')disturb(p,p,r);else note(from,p,r);
 if(paintingBiome()){paintBiome(from,p,r,alpha,e.shiftKey);return;}
 if(action==='erase'&&eraseTarget==='rivers'){keepRoutes(r=>r.type!=='river'||!routeTouches(r,p.x,p.y,radiusForErase()));return;}
 if(action==='erase'&&eraseTarget==='landmarks'){marks=marks.filter(m=>Math.hypot(m.x-p.x,m.y-p.y)>r+m.size*.6);return;}
 if(action==='erase'&&eraseTarget==='shapes'){drawings=drawings.filter(s=>!touchesShape(s,p.x,p.y,r));return;}
 if(action==='paint'&&material===4||erasing&&eraseTarget==='forests'){
  const density=erasing?0:+$('forest-density').value/100;
  cover(from,p,r,alpha,(i,w)=>{const was=paintStroke.forest[i];forest[i]=was+(density-was)*w;});
  return;
 }
 if(tool==='river'){if(!wandStroke)return;if(wandStroke.drying){springs=dryArea(field.depth,springs,G,p.x,p.y,r);const far=({cell})=>((cell%N)-p.x)**2+(Math.floor(cell/N)-p.y)**2>r*r;springLog=springLog.filter(far);for(let y=Math.max(0,Math.floor(p.y-r));y<=Math.min(H-1,Math.ceil(p.y+r));y++)for(let x=Math.max(0,Math.floor(p.x-r));x<=Math.min(N-1,Math.ceil(p.x+r));x++)if((x-p.x)**2+(y-p.y)**2<=r*r)pourLog[y*N+x]=0;field.wake(p.x-r,p.y-r,p.x+r,p.y+r);keepRoutes(route=>route.type!=='river'||!routeTouches(route,p.x,p.y,r));return;}
  // the river goes exactly where the hand draws it
  const q=p;
  wandStroke.box=join(wandStroke.box,around(p,p,r+4));
  wandDab(heights,field.depth,G,q.x,q.y,r,{depth:+$('wand-depth').value,flow:STROKE_WATER,stroke:wandStroke,floor:heightFloor,ceiling:heightCeiling});
  const cell=Math.round(q.y)*N+Math.round(q.x);if(!wandStroke.seen.has(cell)){wandStroke.seen.add(cell);wandStroke.trail.push(cell);}
  return;}
 if(tool==='path'){
  const id=+$('path-material').value;
  // roads keep trees off the track
  cover(from,p,r,alpha,(i,w)=>{layMaterial(i,id,w,false);forest[i]=paintStroke.forest[i]*(1-w);});
  return;
 }
 // Remove any thin walls left between adjacent graded Land strokes.
 if(tool==='land'){
  const bed=terrainBed();coastStroke(bed,G,p.x,p.y,r,sea,alpha,e.shiftKey,heightFloor,seaCuts);
  removeSpikes(bed,G,{x0:Math.floor(p.x-r-3),y0:Math.floor(p.y-r-3),x1:Math.ceil(p.x+r+3),y1:Math.ceil(p.y+r+3),passes:2});
  if(e.shiftKey&&seaCuts.size){
   // Show the new water as the pointer travels. Resolve connected basins once on release.
   landRelief();
   for(let y=Math.max(0,Math.floor(p.y-r));y<Math.min(H,p.y+r);y++){
    for(let x=Math.max(0,Math.floor(p.x-r));x<Math.min(N,p.x+r);x++){
     const i=y*N+x;
     if(seaCuts.has(i))field.add(i,sea-heights[i]-field.depth[i]);
    }
   }
  }
  return;
 }
 if(tool==='paint'){
  const dial=MATERIAL_CHARACTER[material]?characterByte(characterOf(material)):null;
  cover(from,p,r,alpha,(i,w)=>{
   layMaterial(i,material,w,erasing);
   if(dial!==null)applyCharacter(surfaceCharacter,i,{target:dial,weight:w,erase:erasing,initial:paintStroke.surfaceCharacter});
  });
 }
}
// Path and River are freehand brushes; the old click-points route drafting is retired.
function isRouteTool(){return false;}
const brushRoute=t=>t==='path'||t==='river';
let wandStroke=null,springs=[],cutPre=null;
const seaCuts=new Set();
// Terrain strokes remember the ground they started from, so a cut that ends
// just above sea level can be finished under it on release (see finishSeaCut).
const sculptsTerrain=t=>['raise','lower','smooth','flatten','land'].includes(t);
function finishCut(){
 if(!cutPre)return;
 const bed=relief.target??heights,target=+$('target').value;
 const lowered=finishSeaCut(bed,cutPre,{tool,target,sea,margin:SPILL_MARGIN,floor:heightFloor});
 if(tool==='flatten'&&target<=sea){
  // Only the part actually lowered to the waterline, never the whole brush box.
  for(let i=0;i<bed.length;i++)if(bed[i]<sea&&bed[i]<cutPre[i]&&cutPre[i]>=sea)seaCuts.add(i);
 }
 cutPre=null;
 if(seaCuts.size){
  landRelief();
  floodCuts(heights,G,sea,seaCuts,field,waterDrops,pourLog);
  seaCuts.clear();
  waterBox=whole(G);
  refresh();
  requestFrame();
  return;
 }
 if(!lowered||!strokeBox)return;
 const b=grow(strokeBox,0,G);
 if(empty(b))return;
 relief.touch(b.x0,b.y0,b.x1-1,b.y1-1);
 wakeWater(b);
 if(relief.active)requestFrame();else refresh(b);
}
// The creek appears on release and starts flowing from its head; the water
// keeps carving under it while the edit window is open, and the creek is
// refitted to the final bed when it closes.
function placeReleasedCreek(){if(!wandStroke||wandStroke.drying||!wandStroke.trail.length)return;placeCreek();wandStroke.placed=true;renderLayers();refresh(wandStroke.creek?routeBox(wandStroke.creek):null);}
// Settle any edit window still open, so whatever happens next (another stroke,
// undo, saving a copy) starts from its result.
function settleCarving(){landRelief();if(session?.after||wandStroke&&!down)finishSession();}
const fitsRouteLimits=(creek,replacing=null)=>{const others=routes.filter(r=>r!==replacing);return validRoute(creek,G)&&others.length<MAX_ROUTES&&others.reduce((t,r)=>t+r.points.length,0)+creek.points.length<=MAX_ROUTE_POINTS&&others.reduce((t,r)=>t+routeWork(r),0)+routeWork(creek)<=PROJECT_WORK_LIMIT;};
function strokeCreek(){wandStroke.creekSize??={diameter:+$('size').value,depth:+$('wand-depth').value};return creekRoute(wandStroke.trail,heights,G,wandStroke.creekSize);}
function placeCreek(){const creek=strokeCreek();if(!creek)return;if(fitsRouteLimits(creek)){routes=[...routes,creek];wandStroke.creek=creek;}else notify('River limit reached: the channel is carved, but no more creek water can be added.');}
function finishWand(){if(!wandStroke)return;let box=wandStroke.box;const add=creek=>{if(creek)box=join(box,routeBox(creek));};add(wandStroke.creek);if(!wandStroke.drying)finishSeaCut(heights,wandStroke.pre,{sea,margin:SPILL_MARGIN,floor:heightFloor});
 if(!wandStroke.drying){const placed=wandStroke.creek;if(placed&&routes.includes(placed)){const refit=strokeCreek();if(refit&&fitsRouteLimits(refit,placed)){routes=routes.map(r=>r===placed?refit:r);add(refit);}}else if(!placed){placeCreek();add(wandStroke.creek);}}
 wandStroke=null;if(box)wakeWater(grow(box,0,G));renderLayers();refresh(box??null);}
function dropCell(point){
 if(!point.hit||point.x<0||point.y<0||point.x>=N||point.y>=H)return -1;
 return Math.min(H-1,Math.round(point.y))*N+Math.min(N-1,Math.round(point.x));
}
function addPour(point){
 const cell=dropCell(point);
 if(cell<0)return;
 const amount=Math.max(0,Math.min(128-field.depth[cell],Number($('river-depth').value)*.4));
 pourLog[cell]+=amount;field.add(cell,amount);const x=cell%N,y=Math.floor(cell/N);growSession(x,y,x,y);
 requestFrame();
}
function placeWaterDrop(point,remove){
 const cell=dropCell(point);
 if(cell<0){down=false;return;}
 if(remove){
  const legacy=waterDrops.findLastIndex(drop=>drop.cell===cell||basinFill(heights,drop.cell,drop.level,null,cell));
  down=false;
  const wet=field.depth[cell]>WET||pourLog[cell]>0;
  if(!wet&&legacy<0)return;
  snapshot();
  if(wet){field.remove(cell);pourLog[cell]=0;}
  else{drainBasin(waterDrops[legacy]);waterDrops=waterDrops.filter((drop,i)=>i!==legacy);}
  renderLayers();
  refresh();
  persist();
  return;
 }
 snapshot();
 startSession('pour');
 pouring=true;
 lastFlowFrame=null;
 addPour(point);
 renderLayers();
 refresh();
 if(!water)notify('Water added. Turn on Water to see it.');
}
function editBasin(point,drain){
 down=false;
 const cell=dropCell(point);
 if(cell<0)return;
 if(drain){
  const remaining=waterDrops.filter(drop=>!basinFill(heights,drop.cell,drop.level,null,cell));
  if(remaining.length===waterDrops.length){notify('Click inside a filled basin to drain it.');return;}
  snapshot();
  for(const drop of waterDrops)if(!remaining.includes(drop))drainBasin(drop);
  waterDrops=remaining;
 }else{
  const level=Math.min(255,heights[cell]+Number($('river-depth').value));
  if(!basinFill(heights,cell,level,null)){
   notify('Water would run off the map. Try a shallower fill or a more enclosed spot.');
   return;
  }
  const existing=waterDrops.findIndex(drop=>drop.cell===cell);
  if(existing>=0&&waterDrops[existing].level===level)return;
  if(existing<0&&waterDrops.length>=MAX_WATER_DROPS){notify('Basin limit reached. Drain a basin first.');return;}
  snapshot();
  waterDrops=[...waterDrops.filter(drop=>drop.cell!==cell),{cell,level}];requestFrame();
  if(!water)notify('Basin filled. Turn on Water to see it.');
 }
 renderLayers();
 refresh();
 persist();
}
$('basin-fill').onclick=()=>{
 basinMode=!basinMode;
 dropperEnabled=false;
 cancelRoute(false);
 selectTool(tool);
 draw();
};
$('water-dropper').onclick=()=>{
 dropperEnabled=!dropperEnabled;
 basinMode=false;
 cancelRoute(false);
 selectTool(tool);
 draw();
};
function radiusForErase(){return +$('size').value/2;}
function routeOptions(){return{width:+$('route-width').value,depth:+$('river-depth').value,material:+$('path-material').value,opacity:opacity(),taper:$('river-taper').checked,meander:+$('river-meander').value/100};}
function appendRoutePoint(p){if(p.x<0||p.y<0||p.x>N-1||p.y>H-1||!Number.isFinite(p.x)||routeDraft.points.length>=512)return;let lastPoint=routeDraft.points.at(-1);if(!lastPoint||Math.hypot(lastPoint.x-p.x,lastPoint.y-p.y)>.7)routeDraft.points.push({x:p.x,y:p.y});}
function updateRouteControls(){$('route-bar').hidden=!routeDraft;$('route-draft-label').textContent=routeDraft?`${routeDraft.type==='river'?'River':'Path'} preview · ${routeDraft.points.length} points`:'';let ready=!!routeDraft&&routeDraft.points.length>=2;$('finish-route').disabled=!ready;$('cancel-route').disabled=!routeDraft;}
function cancelRoute(redraw=true){routeDraft=null;routeHover=null;if($('finish-route'))updateRouteControls();if(redraw)draw();}
function drawAimedLine(context,project){
 if(!aimedLine)return;
 const {from,to}=aimedLine;
 const count=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/3));
 context.save();
 context.beginPath();
 for(let i=0;i<=count;i++){
  const p=project({x:from.x+(to.x-from.x)*i/count,y:from.y+(to.y-from.y)*i/count});
  if(i)context.lineTo(p.x,p.y);else context.moveTo(p.x,p.y);
 }
 context.strokeStyle='#fff2ca';
 context.lineWidth=2;
 context.setLineDash([5,4]);
 context.stroke();
 context.restore();
}
function drawRoutePreview(context,project){if(!routeDraft)return;let controls=routeDraft.points;if(routeHover&&(!controls.length||Math.hypot(routeHover.x-controls.at(-1).x,routeHover.y-controls.at(-1).y)>.7))controls=[...controls,routeHover];let r=makeRoute(routeDraft.type,controls,routeOptions(),heights,G);context.save();let rgb=routeDraft.type==='river'?[86,170,214]:materials[routeOptions().material-1][2],tone=`rgb(${rgb.join(',')})`;context.strokeStyle=routeDraft.type==='river'?'#8fdcf2':'#f1d9a8';context.fillStyle=tone;if(r){let left=[],right=[],fractions=routeFractions(r.points);r.points.forEach((p,i)=>{let before=r.points[Math.max(0,i-1)],after=r.points[Math.min(r.points.length-1,i+1)],dx=after.x-before.x,dy=after.y-before.y,len=Math.hypot(dx,dy)||1,nx=-dy/len*routeRadius(r,fractions[i]),ny=dx/len*routeRadius(r,fractions[i]);const bounded=(x,y)=>({x:Math.max(0,Math.min(N-1,x)),y:Math.max(0,Math.min(H-1,y))});left.push(project(bounded(p.x+nx,p.y+ny)));right.push(project(bounded(p.x-nx,p.y-ny)));});context.globalAlpha=routeDraft.type==='river'?.6:.45+.4*routeOptions().opacity;context.beginPath();[...left,...right.reverse()].forEach((q,i)=>i?context.lineTo(q.x,q.y):context.moveTo(q.x,q.y));context.closePath();context.fill();context.globalAlpha=.9;context.lineWidth=1.5;context.strokeStyle='rgba(20,24,18,.75)';context.stroke();context.strokeStyle=routeDraft.type==='river'?'#8fdcf2':'#f1d9a8';context.globalAlpha=1;}context.lineWidth=3;context.setLineDash([6,4]);context.beginPath();if(r)r.points.forEach((p,i)=>{let q=project(p);i?context.lineTo(q.x,q.y):context.moveTo(q.x,q.y);});context.stroke();context.setLineDash([]);context.fillStyle=context.strokeStyle;context.lineWidth=1.5;for(let p of routeDraft.points){let q=project(p);context.beginPath();context.arc(q.x,q.y,4.5,0,Math.PI*2);context.fill();context.strokeStyle='rgba(20,24,18,.85)';context.stroke();context.strokeStyle=context.fillStyle;}context.restore();}
function finishRoute(){if(!routeDraft)return;let layer=activeLayer();if(layer.locked||!layer.visible||(tool==='river'&&(layers.elevation.locked||!layers.elevation.visible))){notify('Show and unlock the route and terrain layers first.');return;}let r=makeRoute(routeDraft.type,routeDraft.points,routeOptions(),heights,G);if(!r){notify('Use at least two distinct points; shorten very long or complex routes.');return;}if(routes.length>=MAX_ROUTES||routes.reduce((sum,r)=>sum+r.points.length,0)+r.points.length>MAX_ROUTE_POINTS||routes.reduce((sum,r)=>sum+routeWork(r),0)+routeWork(r)>PROJECT_WORK_LIMIT){notify('Route limit reached.');return;}if(!r.opacity){cancelRoute();return;}snapshot();applyRoute(r,heights,paint,paintColors,paintAlpha,G,surfaceMaterials);routes=[...routes,r];cancelRoute(false);down=false;last=null;renderLayers();refresh();persist();notify(r.type==='river'?'River carved. Water toggle reveals the bed.':'Path placed.');}
$('finish-route').onclick=finishRoute;$('cancel-route').onclick=()=>cancelStroke();
for(let [id,suffix]of[['route-width',' blocks'],['river-depth',' blocks']])$(id).oninput=()=>{$(id+'out').value=$(id).value+suffix;draw();};
$('path-material').onchange=()=>{updateBrushUI();draw();};$('river-taper').onchange=()=>draw();$('river-meander').oninput=()=>{$('river-meanderout').value=$('river-meander').value+'%';draw();};
for(let canvas of[map,mini])canvas.ondblclick=e=>{if(isRouteTool()){e.preventDefault();finishRoute();}};
// Two-finger touch drag pans (2D map or 3D camera). A stroke the first finger started is rolled back.
const touches=new Map();let touchPan=null,touchTop=null,touchRedo=null;
function clearTouches(){touches.clear();touchPan=null;document.body.classList.remove('panning');}
function panBy(dx,dy){if(workspaceMode==='3d'){camera.panX=(camera.panX||0)+dx;camera.panY=(camera.panY||0)+dy;preview();}else{pan.x+=dx;pan.y+=dy;draw();}}
function touchMid(){const[a,b]=touches.values();return{x:(a.x+b.x)/2,y:(a.y+b.y)/2};}
function touchDown(e){if(e.pointerType!=='touch')return false;if(e.isPrimary)clearTouches();if(!touches.size){touchTop=undo.at(-1);touchRedo=redo;}touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size<2)return!!touchPan;if(!touchPan){if(down)cancelStroke();if(undo.at(-1)!==touchTop){restoreHistory(undo,redo);redo=touchRedo;historyUI();}document.body.classList.add('panning');}touchPan=touchMid();return true;}
function touchMove(e){if(e.pointerType!=='touch'||!touches.has(e.pointerId))return false;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!touchPan)return false;if(touches.size>=2){const m=touchMid();panBy(m.x-touchPan.x,m.y-touchPan.y);touchPan=m;}return true;}
function touchUp(e){if(e?.pointerType!=='touch')return false;touches.delete(e.pointerId);if(!touchPan)return false;if(!touches.size){touchPan=null;document.body.classList.remove('panning');}else touchPan=touches.size>=2?touchMid():{x:NaN,y:NaN};return true;}
const isSculptTool=t=>['raise','lower','smooth','flatten'].includes(t);
// Tools that can draw a straight line, and those that take the shape of the brush
// in hand. Land and River have their own.
const takesLine=t=>isSculptTool(t)||t==='paint'||t==='path',takesBrush=t=>takesLine(t)&&t!=='smooth';
const drawsLine=e=>takesLine(tool)&&!removesThings(e);

// Raise, Lower, Smooth and Flatten work just as in Pocket (strokes.mjs). Size,
// strength and target may change in the middle of a stroke.
const opposite={raise:'lower',lower:'raise'};
const sculptSettings=shift=>({tool:shift&&opposite[tool]||tool,r:+$('size').value/2,strength:+$('strength').value,
 floor:heightFloor,ceiling:heightCeiling,target:+$('target').value});
function beginSculpt(p,shift){
 // In 3D the pointer is read against the ground as it was, so that a rising hill
 // doesn't carry the brush along.
 return {...sculptSettings(shift),shift,brush:inHand,pre:terrainBed().slice(),surface:workspaceMode==='3d'?surfaceHeights.slice():null,
  q:p,press:p,start:performance.now(),moved:performance.now()};
}
// One dab of the stroke or the line in hand, or a sweep from another point.
function sculptDab(p,amount=1,from=p){
 const stroke=aimedLine??sculptStroke;
 disturb(from??p,p,stroke.r);
 sculpt(terrainBed(),G,stroke,p,amount,from);
 refresh(null);
}
function moveSculpt(p){
 const stroke=sculptStroke;
 if(!stroke.dragged){
  const small=Math.hypot(p.sx-stroke.press.sx,p.sy-stroke.press.sy)<3;
  if(small&&feathered(stroke))return;
  if(!small)stroke.dragged=true;
 }
 if(stroke.q)sculptAlong(stroke,stroke.q,p,sculptDab);
 else if(!feathered(stroke))sculptDab(p);
 stroke.q=p;stroke.moved=performance.now();
}
// What a brush does because it is still down. It keeps the frames coming.
function workBrush(time){
 const stroke=aimedLine??sculptStroke;
 if(!stroke)return;
 const dt=time-(stroke.seen??time);stroke.seen=time;
 if(aimedLine){
  const more=stroke.painted?0:holdAmount(stroke,time,dt),dials=['size','strength','target','opacity','forest-density','character'].map(id=>$(id).value).join();
  stroke.grown+=more;
  if(more||stroke.pending||dials!==stroke.dials){stroke.pending=false;stroke.dials=dials;layLine();}
 }else{
  Object.assign(stroke,sculptSettings(stroke.shift));
  keepSculpting(stroke,time,dt,sculptDab);
 }
 requestFrame();
}
function beginPaint(shift){
 const stroke={shift,coverage:new Float32Array(N*H)},now=paintedMap();
 for(const key in now)stroke[key]=now[key].slice();
 return stroke;
}
function restorePaint(){const now=paintedMap();for(const key in now)now[key].set(paintStroke[key]);}
// Shift turns Raise into Lower and painting into erasing, also halfway and while
// the brush rests. The stroke then goes on from what is there.
function turnBrush(shift){
 if(tracing()&&traceShift!==shift){traceShift=shift;scheduleFrame()}
 if(aimedLine){
  if(aimedLine.shift!==shift&&drawsLine({shiftKey:shift})){aimedLine.shift=shift;aimedLine.pending=true;}
 }else if(sculptStroke&&sculptStroke.shift!==shift){
  sculptStroke.shift=shift;
  if(opposite[tool])Object.assign(sculptStroke,sculptSettings(shift),{pre:terrainBed().slice(),path:null});
 }else if(paintStroke&&paintStroke.shift!==shift)paintStroke=beginPaint(shift);
}
for(const type of ['keydown','keyup'])document.addEventListener(type,e=>{if(e.key==='Shift')turnBrush(e.shiftKey);});
// Paint and Path reach from each point to the next. Others dab their way along.
function applyBrushBetween(start,end,event){
 if(drawsLine(event)){apply(end,event,start);return;}
 const dx=end.x-start.x,dy=end.y-start.y,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));
 for(let i=1;i<=steps;i++)apply({x:start.x+dx*i/steps,y:start.y+dy*i/steps},event);
}
function linePoint(p){
 return {x:Math.max(0,Math.min(N-1,p.x)),y:Math.max(0,Math.min(H-1,p.y))};
}
function beginLine(p,shift){
 strokeBox=null;
 if(isSculptTool(tool))aimedLine=beginSculpt(p,shift);
 else aimedLine={painted:paintStroke=beginPaint(shift),shift};
 Object.assign(aimedLine,{line:true,from:p,to:p,still:p,grown:0,pending:true});
}
function aimLine(p){
 const line=aimedLine;
 if(p.hit)line.to=linePoint(p);
 line.pending=true;
 // It only grows at rest, and even a hand at rest trembles.
 if(Math.hypot(p.sx-line.still.sx,p.sy-line.still.sy)<5)return;
 line.still=p;line.moved=performance.now();line.dragged=true;
}
// A line is laid afresh from the untouched map whenever it is aimed or grows, so
// it leaves no trace of where it was, and aiming never makes it stronger.
function layLine(){
 const line=aimedLine,{from,to}=line;
 if(line.painted){
  restorePaint();paintStroke.coverage.fill(0);
  // What it painted before has to go.
  changed(line.was);line.was=around(from,to,+$('size').value/2+4);
  apply(to,{shiftKey:line.shift},from);refresh(null);
  return;
 }
 Object.assign(line,sculptSettings(line.shift));
 terrainBed().set(line.pre);
 // What it raised before has to sink back.
 if(line.laid)disturb(from,line.laid,line.laid.r);
 line.laid={...to,r:line.r};
 sculptDab(to,(1+line.grown)*linePass(line),from);
}
function cancelLine(){
 if(aimedLine.painted)restorePaint();
 else{relief.flush(heights);heights.set(aimedLine.pre);}
 aimedLine=paintStroke=null;
 down=false;
 refresh(strokeBox);
}
function finishLine(event){
 if(!event||!editable(activeLayer(event))){cancelLine();return;}
 const hit=pointer(event),line=aimedLine;
 if(hit.hit)line.to=linePoint(hit);
 turnBrush(event.shiftKey);
 // The saved state leaves the line out until this commit.
 pushUndo(state({exactHeights:true}));
 if(!line.painted){seaCuts.clear();cutPre=line.pre;startSession(tool);}
 layLine();
 aimedLine=null;
}
map.onpointerdown=e=>{
 // Finish the previous River's carving first: settling it can reselect the tool.
 settleCarving();
 if(touchDown(e))return;
 if(e.button!==0&&e.button!==1)return;
 (workspaceMode==='3d'?mini:map).setPointerCapture(e.pointerId);down=true;last=pointer(e);if(workspaceMode==='3d'&&!last.hit&&e.button!==1&&!spacePan){down=false;return;}
 if(e.button===1||spacePan&&e.button===0){last.pan=true;document.body.classList.add('panning');return;}
 if(tool==='flatten'&&e.altKey&&e.button===0&&workspaceMode!=='3d'){down=false;pickFlattenTarget(last);last=null;return;}
 let layer=activeLayer(e);if(layer.locked||!layer.visible||(tool==='river'&&!waterTool()&&(layers.elevation.locked||!layers.elevation.visible))){notify(tool==='river'&&!waterTool()?'Show and unlock Relief and River water to carve a river.':layer.locked?'Unlock this layer to edit it.':'Show this layer to edit it.');down=false;return;}
 if(tracing()){
  if(view==='height'){down=false;last=null;notify('Switch out of Heightmap to place traces.');return}
  traceShift=!!e.shiftKey;const moving=!removing()&&traces.find(t=>distance(t,last)<.48*t.size);
  traceStroke={tail:0,count:0,changed:false,moving,dx:moving?moving.x-last.x:0,dy:moving?moving.y-last.y:0};
  if(!moving)dabTrace(last);
  return;
 }
 if(fillingBasin()){editBasin(last,e.shiftKey);return;}
 if(droppingWater()){placeWaterDrop(last,e.shiftKey);return;}
 if(isRouteTool()){if(last.x<0||last.y<0||last.x>N-1||last.y>H-1){down=false;last=null;return;}(workspaceMode==='3d'?mini:map).focus({preventScroll:true});if(!routeDraft)routeDraft={type:tool,points:[]};appendRoutePoint(last);routeHover=null;updateRouteControls();draw();return;}
 if(straight&&drawsLine(e)){
  if(!last.hit||last.x<0||last.y<0||last.x>=N||last.y>=H||!opacity(e)){down=false;return;}
  beginLine(last,e.shiftKey);
  scheduleFrame();
  return;
 }
 if(opacity(e)){
  snapshot();strokeBox=null;seaCuts.clear();cutPre=sculptsTerrain(tool)?heights.slice():null;if(sculptsTerrain(tool)||tool==='river'&&!e.shiftKey)startSession(tool);
  if(tool==='river'){wandStroke={pre:heights.slice(),reach:new Float32Array(N*H),trail:[],seen:new Set(),drying:e.shiftKey,arc:0,prev:null,dir:null,phase:(Math.round(last.x)*7.13+Math.round(last.y)*3.71)%(Math.PI*2)};lastFlowFrame=null;requestFrame();}
  if(tool==='paint'||tool==='path')paintStroke=beginPaint(e.shiftKey);
  if(isSculptTool(tool)){sculptStroke=beginSculpt(last,e.shiftKey);if(!feathered(sculptStroke))sculptDab(last);}
  else apply(last,e);
  refresh(null);
 }
};
map.onpointermove=e=>{
 if(touchMove(e))return;
 let p=pointer(e),t=transform();brushPosition=p;
 if(tracing()){traceShift=!!e.shiftKey;scheduleFrame();if(traceStroke){sweepTraces(last,p);last=p;return}}
 draw2DBrush();
 let x=Math.floor(p.x),y=Math.floor(p.y);if(x>=0&&y>=0&&x<N&&y<H){let i=y*N+x;$('coords').textContent=`X: ${x}   Z: ${y}`;$('heightstatus').textContent=`Height: ${Math.round(heights[i])}`;cursorHeight(p,Math.round(heights[i]));$('terrainstatus').textContent=oceanSurface()&&field.depth[i]>WET?(heights[i]<sea?'Ocean':'Inland water'):oceanSurface()&&riverWater[i]>heights[i]+.01?'Inland water':forest[i]>.01?'Forest':paint[i]?materials[paint[i]-1][0]:'Grassland';}else $('cursor-height').hidden=true;
 turnBrush(e.shiftKey);
 if(aimedLine){aimLine(p);scheduleFrame();return;}
 if(workspaceMode==='3d'){preview();if(!p.hit){if(sculptStroke)sculptStroke.q=sculptStroke.path=null;last=p;return;}}
 if(pouring){last=p;return;}
 if(isRouteTool()&&routeDraft&&!last?.pan){if(p.hit&&p.x>=0&&p.y>=0&&p.x<N&&p.y<H){routeHover={x:p.x,y:p.y};if(down&&(!routeDraft.points.length||Math.hypot(p.x-routeDraft.points.at(-1).x,p.y-routeDraft.points.at(-1).y)>=2))appendRoutePoint(p);updateRouteControls();draw();}return;}
 if(down){
  if(last.pan){pan.x+=p.sx-last.sx;pan.y+=p.sy-last.sy;p.pan=true;draw();}
  else if(sculptStroke){moveSculpt(p);refresh(null);}
  else{if(!last?.hit)last=p;applyBrushBetween(last,p,e);refresh(null);}
  last=p;
 }
};
function end(event){if(finishTraces())return;if(aimedLine)finishLine(event);pouring=false;document.body.classList.remove('panning');if(isRouteTool()&&routeDraft){down=false;last=null;return;}const finishWoodland=down&&!last?.pan,legacyErase=down&&!last?.pan&&tool==='paint';finishCut();if(down&&!last?.pan)persist();down=false;last=null;paintStroke=null;sculptStroke=null;placeReleasedCreek();releaseSession();if(legacyErase||tool==='paint'&&material===4)renderLayers();if(finishWoodland){refresh(join(strokeBox,flowBox));flowBox=null;}}
function cancelStroke(){if(finishTraces())return;if(aimedLine)cancelLine();pouring=false;document.body.classList.remove('panning');const finishWoodland=down&&!last?.pan,forestEdit=down&&tool==='paint';cancelRoute(false);finishCut();if(down&&!last?.pan)persist();down=false;last=null;paintStroke=null;sculptStroke=null;finishSession();if(forestEdit)renderLayers();if(finishWoodland){refresh(join(strokeBox,flowBox));flowBox=null;}draw();}
map.onpointerup=e=>{if(!touchUp(e))end(e);};map.onpointercancel=e=>{if(touchUp(e))return;if(down&&!aimedLine)persist();cancelStroke();};map.onpointerleave=()=>{brushPosition=null;if(tracing())scheduleFrame();$('brush').style.display='none';$('cursor-height').hidden=true;};
// The height under the cursor, shown beside it while a sculpt tool that cares about height is chosen (v2.19).
// Flatten adds how far the ground is from its target. Alt + click with Flatten takes the target from the ground.
const HEIGHT_TOOLS=['raise','lower','flatten'];
function cursorHeight(p,h){
 const box=$('cursor-height');
 if(!HEIGHT_TOOLS.includes(tool)||orbitMode||orbitPointer||spacePan||last?.pan){
  box.hidden=true;
  return;
 }
 const delta=h-Math.round(+$('target').value);
 box.querySelector('b').textContent=h;
 const note=box.querySelector('span');
 note.hidden=tool!=='flatten';
 note.textContent=delta===0?'at target':Math.abs(delta)+(delta>0?' above target':' below target');
 const canvas=workspaceMode==='3d'?mini:map;
 const flipX=p.sx>canvas.clientWidth-145,flipY=p.sy>canvas.clientHeight-90;
 box.style.left=(p.sx+18)+'px';
 box.style.top=(p.sy+18)+'px';
 box.style.transform='translate('+(flipX?'calc(-100% - 36px)':'0')+', '+(flipY?'calc(-100% - 36px)':'0')+')';
 box.hidden=false;
}
function pickFlattenTarget(p){const x=Math.floor(p.x),y=Math.floor(p.y);if(x<0||y<0||x>=N||y>=H)return false;$('target').value=String(Math.max(+$('target').min,Math.min(+$('target').max,Math.round(heights[y*N+x]))));$('target').oninput();cursorHeight(p,Math.round(heights[y*N+x]));notify(`Flatten target set to ${$('target').value}.`);return true;}
function changeZoom(z,anchor){
 const next=Math.max(.4,Math.min(16,z)),ratio=next/zoom;
 if(next===zoom)return;
 // Scale around the hovered cell. The buttons keep the center of the view fixed.
 if(anchor&&anchor.x>=0&&anchor.x<N&&anchor.y>=0&&anchor.y<H){
  const t=transform();
  pan.x+=(anchor.sx-(t.x+N*t.scale/2))*(1-ratio);
  pan.y+=(anchor.sy-(t.y+H*t.scale/2))*(1-ratio);
 }else{
  pan.x*=ratio;
  pan.y*=ratio;
 }
 zoom=next;
 draw2DBrush();
 draw();
}
map.addEventListener('wheel',e=>{
 e.preventDefault();
 if(e.shiftKey&&tracing()){const a=$('trace-angle');a.value=(+a.value+(e.deltaY>0?15:345))%360;a.oninput();return}
 if(e.shiftKey){adjustBrush(brushDelta(e));return;}
 if(e.deltaY)changeZoom(zoom*(e.deltaY>0?.9:1.1),pointer(e));
},{passive:false});
$('plus').onclick=()=>changeZoom(zoom*1.2);
$('minus').onclick=()=>changeZoom(zoom/1.2);
$('fit').onclick=()=>{zoom=1;pan={x:0,y:0};draw2DBrush();draw()};
let raiseLowerStrength=startStrength('raise'),blendStrength=startStrength('smooth'),heightFloor=DEFAULT_FLOOR,heightCeiling=DEFAULT_CEILING,sculptStroke=null;
for(const key of ['size','strength','target'])$(key).value=brushDefaults[key];
// Strength is a percentage for every sculpt tool; Raise/Lower and Smooth/Flatten remember theirs separately.
function strengthUnits(){const s=$('strength');s.min='1';s.max='100';s.step='1';$('strength-name').textContent='Strength';}
function strengthText(){return $('strength').value+'%';}
function syncHeightRange(){$('height-floor').value=heightFloor;$('height-ceiling').value=heightCeiling;$('height-floorout').value=heightFloor;$('height-ceilingout').value=heightCeiling;$('target').min=String(heightFloor);$('target').max=String(heightCeiling);}
function selectTool(t){namesPanel?.close();if(!['raise','lower','flatten'].includes(t))$('cursor-height').hidden=true;

 if(t!==tool){cancelRoute(false);dropperEnabled=basinMode=false;}
 $('erase-description').textContent=ERASE_NOTES[eraseTarget];
 // Re-selecting the current tool (layer and palette refreshes do this) must not
 // end a stroke in progress, such as a droplet being held down.
 if(down&&t!==tool)end();
 if(!brushChosen)inHand={...inHand,kind:t==='raise'?'rough':'soft'};
 if(['raise','lower'].includes(tool))raiseLowerStrength=+$('strength').value;else if(['smooth','flatten'].includes(tool))blendStrength=+$('strength').value;if(['raise','lower','smooth','flatten'].includes(t)){strengthUnits(t);$('strength').value=['raise','lower'].includes(t)?raiseLowerStrength:blendStrength;$('strengthout').value=strengthText(t);}orbitPointer=null;orbitMode=false;$('orbit-toggle').setAttribute('aria-pressed','false');$('orbit-toggle').textContent='Orbit';tool=t;if(isRouteTool())$('brush').style.display='none';updateBrushUI();
 $('erase-settings').hidden=t!=='paint'||paintingBiome()||$('erase-target').options.length<2;$('opacity-label').hidden=!usesOpacity(t);$('brush-controls').hidden=t==='river'&&waterTool();$('size-label').hidden=isRouteTool();$('size-shortcuts').hidden=isRouteTool();$('size').disabled=isRouteTool();$('opacity').disabled=t==='river';$('strength-label').hidden=!['raise','lower','smooth','flatten'].includes(t);$('target-label').hidden=t!=='flatten';
 const strengthKeys=$('strength-keys');
 strengthKeys.textContent=t==='flatten'?'[/]':'D/E';
 strengthKeys.title=t==='flatten'?'[ weaker · ] stronger · Shift ×4':'D weaker · E stronger · Shift ×4';
 $('strength').setAttribute('aria-keyshortcuts',t==='flatten'?'[ ]':'D E');
 $('strength-label').title=t==='flatten'?'Higher strength moves the ground closer to the target with each pass.':'';
 $('water-dropper').hidden=t!=='river';
 $('water-dropper').setAttribute('aria-pressed',String(droppingWater()));
 $('water-dropper').classList.toggle('active',droppingWater());
 $('basin-fill').hidden=t!=='river';
 $('basin-fill').setAttribute('aria-pressed',String(fillingBasin()));
 $('basin-fill').classList.toggle('active',fillingBasin());
 $('water-dropper-help').hidden=!waterTool();
 $('water-dropper-help').textContent=fillingBasin()?'Click to fill an enclosed basin. Shift-click inside it to drain.':'Click to add water. Hold to keep pouring. Shift-click to drain the spot under the cursor.';
 $('water-depth-title').textContent=fillingBasin()?'Fill depth':droppingWater()?'Pour amount':'Channel depth';
 $('route-width').closest('label').hidden=true;$('wand-controls').hidden=t!=='river'||waterTool();$('wand-depth-label').hidden=t!=='river'||waterTool();$('route-instructions').textContent=t==='river'?'Drag to carve a channel. A little water runs down it so you can see which way it flows. Use the droplet to add more. Go over it again to cut deeper; Shift dries an area.':'Drag to lay a path. It paints the surface and keeps trees off the track.';
 $('route-settings').hidden=!brushRoute(t);$('route-title').textContent=t==='river'?'RIVER':'PATH';$('path-material-label').hidden=t!=='path';$('river-depth-label').hidden=t!=='river'||!waterTool();$('river-taper-label').hidden=true;$('river-meander-label').hidden=true;updateRouteControls();
 $('forest-settings').hidden=!(t==='paint'&&material===4&&!paintingBiome());$('palette-section').hidden=t!=='paint';
 $('ink-palette').hidden=!isParchment();
 $('ink-palette-label').hidden=!isParchment();
 const paintName=traceKind??biomeBrush?.name??inkInHand()?.name??materials[material-1][0];
 const inked=!biomeBrush&&!!inkInHand();
 $('ink-name').textContent=inked?paintName:'';$('paint-name').textContent=inked?'':paintName;
 for(const button of document.querySelectorAll('[data-material]')){
  const active=!traceKind&&material===+button.dataset.material&&!biomeBrush&&button.hasAttribute('data-ink')===(isParchment()&&inkSelected);
  button.setAttribute('aria-pressed',String(active));
  button.classList.toggle('selected',active);
 }
 for(const button of document.querySelectorAll('[data-biome-brush]')){
  const current=paintingBiome()&&biomeBrush.key===button.dataset.biomeBrush;
  button.classList.toggle('selected',!!current);
  button.setAttribute('aria-pressed',String(!!current));
 }
 syncCharacterDial();
 document.querySelectorAll('[data-tool]').forEach(b=>{b.classList.toggle('selected',b.dataset.tool===t);b.setAttribute('aria-pressed',b.dataset.tool===t);});
 $('toolhint').textContent=fillingBasin()?'Click to fill a basin · Shift-click to drain':droppingWater()?'Click or hold to pour · Shift-click to drain here':{raise:isParchment()?'Raise paper · ink follows the fold':'Raise terrain',lower:isParchment()?'Cut a valley · ink follows the fold':'Lower terrain',smooth:'Smooth terrain',flatten:'Flatten to target height',paint:(isParchment()?'Ink · ':'Paint ')+paintName,land:isParchment()?'Draw the coast · Shift cuts into the paper':'Shape coastline · Shift to remove land',path:'Lay a path · drag to paint the track',river:'Carve a river · drag and watch the water find its way'}[t];$('toolkeys').textContent=fillingBasin()?'Set fill depth in River settings':droppingWater()?'Set pour amount in River settings':isRouteTool()?'W/S route width · Shift + wheel resize · Scroll to zoom':straight&&takesLine(t)?`Drag to aim · ${isSculptTool(t)?'Hold still for more':'Release to finish'} · Esc cancels`:opposite[t]?`Hold to keep ${t==='raise'?'building':'digging'} · Shift ${opposite[t]}s · W/S brush size`:t==='flatten'?'D/E target · [ ] strength · W/S brush size':t==='paint'?[paintingBiome()?'Shift clears paint and trees':'Shift erases '+ERASES[eraseTarget],'W/S brush size','D/E opacity',!$('character-label').hidden?'[ ] '+MATERIAL_CHARACTER[material].name.toLowerCase():!$('forest-settings').hidden?'[ ] density':''].filter(Boolean).join(' · '):'W/S brush size · Shift + wheel resize · Scroll to zoom';map.style.cursor='crosshair';
 tracePanel.hidden=!tracing();
 for(const btn of traceRow.querySelectorAll('button')){
  const active=btn.dataset.trace===traceKind;
  btn.classList.toggle('selected',active);btn.setAttribute('aria-pressed',String(active));
 }
 if(tracing()){
  for(const id of ['brush-controls','brush-settings','forest-settings','erase-settings','character-label','opacity-label'])$(id).hidden=true;
  $('toolhint').textContent='Traces · '+traceKind;
  $('toolkeys').textContent='Click to place · Drag to paint · Shift to erase';
 }
 scheduleFrame();
}
$('tools').onclick=e=>{let b=e.target.closest('[data-tool]');if(b)selectTool(b.dataset.tool)};function selectMaterialFrom(e){
 const button=e.target.closest('[data-material]');
 if(!button)return;
 traceKind=null;inkSelected=button.hasAttribute('data-ink');
 biomeBrush=null;
 material=+button.dataset.material;
 eraseTarget=usualEraseTarget();
 renderLayers();
 selectTool(tool);
}
function selectBiomeFrom(e){
 const button=e.target.closest('[data-biome-brush]');
 if(!button)return false;
 traceKind=null;biomeBrush=BIOME_BRUSHES.find(biome=>biome.key===button.dataset.biomeBrush);
 selectTool(tool);
 return true;
}
$('ink-palette').innerHTML=INK_BRUSHES.map(({id,name,swatch,description})=>
 `<button type="button" data-ink data-material="${id}" aria-label="${name}" aria-pressed="false" data-tip="${description}"><span class="swatch" style="--c:${swatch}"></span></button>`
).join('');
$('ink-palette').onclick=e=>{
 const button=e.target.closest('[data-ink]');
 if(!button)return;
 selectMaterialFrom(e);
 if(+button.dataset.material===6){
  $('size').value='4';
  $('size').oninput();
 }
};
$('palette').onclick=e=>{if(!selectBiomeFrom(e))selectMaterialFrom(e);};
for(let id of['size','strength','target'])$(id).oninput=()=>{
 $(id+'out').value=id==='strength'?strengthText(tool):$(id).value+(id==='size'?' blocks':'');
 if(id==='target'&&brushPosition?.hit&&!$('cursor-height').hidden){
  cursorHeight(brushPosition,Number($('cursor-height').querySelector('b').textContent));
 }
};
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
 if(down)end();
 view=b.dataset.view;
 document.body.classList.toggle('parchment-workspace',isParchment());
 document.querySelectorAll('[data-view]').forEach(button=>{
  const selected=button===b;
  button.classList.toggle('active',selected);
  button.setAttribute('aria-pressed',String(selected));
 });
 selectTool(tool);
 refresh();
});
$('grid').onclick=()=>{grid=!grid;$('grid').classList.toggle('active',grid);$('grid').setAttribute('aria-pressed',grid);draw()};$('contours').onclick=()=>{contours=!contours;$('contours').classList.toggle('active',contours);$('contours').setAttribute('aria-pressed',contours);refresh()};$('smooth-spikes').onclick=()=>{if(layers.elevation.locked||!layers.elevation.visible){notify('Show and unlock Relief to smooth spikes.');return;}
 const trial=heights.slice(),count=removeSpikes(trial,G);if(!count){notify('No spikes or thin walls found.');return;}
 cancelStroke();snapshot();heights.set(trial);field.wake();refresh();persist();notify(`Smoothed ${count} spike, thin-wall and pit cells. Undo restores them.`);};
for(const id of['height-floor','height-ceiling']){$(id).onpointerdown=()=>snapshot();$(id).onkeydown=e=>{if(e.key.startsWith('Arrow')||['Home','End','PageUp','PageDown'].includes(e.key))snapshot()};$(id).oninput=()=>{let f=+$('height-floor').value,c=+$('height-ceiling').value;if(c-f<MIN_RANGE){if(id==='height-floor')f=c-MIN_RANGE;else c=f+MIN_RANGE;}heightFloor=Math.max(0,Math.min(FLOOR_MAX,f));heightCeiling=Math.max(CEILING_MIN,Math.min(255,c));if(heightCeiling-heightFloor<MIN_RANGE)heightFloor=heightCeiling-MIN_RANGE;syncHeightRange();persist();};}syncHeightRange();$('sea').onpointerdown=()=>snapshot();$('sea').onkeydown=e=>{if(e.key.startsWith('Arrow')||['Home','End','PageUp','PageDown'].includes(e.key))snapshot()};$('erosion-level').value=erosionLevel;$('erosion-level').onchange=()=>{erosionLevel=$('erosion-level').value in EROSION_LEVELS?$('erosion-level').value:DEFAULT_EROSION;try{localStorage.setItem('landwright-erosion',erosionLevel);}catch{}};
$('sea').oninput=()=>{sea=+$('sea').value;$('seaout').value=sea;field.relevel(heights,sea);refresh();persist()};for(let id of['water','shade'])$(id).onclick=()=>{snapshot();if(id==='water')water=!water;else shade=!shade;let v=id==='water'?water:shade;$(id).classList.toggle('on',v);$(id).setAttribute('aria-pressed',v);refresh();persist()};$('undo').onclick=()=>restoreHistory(undo,redo);$('redo').onclick=()=>restoreHistory(redo,undo);
function download(blob,name){let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}function slug(name=$('worldname').value){return String(name).replace(/[^a-z0-9 -]/gi,'').trim()||'world'}
function canvasBlob(c,type='image/png'){return new Promise(resolve=>c.toBlob(resolve,type,.95))}
function heightmapCanvas(project){const n=project.width??project.size,rows=project.height??project.size,c=document.createElement('canvas');c.width=n;c.height=rows;let cx=c.getContext('2d'),im=cx.createImageData(n,rows);for(let i=0;i<n*rows;i++){let v=Math.max(0,Math.min(255,Math.round(project.heights[i])));im.data.set([v,v,v,255],i*4)}cx.putImageData(im,0,0);return c}
$('new').onclick=()=>{cancelRoute();$('newdialog').returnValue='';$('newdialog').showModal();};$('newdialog').addEventListener('close',()=>{const kind=$('newdialog').returnValue;if(kind!=='land'&&kind!=='water')return;const previous=captureCurrent();setWorldSize(CANVAS);paper='square';heights=startGround(kind);heightFloor=DEFAULT_FLOOR;heightCeiling=DEFAULT_CEILING;syncHeightRange();paint.fill(0);paintColors.fill(0);paintAlpha.fill(0);forest.fill(0);surfaceMaterials.fill(0);surfaceCharacter.fill(NEUTRAL_CHARACTER);marks=[];traces=[];network=null;drawings=[];routes=[];waterDrops=[];springs=[];springLog=[];pourLog=new Float32Array(N*H);releases=[];pouring=false;lastFlowFrame=null;layers=defaultLayers();sea=62;water=true;shade=true;load({...state(),name:$('newname').value.trim()||'Untitled world'});$('worldname').value=$('newname').value.trim()||'Untitled world';$('infotitle').textContent=$('worldname').value;zoom=1;pan={x:0,y:0};camera={yaw:-.65,pitch:.65,zoom:1,panX:0,panY:0,size:G};refresh();adoptWorld(previous);});$('help').onclick=()=>$('helpdialog').showModal();$('worldname').onfocus=()=>{nameEditSnapshot=state({exactHeights:true});};$('worldname').onblur=()=>{nameEditSnapshot=null;};$('worldname').oninput=()=>{if(nameEditSnapshot){snapshot(nameEditSnapshot);nameEditSnapshot=null;}$('infotitle').textContent=$('worldname').value;persist()};
function setWorldSize(n,rows=n){cancelRoute(false);if(!(rows===n?isWorldSize(n)||isWorldDims(n,rows):isWorldDims(n,rows)))throw Error('Invalid project');if(N!==n||H!==rows){surfaceBounds=null;uploadedSurfaceLayout=undefined;}N=n;H=rows;G=N===H?N:{w:N,h:H};pourLog=new Float32Array(N*H);springLog=[];releases=[];pouring=false;lastFlowFrame=null;basinFill=createBasinFill(G);basinState.clear();talusCache=null;field=createWaterField(G,{sea,calmSea:true});relief=createRelief(G);wet=new Float32Array(N*H);wetBox=null;riverWater=new Float32Array(N*H).fill(-1);camera.size=G;tiny.width=N;tiny.height=H;grainNoise=Float32Array.from({length:N*H},(_,i)=>(Math.sin(i*78.233)*43758.5453)%1*4);paint=new Uint8Array(N*H);paintColors=new Uint8ClampedArray(N*H*3);paintAlpha=new Float32Array(N*H);forest=new Float32Array(N*H);surfaceMaterials=new Uint8Array(N*H*MATERIAL_IDS.length);surfaceCharacter=new Uint8Array(N*H).fill(NEUTRAL_CHARACTER);surfaceBox=pictureBox=waterBox=whole(G);strokeBox=flowBox=reliefBox=null;brushPosition=null;}
// keepWater (undo/redo): if the restored state has the same ground and water
// sources, the water stays as it is. Otherwise it is re-derived as on reopening:
// the sea at once, everything else refilling from the restored sources, so
// undoing a cut also undoes the flood it let in.
function load(input,{keepWater=false}={}){let s=normalizeProject(input);session=null;relief.flush(heights);const kept=keepWater&&field.w===s.width&&field.h===s.height?{field,springs,sources:JSON.stringify([savedPours(),waterDrops]),bed:heights}:null;wandStroke=null;cutPre=null;seaCuts.clear();cancelRoute(false);routes=s.routes;waterDrops=s.waterDrops??[];setWorldSize(s.width,s.height);paper=s.paper??'square';for(const [cell,amount] of s.pouredWater??[])pourLog[cell]=amount;heights=Float32Array.from(s.heights);paint=Uint8Array.from(s.paint);paintColors=Uint8ClampedArray.from(s.paintColors);paintAlpha=Float32Array.from(s.paintAlpha);forest=Float32Array.from(s.forest);surfaceMaterials=loadProjectMaterials(s.surfaceMaterials,G,s.version);surfaceCharacter=decodeCharacter(s.surfaceCharacter,G);drawings=s.shapes;springs=(s.springs??[]).map(([cell,rate,remaining])=>({cell,rate,remaining:remaining??springSupply(rate)}));springLog=(s.springs??[]).map(([cell,rate])=>({cell,rate,remaining:springSupply(rate)}));sea=s.sea;heightFloor=s.floor;heightCeiling=s.ceiling;syncHeightRange();water=s.water;
 const same=kept&&kept.sources===JSON.stringify([savedPours(),waterDrops])&&kept.bed.length===heights.length&&kept.bed.every((v,i)=>Math.abs(v-heights[i])<.0006);
 if(same){field=kept.field;field.relevel(heights,sea);springs=kept.springs.filter(a=>springLog.some(b=>b.cell===a.cell));}
 else{field.relevel(heights,sea);field.fillSea(heights);queueRefill();}
 shade=s.shade;marks=s.marks;traces=s.traces;network=null;layers=s.layers;$('worldname').value=s.name;$('infotitle').textContent=s.name;$('sea').value=sea;$('seaout').value=sea;for(let id of['water','shade']){let v=id==='water'?water:shade;$(id).classList.toggle('on',v);$(id).setAttribute('aria-pressed',v);}renderLayers();}
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const file=$('file').files[0];
 if(!file||$('open').disabled)return;
 $('open').disabled=true;
 try{
  const projectFile=/\.json$/i.test(file.name),limit=projectFile?32:12;
  if(file.size>limit*1e6)throw Error('File too large ('+limit+' MB maximum)');
  const data=projectFile?JSON.parse(await file.text()):null,ground=projectFile?groundFrom(data):await readHeightmap(file);
  let project=data;
  if(ground){
   const {width,height}=ground,cells=width*height;
   project={
    version:11,width,height,size:width,heights:Array.from(ground.heights),
    name:String(ground.name??file.name.replace(/\.[a-z0-9]+$/i,'')).trim().slice(0,80)||'Imported world',
    paint:Array(cells).fill(0),paintAlpha:Array(cells).fill(0),paintColors:Array(cells*3).fill(0),
    forest:Array(cells).fill(0),surfaceMaterials:'',sea:ground.sea??sea,water,shade,floor:heightFloor,ceiling:heightCeiling
   };
  }
  project=normalizeProject(project);
  const previous=captureCurrent();
  load(project);
  adoptWorld(previous);
  notify('Imported '+$('worldname').value+'.');
 }catch(error){
  notify(error.message==='Invalid project'?'This project file is invalid.':error.message||'Could not import file.');
 }finally{
  $('open').disabled=false;
  $('file').value='';
 }
};
document.onkeydown=e=>{if(e.target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])')||document.querySelector('dialog[open]'))return;if((e.code==='Space'||e.key===' ')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(down&&!last?.pan)end();spacePan=true;document.body.classList.add('space-pan');$('brush').style.display='none';draw();return;}if(e.ctrlKey||e.metaKey){if(e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?restoreHistory(redo,undo):restoreHistory(undo,redo)}if(e.key.toLowerCase()==='s'){e.preventDefault();saveNow().then(ok=>notify(ok?'Saved in this browser.':'Not saved. Open Worlds to download a backup file.'))}if(e.key.toLowerCase()==='o'){e.preventDefault();openLibraryView()}return}
if(['BracketLeft','BracketRight'].includes(e.code)||['[',']','{','}'].includes(e.key)){
 const id=tool==='flatten'?'strength':!$('character-label').hidden?'character':!$('forest-settings').hidden?'forest-density':null;
 if(!id||e.altKey)return;
 e.preventDefault();
 const dir=e.code==='BracketLeft'||e.key==='['||e.key==='{'?-1:1;
 if(id==='strength'){nudgeSlider(id,dir,e.shiftKey);return;}
 const slider=$(id);
 slider.value=Math.max(0,Math.min(100,+slider.value+dir*(e.shiftKey?20:5)));
 slider.oninput();
 return;
}
if(['d','e'].includes(e.key.toLowerCase())){if(e.altKey)return;if(tracing()){e.preventDefault();nudgeSlider('trace-density',e.key.toLowerCase()==='d'?-1:1,e.shiftKey);return;}if(tool==='flatten'){e.preventDefault();const step=e.shiftKey?10:1;$('target').value=Math.max(+$('target').min,Math.min(+$('target').max,+$('target').value+(e.key.toLowerCase()==='d'?-step:step)));$('target').oninput();draw();}else if(['raise','lower','smooth'].includes(tool)||(tool==='river'&&!waterTool())){e.preventDefault();nudgeSlider(tool==='river'?'wand-depth':'strength',e.key.toLowerCase()==='d'?-1:1,e.shiftKey);draw();}else if(usesOpacity()){e.preventDefault();$('opacity').value=Math.max(0,Math.min(100,+$('opacity').value+(e.key.toLowerCase()==='d'?-5:5)));$('opacity').oninput();draw();}return;}if(e.key==='Escape'){cancelStroke();return;}if(e.key==='Enter'&&routeDraft){e.preventDefault();finishRoute();return;}let delta=brushDelta(e);if(delta){e.preventDefault();adjustBrush(delta);return;}let t={r:'raise',l:'lower',q:'smooth',f:'flatten',p:'paint',b:'paint',m:'land',c:'land',j:'path',v:'river'}[e.key.toLowerCase()];if(t)selectTool(t)};

function releasePanKey(){spacePan=false;document.body.classList.remove('space-pan');draw();}
document.addEventListener('keyup',e=>{if(e.code==='Space'||e.key===' '){releasePanKey();}});
document.defaultView.addEventListener('blur',()=>{releasePanKey();orbitPointer=null;clearTouches();cancelStroke();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){releasePanKey();orbitPointer=null;clearTouches();cancelStroke();}});

function adjustBrush(delta){if(tracing()){const size=$('trace-size');size.value=+size.value+delta;size.oninput();return;}if(isRouteTool()){$('route-width').value=Math.max(2,Math.min(32,+$('route-width').value+delta));$('route-widthout').value=$('route-width').value+' blocks';draw();return;}$('size').value=resizeBrush(+$('size').value,delta);$('sizeout').value=$('size').value+' blocks';if(workspaceMode==='3d')preview();else draw2DBrush();}
function renderLayers(){creekCache=null;let hasRivers=routes.some(r=>r.type==='river');$('reflow-rivers').hidden=$('reflow-note').hidden=!hasRivers;$('reflow-rivers').disabled=!hasRivers||layers.elevation.locked||!layers.elevation.visible||layers.rivers.locked||!layers.rivers.visible;let names={...(traces.length?{traces:['Traces',traces.length+' structures']}:{}),...(forest.some(v=>v>0)?{forests:['Forests','Trees & clearings']}:{}),...(hasInlandSources()||waterDrops.length||hasRivers?{rivers:hasInlandSources()||waterDrops.length?['River and lake water','Inland water surfaces']:['River water','Local water above carved channels']}:{}),...(drawings.length?{shapes:['Drawings','From an earlier project']}:{}),...(marks.length?{landmarks:['Landmarks','From an earlier project']}:{}),surface:['Surface','Terrain & biome paint'],elevation:['Relief','Sculpting, shading & contours']};$('layer-count').textContent=Object.keys(names).length;
 const targets=['surface',...(forest.some(v=>v>0)||material===4?['forests']:[]),...(routes.some(r=>r.type==='river')?['rivers']:[]),...(marks.length?['landmarks']:[]),...(drawings.length?['shapes']:[])];if(!targets.includes(eraseTarget))eraseTarget='surface';$('erase-target').innerHTML=targets.map(id=>`<option value="${id}">${ERASES[id][0].toUpperCase()+ERASES[id].slice(1)}</option>`).join('');$('erase-target').value=eraseTarget;
 $('layers').innerHTML=Object.entries(names).map(([key,[name,desc]])=>`<div class="layer-row ${layers[key].visible?'':'is-hidden'}"><button data-layer="${key}" data-action="visible" aria-label="${layers[key].visible?'Hide':'Show'} ${name}" aria-pressed="${layers[key].visible}" title="Toggle visibility"><svg class="layer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/>${layers[key].visible?'<circle cx="12" cy="12" r="3"/>':'<path d="M4 4l16 16"/>'}</svg></button><div class="layer-name">${name}<small>${desc}</small></div><button data-layer="${key}" data-action="locked" aria-label="${layers[key].locked?'Unlock':'Lock'} ${name}" aria-pressed="${layers[key].locked}" title="${layers[key].locked?'Unlock':'Lock'} layer"><svg class="layer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/>${layers[key].locked?'<path d="M8 11V8a4 4 0 0 1 8 0v3"/>':'<path d="M8 11V8a4 4 0 0 1 7.5-2"/>'}</svg></button></div>`).join('');selectTool(tool);}
$('reflow-rivers').onclick=()=>{if(!routes.some(r=>r.type==='river')||layers.elevation.locked||!layers.elevation.visible||layers.rivers.locked||!layers.rivers.visible)return;cancelStroke();let updated=reflowRivers(routes,heights,G);snapshot();routes=updated;for(let route of routes)if(route.type==='river')applyRoute(route,heights,paint,paintColors,paintAlpha,G);renderLayers();refresh();persist();notify('Rivers reflowed and channels recut. Undo restores the previous state.');};
$('layers').onclick=e=>{let b=e.target.closest('[data-layer]');if(!b)return;snapshot();layers[b.dataset.layer][b.dataset.action]=!layers[b.dataset.layer][b.dataset.action];renderLayers();refresh();persist();};

let paper='square';
// The browser's own Print (Ctrl+P) gives the map alone. It fills an A4 page inside
// the margin, turned the way that suits it.
const PAGE_MM=[210,297],PRINT_MARGIN=10;
function preparePrint(){
 const [w,h]=N>H?[...PAGE_MM].reverse():PAGE_MM,areaW=w-2*PRINT_MARGIN,areaH=h-2*PRINT_MARGIN,fit=Math.min(areaW/N,areaH/H),sheet=$('print-sheet');
 const {canvas,labels}=artwork(Math.min(4096,Math.max(1024,Math.round(N*fit/25.4*300))));
 sheet.replaceChildren(canvas);
 if(labels){
  sheet.style.position='relative';
  Object.assign(labels.style,{position:'absolute',inset:'0',width:'100%',height:'100%'});
  sheet.append(labels);
 }
 sheet.style.width=areaW+'mm';sheet.style.height=areaH+'mm';
 $('print-page').textContent=`@page{size:${w}mm ${h}mm;margin:${PRINT_MARGIN}mm}`;
}
document.defaultView?.addEventListener('beforeprint',()=>{try{preparePrint();}catch{}});
document.defaultView?.addEventListener('afterprint',()=>$('print-sheet').replaceChildren());
// How wide a downloaded picture is.
const PICTURE=4096;
// Download: the open map as a picture, a page or its heights.
const MAP_FILES={
 async png(){return [await canvasBlob(await labeledMap(PICTURE)),'-map.png','Picture']},
 async pdf(){
  const canvas=await labeledMap(printDots(N,H)),picture=await canvasBlob(canvas,'image/jpeg');
  return [mapPdf(new Uint8Array(await picture.arrayBuffer()),{wide:canvas.width,high:canvas.height,title:$('worldname').value}),'-map.pdf','PDF'];
 },
 async json(){return [new Blob([heightmapText({name:$('worldname').value,width:N,height:H,heights:savedBed(),sea})],{type:'application/json'}),'-heightmap.json','Heightmap']}
};
function finishStroke(){if(down)end();cancelRoute();}
async function downloadMap(kind){
 finishStroke();await nextFrame();
 try{const [blob,ending,what]=await MAP_FILES[kind]();download(blob,slug()+ending);notify(what+' downloaded.')}
 catch{notify('That file could not be made. Try again.')}
}
const downloadMenu=$('download-menu');
function toggleDownloads(open=downloadMenu.hidden){
 downloadMenu.hidden=!open;$('download').setAttribute('aria-expanded',String(open));
 if(!open)return;
 const button=$('download').getBoundingClientRect(),wide=document.documentElement.clientWidth;
 downloadMenu.style.top=button.bottom+6+'px';
 downloadMenu.style.left=Math.max(12,Math.min(button.left,wide-downloadMenu.offsetWidth-12))+'px';
 downloadMenu.querySelector('button').focus();
}
$('download').onclick=()=>toggleDownloads();
downloadMenu.onclick=e=>{const pick=e.target.closest('[data-file]');if(!pick)return;toggleDownloads(false);$('download').focus();downloadMap(pick.dataset.file)};
downloadMenu.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();toggleDownloads(false);$('download').focus()}};
document.addEventListener('pointerdown',e=>{if(!downloadMenu.hidden&&!downloadMenu.contains(e.target)&&!$('download').contains(e.target))toggleDownloads(false)},true);
document.defaultView?.addEventListener('resize',()=>toggleDownloads(false));
// The 3D view as it stands on screen, drawn once more at the size of a picture and
// without the brush. The picture is taken and the screen drawn again in one go, so
// nothing is seen of it.
async function picture3D(longest){
 const time=await new Promise(requestAnimationFrame),w=mini.clientWidth,h=mini.clientHeight,larger=longest/Math.max(w,h),brush=brushPosition;
 const picture=document.createElement('canvas'),c=picture.getContext('2d');
 picture.width=Math.round(w*larger);picture.height=Math.round(h*larger);
 try{
  for(const layer of [glCanvas,mini]){layer.width=picture.width;layer.height=picture.height}
  mc.setTransform(larger,0,0,larger,0,0);
  brushPosition=null;frameRequested=true;renderFrame(time);
  c.fillStyle=document.defaultView.getComputedStyle(mini.closest('.workspace')).backgroundColor;c.fillRect(0,0,picture.width,picture.height);
  if(!glCanvas.hidden)c.drawImage(glCanvas,0,0);
  c.drawImage(mini,0,0);
 }finally{brushPosition=brush;resize();renderFrame(time)}
 return picture;
}
const openShare=createShare(document,{
 draw:longest=>workspaceMode==='3d'?picture3D(longest):labeledMap(Math.round(longest*N/Math.max(N,H))),
 fileName:()=>slug()+(workspaceMode==='3d'?'-3d.png':'-map.png'),save:download
});
$('share').onclick=()=>{finishStroke();openShare()};
$('panel-toggle').onclick=()=>{let open=$('right-panel').classList.toggle('mobile-open');$('panel-toggle').setAttribute('aria-expanded',open);resize();if(open)terrainPreview.schedule({immediate:true});};
$('opacity').oninput=()=>{$('opacityout').value=$('opacity').value+'%';};
// Flat map image of the open world: terrain, settled water, woodland and legacy overlays; no UI.
// Capture the world and its own names synchronously, before withWorld restores
// the active world. Only decoding the isolated vector layer is asynchronous.
function artwork(resolution,id=currentId){
 let labels;
 const canvas=composeMap(resolution,(width,height,scale)=>{
  labels=namesPanel?.artwork(id,width,height,scale);
 });
 return {canvas,labels};
}
async function labeledMap(resolution,id=currentId){
 const {canvas,labels}=artwork(resolution,id);
 if(labels){
  const image=new Image();
  const xml=new XMLSerializer().serializeToString(labels);
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
  await image.decode();
  const context=canvas.getContext('2d');
  context.resetTransform();
  context.drawImage(image,0,0);
 }
 return canvas;
}
function composeMap(resolution,onScale){
 flushTexture();
 const rows=Math.round(resolution*H/N),c=document.createElement('canvas');
 c.width=resolution;c.height=rows;
 const cx=c.getContext('2d');
 // The mesh spans sample 0 through N-1. Fit its outer vertices to the image edges.
 const t={x:0,y:0,scale:resolution/(N-1)};
 const rendered=drawLandscape(cx,resolution,rows,t,true);
 if(!rendered){
  cx.drawImage(groundMap,0,0,resolution,rows);
  if(oceanSurface()){
   redrawWater();
   if(oceanVisible)cx.drawImage(oceanMap,0,0,resolution,rows);
  }
  if(visibleForest()){
   cx.drawImage(forestMap,0,0,resolution,rows);
   if(resolution/N>woods.per)woods.paint(cx,whole(G),resolution/N);
   else{cx.imageSmoothingQuality='high';cx.drawImage(woods.picture(),0,0,resolution,rows);}
  }
 }
 const scale=rendered?t.scale:resolution/N;
 onScale?.(resolution,rows,scale);
 traceView(cx,{x:0,y:0,scale},resolution,rows,true);
 cx.scale(scale,scale);
 if(layers.shapes.visible&&view!=='height')for(let s of drawings)drawShape(cx,s);
 if(layers.landmarks.visible&&view!=='height')for(let m of marks)drawLandmark(cx,m);
 return c;
}

$('erase-target').onchange=()=>{eraseTarget=$('erase-target').value;selectTool(tool);};
// The brushes, each with a picture of what it does with the tool in hand.
const BRUSH_TIPS={soft:'Fades out toward the edge',sharp:'Full strength right up to the edge',rough:'Ragged edges, as nature makes them',scattered:'Loose patches with gaps between them'};
for(const [kind,name] of BRUSHES){
 const button=document.createElement('button');
 button.type='button';button.dataset.brush=kind;button.title=BRUSH_TIPS[kind];
 button.innerHTML='<canvas aria-hidden="true"></canvas>'+name;
 button.onclick=()=>{brushChosen=true;chooseBrush({...inHand,kind});};
 $('brush-presets').append(button);
}
$('square').onclick=()=>chooseBrush({...inHand,square:!inHand.square});
$('straight').onclick=()=>{straight=!straight;chooseBrush(inHand);};
function chooseBrush(brush){
 if(aimedLine)cancelStroke();
 inHand=brush;
 selectTool(tool);
}
const showPictures=brushPictures([...$('brush-presets').querySelectorAll('canvas')]);
const rgb=hex=>[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16));
const inkInHand=()=>isParchment()&&inkSelected?INK_BRUSHES.find(brush=>brush.id===material):null;
const BIOME_COLORS={jungle:[18,130,93],volcanic:[186,70,51],alpine:[168,205,221],cove:[101,154,123]};
function updateBrushUI(){
 draw2DBrush();
 $('brush-settings').hidden=!takesLine(tool);
 $('brush-presets').hidden=$('square').hidden=!takesBrush(tool);
 for(const button of $('brush-presets').children){
  const on=button.dataset.brush===inHand.kind;
  button.classList.toggle('selected',on);button.setAttribute('aria-pressed',String(on));
 }
 for(const [id,on] of [['square',inHand.square],['straight',straight]]){$(id).classList.toggle('selected',on);$(id).setAttribute('aria-pressed',String(on));}
 if(!takesBrush(tool))return;
 const ink=inkInHand(),color=isSculptTool(tool)?null:tool==='path'?materials[+$('path-material').value-1][2]
  :biomeBrush?BIOME_COLORS[biomeBrush.key]:ink?rgb(ink.swatch):materials[material-1][2];
 showPictures({tool,square:inHand.square,color});
}
// Strength moves 1% below 10% and 5% above; other sliders one step. Shift takes four steps.
function nudgeSlider(id,dir,big){const el=$(id),v=+el.value,step=id==='strength'?((dir<0?v<=10:v<10)?1:5):+el.step||1,next=+el.value+dir*step*(big?4:1);el.value=String(Math.max(+el.min,Math.min(+el.max,Math.round(next/(+el.step||1))*(+el.step||1))));el.dispatchEvent(new el.ownerDocument.defaultView.Event('input'));}
$('drain-floodwater').onclick=()=>{
 if(layers.rivers.locked){notify('Unlock River and lake water first.');return;}
 const sea0=seaConnected(heights,G,sea,{margin:0});
 if(!springs.length&&!hasInlandSources()&&!field.depth.some((d,i)=>d>WET&&!sea0[i])){notify('No flowing or poured water to drain.');return;}
 cancelStroke();
 snapshot();
 springs=[];springLog=[];releases=[];pourLog.fill(0);
 field.clearInland(heights);field.fillSea(heights);
 for(const drop of waterDrops)basinState.delete(drop);
 renderLayers();
 refresh();
 persist();
 notify('Flowing and poured water cleared. Use Undo to restore it.');
};
$('wand-depth').oninput=()=>{$('wand-depthout').value=$('wand-depth').value+' blocks';};
function setMode(mode){
 $('cursor-height').hidden=true;
 cancelRoute(false); if(down)end();orbitPointer=null;rendererOceanReady=false;if(mode==='3d')namesPanel?.close();workspaceMode=mode;$('map').hidden=mode==='3d';mini.hidden=mode!=='3d';glCanvas.hidden=mode!=='3d'||!gpu;$('orbit-controls').hidden=mode!=='3d';$('brush').style.display='none';brushPosition=null;document.querySelector('.workspace').classList.toggle('in-3d',mode==='3d');
 for(let key of['2d','3d']){$('mode'+key).classList.toggle('active',mode===key);$('mode'+key).setAttribute('aria-pressed',mode===key);}
 syncPreviewMode();$('toolhint').textContent=mode==='3d'?'3D editing · Right-drag orbit · Space + drag pan · Middle-drag pan':'2D map · Ready to create';sceneDirty=true;resize();
}
$('mode2d').onclick=()=>setMode('2d');$('mode3d').onclick=()=>setMode('3d');
let exploring=false
$('explore-world').onclick=async()=>{
 if(exploring||down)return
 const button=$('explore-world')
 button.disabled=true
 try{
  const {explore}=await import('lw/explore.mjs')
  updateSurface()
  const t=transform()
  const center=workspaceMode==='2d'?[(map.clientWidth/2-t.x)/t.scale,(map.clientHeight/2-t.y)/t.scale]:[N/2,H/2]
  exploring=true
  await explore({w:N,h:H,heights,sea,vertical:verticalScale(G),depth:field.depth,riverWater,
   showWater:water,inland:layers.rivers.visible,forest:layers.forests.visible?forest:null,
   allowed:woodland?.allowed,paint,paintAlpha,paintColors,painted:layers.surface.visible,
   name:$('worldname').value,center})
 }catch(error){
  console.warn('Explore',error)
  alert('Explore could not open. '+error.message)
 }finally{exploring=false;button.disabled=false;button.focus();scheduleFrame()}
}
// Pin the picked point on the surface while changing zoom or orbiting up close.
function cameraAnchor(e){
 const point=pointer(e);
 if(!point.hit)return null;
 point.z=sampleTerrain(point.x,point.y,surfaceHeights,sea,false,G);
 return point;
}
function keepCameraAnchor(point){
 if(!point)return;
 const projected=projectTerrain(point.x,point.y,point.z,mini.clientWidth,mini.clientHeight,camera);
 camera.panX=(camera.panX||0)+point.sx-projected.x;
 camera.panY=(camera.panY||0)+point.sy-projected.y;
}
mini.onpointerdown=e=>{
 const pan=e.button===1||spacePan&&e.button===0;
 if(e.button===2||e.altKey||orbitMode||pan){
  if(down)end();
  $('cursor-height').hidden=true;
  mini.setPointerCapture(e.pointerId);
  const anchor=!pan&&camera.zoom>1?cameraAnchor(e):null;
  orbitPointer={x:e.clientX,y:e.clientY,pan,anchor};
  brushPosition=null;
  preview();
  return;
 }
 map.onpointerdown(e);
};
mini.onpointermove=e=>{
 if(!orbitPointer){map.onpointermove(e);return;}
 const dx=e.clientX-orbitPointer.x,dy=e.clientY-orbitPointer.y;
 if(orbitPointer.pan){
  camera.panX=(camera.panX||0)+dx;
  camera.panY=(camera.panY||0)+dy;
 }else{
  camera.yaw+=dx*.009;
  camera.pitch=Math.max(.18,Math.min(1.15,camera.pitch+dy*.006));
  keepCameraAnchor(orbitPointer.anchor);
 }
 orbitPointer.x=e.clientX;
 orbitPointer.y=e.clientY;
 preview();
};
mini.onpointerup=e=>{if(touchUp(e))return;if(orbitPointer){orbitPointer=null;preview();}else end(e);};
mini.onpointercancel=e=>{if(touchUp(e))return;orbitPointer=null;cancelStroke();};
mini.onpointerleave=()=>{$('cursor-height').hidden=true;if(!down&&!orbitPointer){brushPosition=null;preview();}};
mini.oncontextmenu=e=>e.preventDefault();
mini.addEventListener('wheel',e=>{
 e.preventDefault();
 if(down||orbitPointer)return;
 if(e.shiftKey&&tracing()){const a=$('trace-angle');a.value=(+a.value+(e.deltaY>0?15:345))%360;a.oninput();return}
 if(e.shiftKey){adjustBrush(brushDelta(e));return;}
 if(!e.deltaY)return;
 const next=Math.max(.5,Math.min(12,camera.zoom*(e.deltaY>0?.92:1.08)));
 if(next===camera.zoom)return;
 const anchor=cameraAnchor(e);
 camera.zoom=next;
 keepCameraAnchor(anchor);
 preview();
},{passive:false});
$('orbit-reset').onclick=()=>{$('cursor-height').hidden=true;camera={yaw:-.65,pitch:.65,zoom:1,panX:0,panY:0,size:G};preview();};
$('orbit-toggle').onclick=()=>{if(down)end();orbitMode=!orbitMode;$('cursor-height').hidden=true;$('orbit-toggle').setAttribute('aria-pressed',orbitMode);$('orbit-toggle').textContent=orbitMode?'Edit tools':'Orbit';brushPosition=null;preview();};
glCanvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gpu=null;gpuFailed=true;glCanvas.hidden=true;sceneDirty=true;preview();});
glCanvas.addEventListener('webglcontextrestored',()=>{gpu=null;gpuFailed=false;uploadedSurfaceLayout=undefined;rendererOceanReady=false;sceneDirty=true;preview();});
$('forest-density').oninput=()=>{$('forest-densityout').value=$('forest-density').value+'%';};
$('character').oninput=()=>{characterSettings[material]=+$('character').value;$('characterout').value=$('character').value+'%';};
function syncMotionPreferences(){lastFlowFrame=null;scheduleFrame();}
document.addEventListener('visibilitychange',syncMotionPreferences);
motionQuery?.addEventListener?.('change',syncMotionPreferences);
terrainPreview=createTerrainPreview($('terrain-preview3d'),{scene:()=>({n:G,heights:surfaceHeights,sea,layers:[groundMap,oceanVisible?oceanMap:null,...(visibleForest()&&woods?.count?[forestMap,woods.picture()]:[])],top:workspaceMode==='3d',viewer:workspaceMode!=='3d'?null:{dir:viewDirection(camera.yaw)}}),open:()=>setMode(workspaceMode==='3d'?'2d':'3d')});
function syncPreviewMode(){const in3d=workspaceMode==='3d';$('preview3d-hint').textContent=in3d?'Top-down map · your view':'Drag to rotate';$('preview3d-title').textContent=in3d?'MAP OVERVIEW':'3D PREVIEW';$('terrain-preview3d').setAttribute('aria-label',in3d?'Top-down map of the world with the 3D camera position. Double-click to return to the 2D map.':'3D preview of the terrain. Drag to rotate; double-click to open 3D Terrain.');$('terrain-preview3d').title=in3d?'Double-click for the 2D map':'Drag to rotate · Double-click for 3D Terrain';$('terrain-preview3d').classList.toggle('top-down',in3d);$('preview3d-open').textContent=in3d?'Back to 2D':'Open 3D ↗';$('preview3d-open').title=in3d?'Return to the 2D map':'Open the full 3D Terrain view';terrainPreview?.schedule({immediate:true});}
$('preview3d-open').onclick=()=>setMode(workspaceMode==='3d'?'2d':'3d');
$('terrain-preview3d').tabIndex=0;
const ui=initUI(document,localStorage,{onLayout:resize,onPreview3d:on=>terrainPreview.setEnabled(on)});
const tours=createTours(document,{storage:localStorage});tours.mountList($('tour-list'),id=>{$('helpdialog').close();tours.start(id);});terrainPreview.setEnabled(ui.preview3d());syncPreviewMode();renderLayers();
// ---------- Worlds library ----------
// Every world lives in the browser library (library.mjs). The editor holds one open world; switching
// saves it first. Undo history belongs to the open world and is cleared when another world opens.
let library=null,currentId=null,libraryWorlds=[],librarySort='edited',libraryBusy={},renamingWorld=null,confirmPurge=null,menuWorld=null,thumbDue=true,lastThumb=0,thumbTimer,saving=Promise.resolve(true),resolveLibrary;
const libraryReady=new Promise(resolve=>resolveLibrary=resolve),CURRENT_KEY='landwright-current',THUMB_SIZE=192,THUMB_INTERVAL=4000;
const defaultCamera=()=>({yaw:-.65,pitch:.65,zoom:1,panX:0,panY:0,size:G});
function rememberCurrent(){try{currentId?localStorage.setItem(CURRENT_KEY,currentId):localStorage.removeItem(CURRENT_KEY)}catch{}}
function storedCurrent(){try{return localStorage.getItem(CURRENT_KEY)}catch{return null}}
const metaFor=id=>libraryWorlds.find(w=>w.id===id);
function setMeta(meta){const i=libraryWorlds.findIndex(w=>w.id===meta.id);if(i<0)libraryWorlds.push(meta);else libraryWorlds[i]=meta;}
function thumbnail(){try{const url=composeMap(THUMB_SIZE).toDataURL('image/png');return typeof url==='string'&&url.startsWith('data:image/')&&url.length>64?url:undefined}catch{return undefined}}
function setSaveStatus(kind){const[long,short]={saving:['Saving changes…','Saving…'],saved:['All changes saved locally','Saved in browser'],failed:['Not saved · download a backup from Worlds','Not saved · open Worlds']}[kind];$('save-status').textContent=long;$('save-badge').textContent=short;$('save-badge').dataset.state=kind;}
function saveNow(){clearTimeout(saveTimer);saveTimer=null;if(!document.defaultView||!$('worldname'))return Promise.resolve(false);saving=saving.then(writeCurrent,writeCurrent);return saving}
async function writeCurrent(){
 await libraryReady;if(!document.defaultView||!$('worldname'))return false;if(!modified&&!thumbDue)return true;
 const project=state(),id=currentId,changed=modified,now=Date.now();modified=false;let ok=true;
 if(!library.persistent){try{localStorage.setItem('worldpainter-project',JSON.stringify(project))}catch{ok=false}}
 if(id){
  const old=metaFor(id)??worldMeta(project,{id,now}),meta={...old,name:project.name,size:project.size,edited:changed?now:old.edited};
  if(thumbDue&&now-lastThumb>=THUMB_INTERVAL){const t=thumbnail();if(t)meta.thumb=t;lastThumb=now;thumbDue=false}
  try{setMeta(await library.save(meta,changed?project:undefined))}catch{ok=false}
 }
 if(!ok){modified=true;notify('Browser storage is full. Open Worlds and download a backup file to keep this world.')}
 setSaveStatus(ok?'saved':'failed');
 clearTimeout(thumbTimer);if(thumbDue&&id)thumbTimer=setTimeout(saveNow,THUMB_INTERVAL);
 renderLibrary();return ok;
}
// Snapshot the open world before the editor moves to another one, so it can be stored afterwards.
function captureCurrent(){settleCarving();clearTimeout(saveTimer);saveTimer=null;if(!currentId)return null;return{id:currentId,project:state(),thumb:thumbnail(),changed:modified}}
async function storeCapture(capture){
 if(!capture)return;await libraryReady;
 const old=metaFor(capture.id)??worldMeta(capture.project,{id:capture.id}),meta={...old,name:capture.project.name,size:capture.project.size,width:capture.project.width,height:capture.project.height,...(capture.changed?{edited:Date.now()}:{}),...(capture.thumb?{thumb:capture.thumb}:{})};
 try{setMeta(await library.save(meta,capture.changed||!library.persistent?capture.project:undefined))}catch{notify(`${meta.name} could not be saved. Download a backup file from Worlds.`)}
}
function resetDocument(){undo=[];redo=[];historyUI();zoom=1;pan={x:0,y:0};camera=defaultCamera();modified=false;thumbDue=false;lastThumb=Date.now();}
// The editor already shows a new world (created or imported): give it an id and store both worlds.
function adoptWorld(previous){
 const project=state(),meta=worldMeta(project),thumb=thumbnail();if(thumb)meta.thumb=thumb;
 currentId=meta.id;setMeta(meta);rememberCurrent();resetDocument();refresh();
 saving=saving.then(()=>storeCapture(previous)).then(async()=>{await libraryReady;try{setMeta(await library.save(meta,project));if(!library.persistent)localStorage.setItem('worldpainter-project',JSON.stringify(project));setSaveStatus('saved')}catch{setSaveStatus('failed')}renderLibrary();return true});
 if($('library').open)closeLibrary();
}
async function openWorld(id,{close=true,quiet=false}={}){
 if(id===currentId){if(close)closeLibrary();return true}
 let project=null;try{project=await library.load(id)}catch{}
 if(!project){notify('That world could not be opened.');return false}
 const previous=captureCurrent();
 try{load(project)}catch{if(previous)load(previous.project);notify('That world could not be opened.');return false}
 currentId=id;rememberCurrent();resetDocument();refresh();setSaveStatus('saved');
 saving=saving.then(()=>storeCapture(previous));
 if(close)closeLibrary();else renderLibrary();
 if(!quiet)notify('Opened '+project.name);return true;
}
// Render artwork for a world that is not open by loading it briefly behind the library, then putting the open world back. Nothing is saved meanwhile.
function withWorld(project,draw){
 const keep={project:state({exactHeights:true}),undo,redo,zoom,pan:{...pan},camera:{...camera},modified,thumbDue,timer:!!saveTimer,water:{field,springs,releases}};clearTimeout(saveTimer);saveTimer=null;
 // A world that is not open has no water yet: put its sources in and let it settle.
 try{load(project);primeWater();refresh();flushTexture();return draw()}
 finally{load(keep.project);({field,springs,releases}=keep.water);waterBox=whole(G);({undo,redo,zoom,modified,thumbDue}=keep);pan=keep.pan;camera=keep.camera;historyUI();refresh();if(keep.timer)persist()}
}
const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
async function downloadArtwork(id,kind,resolution){
 const meta=metaFor(id);if(!meta||libraryBusy[id])return;
 libraryBusy[id]=kind==='map'?'Preparing map image…':'Preparing heightmap…';renderLibrary();await nextFrame();
 try{
  const project=id===currentId?null:await library.load(id);if(id!==currentId&&!project)throw Error('missing');
  const name=slug(project?project.name:$('worldname').value);
  if(kind==='height'||kind==='height16'){
   const precise=kind==='height16';
   const source=project??{width:N,height:H,heights:savedBed()};
   const blob=precise?await encodeHeightmap16(source):await canvasBlob(heightmapCanvas(source));
   download(blob,name+(precise?'-heightmap-16bit.png':'-heightmap.png'));
   notify('Heightmap downloaded.');
  }
  else{const canvas=await (project?withWorld(project,()=>labeledMap(resolution,id)):labeledMap(resolution,id));download(await canvasBlob(canvas),name+'-map.png');notify('Map image downloaded.')}
 }catch{notify('That image could not be made. Open the world and try again.')}
 finally{delete libraryBusy[id];renderLibrary()}
}
async function downloadBackup(id){
 let project=null;try{project=id===currentId?state():await library.load(id)}catch{}
 if(!project){notify('That backup file could not be made.');return}
 download(new Blob([JSON.stringify(project)],{type:'application/json'}),slug(project.name)+'.world.json');notify('Backup file downloaded. Import it to bring this world back.');
}
async function duplicateWorld(id){
 const source=metaFor(id);let project=null;try{project=id===currentId?state():await library.load(id)}catch{}
 if(!source||!project){notify('That world could not be copied.');return}
 const name=copyName(project.name,activeWorlds(libraryWorlds).map(w=>w.name)),copy={...project,name},meta=worldMeta(copy);if(id===currentId){const t=thumbnail();if(t)meta.thumb=t}else if(source.thumb)meta.thumb=source.thumb;
 let stored;try{stored=await library.save(meta,copy)}catch{notify('There is no room left to copy this world. Download backups and delete worlds you no longer need.');return}
 setMeta(stored);renderLibrary();notify('Made a copy: '+name,{label:'Open',run:()=>openWorld(meta.id)});
}
async function renameWorld(id,value){
 renamingWorld=null;const meta=metaFor(id),name=String(value).trim().slice(0,80);
 if(!meta||!name||name===meta.name){renderLibrary();return}
 if(id===currentId){snapshot();$('worldname').value=name;$('infotitle').textContent=name;setMeta({...meta,name});persist();saveNow()}
 else{try{const project=await library.load(id);project.name=name;const next={...meta,name};setMeta(await library.save(next,project))}catch{notify('That world could not be renamed.');renderLibrary();return}}
 renderLibrary();notify('Renamed to '+name);
}
async function deleteWorld(id){
 const meta=metaFor(id);if(!meta)return;const wasCurrent=id===currentId;
 if(wasCurrent)await saveNow();
 const next={...meta,deleted:Date.now()};try{setMeta(await library.save(next))}catch{notify('That world could not be deleted.');return}
 if(wasCurrent){const other=sortWorlds(activeWorlds(libraryWorlds))[0];if(!other||!await openWorld(other.id,{close:false,quiet:true})){currentId=null;rememberCurrent()}}
 renderLibrary();notify('Deleted '+meta.name,{label:'Undo',run:()=>restoreWorld(id,wasCurrent)});
}
async function restoreWorld(id,reopen=false){
 const meta=metaFor(id);if(!meta)return;const{deleted,...restored}=meta;
 try{setMeta(await library.save(restored))}catch{notify('That world could not be restored.');return}if(reopen||!currentId)await openWorld(id,{close:false,quiet:true});renderLibrary();notify('Restored '+meta.name);
}
async function purgeWorld(id){
 const meta=metaFor(id);if(!meta)return;
 if(confirmPurge!==id){confirmPurge=id;renderLibrary();clearTimeout(purgeWorld.t);purgeWorld.t=setTimeout(()=>{if(confirmPurge===id){confirmPurge=null;renderLibrary()}},5000);return}
 confirmPurge=null;try{await library.remove(id)}catch{notify('That world could not be removed.');return}
 libraryWorlds=libraryWorlds.filter(w=>w.id!==id);renderLibrary();notify(meta.name+' was removed for good.');
}
function libraryModel(){return{now:Date.now(),currentId,busy:libraryBusy,renaming:renamingWorld,confirmPurge,persistent:library?.persistent??true,worlds:sortWorlds(activeWorlds(libraryWorlds),librarySort),deleted:deletedWorlds(libraryWorlds)}}
const cardActions={open:id=>openWorld(id),menu:(id,button)=>openMenu(id,button),rename:(id,v)=>renameWorld(id,v),cancelRename:()=>{renamingWorld=null;renderLibrary()}};
const trashActions={restore:id=>restoreWorld(id),purge:id=>purgeWorld(id)};
function renderLibrary(){
 if(!$('library').open)return;const model=libraryModel();
 if(menuWorld&&!metaFor(menuWorld.id))closeMenu();
 renderWorldCards($('library-grid'),model,cardActions);renderTrash($('trash-list'),$('trash-count'),model,trashActions);$('library-foot').textContent=libraryFootText(model);
 $('library-back').hidden=!currentId;$('library-back-label').textContent=currentId?'Back to '+$('worldname').value:'';
 if(menuWorld){const button=$('library-grid').querySelector(`[data-world="${menuWorld.id}"] .world-more`);if(button){menuWorld.button=button;button.setAttribute('aria-expanded','true')}}
 const input=$('library-grid').querySelector('.world-rename');if(input&&document.activeElement!==input){input.focus();input.select?.()}
}
function openMenu(id,button){
 if(menuWorld?.id===id){closeMenu();return}closeMenu();const meta=metaFor(id);if(!meta)return;
 menuWorld={id,button};button.setAttribute('aria-expanded','true');
 const close=run=>(...args)=>{closeMenu();run(...args)};
 renderWorldMenu($('world-menu'),meta,{current:id===currentId},{open:close(id=>openWorld(id)),startRename:close(id=>{renamingWorld=id;renderLibrary()}),duplicate:close(duplicateWorld),art:close(downloadArtwork),backup:close(downloadBackup),remove:close(deleteWorld),reposition:placeMenu});
 $('world-menu').hidden=false;placeMenu();$('world-menu').querySelector('button')?.focus();
}
function placeMenu(){
 if(!menuWorld)return;const menu=$('world-menu'),view=document.defaultView,r=menuWorld.button.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
 let left=Math.max(12,Math.min(r.right-w,view.innerWidth-w-12)),top=r.bottom+6;if(top+h>view.innerHeight-12)top=Math.max(12,r.top-h-6);
 menu.style.left=left+'px';menu.style.top=top+'px';
}
function closeMenu(){if(!menuWorld)return;const{button}=menuWorld,hadFocus=$('world-menu').contains(document.activeElement);menuWorld=null;$('world-menu').hidden=true;button.setAttribute('aria-expanded','false');if(hadFocus&&button.isConnected)button.focus()}
function libraryToast(text,action){const toast=$('library-toast'),[label,button]=toast.children;label.textContent=text;button.hidden=!action;button.textContent=action?.label??'';button.onclick=action?()=>{toast.hidden=true;action.run()}:null;toast.hidden=false;clearTimeout(libraryToast.t);libraryToast.t=setTimeout(()=>toast.hidden=true,action?6500:3200)}
function openLibraryView(){
 if($('library').open)return;if(down)end();cancelRoute();
 renamingWorld=null;confirmPurge=null;$('library-toast').hidden=true;
 $('library').showModal();$('library-body').scrollTop=0;renderLibrary();$('new').focus();
 if(currentId){thumbDue=true;lastThumb=0;saveNow()}
}
function closeLibrary(){if(!currentId||!$('library').open)return false;closeMenu();renamingWorld=null;$('library').close();$('worlds').focus();return true}
$('worlds').onclick=openLibraryView;
$('library-back').onclick=closeLibrary;
$('library-sort').onchange=()=>{librarySort=$('library-sort').value;renderLibrary()};
$('library').addEventListener('cancel',e=>{e.preventDefault();if(menuWorld)closeMenu();else closeLibrary()});
$('library').addEventListener('pointerdown',e=>{if(menuWorld&&!$('world-menu').contains(e.target)&&!e.target.closest?.('.world-more'))closeMenu()});
$('library').addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='o'){e.preventDefault();closeLibrary();return}
 if(!menuWorld||!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
 const items=[...$('world-menu').querySelectorAll('button')].filter(b=>!b.closest('[hidden]'));if(!items.length)return;e.preventDefault();
 const i=items.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;items[next].focus();
});
$('library-body').addEventListener('scroll',closeMenu);document.defaultView.addEventListener('resize',closeMenu);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(saveTimer||modified))saveNow()});
document.defaultView.addEventListener('pagehide',()=>{if(saveTimer||modified)saveNow()});
async function startLibrary(){
 let lib,list=[];try{lib=await openLibrary()}catch{lib=await openLibrary(null)}
 try{await lib.purgeExpired();list=await lib.list()}catch{}
 library=lib;const known=new Set(list.map(w=>w.id));libraryWorlds=[...list,...libraryWorlds.filter(w=>!known.has(w.id))];
 if(!currentId&&lib.persistent){
  const active=sortWorlds(activeWorlds(list)),chosen=active.find(w=>w.id===storedCurrent())??active[0];
  if(chosen){try{const project=await lib.load(chosen.id);if(project&&!currentId){load(project);currentId=chosen.id;resetDocument();refresh()}}catch{}}
 }
 // A first visit to a working library starts at New world rather than a generated
 // stand-in map: nothing is stored until the visitor creates a world.
 const firstVisit=!currentId&&lib.persistent&&!list.length&&!legacySave;
 // Moving the single browser save into the library, or a browser without IndexedDB:
 // store what the editor shows.
 if(!currentId&&!firstVisit&&!(lib.persistent&&list.length)){
  const project=state(),meta=worldMeta(project),thumb=thumbnail();if(thumb)meta.thumb=thumb;currentId=meta.id;setMeta(meta);
  try{setMeta(await lib.save(meta,project));if(lib.persistent)localStorage.removeItem('worldpainter-project')}catch{}
 }
 rememberCurrent();document.body.classList.remove('library-loading');resolveLibrary();setSaveStatus('saved');
 if(!currentId)openLibraryView();
 // The homepage always enters through New world (studio.html?new); the address is
 // tidied so a reload returns to the open world instead of the menu again.
 const here=document.location,askedForNew=new URLSearchParams(here?.search??'').has('new');
 if(askedForNew)try{const url=new URL(here.href),{history}=document.defaultView;url.searchParams.delete('new');history.replaceState(history.state,'',url)}catch{}
 if(askedForNew||firstVisit&&!currentId)$('new').click();
}
export const projectState=()=>state();
export const guidedTours=()=>tours;
// Read-only view of the live water depth, for tests.
export const waterDepth=()=>field.depth;
// Read-only view of the bed as drawn right now (while easing, before it lands), for tests.
export const liveBed=()=>heights;
export const mapPicture=size=>composeMap(size);
export const libraryState=()=>({currentId,persistent:library?.persistent,worlds:libraryWorlds.map(w=>({...w}))});
export const worldsReady=()=>libraryReady.then(()=>saving);
document.body.classList.add('library-loading');setTimeout(()=>document.body.classList.remove('library-loading'),1500);
let legacySave=false;try{let saved=localStorage.getItem('worldpainter-project');if(saved){load(JSON.parse(saved));legacySave=true}}catch{}if(field.volume()===0){field.relevel(heights,sea);field.fillSea(heights);}selectTool(tool);historyUI();refresh();resize();
const bridge={tool:()=>tool,warn:notify,
 info:()=>({...transform(),zoom,z:heights,f:forest,sea,W:N,H,view,id:currentId}),
 center:(x,y)=>{let s=transform().scale;pan={x:(N/2-x)*s,y:(H/2-y)*s+4};draw()},
 wheel:e=>changeZoom(zoom*(e.deltaY>0?.9:1.1),pointer(e))
}
namesPanel=initNames(bridge)
startLibrary().then(namesPanel.schedule);

