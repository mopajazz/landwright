import {noise} from './brushes.mjs?v=2.18.2';

export const BIOME_BRUSHES = [
  {key:'jungle', name:'Jungle', description:'Dense canopy, moss and damp soil.'},
  {key:'volcanic', name:'Volcanic Field', description:'Lava in hollows, with exposed stone and scree.'},
  {key:'alpine', name:'Alpine Tundra', description:'Snow pockets, exposed rock and sparse vegetation.'}
];

const clamp = value => Math.max(0,Math.min(1,value));

function patch(x,y) {
  const px=x/6, py=y/6, ix=Math.floor(px), iy=Math.floor(py);
  const u=px-ix, v=py-iy;
  return (noise(ix,iy)*(1-u)+noise(ix+1,iy)*u)*(1-v)
    +(noise(ix,iy+1)*(1-u)+noise(ix+1,iy+1)*u)*v;
}

export function biomeCell(key,x,y,height,slope,shelter) {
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

// Ground cover for the biome regions a New world start lays down.
export function startBiomeCell(key,x,y,height,slope,shelter){
  const variation=patch(x,y);
  if(key==='alpine'||key==='volcanic'||key==='jungle')return biomeCell(key,x,y,height,slope,shelter);
  if(key==='forest'){
    const material=slope>.6?12:variation>.62?10:1;
    return {material,density:clamp((.95-slope)*(variation<.22?.25:.92))};
  }
  if(key==='desert')return {material:slope>.5?7:variation>.8?8:2,density:0};
  if(key==='tundra'){
    const material=slope>.5?8:variation>.58?10:variation<.25?5:1;
    return {material,density:clamp(variation*.18*(1-slope))};
  }
  if(key==='swamp')return {material:shelter>.48||variation<.35?9:10,density:clamp(.2+variation*.45)};
  if(key==='steppe')return {material:variation>.68?2:variation<.2?7:1,density:clamp(.04*variation)};
  return null;
}
