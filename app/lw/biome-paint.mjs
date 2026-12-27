import {noise} from 'lw/brushes.mjs';
import {dims} from 'lw/grid.mjs';

export const BIOME_BRUSHES = [
  {key:'jungle', name:'Jungle', description:'Dense canopy, moss and damp soil.'},
  {key:'volcanic', name:'Volcanic Field', description:'Lava in hollows, with exposed stone and scree.'},
  {key:'alpine', name:'Alpine Tundra', description:'Snow pockets, exposed rock and sparse vegetation.'},
  {key:'cove', name:'Appalachian Cove', description:'Sheltered hardwood forest, mossy ground, and exposed rock.'}
];

const clamp = value => Math.max(0,Math.min(1,value));

function patch(x,y) {
  const px=x/6, py=y/6, ix=Math.floor(px), iy=Math.floor(py);
  const u=px-ix, v=py-iy;
  return (noise(ix,iy)*(1-u)+noise(ix+1,iy)*u)*(1-v)
    +(noise(ix,iy+1)*(1-u)+noise(ix+1,iy+1)*u)*v;
}

// Appalachian Cove reads the land around a cell, not just its neighbours.
// `hollow` is how far the cell sits below rings of terrain at four scales,
// per cell of distance (positive in hollows and side folds, negative on
// shoulders and ribs). Small rings find side folds and large ones the cove
// itself; ring samples on open water are skipped, so a creek's own channel
// does not make its hollow look like a shoulder. `creek` is the distance to
// the nearest open water within three cells (99 when none).
const RINGS=[[3,.5],[7,1],[13,1],[24,1.2]],RING_STEPS=12;
export function coveSetting(heights,size,x,y,isWater,scale=(size.hills??Math.max(dims(size).w,dims(size).h))/256){
  const {w,h}=dims(size),here=heights[y*w+x];
  let hollow=0,weights=0;
  for(const [ring,weight] of RINGS){
    const r=ring*scale;let sum=0,count=0;
    for(let k=0;k<RING_STEPS;k++){
      const a=k*2*Math.PI/RING_STEPS,sx=Math.max(0,Math.min(w-1,Math.round(x+Math.cos(a)*r))),sy=Math.max(0,Math.min(h-1,Math.round(y+Math.sin(a)*r))),j=sy*w+sx;
      if(isWater(j))continue;
      sum+=heights[j];count++;
    }
    if(count>=RING_STEPS/3){hollow+=weight*(sum/count-here)/r;weights+=weight;}
  }
  hollow=weights?hollow/weights:0;
  let creek=99;
  for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
    const sx=x+dx,sy=y+dy;if(sx<0||sy<0||sx>=w||sy>=h)continue;
    const d=Math.hypot(dx,dy);if(d<creek&&isWater(sy*w+sx))creek=d;
  }
  return {hollow,creek};
}

const ramp=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
// Sheltered hollows: loam, irregular moss and dense, uneven hardwood canopy with
// a few open gaps. Midslopes thin out, moss breaks into smaller patches and rock
// shows as the ground steepens. Shoulders and ribs: rock and open ground with
// sparse clumps of trees. Banks: damp ground, canopy held back from the channel.
export function coveCell(x,y,height,slope,{hollow,creek}){
  const shelter=clamp(.5+hollow*1.2);
  const steep=ramp(.1,.48,slope);
  // Shelter outweighs slope: a gentle hollow carries more canopy than an
  // equally gentle shoulder, and open neutral ground only a few clumps.
  const cove=clamp((shelter-.5)*2.2+.35-steep*.8);
  const broad=soft(x,y),fine=lattice(x/3.1+19,y/3.1+7),gaps=lattice(x/6.5+51,y/6.5+23),clumps=lattice(x/4.2+87,y/4.2+3);
  let density=ramp(.3,.8,cove)*(.72+.28*broad);
  const gapLine=.22+.26*(1-cove);
  density*=ramp(gapLine-.02,gapLine+.07,gaps);
  // Sparse clumps of trees anywhere the canopy is otherwise open.
  density=Math.max(density,ramp(.72,.88,clumps)*.42);
  density*=1-steep*.8;
  // Moss lies in broad patches in the hollow and breaks up on the slopes.
  const moss=broad*(.3+.7*cove)+fine*(.7-.7*cove)+shelter*.12;
  const rock=steep*1.2+(.5-shelter)*1.4+(fine-.5)*.45-.45;
  let material;
  if(creek<=1.6){material=fine<.5?9:10;density*=.12;}
  else{
    if(creek<=2.6)density*=.55;
    if(rock>0)material=steep>.35&&broad>.58?8:12;
    else if(cove>.55)material=moss>.62?10:6;
    else material=moss>.74?10:broad>.28?1:6;
  }
  return {material,density:clamp(density)};
}

