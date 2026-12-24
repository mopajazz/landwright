// The 3D ground as triangles between the points of a grid, in square blocks.
// A block that is level, like open sea, can be drawn as its sheet instead: far
// fewer triangles, but with every point along the edge, so that it meets the
// blocks beside it without a seam.
const BLOCK=64
export function meshBlocks(w,h){
 const blocks=[];for(let y=0;y<h-1;y+=BLOCK)for(let x=0;x<w-1;x+=BLOCK)blocks.push({x0:x,y0:y,x1:Math.min(w-1,x+BLOCK),y1:Math.min(h-1,y+BLOCK),flat:false})
 let total=(w-1)*(h-1)*6
 for(const b of blocks){const wide=b.x1-b.x0,high=b.y1-b.y0;b.sheetCount=wide>1&&high>1?(wide+high)*6:wide*high*6;total+=b.sheetCount}
 const index=w*h>65536?new Uint32Array(total):new Uint16Array(total);let next=0
 const triangle=(a,b,c)=>{index[next]=a;index[next+1]=b;index[next+2]=c;next+=3}
 const cells=({x0,y0,x1,y1})=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const a=y*w+x;triangle(a,a+1,a+w+1);triangle(a,a+w+1,a+w)}}
 for(const b of blocks){b.start=next;cells(b);b.count=next-b.start}
 // The sheets come last, so that neighbouring ones are drawn in one go.
 for(const b of blocks){
  const {x0,y0,x1,y1}=b;b.sheet=next
  if(x1-x0<2||y1-y0<2){cells(b);continue}
  const middle=(y0+y1>>1)*w+(x0+x1>>1)
  for(let x=x0;x<x1;x++){triangle(middle,y0*w+x,y0*w+x+1);triangle(middle,y1*w+x+1,y1*w+x)}
  for(let y=y0;y<y1;y++){triangle(middle,(y+1)*w+x0,y*w+x0);triangle(middle,y*w+x1,(y+1)*w+x1)}
 }
 return {index,blocks}
}
