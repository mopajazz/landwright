// The sea around the map, and the coast that joins the two.
//
// The map stays exactly as drawn. Past its edge, land carries on a little way
// and slopes down to a beach, shallows and open sea, but no farther than there
// is land behind it. All of it is worked out from the ground along the edge, so
// it follows along as the map is sculpted.
import {SEA_DROP,rise,drop,noise} from './pocket-coast.mjs'
export const REACH=64 // cells between the map's edge and plain open sea
const STEP=2,FARTHEST=42 // the longest any land runs on past the edge
const THIN=6 // land narrower than this along the edge counts partly as the water behind it
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

// Grid lines every 2 cells, with one lying exactly on each edge of the map.
function grid(n){
 const lines=[]
 for(let v=-REACH;v<n-1;v+=STEP)lines.push(v)
 for(let v=n-1;v<=n-1+REACH;v+=STEP)lines.push(v)
 return {lines,m:lines.length,first:REACH/STEP,last:lines.indexOf(n-1)}
}
// The triangles of the ring, in blocks so that hidden parts can be skipped.
// Cells that touch the map fan out to meet every point along its edge, so no
// gap can open between the two. The map is drawn at half cells up close (1)
// and whole cells from afar (2), so there is one set of triangles for each.
// Points are numbered through the grid, then along the top, right, bottom and
// left edges of the map in half cells.
export function ringMesh(n=256,size=16){
 const {lines,m,first,last}=grid(n),long=2*(n-1)+1,indices=[],blocks=[]
 const edge=(side,t)=>m*m+side*long+t
 for(const step of [1,2])for(let v=0,at=0;v<m-1;v+=size)for(let u=0;u<m-1;u+=size){
  if(u>=first&&u<last&&v>=first&&v<last)continue
  const block=blocks[at]??={x:lines[u],y:lines[v],w:lines[u+size]-lines[u],h:lines[v+size]-lines[v],count:[]}
  at++;block[step]=indices.length
  for(let j=v;j<v+size;j++)for(let i=u;i<u+size;i++){
   const a=j*m+i,b=a+1,c=a+m,d=c+1
   const across=i>=first&&i<last,down=j>=first&&j<last
   if(across&&down)continue
   const side=across&&j===first-1?0:down&&i===last?1:across&&j===last?2:down&&i===first-1?3:-1
   if(side<0){indices.push(a,b,d,a,d,c);continue}
   const [p,q]=[[a,b],[b,d],[c,d],[a,c]][side],from=2*lines[side%2?j:i],to=2*lines[(side%2?j:i)+1],middle=from+(to-from)/2
   const turn=middle-middle%step
   for(let t=from;t<to;t+=step)indices.push(t<turn?p:q,edge(side,t),edge(side,t+step))
   indices.push(p,edge(side,turn),q)
  }
  block.count[step]=indices.length-block[step]
 }
 return {indices:Uint32Array.from(indices),blocks}
}
export function ringPoint(k,n=256){
 const {lines,m}=grid(n),long=2*(n-1)+1
 if(k<m*m)return {x:lines[k%m],y:lines[k/m|0]}
 const side=(k-m*m)/long|0,t=(k-m*m)%long/2
 return [{x:t,y:0},{x:n-1,y:t},{x:t,y:n-1},{x:0,y:t}][side]
}

