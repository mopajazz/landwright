// Studio only. Keep the live Rough stroke. On release, let runoff carve
// into its contribution, never into ground that preceded it. For Lower
// work on the inverted surface so the same hand motion cuts a branching bed.
import {dims} from 'lw/grid.mjs';
import {spikeSlope} from 'lw/sculpt.mjs';

// Most catchments are tiny. Avoid a fractional power per cell per pass.
const rates=Float32Array.from({length:4096},(_,n)=>.172*Math.pow(n,.47));
export function settleRough(ground,size,{pre,tool,r,brush,touched},area){
 if(!area||brush?.kind!=='rough'||(tool!=='raise'&&tool!=='lower'))return;
 const {w,h}=dims(size),dir=tool==='raise'?1:-1;
 let radius=0;
 const {x0,y0,x1,y1}=area;
 const count=(x1-x0)*(y1-y0);
 if(count<=0)return;
 // Local padded window. The untouched rim supplies slope and receives
 // runoff, but no value from outside the stroke is written back.
 const stride=x1-x0+2,len=stride*(y1-y0+2);
 const z=new Float32Array(len),base=new Float32Array(len),cells=new Int32Array(count);
 let m=0;
 for(let y=y0-1,j=0;y<=y1;y++)for(let x=x0-1;x<=x1;x++,j++){
  const i=Math.min(h-1,Math.max(y,0))*w+Math.min(w-1,Math.max(x,0));
  z[j]=dir*ground[i];base[j]=dir*pre[i];
  if(x>=x0&&x<x1&&y>=y0&&y<y1&&z[j]>base[j]&&(!touched||touched[i])){
   cells[m++]=j;radius=Math.max(radius,touched?.[i]??r);
  }
 }
 if(!m)return;
 const off=[-1,1,-stride,stride,-stride-1,-stride+1,stride-1,stride+1];
 const flow=new Float32Array(len),down=new Int32Array(len),q=new Float32Array(len);
 const order=new Int32Array(m),bins=new Int32Array(8192);
 const key=i=>Math.max(0,Math.min(8191,4096+Math.floor(z[i]*16)));
 const steps=Math.max(2,Math.round(radius*.19));
 for(let pass=0;pass<steps+2;pass++){
  if(pass<steps){
   bins.fill(0);
   for(let j=0;j<m;j++){const i=cells[j];bins[key(i)]++;flow[i]=1;down[i]=-1}
   for(let k=0,total=0;k<bins.length;k++){const n=bins[k];bins[k]=total;total+=n}
   for(let j=0;j<m;j++){const i=cells[j];order[bins[key(i)]++]=i}
   for(let j=m-1;j>=0;j--){
    const i=order[j];
    let best=0,d=-1;
    for(let k=0;k<8;k++){
     const b=i+off[k],drop=(z[i]-z[b])*(k<4?1:.7071);
     if(drop>best){best=drop;d=b}
    }
    if(d>=0){down[i]=d;flow[d]+=flow[i]}
   }
   for(let j=0;j<m;j++){
    const i=order[j],d=down[i];if(d<0)continue;
    const rate=rates[Math.min(4095,flow[i])];
    z[i]=Math.max(base[i],(z[i]+rate*z[d])/(1+rate));
   }
  }
  const amount=pass<steps ? .31 : .46;
  for(let j=0;j<m;j++){
   const i=cells[j],avg=(z[i-1]+z[i+1]+z[i-stride]+z[i+stride])*.25;
   q[i]=Math.max(base[i],z[i]+amount*(avg-z[i]));
  }
  for(let j=0;j<m;j++)z[cells[j]]=q[cells[j]];
 }
 // Reuse the flow buffer for distance inside the imprint. A short
 // feather blends the foot into untouched ground even on repeated passes.
 flow.fill(0);
 for(let j=0;j<m;j++){
  const i=cells[j];flow[i]=1+Math.min(flow[i-1],flow[i-stride]);
 }
 for(let j=m-1;j>=0;j--){
  const i=cells[j];flow[i]=Math.min(flow[i],1+Math.min(flow[i+1],flow[i+stride]));
 }
 // Cap the adjustment on steep existing ground and near the edge.
 const limit=spikeSlope(size);
 for(let j=0;j<m;j++){
  const i=cells[j],k=(y0-1+Math.floor(i/stride))*w+x0-1+i%stride;
  const top=dir*ground[k],lift=top-base[i];
  const blend=Math.min(1,(touched?.[k]??r)/40);
  // Even at a cliff, leave support for neighbours the brush cannot move.
  let support=-Infinity;
  if(k%w>0)support=Math.max(support,dir*ground[k-1]);
  if(k%w<w-1)support=Math.max(support,dir*ground[k+1]);
  if(k>=w)support=Math.max(support,dir*ground[k-w]);
  if(k+w<ground.length)support=Math.max(support,dir*ground[k+w]);
  const edge=Math.max(0,1-flow[i]/Math.max(2,(touched?.[k]??r)*.22));
  const fade=edge*edge*(3-2*edge);
  const cut=Math.max(0,Math.min(lift*(.67+.33*fade),limit*1.5,top-z[i]+fade*lift,top-support+limit));
  ground[k]=dir*(top-cut*blend);
 }
}
