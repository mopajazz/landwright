// Where every plant stands, how it looks, and what it does to the ground.
//
// Each cell owns one fixed seed, so a wood always grows back the same way: the
// same trees in the same places, however it was painted, undone or reopened.
import {CROWN} from './pocket-crowns.mjs'
export const TREE=0,FIR=1,SHRUB=2,TUFT=3
// Numbers per plant: x, y, size, ground height (-1 = ask the terrain), then four
// bytes: picture (+128 = mirrored), kind, tint, how deep in the wood it stands.
export const PLANT=5
// The shade picture reaches past the map's edge, at this many dots per cell.
export const MARGIN=32,DETAIL=4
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
export function mapBeds(n=256,size=17){
 const beds=[]
 for(let y=0;y+size<=n;y+=size)for(let x=0;x+size<=n;x+=size)
  beds.push({x0:x,y0:y,x1:x+2*size>n?n-1:x+size-1,y1:y+2*size>n?n-1:y+size-1})
 return beds
}
export function outerBeds(n=256,size=MARGIN){
 const beds=[]
 for(let y=-size;y<n+size;y+=size)for(let x=-size;x<n+size;x+=size)
  if(x<0||y<0||x>=n||y>=n)beds.push({x0:x,y0:y,x1:x+size-1,y1:y+size-1,outer:true})
 return beds
}