export function createSurround(n=256){
 const {lines,m,first,last}=grid(n)
 const count=m*m,data=new Float32Array(count*4),shore=new Float32Array(count)
 const round=4*(n-1),edge=new Float32Array(round),wood=new Float32Array(round),run=new Float32Array(round)
 const deep=new Uint8Array(round),passes=new Float32Array(round) // how much land lies behind the edge, and the height it passes on
 const sums=new Float64Array(3*round+1),woodSums=new Float64Array(3*round+1)
 const on=(i,j)=>i>=first&&i<=last&&j>=first&&j<=last // on the map or its edge
 const within=(i,j)=>i>first&&i<last&&j>first&&j<last
 // Everything about a grid point that never changes.
 const px=new Int16Array(count),py=new Int16Array(count),away=new Float32Array(count),spot=new Uint16Array(count)
 const wander=new Float32Array(count),width=new Float32Array(count),rough=new Float32Array(count)
 const perimeter=(x,y)=>y===0?x:x===n-1?n-1+y:y===n-1?3*(n-1)-x:4*(n-1)-y
 for(let j=0,k=0;j<m;j++)for(let i=0;i<m;i++,k++){
  if(within(i,j))continue
  const x=lines[i],y=lines[j],bx=clamp(x,0,n-1),by=clamp(y,0,n-1)
  px[k]=x;py[k]=y;away[k]=Math.hypot(x-bx,y-by)
  spot[k]=perimeter(bx,by)%round
  wander[k]=(noise(x/13+70,y/13)-.5)*12+(noise(x/5.1+40,y/5.1)-.5)*4
  width[k]=.75+.75*noise(x/24+9,y/24+5)
  rough[k]=noise(x/6,y/6)
 }
 // How far land of ordinary height runs on, varying along the edge.
 const place=new Uint32Array(round),inward=new Int32Array(round)
 const stretch=Float32Array.from({length:round},(_,t)=>{
  const s=Math.floor(t/(n-1)),u=t%(n-1),x=s===0?u:s===1?n-1:s===2?n-1-u:0,y=s===0?0:s===1?u:s===2?n-1:n-1-u
  place[t]=y*n+x
  // Straight in from the edge, and diagonally from a corner.
  inward[t]=(x===0?1:x===n-1?-1:0)+(y===0?n:y===n-1?-n:0)
  return 7+22*noise(x/33+13.3,y/33+27.7)+9*noise(x/14+5.1,y/14+8.6)
 })
 let wooded=false,top=0,level0=null
 const mean=(table,t,w)=>{const a=Math.max(0,Math.round(t+round-w)),b=Math.min(3*round,Math.round(t+round+w)+1);return(table[b]-table[a])/(b-a)}

 function update(ground,sea){
  const open=sea-SEA_DROP
  let changed=sea!==level0
  for(let t=0;t<round;t++){
   const k=4*place[t],h=ground[k],g=Math.max(0,ground[k+2])
   let cells=0
   while(cells<FARTHEST&&ground[k+4*cells*inward[t]]>sea)cells++
   const behind=Math.max(open,ground[k+4*cells*inward[t]]),passed=cells&&cells<THIN?behind+(h-behind)*(cells/THIN)**2:h
   if(edge[t]!==h||wood[t]!==g||deep[t]!==cells||passes[t]!==passed){edge[t]=h;wood[t]=g;deep[t]=cells;passes[t]=passed;changed=true}
  }
  if(!changed)return false
  level0=sea;wooded=false;top=sea
  for(let t=0;t<round;t++){
   if(wood[t]>.02)wooded=true
   if(edge[t]>top)top=edge[t]
   const up=edge[t]-sea
   run[t]=up<=0?0:Math.min(deep[t],stretch[t]*Math.min(1,up/9)+Math.max(0,up-9)*.2)
  }
  // Taper towards water, so a coast crossing the edge rounds off naturally.
  for(let lap=0;lap<2;lap++){
   for(let t=0;t<round;t++)run[t]=Math.min(run[t],run[(t+round-1)%round]+.8)
   for(let t=round-1;t>=0;t--)run[t]=Math.min(run[t],run[(t+1)%round]+.8)
  }
  for(let t=0;t<3*round;t++){sums[t+1]=sums[t]+passes[t%round];woodSums[t+1]=woodSums[t]+wood[t%round]}
  // Distance inside the new shoreline: spread outward from the edge, twice over the grid.
  for(let j=0,k=0;j<m;j++)for(let i=0;i<m;i++,k++)shore[k]=on(i,j)&&!within(i,j)?(edge[spot[k]]>sea?run[spot[k]]:-1e3):-1e3
  const spread=(i,j,di,dj)=>{
   const u=i+di,v=j+dj
   if(u<0||v<0||u>=m||v>=m||within(u,v))return -1e3
   const k=v*m+u
   return shore[k]-Math.hypot(lines[i]-lines[u],lines[j]-lines[v])
  }
  for(let j=0;j<m;j++)for(let i=0;i<m;i++)if(!on(i,j)){const k=j*m+i;shore[k]=Math.max(shore[k],spread(i,j,-1,0),spread(i,j,0,-1),spread(i,j,-1,-1),spread(i,j,1,-1))}
  for(let j=m-1;j>=0;j--)for(let i=m-1;i>=0;i--)if(!on(i,j)){const k=j*m+i;shore[k]=Math.max(shore[k],spread(i,j,1,0),spread(i,j,0,1),spread(i,j,1,1),spread(i,j,-1,1))}
  for(let j=0,k=0;j<m;j++)for(let i=0;i<m;i++,k++){
   const o=4*k
   if(on(i,j)){
    if(within(i,j))continue
    const g=4*(py[k]*n+px[k])
    for(let c=0;c<4;c++)data[o+c]=ground[g+c]
    if(data[o+2]<0)data[o+2]=0
    continue
   }
   const d=away[k],t=spot[k],level=mean(sums,t,Math.min(d*.6,14)),loose=Math.min(1,d/7)
   const s=shore[k]+wander[k]*loose*Math.min(1,deep[t]/12)
   let h
   if(level>sea&&s>0){
    const up=level-sea,full=Math.max(8,run[t])
    // Gentle ground to a beach; higher ground falls away over the same distance.
    h=sea+Math.min(up,rise(s))+Math.max(0,up-9)*ease(3,full+1,s+7*(rough[k]-.6)*Math.min(1,d/3))*(1-.35*loose*rough[k])
    h=Math.min(h,level)
   }else{
    const bed=Math.min(level,sea-.4)
    h=Math.max(bed+(open-bed)*ease(0,42,d),sea-drop(Math.max(0,-s)/width[k]))
   }
   data[o]=h+(open-h)*ease(REACH-14,REACH-2,Math.max(d,Math.abs(px[k]-(n-1)/2)-(n-1)/2,Math.abs(py[k]-(n-1)/2)-(n-1)/2))
   data[o+2]=wooded&&h>sea+1.2?mean(woodSums,t,2+d*.5)*(1-ease(2,24,d))*ease(1.2,6,h-sea):0
  }
  // The same sunlight as the map's own ground.
  for(let j=0;j<m;j++)for(let i=0;i<m;i++){
   if(on(i,j))continue
   const k=j*m+i,a=i?k-1:k,b=i<m-1?k+1:k,c=j?k-m:k,d=j<m-1?k+m:k
   const dx=(data[4*b]-data[4*a])*.325/Math.max(1,px[b]-px[a]),dy=(data[4*d]-data[4*c])*.325/Math.max(1,py[d]-py[c])
   const slope=Math.hypot(dx,dy)
   data[4*k+1]=.46+.76*Math.max(0,(.74*dx+.32*dy+.6)/Math.sqrt(1+slope*slope));data[4*k+3]=slope
  }
  return true
 }
 // Read between grid points on the same triangles the renderer draws.
 function read(x,y,channel,from=data){
  const index=v=>v<n-1?Math.floor((v+REACH)/STEP):last+Math.floor((v-n+1)/STEP)
  const i=clamp(index(x),0,m-2),j=clamp(index(y),0,m-2),u=clamp((x-lines[i])/(lines[i+1]-lines[i])),v=clamp((y-lines[j])/(lines[j+1]-lines[j]))
  const a=from[4*(j*m+i)+channel],b=from[4*(j*m+i+1)+channel],c=from[4*(j*m+m+i)+channel],d=from[4*(j*m+m+i+1)+channel]
  return u>=v?a+(b-a)*u+(d-b)*v:a+(d-c)*u+(c-a)*v
 }
 return {
  update,data,size:m,lines,first,last,within,
  get wooded(){return wooded},get top(){return top},
  height:(x,y)=>read(x,y,0),growth:(x,y)=>read(x,y,2),
  // The ground as it is now, unmoved by whatever is sculpted next.
  hold(){const kept=data.slice(),high=top;return {top:high,height:(x,y)=>read(x,y,0,kept)}}
 }
}
