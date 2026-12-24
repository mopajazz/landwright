// Where every plant stands, how it looks, and what it does to the ground.
//
// Each cell owns one fixed seed, so a wood always grows back the same way: the
// same trees in the same places, however it was painted, undone or reopened.
import {CROWN} from './pocket-crowns.mjs'
export const TREE=0,FIR=1,SHRUB=2,TUFT=3
// Numbers per plant: x, y, size, ground height (-1 = ask the terrain), then four
// bytes: picture (+128 = mirrored), kind, tint, how deep in the wood it stands.
export const PLANT=5
export const DETAIL=4 // dots per cell in the picture of the shade
// Towards the sun: right, down the map, up. The terrain is lit from here too.
export const SUN=[-.74,-.32,.6]
const FAR=8 // the furthest a plant's shade can fall from its own cell
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}

export function randomAt(x){
 x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;x=Math.imul(x,0x846ca68b);x^=x>>>16
 return (x>>>8)/16777216
}
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),at=(a,b)=>randomAt(Math.imul(a+4096,8191)+b+77777)
 let u=x-i,v=y-j;u*=u*(3-2*u);v*=v*(3-2*v)
 const a=at(i,j),b=at(i+1,j),c=at(i,j+1),d=at(i+1,j+1)
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v
}
// Blocks of cells, in the order the renderer draws its tiles.
export function mapBeds(n=256,size=16){
 const beds=[]
 for(let y=0;y+size<=n;y+=size)for(let x=0;x+size<=n;x+=size)
  beds.push({x0:x,y0:y,x1:x+2*size>n?n-1:x+size-1,y1:y+2*size>n?n-1:y+size-1})
 return beds
}