export function createForest(beds,n=256){
 const span=n+2*MARGIN,wide=span*DETAIL,shade=new Uint8Array(wide*wide*2)
 // Rough grids for the floor of a wood, with a rim of empty cells around them.
 const RIM=4,rough=span+2*RIM,thick=new Float32Array(rough*rough),soft=new Float32Array(rough*rough),floor=new Float32Array(rough*rough)
 const start=new Uint32Array(beds.length),end=new Uint32Array(beds.length),prints=new Uint32Array(beds.length)
 let data=null,spare=null,count=0,seeds=null
 // A plant's fixed choices. Worked out a few rows at a time while the page is
 // idle, or all at once if something has to grow before that. True when done.
 let sown=0
 function sow(rows=span){
  if(!seeds){
   const cells=span*span,make=()=>new Float32Array(cells)
   seeds={chance:make(),x:make(),y:make(),age:make(),pick:make(),kind:make(),stand:make(),tint:make()}
   data=new Float32Array(cells*PLANT);spare=new Float32Array(cells*PLANT)
  }
  for(const stop=Math.min(span,sown+rows);sown<stop;sown++)for(let i=0,k=sown*span;i<span;i++,k++){
   const x=i-MARGIN,y=sown-MARGIN,seed=(x>=0&&y>=0&&x<n&&y<n?y*n+x:n*n+k)*5+1
   seeds.chance[k]=randomAt(seed)
   seeds.x[k]=randomAt(seed+1)-.5;seeds.y[k]=randomAt(seed+2)-.5
   seeds.age[k]=randomAt(seed+3)
   seeds.pick[k]=randomAt(seed+0x20000000);seeds.kind[k]=randomAt(seed+0x30000000)
   // Neighbours tend to be the same sort of tree, as they are in real woods.
   seeds.stand[k]=.7*noise(x/21,y/21)+.3*noise(x/8+50,y/8)
   seeds.tint[k]=.62*noise(x/12+90,y/12+30)+.38*randomAt(seed+0x40000000)
  }
  return sown===span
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
  const bay=.7*noise(x/6.5+31,y/6.5+7)+.3*noise(x/2.6+9,y/2.6+60)
  return 1-broad*(1-ease(.34+.62*bay,.48+.62*bay,around))
 }
 // Bring the plants up to date where `area` of the map changed, or null for
 // none of it. `outside` is the land around the map, and `moved` says whether
 // that changed. Returns the ground whose shade was redrawn, or null.
 function grow(ground,cover,sea,area,outside=null,moved=!!outside){
  const inside=(x,y)=>x>=0&&y>=0&&x<n&&y<n
  // Past the edge the ground mirrors the map.
  const fold=v=>v<0?-v:v>n-1?2*(n-1)-v:v
  const growth=(x,y)=>inside(x,y)?ground[4*(y*n+x)+2]:outside?outside.growth(x,y):0
  const height=(x,y)=>{
   if(x<0||y<0||x>=n-1||y>=n-1)return outside?outside.height(x,y):0
   const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,k=4*(j*n+i),d=4*n
   return (ground[k]*(1-u)+ground[k+4]*u)*(1-v)+(ground[k+d]*(1-u)+ground[k+d+4]*u)*v
  }
  if(!count){
   let any=false
   if(area)for(let y=area.y0;y<=area.y1&&!any;y++)for(let x=area.x0;x<=area.x1;x++)if(ground[4*(y*n+x)+2]){any=true;break}
   if(!any&&!outside?.wooded)return null
  }
  sow()
  // Plants stand up to 2 cells from their seed and look up to 7 cells around them.
  const near=b=>b.outer?moved:moved&&(!b.x0||!b.y0||b.x1===n-1||b.y1===n-1)||
   area&&b.x0<=area.x1+9&&b.x1>=area.x0-9&&b.y0<=area.y1+9&&b.y1>=area.y0-9
  const from=data,to=spare,bytes=new Uint8Array(to.buffer),words=new Uint32Array(to.buffer)
  let o=0,changed=null
  beds.forEach((bed,b)=>{
   const first=o
   if(!near(bed)){
    to.set(from.subarray(start[b]*PLANT,end[b]*PLANT),o);o+=(end[b]-start[b])*PLANT
    start[b]=first/PLANT;end[b]=o/PLANT
    return
   }
   if(!bed.outer||outside?.wooded)for(let y=bed.y0;y<=bed.y1;y++)for(let x=bed.x0;x<=bed.x1;x++){
    const k=(y+MARGIN)*span+x+MARGIN,own=growth(x,y),chance=seeds.chance[k],age=seeds.age[k]
    let px=x+seeds.x[k],py=y+seeds.y[k],size,kind,picture=0,tint=seeds.tint[k],depth=0
    if(own<0){
     // Painted grass, longer the more it is grown.
     const tall=-own-1
     if(tall<.1||chance>.15+.83*tall||ground[4*(y*n+x)]<sea+2)continue
     size=(.44+tall*1.28)*(.8+age*.6);kind=TUFT;depth=tall
    }else{
     px=x+seeds.x[k]*3.6;py=y+seeds.y[k]*3.6
     const u=Math.floor(px+.5),v=Math.floor(py+.5)
     if(bed.outer?inside(px,py)||u<-MARGIN||v<-MARGIN||u>=n+MARGIN||v>=n+MARGIN:px<0||py<0||px>=n-1||py>=n-1)continue
     const d=growth(u,v)
     if(d<=0||chance>=d*1.75)continue
     const h=height(px,py),c=4*(fold(v)*n+fold(u)),zone=cover[c+2],rich=cover[c+3]/255
     // Only jungle grows right down onto the beach.
     const firm=zone===1?ease(.4,1.2,h-sea):ease(.9,3.6,h-sea)
     if(chance>=d*1.75*firm)continue
     // A painted biome brings its own ground, so its trees keep to its edge.
     const around=woodAround(growth,u,v),stay=zone?1:ragged(growth,u,v,px,py,around),trees=d*firm*stay
     depth=ease(.42,.92,around)
     // A seed that only just missed becoming a tree is undergrowth instead. It
     // grows in thickets, mostly around the edge where light gets in.
     let bushes=(1-.75*depth)*(.18+.9*(noise(px/4.5+11,py/4.5)-.2))
     if(stay<1)bushes=(bushes+.55*(1-stay))*(stay+(1-stay)*ease(.40,.66,noise(px/2.7+11,py/2.7+80))*ease(.50,.80,around))
     if(chance>=trees+d*firm*bushes)continue
     const shore=.5+.5*ease(.6,6,h-sea)
     if(chance<trees){
      const steep=ground[c+3],high=clamp((h-sea-20)/70)
      const firs=zone===1?0:zone===3?.95:zone===4?.12:clamp(.75*high+.25*steep+1.1*(seeds.stand[k]-.5),.02,.93)
      kind=seeds.kind[k]<firs?FIR:TREE
      // Deep in a wood most trees have reached full height, and crowns close up.
      const grown=age+(Math.sqrt(age)-age)*.7*depth
      size=(.73+1.95*grown*grown)*(.74+.55*rich)*(.62+.58*depth)*shore*(kind===FIR?1.12:1)
      picture=kind===FIR?CROWN.broad+Math.floor(seeds.pick[k]*CROWN.conifer):Math.floor(seeds.pick[k]*CROWN.broad)
     }else{
      kind=SHRUB;size=(.40+.55*age)*(.8+.35*rich)*shore
      picture=Math.floor(seeds.pick[k]*CROWN.broad)
     }
     if(seeds.kind[k]*64%1<.5)picture+=128
    }
    to[o]=px;to[o+1]=py;to[o+2]=size;to[o+3]=bed.outer?height(px,py):-1
    const at=(o+4)*4
    bytes[at]=picture;bytes[at+1]=kind;bytes[at+2]=255*clamp(tint);bytes[at+3]=255*clamp(depth)
    o+=PLANT
   }
   start[b]=first/PLANT;end[b]=o/PLANT
   let print=o-first
   for(let w=first;w<o;w++)print=Math.imul(print^words[w],0x01000193)
   if(print>>>0!==prints[b]){
    prints[b]=print
    changed=changed?{x0:Math.min(changed.x0,bed.x0),y0:Math.min(changed.y0,bed.y0),x1:Math.max(changed.x1,bed.x1),y1:Math.max(changed.y1,bed.y1)}:{x0:bed.x0,y0:bed.y0,x1:bed.x1,y1:bed.y1}
   }
  })
  data=to;spare=from;count=o/PLANT
  if(!changed)return null
  for(const key of ['x0','y0'])changed[key]=Math.max(-MARGIN,changed[key]-FAR)
  for(const key of ['x1','y1'])changed[key]=Math.min(n+MARGIN-1,changed[key]+FAR)
  cast(changed)
  return changed
 }
 // Draw the shade of every plant that can reach this part of the ground.
 function cast(area){
  const X0=(area.x0+MARGIN)*DETAIL,X1=(area.x1+MARGIN+1)*DETAIL-1,Y0=(area.y0+MARGIN)*DETAIL,Y1=(area.y1+MARGIN+1)*DETAIL-1
  for(let y=Y0;y<=Y1;y++)shade.fill(0,(y*wide+X0)*2,(y*wide+X1+1)*2)
  const flat=Math.hypot(SUN[0],SUN[1]),ux=-SUN[0]/flat,uy=-SUN[1]/flat
  // A soft oval, stretched away from the sun.
  function oval(channel,x,y,long,across,power){
   const cx=(x+.5+MARGIN)*DETAIL-.5,cy=(y+.5+MARGIN)*DETAIL-.5;long*=DETAIL;across*=DETAIL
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
  const bytes=new Uint8Array(data.buffer),near=[]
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
  const g=rough,x0=area.x0+MARGIN+RIM,x1=area.x1+MARGIN+RIM,y0=area.y0+MARGIN+RIM,y1=area.y1+MARGIN+RIM
  const X0=x0-RIM,X1=x1+RIM,Y0=y0-RIM,Y1=y1+RIM
  for(let y=Y0;y<=Y1;y++)thick.fill(0,y*g+X0,y*g+X1+1)
  for(const p of near){
   const x=data[p*PLANT]+MARGIN+RIM,y=data[p*PLANT+1]+MARGIN+RIM,i=Math.floor(x),j=Math.floor(y)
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
  sow,grow,shade,wide,start,end,
  get data(){return data},get bytes(){return new Uint8Array(data.buffer)},get count(){return count},
  shadeAt(x,y){const at=(Math.round((y+MARGIN+.5)*DETAIL-.5)*wide+Math.round((x+MARGIN+.5)*DETAIL-.5))*2;return{shadow:shade[at]/255,floor:shade[at+1]/255}}
 }
}