export function biomeCell(key,x,y,height,slope,shelter,setting) {
  if(key==='cove')return coveCell(x,y,height,slope,setting);
  const variation=patch(x,y);
  if(key==='jungle') {
    const material=slope>.64?12:shelter*.57+variation*.43>.56?10:variation<.27?9:6;
    return {material,density:clamp((.78+shelter*.16+variation*.12)*(1-slope))};
  }
  if(key==='volcanic') {
    const material=slope>.62?12:shelter*.7+variation*.3>.56?11:8;
    return {material,density:0};
  }
  const snow=height*.0035+shelter*.30+variation*.15-slope*.48>.69;
  const material=snow?5:slope>.55?12:variation>.52?8:1;
  return {material,density:material===1?clamp((1-slope)*(.07+variation*.18)):0};
}

// Ground cover for the biome regions a New world start lays down. Starts use
// smooth, rotated two-scale noise so patches read as natural, never as tiles.
function lattice(x,y){const ix=Math.floor(x),iy=Math.floor(y);let u=x-ix,v=y-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);
  return (noise(ix,iy)*(1-u)+noise(ix+1,iy)*u)*(1-v)+(noise(ix,iy+1)*(1-u)+noise(ix+1,iy+1)*u)*v;}
function soft(x,y){const rx=x*.8+y*.6,ry=-x*.6+y*.8;return lattice(rx/11,ry/11)*.65+lattice(rx/4.5+37,ry/4.5+11)*.35;}
export function startBiomeCell(key,x,y,height,slope,shelter){
  const variation=soft(x,y);
  if(key==='alpine'){
    const snow=height*.0035+shelter*.3+variation*.2-slope*.5>.7;
    const material=snow?5:slope>.55?12:variation>.56?8:10;
    return {material,density:material===10?clamp((1-slope)*(.05+variation*.12)):0};
  }
  if(key==='volcanic'){
    // Dark ash and old flows; fresh lava only pools in sheltered hollows.
    const material=slope>.6?12:shelter>.62&&variation>.5?11:variation<.3?8:11;
    return {material,density:0};
  }
  if(key==='jungle'){
    const material=slope>.64?12:shelter*.57+variation*.43>.56?10:variation<.3?9:6;
    return {material,density:clamp((.78+shelter*.16+variation*.12)*(1-slope))};
  }
  if(key==='forest'){
    const material=slope>.6?12:variation>.64?10:1;
    return {material,density:clamp((.95-slope)*(variation<.3?.3:.9))};
  }
  if(key==='desert')return {material:slope>.5?7:variation>.74?8:2,density:0};
  if(key==='tundra'){
    // Moss and grass with scree; snow only in a few sheltered pockets.
    const material=slope>.5?8:shelter>.6&&variation<.3?5:variation>.6?10:1;
    return {material,density:clamp(variation*.16*(1-slope))};
  }
  if(key==='swamp')return {material:shelter>.48||variation<.4?9:10,density:clamp(.2+variation*.45)};
  if(key==='steppe')return {material:variation>.7?2:variation<.25?7:1,density:clamp(.04*variation)};
  return null;
}