// Every bed has its own fixed place in the list of plants, with room for one per
// cell. Beds are brought up to date in patches of 64 by 64 cells, so that a large
// change can be spread over several frames. `origin` is where the first cell of
// an earlier, smaller map lies: its trees stay where they were.
const PATCH=64,EARLIER=256
export function createForest(beds,n=256,origin=0){
 const wide=n*DETAIL,shade=new Uint8Array(wide*wide*2)
 // Rough grids for the floor of a wood, with a rim of empty cells around them.
 const RIM=4,rough=n+2*RIM,thick=new Float32Array(rough*rough),soft=new Float32Array(rough*rough),floor=new Float32Array(rough*rough)
 const start=new Uint32Array(beds.length),end=new Uint32Array(beds.length),prints=new Uint32Array(beds.length),seeds=[]
 let room=0,most=0,count=0
 beds.forEach((bed,b)=>{const cells=(bed.x1-bed.x0+1)*(bed.y1-bed.y0+1);start[b]=end[b]=room;room+=cells;most=Math.max(most,cells)})
 const data=new Float32Array(room*PLANT),bytes=new Uint8Array(data.buffer)
 const fresh=new Float32Array(most*PLANT),marks=new Uint8Array(fresh.buffer),words=new Uint32Array(fresh.buffer)
 const across=Math.ceil(n/PATCH),patches=Array.from({length:across*across},()=>[]),stale=new Uint8Array(beds.length),waiting=new Set()
 const patchOf=bed=>(bed.y0/PATCH|0)*across+(bed.x0/PATCH|0)
 beds.forEach((bed,b)=>patches[patchOf(bed)].push(b))
 // A plant's fixed choices, worked out for a bed when something first grows there.
 const CHANCE=0,LEFT=1,DOWN=2,AGE=3,PICK=4,KIND=5,STAND=6,TINT=7
 function sow(b){
  if(seeds[b])return seeds[b]
  const {x0,y0,x1,y1}=beds[b],own=seeds[b]=new Float32Array(8*(x1-x0+1)*(y1-y0+1))
  for(let y=y0-origin,k=0;y<=y1-origin;y++)for(let x=x0-origin;x<=x1-origin;x++,k+=8){
   const seed=(x>=0&&y>=0&&x<EARLIER&&y<EARLIER?y*EARLIER+x:EARLIER*EARLIER+(y+origin)*n+x+origin)*5+1
   own[k+CHANCE]=randomAt(seed)
   own[k+LEFT]=randomAt(seed+1)-.5;own[k+DOWN]=randomAt(seed+2)-.5
   own[k+AGE]=randomAt(seed+3)
   own[k+PICK]=randomAt(seed+0x20000000);own[k+KIND]=randomAt(seed+0x30000000)
   // Neighbours tend to be the same sort of tree, as they are in real woods.
   own[k+STAND]=.7*noise(x/21,y/21)+.3*noise(x/8+50,y/8)
   own[k+TINT]=.62*noise(x/12+90,y/12+30)+.38*randomAt(seed+0x40000000)
  }
  return own
 }
 // How much of the ground around is wooded: 1 deep inside a wood, about a half
 // on its edge. Also notes which way the wood lies.
 const ring=[[4,0],[3,3],[0,4],[-3,3],[-4,0],[-3,-3],[0,-4],[3,-3],[2,0],[0,2],[-2,0],[0,-2]]
 let inX=0,inY=0
 function woodAround(growth,x,y){
  let sum=Math.max(0,growth(x,y)),most=sum
  inX=inY=0
  for(const [u,v] of ring){const g=Math.max(0,growth(x+u,y+v));sum+=g;inX+=u*g;inY+=v*g;if(g>most)most=g}
  return most?sum/(ring.length+1)/most:0
 }
 // Around the edge of a broad wood the trees give way to bushes unevenly, in
 // small bays and points, so no brush mark shows. A thin row of trees is left
 // whole. Returns the share of trees that stays.
 function ragged(growth,u,v,x,y,around){
  const long=Math.hypot(inX,inY)
  if(around>.97||!long)return 1
  const broad=ease(.6,.85,woodAround(growth,Math.round(u+3*inX/long),Math.round(v+3*inY/long)))
  if(!broad)return 1
  x-=origin;y-=origin
  const bay=.7*noise(x/6.5+31,y/6.5+7)+.3*noise(x/2.6+9,y/2.6+60)
  return 1-broad*(1-ease(.34+.62*bay,.48+.62*bay,around))
 }
 // Plants stand up to 2 cells from their seed and look up to 7 cells around them.
 function disturb({x0,y0,x1,y1}){
  beds.forEach((bed,b)=>{if(bed.x0<=x1+9&&bed.x1>=x0-9&&bed.y0<=y1+9&&bed.y1>=y0-9){stale[b]=1;waiting.add(patchOf(bed))}})
 }
 // Bring the plants up to date where `area` changed, or null for nowhere new, but
 // no more than so many patches at once: `waiting` says how many are left.
 // Returns the ground whose shade was redrawn, each with its beds, or null.
 function grow(ground,cover,sea,area,patchesAtOnce=Infinity){
  if(area)disturb(area)
  const done=[]
  for(const patch of waiting){
   if(patchesAtOnce--<=0)break
   waiting.delete(patch)
   const changed=[]
   for(const b of patches[patch])if(stale[b]){stale[b]=0;if(plant(b,ground,cover,sea))changed.push(b)}
   if(!changed.length)continue
   const redrawn={x0:n,y0:n,x1:0,y1:0,beds:changed}
   for(const b of changed){
    const bed=beds[b]
    redrawn.x0=Math.min(redrawn.x0,bed.x0);redrawn.y0=Math.min(redrawn.y0,bed.y0);redrawn.x1=Math.max(redrawn.x1,bed.x1);redrawn.y1=Math.max(redrawn.y1,bed.y1)
   }
   for(const key of ['x0','y0'])redrawn[key]=Math.max(0,redrawn[key]-FAR)
   for(const key of ['x1','y1'])redrawn[key]=Math.min(n-1,redrawn[key]+FAR)
   cast(redrawn);done.push(redrawn)
  }
  return done.length?done:null
 }
 // Work out one bed. Returns whether it differs from what stood there.
 function plant(b,ground,cover,sea){
  const bed=beds[b],inside=(x,y)=>x>=0&&y>=0&&x<n&&y<n
  const growth=(x,y)=>inside(x,y)?ground[4*(y*n+x)+2]:0
  const height=(x,y)=>{
   const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,k=4*(j*n+i),d=4*n
   return (ground[k]*(1-u)+ground[k+4]*u)*(1-v)+(ground[k+d]*(1-u)+ground[k+d+4]*u)*v
  }
  let any=false,o=0
  for(let y=Math.max(0,bed.y0-3);y<=Math.min(n-1,bed.y1+3)&&!any;y++)for(let i=4*(y*n+Math.max(0,bed.x0-3))+2,last=4*(y*n+Math.min(n-1,bed.x1+3))+2;i<=last;i+=4)if(ground[i]){any=true;break}
  if(any){
   const own=sow(b)
   for(let y=bed.y0,k=0;y<=bed.y1;y++)for(let x=bed.x0;x<=bed.x1;x++,k+=8){
    const here=ground[4*(y*n+x)+2],chance=own[k+CHANCE],age=own[k+AGE]
    let px=x+own[k+LEFT],py=y+own[k+DOWN],size,kind,picture=0,tint=own[k+TINT],depth=0
    if(here<0){
     // Painted grass, longer the more it is grown.
     const tall=-here-1
     if(tall<.1||chance>.15+.83*tall||ground[4*(y*n+x)]<sea+2)continue
     size=(.44+tall*1.28)*(.8+age*.6);kind=TUFT;depth=tall
    }else{
     px=x+own[k+LEFT]*3.6;py=y+own[k+DOWN]*3.6
     const u=Math.floor(px+.5),v=Math.floor(py+.5)
     if(px<0||py<0||px>=n-1||py>=n-1)continue
     const d=growth(u,v)
     if(d<=0||chance>=d*1.75)continue
     const h=height(px,py),c=4*(v*n+u),zone=cover[c+2],rich=cover[c+3]/255
     // Only jungle grows right down onto the beach.
     const firm=zone===1?ease(.4,1.2,h-sea):ease(.9,3.6,h-sea)
     if(chance>=d*1.75*firm)continue
     // A painted biome brings its own ground, so its trees keep to its edge.
     const around=woodAround(growth,u,v),stay=zone?1:ragged(growth,u,v,px,py,around),trees=d*firm*stay
     depth=ease(.42,.92,around)
     // A seed that only just missed becoming a tree is undergrowth instead. It
     // grows in thickets, mostly around the edge where light gets in.
     const ox=px-origin,oy=py-origin
     let bushes=(1-.75*depth)*(.18+.9*(noise(ox/4.5+11,oy/4.5)-.2))
     if(stay<1)bushes=(bushes+.55*(1-stay))*(stay+(1-stay)*ease(.40,.66,noise(ox/2.7+11,oy/2.7+80))*ease(.50,.80,around))
     if(chance>=trees+d*firm*bushes)continue
     const shore=.5+.5*ease(.6,6,h-sea)
     if(chance<trees){
      const steep=ground[c+3],high=clamp((h-sea-20)/70)
      const firs=zone===1?0:zone===3?.95:zone===4?.12:clamp(.75*high+.25*steep+1.1*(own[k+STAND]-.5),.02,.93)
      kind=own[k+KIND]<firs?FIR:TREE
      // Deep in a wood most trees have reached full height, and crowns close up.
      const grown=age+(Math.sqrt(age)-age)*.7*depth
      size=(.73+1.95*grown*grown)*(.74+.55*rich)*(.62+.58*depth)*shore*(kind===FIR?1.12:1)
      picture=kind===FIR?CROWN.broad+Math.floor(own[k+PICK]*CROWN.conifer):Math.floor(own[k+PICK]*CROWN.broad)
     }else{
      kind=SHRUB;size=(.40+.55*age)*(.8+.35*rich)*shore
      picture=Math.floor(own[k+PICK]*CROWN.broad)
     }
     if(own[k+KIND]*64%1<.5)picture+=128
    }
    fresh[o]=px;fresh[o+1]=py;fresh[o+2]=size;fresh[o+3]=-1
    const at=(o+4)*4
    marks[at]=picture;marks[at+1]=kind;marks[at+2]=255*clamp(tint);marks[at+3]=255*clamp(depth)
    o+=PLANT
   }
  }
  let print=o
  for(let w=0;w<o;w++)print=Math.imul(print^words[w],0x01000193)
  if(print>>>0===prints[b])return false
  prints[b]=print
  count+=o/PLANT-(end[b]-start[b])
  data.set(fresh.subarray(0,o),start[b]*PLANT);end[b]=start[b]+o/PLANT
  return true
 }
 // Draw the shade of every plant that can reach this part of the ground.
 function cast(area){
  const X0=area.x0*DETAIL,X1=(area.x1+1)*DETAIL-1,Y0=area.y0*DETAIL,Y1=(area.y1+1)*DETAIL-1
  for(let y=Y0;y<=Y1;y++)shade.fill(0,(y*wide+X0)*2,(y*wide+X1+1)*2)
  const flat=Math.hypot(SUN[0],SUN[1]),ux=-SUN[0]/flat,uy=-SUN[1]/flat
  // A soft oval, stretched away from the sun.
  function oval(channel,x,y,long,across,power){
   const cx=(x+.5)*DETAIL-.5,cy=(y+.5)*DETAIL-.5;long*=DETAIL;across*=DETAIL
   const w=Math.hypot(long*ux,across*uy),h=Math.hypot(long*uy,across*ux)
   const x0=Math.max(X0,Math.ceil(cx-w)),x1=Math.min(X1,Math.floor(cx+w)),y0=Math.max(Y0,Math.ceil(cy-h)),y1=Math.min(Y1,Math.floor(cy+h))
   const au=ux/long,av=uy/long,bu=-uy/across,bv=ux/across
   for(let j=y0;j<=y1;j++){
    const dy=j-cy;let at=(j*wide+x0)*2+channel
    for(let i=x0;i<=x1;i++,at+=2){
     const dx=i-cx,a=dx*au+dy*av,b=dx*bu+dy*bv,d=1-a*a-b*b
     if(d>0)shade[at]+=(255-shade[at])*power*(d<.55?d*1.8:1)
    }
   }
  }
  const near=[]
  beds.forEach((bed,b)=>{
   if(bed.x0>area.x1+FAR||bed.x1<area.x0-FAR||bed.y0>area.y1+FAR||bed.y1<area.y0-FAR)return
   for(let p=start[b];p<end[b];p++)if(bytes[p*PLANT*4+17]!==TUFT)near.push(p)
  })
  const roof=kind=>kind===TREE?.48:kind===FIR?.36:.40 // a plant's own floor, against its size
  spread(area,near,bytes,roof)
  for(const p of near){
   const x=data[p*PLANT],y=data[p*PLANT+1],s=data[p*PLANT+2],kind=bytes[p*PLANT*4+17]
   // How far the shade is thrown, its length and width.
   const [out,long,across,dark]=kind===TREE?[.50,.66,.42,.62]:kind===FIR?[.40,.60,.25,.62]:[.14,.46,.40,.42]
   oval(0,x+ux*out*s,y+uy*out*s,long*s,across*s,dark)
   oval(1,x,y,roof(kind)*s+.2,roof(kind)*s+.2,.45)
  }
 }
 // The floor of a wood follows how closely plants cover the ground, averaged
 // over a few cells: dark inside, and fading into open ground around the edge.
 function spread(area,near,bytes,roof){
  const g=rough,x0=area.x0+RIM,x1=area.x1+RIM,y0=area.y0+RIM,y1=area.y1+RIM
  const X0=x0-RIM,X1=x1+RIM,Y0=y0-RIM,Y1=y1+RIM
  for(let y=Y0;y<=Y1;y++)thick.fill(0,y*g+X0,y*g+X1+1)
  for(const p of near){
   const x=data[p*PLANT]+RIM,y=data[p*PLANT+1]+RIM,i=Math.floor(x),j=Math.floor(y)
   if(i<X0-1||j<Y0-1||i>X1||j>Y1)continue
   const w=roof(bytes[p*PLANT*4+17])*data[p*PLANT+2],u=x-i,v=y-j,lot=Math.PI*w*w,k=j*g+i
   thick[k]+=lot*(1-u)*(1-v);thick[k+1]+=lot*u*(1-v);thick[k+g]+=lot*(1-u)*v;thick[k+g+1]+=lot*u*v
  }
  const blur=(a,k,d)=>.3125*a[k]+.234375*(a[k-d]+a[k+d])+.09375*(a[k-2*d]+a[k+2*d])+.015625*(a[k-3*d]+a[k+3*d])
  for(let y=Y0;y<=Y1;y++)for(let k=y*g+X0,last=y*g+X1;k<=last;k++)if(thick[k]>1)thick[k]=1
  for(let y=Y0;y<=Y1;y++)for(let k=y*g+x0-1,last=y*g+x1+1;k<=last;k++)soft[k]=blur(thick,k,1)
  for(let y=y0-1;y<=y1+1;y++)for(let k=y*g+x0-1,last=y*g+x1+1;k<=last;k++)floor[k]=blur(soft,k,g)
  for(let y=y0;y<=y1;y++)for(let b=0;b<DETAIL;b++){
   // Halfway between the middles of four cells.
   const v=(b+.5)/DETAIL-.5,near=1-Math.abs(v),far=Math.abs(v),d=v<0?-g:g
   let o=(((y-RIM)*DETAIL+b)*wide+(x0-RIM)*DETAIL)*2+1
   for(let k=y*g+x0,last=y*g+x1;k<=last;k++,o+=2*DETAIL){
    const l=floor[k-1]*near+floor[k-1+d]*far,m=floor[k]*near+floor[k+d]*far,r=floor[k+1]*near+floor[k+1+d]*far
    if(l+m+r)for(let a=0;a<DETAIL;a++){const u=(a+.5)/DETAIL-.5;shade[o+2*a]=250*(u<0?m+(m-l)*u:m+(r-m)*u)}
   }
  }
 }
 return {
  grow,disturb,shade,wide,start,end,beds,data,bytes,
  get count(){return count},get waiting(){return waiting.size},
  shadeAt(x,y){const at=(Math.round((y+.5)*DETAIL-.5)*wide+Math.round((x+.5)*DETAIL-.5))*2;return{shadow:shade[at]/255,floor:shade[at+1]/255}}
 }
}
