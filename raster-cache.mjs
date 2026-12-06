import {dims} from './grid.mjs?v=2.18.6';
// Derived raster storage only. Compare cell inputs, then repaint the affected
// pixel rectangle plus interpolation/shadow neighbors at the original resolution.
// `n` is the grid size (a number for a square grid, or {w, h}); `width` is the
// raster's width in pixels, and its height keeps the grid's proportions.
export const rasterHeight=(n,width)=>{const {w,h}=dims(n);return Math.round(width*h/w);};
export function rasterFrame(cache,n,width,fields,key=''){
 const {w:gw,h:gh}=dims(n),height=rasterHeight(n,width),sx=width/gw,sy=height/gh;
 const reuse=cache?.gw===gw&&cache.gh===gh&&cache.width===width&&cache.key===key&&cache.fields.length===fields.length&&
   fields.every((field,i)=>field.length===cache.fields[i].length&&field.constructor===cache.fields[i].constructor);
 const data=reuse?cache.data:(cache?.allocate?.(width,height)??new Uint8ClampedArray(width*height*4));
 let minX=gw,minY=gh,maxX=-1,maxY=-1;
 if(reuse){
  for(let f=0;f<fields.length;f++){
   const field=fields[f],previous=cache.fields[f],stride=field.length/(gw*gh);
   for(let i=0;i<field.length;i++)if(field[i]!==previous[i]){
    previous[i]=field[i];
    const cell=Math.floor(i/stride),x=cell%gw,y=Math.floor(cell/gw);
    minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
   }
  }
 }
 const bounds=!reuse?{x0:0,y0:0,x1:width,y1:height}:maxX<0?{x0:0,y0:0,x1:0,y1:0}:{
  x0:Math.max(0,Math.floor((minX-2)*sx)),y0:Math.max(0,Math.floor((minY-2)*sy)),
  x1:Math.min(width,Math.ceil((maxX+3)*sx)),y1:Math.min(height,Math.ceil((maxY+3)*sy))
 };
 if(cache&&!reuse)Object.assign(cache,{gw,gh,width,height,key,data,fields:fields.map(field=>field.slice())});
 return{data,bounds,height};
}

export function createCanvasRaster(canvas,context){
 let image;
 return {
  allocate(width,height=width){
   image=context.createImageData(width,height);
   return image.data;
  },
  write({width,height=width,bounds:{x0,y0,x1,y1}}){
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
   if(x0<x1&&y0<y1)context.putImageData(image,0,0,x0,y0,x1-x0,y1-y0);
  }
 };
}
