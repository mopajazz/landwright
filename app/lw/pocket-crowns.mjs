// Tree crowns, seen from above the way the camera sees them.
//
// Each picture stores the crown's shape (which way every leaf faces) instead of
// finished colours, so the shader can light it with the same sun as the ground
// from any direction. Channels: facing right, facing up, brightness, coverage.
// The first three are multiplied by coverage, which keeps edges clean when the
// graphics card shrinks a picture.
export const CROWN={side:128,broad:12,conifer:8}
// Where a fir meets the ground, measured down its picture.
export const FIR_FOOT=.72
// Firs are drawn looking down this steeply, about where the camera starts.
const DOWN=.75,UPRIGHT=.66

// Call draw(n) for every n below count. Drawing one at a time lets the page
// stay responsive while they are prepared.
export function createCrowns({side,broad,conifer}=CROWN){
 const count=broad+conifer,size=side*side,pixels=new Uint8Array(size*count*4)
 const depth=new Float32Array(size),cover=new Float32Array(size),shine=new Float32Array(size)
 const nx=new Float32Array(size),ny=new Float32Array(size),c=side/2
 let state=0
 const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const between=(a,b)=>a+(b-a)*random()
 // Four steps out in every direction and back, to find the hollows.
 const across=[0,1,2,3].map(s=>Math.round(Math.sin(s*Math.PI/4)*side*.045)*side+Math.round(Math.cos(s*Math.PI/4)*side*.045))
 // A rounded tuft of leaves. `lx, ly` turn its face away from a perfect ball.
 function tuft(x,y,z,r,lx,ly,bright,flat=0,lift=0){
  const x0=Math.max(1,Math.floor(x-r-1)),x1=Math.min(side-2,Math.ceil(x+r+1))
  const y0=Math.max(1,Math.floor(y-r-1)),y1=Math.min(side-2,Math.ceil(y+r+1)),full=1-flat
  for(let j=y0;j<=y1;j++){
   const dy=(j-y)/r
   for(let i=x0,k=j*side+x0;i<=x1;i++,k++){
    const dx=(i-x)/r,d=dx*dx+dy*dy,edge=(1-Math.sqrt(d))*r+.5
    if(edge<=0)continue
    const front=z+(d<1?Math.sqrt(1-d)*r*full:0)+lift
    if(edge<1){
     if(cover[k]>edge||depth[k]>front)continue
     cover[k]=edge
    }else cover[k]=1
    if(front<=depth[k])continue
    depth[k]=front;nx[k]=dx*full+lx;ny[k]=ly-dy*full;shine[k]=bright
   }
  }
 }
 // A leafy dome: overlapping boughs, broken up into sprays and single leaves.
 function dome(){
  const R=.40*side,wide=between(.92,1.06),tall=between(.86,1.02),p=random()*7,q=random()*7
  const reach=a=>1+.09*Math.sin(2*a+p)+.07*Math.sin(3*a+q)+.05*Math.sin(5*a+p*q)
  tuft(c,c,-.35*R,R*.62,0,0,.6)
  const boughs=15+random()*8|0
  for(let n=0;n<boughs;n++){
   const a=n*2.39996+random()*.8,out=Math.sqrt((n+.5)/boughs),far=out*.72*reach(a)*R
   const r=R*between(.26,.43)*(1.12-.30*out)
   const x=Math.cos(a)*far*wide,y=Math.sin(a)*far*tall,z=Math.sqrt(Math.max(0,1-out*out*.92))*R*.72
   const tone=between(.86,1.12)
   tuft(c+x,c+y,z-r*.62,r*.90,.62*x/R,-.62*y/R,tone*.8)
   for(let t=0;t<44;t++){
    const b=random()*Math.PI*2,e=Math.sqrt(random())*1.06,u=Math.cos(b)*e,v=Math.sin(b)*e
    tuft(c+x+u*r,c+y+v*r,z-r*.70+Math.sqrt(Math.max(0,1-e*e*.88))*r*.92+between(-.05,.05)*r,r*between(.08,.19),
     .46*x/R+.46*u+between(-.24,.24),-.46*y/R-.46*v+between(-.24,.24),tone*between(.80,1.16),.62)
   }
  }
  for(let n=0;n<2900;n++){
   const x=between(2,side-2),y=between(2,side-2),k=(y|0)*side+(x|0)
   if(cover[k]>.55)tuft(x,y,depth[k],between(.0055,.0115)*side,nx[k]+between(-.45,.45),ny[k]+between(-.45,.45),shine[k]*between(.72,1.24),.8,.003*side)
  }
 }
 // A fir: tiers of drooping branches around one stem, widest at the ground.
 function fir(){
  const width=between(.25,.30)*side,height=between(.95,1.02)*side,foot=FIR_FOOT*side,tiers=13+random()*4|0
  for(let t=0;t<tiers;t++){
   const up=t/tiers,ring=width*Math.pow(1-up,.86)*between(.88,1.1),level=height*(.05+.93*up)
   const arms=Math.round(9+12*(1-up)),turn=random()*7
   for(let n=0;n<arms;n++){
    const a=turn+(n+between(-.25,.25))/arms*Math.PI*2,long=ring*between(.80,1.08)
    const u=Math.cos(a),v=Math.sin(a) // v>0 comes towards the viewer
    const twig=(e,wing,out,thick,bright)=>{
     const x=u*long*e-v*wing*out,z=v*long*e+u*wing*out,h=Math.max(0,level-.34*long*e*e)
     tuft(c+x,foot-h*UPRIGHT+z*DOWN,h*DOWN+z*UPRIGHT,thick,.62*u*e-.3*v*wing,.50-.46*v*e,bright,.45)
    }
    for(let k=1;k<=8;k++){const e=k/8;twig(e,0,0,side*(.026-.012*e)*(1.05-.35*up),.58+.46*e)}
    for(let s=0;s<4;s++)for(let k=1;k<=3;k++)for(let wing=-1;wing<2;wing+=2){
     const e=.40+.15*s+.05*k
     twig(e,wing,long*.09*k*(1.25-e),side*(.0165-.0030*k),.68+.42*e)
    }
   }
  }
  // The leading shoot.
  for(let k=0;k<12;k++){const h=height*(.86+.013*k);tuft(c,foot-h*UPRIGHT,h*DOWN,side*(.0145-.0009*k),0,.45,.95,.3)}
 }
 function draw(layer){
  state=47983+layer*7919
  depth.fill(-1e4);cover.fill(0);nx.fill(0);ny.fill(0);shine.fill(0)
  if(layer<broad)dome();else fir()
  for(let k=0,o=layer*size*4;k<size;k++,o+=4){
   const a=cover[k]
   if(!a)continue
   // Hollows between boughs catch less light: both sides stand higher.
   let hollow=0
   for(const step of across){
    const m=k-step,n=k+step
    if(m<0||n>=size||cover[m]<.5||cover[n]<.5)continue
    hollow+=Math.max(-.02,Math.min(.10,(Math.min(depth[m],depth[n])-depth[k])/side))
   }
   const l=Math.max(1,Math.hypot(nx[k],ny[k])*1.04)
   pixels[o]=255*a*(.5+.5*nx[k]/l);pixels[o+1]=255*a*(.5+.5*ny[k]/l)
   pixels[o+2]=255*a*Math.max(.16,Math.min(1,.74*shine[k]*(1-Math.min(.62,hollow*4))));pixels[o+3]=255*a
  }
 }
 return {side,count,pixels,draw}
}
