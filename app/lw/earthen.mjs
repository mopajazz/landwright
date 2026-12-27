import {dims, origin} from 'lw/grid.mjs';
import {grow, whole} from 'lw/windows.mjs';
import {MATERIAL_IDS} from 'lw/material-paint.mjs';

export const EARTHEN_MATERIALS = [
  [1,'grass','Grass','Living ground',[105,125,72]],
  [6,'loam','Loam','Soils',[126,94,65]],
  [7,'clay','Clay','Soils',[162,113,85]],
  [3,'bedrock','Bedrock','Stone',[137,140,130]],
  [8,'scree','Scree','Stone',[145,137,121]],
  [9,'mud','Mud','Wet ground',[100,88,65]],
  [2,'sand','Sand','Dry & cold',[194,174,125]],
  [5,'snow','Snow','Dry & cold',[221,226,217]],
  [10,'moss','Moss','Living ground',[87,108,47]],
  [11,'lava','Lava','Stone',[52,38,35]],
  [12,'metamorphic','Metamorphic Rock','Stone',[125,124,132]]
].map(([id,key,name,family,color])=>({id,key,name,family,color,hex:'#'+color.map(v=>v.toString(16).padStart(2,'0')).join('')}));
const channelsPerCell = MATERIAL_IDS.length;
const colors = MATERIAL_IDS.map(id=>EARTHEN_MATERIALS.find(m=>m.id===id).color);
const clamp = (v,min=0,max=1)=>Math.max(min,Math.min(v,max));
const mix = (a,b,t)=>a+(b-a)*t;
const size=128, mask=size-1, tau=2*Math.PI;
let cachedPattern;

// A periodic, quarter-cell sample atlas. Construct the costly Voronoi fields once.
function pattern() {
  if(cachedPattern) return cachedPattern;
  function hash(x,y,seed){
    let h=Math.imul(x,374761393)+Math.imul(y,668265263)+seed;
    h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  const field=()=>new Float32Array(size*size);
  const grain=field(), mid=field(), tuft=field(), crack=field(), rubble=field();
  function noise(x,y,nx,ny,seed){
    x=x*nx/size;y=y*ny/size;
    const ix=Math.floor(x),iy=Math.floor(y);
    let u=x-ix,v=y-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);
    const at=(dx,dy)=>hash((ix+dx)%nx,(iy+dy)%ny,seed);
    return mix(mix(at(0,0),at(1,0),u),mix(at(0,1),at(1,1),u),v);
  }
  function cells(x,y,count,stone){
    x=x*count/size;y=y*count/size;
    let first=Infinity, second=Infinity, face=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const cx=Math.floor(x)+i,cy=Math.floor(y)+j;
      const px=(cx+count)%count,py=(cy+count)%count;
      const dx=x-cx-.15-hash(px,py,91)*.7,dy=y-cy-.15-hash(px,py,777)*.7;
      const d=dx*dx+dy*dy;
      if(d<first){second=first;first=d;face=(hash(px,py,3911)-.45)*.48+clamp(-dx-dy,-.3,.3)*.5;}
      else if(d<second)second=d;
    }
    const edge=Math.sqrt(second)-Math.sqrt(first);
    return stone?clamp((edge-.045)/.12)*face-(edge<.025?.07:0):1-clamp(edge/.075);
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x;
    grain[i]=noise(x,y,59,61,999);
    mid[i]=noise(x,y,7,9,700);
    tuft[i]=noise(x,y,31,13,400)**3;
    crack[i]=cells(x,y,9,false);rubble[i]=cells(x,y,23,true);
  }
  return cachedPattern={grain,mid,tuft,crack,rubble};
}

// ---- Scree: world-anchored rubble (no periodic atlas, so it never tiles) ----
function hash32(x,y,seed){
  let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(seed,1442695041);
  h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;
  return h>>>0;
}
const unit=h=>h/4294967296;
const remix=h=>{h=Math.imul(h^(h>>>15),2246822519);h=Math.imul(h^(h>>>13),3266489917);return (h^(h>>>16))>>>0;};
const DIRECTIONS=Array.from({length:64},(_,i)=>[Math.cos(i*tau/64),Math.sin(i*tau/64)]);
const SUN=[-.78,-.63];
function valueNoise(x,y,seed){
  const ix=Math.floor(x),iy=Math.floor(y);let u=x-ix,v=y-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);
  return mix(mix(unit(hash32(ix,iy,seed)),unit(hash32(ix+1,iy,seed)),u),mix(unit(hash32(ix,iy+1,seed)),unit(hash32(ix+1,iy+1,seed)),u),v);
}
const CLUSTER=7;
// How much rubble a cell holds (0 = bare pocket, 1 = packed). Clusters are
// ellipses that stretch downhill on slopes and lie any way on flat ground.
// x and y are the place in the pattern; ox and oy where the heights begin there.
function screeDeposit(x,y,heights,gw,gh,ox=0,oy=0){
  const ix=Math.floor(x/CLUSTER),iy=Math.floor(y/CLUSTER);let rubble=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const cx=ix+i,cy=iy+j,h=hash32(cx,cy,5101);
    const px=(cx+.1+.8*unit(h))*CLUSTER,py=(cy+.1+.8*unit(remix(h)))*CLUSTER;
    const qx=Math.max(1,Math.min(gw-2,Math.round(px)-ox)),qy=Math.max(1,Math.min(gh-2,Math.round(py)-oy)),q=qy*gw+qx;
    const gx=heights[q+1]-heights[q-1],gy=heights[q+gw]-heights[q-gw],g=Math.hypot(gx,gy);
    const steep=clamp((g/25-.03)/.22),h2=remix(remix(h)),[rx,ry]=DIRECTIONS[h2&63];
    let ux=rx,uy=ry;
    if(g>1e-6){ux=mix(rx,-gx/g,steep);uy=mix(ry,-gy/g,steep);const l=Math.hypot(ux,uy)||1;ux/=l;uy/=l;}
    const radius=CLUSTER*(.5+.45*unit(remix(h2^0x1b873593))),aspect=1+(unit(remix(h2))-.5)*.5*(1-steep);
    const along=radius*aspect*(1+1.5*steep),across=radius/aspect*(1-.3*steep);
    const dx=x-px,dy=y-py,a=(dx*ux+dy*uy)/along,b=(-dx*uy+dy*ux)/across,e=1-a*a-b*b;
    if(e>0){const weight=e*(.55+.65*unit(remix(h2^0x9e37)));rubble=1-(1-rubble)*(1-Math.min(1,weight));}
  }
  return clamp(rubble*1.15+(valueNoise(x/2.6,y/2.6,77)-.5)*.42+(valueNoise(x/1.1,y/1.1,78)-.5)*.14-.04);
}
// Stones sit on jittered grids. Everything about a stone depends only on its
// place in the pattern, so a stretch of it is laid out once and then only read.
// A stone is an irregular, asymmetric hexagon: six half-planes, each with its
// own reach, turned to its own angle. Interleaved per stone (STRIDE floats):
// x, y, extent, odds, cos, sin, six reaches, tone, warmth.
const STRIDE=14;
function stoneGrid({x0,y0,x1,y1},grid,seed,base,spread,q){
  const first=Math.floor(x0/grid)-1,top=Math.floor(y0/grid)-1,cols=Math.ceil(x1/grid)+2-first,rows=Math.ceil(y1/grid)+2-top;
  const data=new Float32Array(cols*rows*STRIDE),cell=new Int32Array(cols*rows*2);
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const e=row*cols+col,o=e*STRIDE,cx=first+col,cy=top+row,h=hash32(cx,cy,seed),h2=remix(remix(h)),h3=remix(h2^0x2c1b),shape=remix(h3);
    const x=(cx+unit(h))*grid,y=(cy+unit(remix(h)))*grid,radius=grid*(base+spread*unit(h2)+((h2&255)<20?spread*.6:0));
    const [c,s]=DIRECTIONS[h3&63];
    data[o]=x;data[o+1]=y;data[o+2]=radius*1.2;data[o+3]=unit(remix(h2^0x51ed));data[o+4]=c;data[o+5]=s;
    for(let side=0;side<6;side++)data[o+6+side]=radius*(.68+((shape>>>(side*5))&31)/31*.5);
    data[o+12]=.9+.2*unit(remix(shape));data[o+13]=unit(h3)-.5;
    cell[e*2]=Math.round(x);cell[e*2+1]=Math.round(y);
  }
  // Per bucket (1/q of a map cell), the stones whose outline can reach it.
  const bw=(x1-x0)*q,bh=(y1-y0)*q,count=new Int32Array(bw*bh+1);
  const span=e=>{const o=e*STRIDE,r=data[o+2],x=data[o]-x0,y=data[o+1]-y0;return [Math.max(0,Math.floor((x-r)*q)),Math.min(bw-1,Math.floor((x+r)*q)),Math.max(0,Math.floor((y-r)*q)),Math.min(bh-1,Math.floor((y+r)*q))];};
  for(let e=0;e<cols*rows;e++){const [l,r,t,b]=span(e);for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)count[y*bw+x+1]++;}
  for(let i=0;i<bw*bh;i++)count[i+1]+=count[i];
  const list=new Int32Array(count[bw*bh]),fill=count.slice(0,bw*bh);
  for(let e=0;e<cols*rows;e++){const [l,r,t,b]=span(e);for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)list[fill[y*bw+x]++]=e;}
  return {q,x0,y0,bw,bh,data,cell,start:count,list};
}
// The stones for a window. They are laid out in stretches of 64 cells, so that
// they need not be laid again for every bit a stroke moves on.
const grids=new Map();
function screeGrids(n){
  const {w,h}=dims(n),{x,y}=origin(n),snap=64,box={x0:Math.floor(x/snap)*snap,y0:Math.floor(y/snap)*snap,x1:Math.ceil((x+w)/snap)*snap,y1:Math.ceil((y+h)/snap)*snap};
  const key=Object.values(box).join();let made=grids.get(key);
  if(!made){if(grids.size>=6)grids.delete(grids.keys().next().value);grids.set(key,made={slabs:stoneGrid(box,5.4,6211,.25,.16,1),fragments:stoneGrid(box,1.3,6203,.31,.3,2)});}
  return made;
}
// How much rubble lies where a stone sits, read from the window being drawn.
const rubble={deposit:null,x:0,y:0,w:0,h:0};
const heldBy=(cell,e)=>rubble.deposit[Math.max(0,Math.min(rubble.h-1,cell[e*2+1]-rubble.y))*rubble.w+Math.max(0,Math.min(rubble.w-1,cell[e*2]-rubble.x))];
const bucket=(table,x,y)=>Math.min(table.bh-1,(y-table.y0)*table.q|0)*table.bw+Math.min(table.bw-1,(x-table.x0)*table.q|0);
const FACE_NORMALS=[1,0,-.5,.866,-.5,-.866,-1,0,.5,-.866,.5,.866];
const stone={k:9,shade:1,tone:1,warm:0,size:1};
// Busyness dial for the stroke being drawn: shifts every stone's deposit, so
// Sparse thins clusters into scattered stones and Busy packs them solid.
let screeShift=0;
let stoneFace=0;
function hexagon(data,o,qx,qy){
  let k=qx<0?-qx/data[o+9]:qx/data[o+6];stoneFace=qx<0?3:0;
  let d=-.5*qx+.866*qy,v=d<0?-d/data[o+10]:d/data[o+7];if(v>k){k=v;stoneFace=d<0?4:1;}
  d=-.5*qx-.866*qy;v=d<0?-d/data[o+11]:d/data[o+8];if(v>k){k=v;stoneFace=d<0?5:2;}
  return k;
}
// Finds the stone under (x,y), keeping the one the point is deepest inside
// (a point well inside one stone stops looking).
function nearestStone(x,y,table,low,span,most,shading){
  const data=table.data,cell=table.cell,list=table.list,at=bucket(table,x,y),end=table.start[at+1];
  for(let n=table.start[at];n<end;n++){
    const e=list[n],o=e*STRIDE,dx=x-data[o],dy=y-data[o+1],r=data[o+2];
    if(dx>r||dx<-r||dy>r||dy<-r)continue;
    const presence=(heldBy(cell,e)+screeShift-low)/span;
    if(data[o+3]>(presence>1?1:presence)*most)continue;
    const c=data[o+4],s=data[o+5],k=hexagon(data,o,dx*c+dy*s,-dx*s+dy*c);
    if(k<stone.k){
      stone.k=k;stone.tone=data[o+12];stone.warm=data[o+13];stone.size=r/1.2;
      const fx=FACE_NORMALS[stoneFace*2],fy=FACE_NORMALS[stoneFace*2+1],bevel=k<.42?0:(k-.42)/.58;
      stone.shade=1+((fx*c-fy*s)*SUN[0]+(fx*s+fy*c)*SUN[1])*bevel*shading+(1-bevel)*.05;
      if(k<.55)return;
    }
  }
}
// Between stones: is a stone just up-sun of this point, casting a short shadow?
function inShadow(x,y,table,low,span,most){
  const sx=x-SUN[0]*.3,sy=y-SUN[1]*.3,data=table.data,cell=table.cell,list=table.list,at=bucket(table,x,y),end=table.start[at+1];
  for(let n=table.start[at];n<end;n++){
    const e=list[n],o=e*STRIDE,dx=sx-data[o],dy=sy-data[o+1],r=data[o+2];
    if(dx>r||dx<-r||dy>r||dy<-r)continue;
    const presence=(heldBy(cell,e)+screeShift-low)/span;
    if(data[o+3]>(presence>1?1:presence)*most)continue;
    const c=data[o+4],s=data[o+5];if(hexagon(data,o,dx*c+dy*s,-dx*s+dy*c)<1)return true;
  }
  return false;
}
// The unpainted land colour, as the app draws it (app.mjs color()), for pockets.
const GROUND=[[175,166,116],[93,126,73],[108,132,84],[140,145,116],[216,216,195]];
function screePigment(f,g,out){
  screeShift=f.ch*(f.ch>0?.45:.38);
  const x=f.x,y=f.y,dep=clamp(f.dep+screeShift),grids=f.grids;
  stone.k=9;
  // Occasional larger slabs on a coarse grid, in the denser part of a deposit;
  // fragments lie over a slab's rim.
  if(dep>.3)nearestStone(x,y,grids.slabs,.35,.4,.3,.3);
  let k=stone.k,tone=stone.tone*stone.shade*1.04,warm=stone.warm,size=stone.size;
  if(k>.94&&dep>.04){
    stone.k=9;
    nearestStone(x,y,grids.fragments,.12,.4,.97,.32);
    if(stone.k<1){k=stone.k;tone=stone.tone*stone.shade;warm=stone.warm;size=stone.size;}
  }
  const t=clamp(.32+f.shelter*.8-f.slope*.26),r=mix(125,154,t),v=mix(127,143,t),b=mix(116,124,t);
  // Between stones: fine grit, darker in a stone's short shadow; in thin pockets
  // the land underneath shows.
  const shadow=k>=1&&dep>.15&&inShadow(x,y,grids.fragments,.12,.4,.97);
  const grit=(shadow?.7:.84)+(g-.5)*.1,ground=GROUND[f.under],bare=clamp((.32-dep+(g-.5)*.12)/.3)*.82,soil=.9+g*.1;
  let red=mix(r*.9*grit,ground[0]*soil,bare),green=mix(v*.9*grit,ground[1]*soil,bare),blue=mix(b*.9*grit,ground[2]*soil,bare);
  if(k<1){
    // Anti-aliased outline: about half a raster pixel of blend at 4 px per cell.
    const cover=clamp((1-k)*size/.14),lit=(tone+(g-.5)*.05)*(.95+.08*dep),w=warm*10;
    red=mix(red,(r+w)*lit,cover);green=mix(green,v*lit,cover);blue=mix(blue,(b-w)*lit,cover);
  }
  out[0]=red;out[1]=green;out[2]=blue;
}
// Approximate sky occlusion at two distances. Opposing samples cancel on
// planar slopes. Skip incomplete pairs so the world edge casts no shadow.
function valleyLight(z,w,h,i,x,y){
  const center=2*z[i];
  let rise=0, pairs=0;
  for(let r=2;r<=6;r+=4){
    const across=x>=r&&x+r<w, along=y>=r&&y+r<h, step=w*r;
    if(across){rise+=Math.max(0,z[i-r]+z[i+r]-center)/r;pairs++;}
    if(along){rise+=Math.max(0,z[i-step]+z[i+step]-center)/r;pairs++;}
    if(across&&along){
      rise+=(Math.max(0,z[i-step-r]+z[i+step+r]-center)
            +Math.max(0,z[i-step+r]+z[i+step-r]-center))*Math.SQRT1_2/r;
      pairs+=2;
    }
  }
  return rise ? 1-.29*rise/(rise+1.6*pairs) : 1;
}

// What the drawing of `area` needs to know about each of its cells and the ones
// next to them. The damp of a shore reaches 12 cells, rubble 20.
function context(s,area){
  const {n,heights,sea,rawRiverWater=s.riverWater,paintAlpha,weights,surfaceVisible=true}=s,{w:gw,h:gh}=dims(n),{x:ox,y:oy}=origin(n),near=grow(area,1,n);
  const dial=surfaceVisible?s.character:null;
  const length=heights.length, wet=new Float32Array(length),slope=new Float32Array(length),shelter=new Float32Array(length),light=new Float32Array(length);
  const under=new Uint8Array(length),screeChannel=MATERIAL_IDS.indexOf(8);
  const coverage=new Float32Array(length*channelsPerCell),active=new Uint16Array(length),character=new Float32Array(length);
  const weightChannels = weights ? weights.length / length : 0;
  // Two city-block distance sweeps suffice for the short damp shoreline band.
  for(let i=0;i<length;i++){
    wet[i]=heights[i]<sea||rawRiverWater?.[i]>heights[i]+.01?0:12;
    if(i%gw)wet[i]=Math.min(wet[i],wet[i-1]+1);
    if(i>=gw)wet[i]=Math.min(wet[i],wet[i-gw]+1);
  }
  const ambient=new Float32Array(length);
  const shaded=s.shade!==false&&s.elevationVisible!==false;
  for(let i=length-1;i>=0;i--){
    if(i%gw<gw-1)wet[i]=Math.min(wet[i],wet[i+1]+1);
    if(i+gw<length)wet[i]=Math.min(wet[i],wet[i+gw]+1);
  }
  let scree=false;
  for(let y=near.y0;y<near.y1;y++)for(let x=near.x0,i=y*gw+x;x<near.x1;x++,i++){
    const h=heights[i];
    const l=heights[x?i-1:i],r=heights[x<gw-1?i+1:i],u=heights[i<gw?i:i-gw],d=heights[i+gw<length?i+gw:i];
    slope[i]=clamp(Math.hypot(r-l,d-u)/25);
    shelter[i]=clamp(.45+(r+l+u+d-4*h)*.075);
    ambient[i]=shaded&&!s.groundLight?valleyLight(heights,gw,gh,i,x,y):1;
    light[i]=s.groundLight?s.groundLight[i]:shaded?clamp(1+(r-l+d-u)*.055,.47,1.4):1;
    if(dial)character[i]=clamp((dial[i]-128)/127,-1,1);
    const natural=h<sea+4?1:h>180?3:h>145?2:0;under[i]=h<sea+4?0:h>180?4:h>145?3:h>110?2:1;
    const a=surfaceVisible?(paintAlpha?.[i]??0):0;
    for(let k=0;k<channelsPerCell;k++){
      const value=(k===natural?1-a:0)+(surfaceVisible&&k<weightChannels?weights[i*weightChannels+k]/255:0);
      coverage[i*channelsPerCell+k]=value;
      if(value)active[i]|=1<<k;
    }
    if(active[i]>>screeChannel&1)scree=true;
    wet[i]=clamp(.60*(1-wet[i]/12)+clamp((sea+30-heights[i])/55)*.4+shelter[i]*.34-slope[i]*.12);
  }
  // Rubble, where Scree is painted here, far enough around for stones that reach in.
  let deposit=null;
  if(scree){
    deposit=new Float32Array(length);
    const box=grow(area,5,n);
    for(let y=box.y0;y<box.y1;y++)for(let x=box.x0;x<box.x1;x++)deposit[y*gw+x]=screeDeposit(x+ox,y+oy,heights,gw,gh,ox,oy);
  }
  return {wet,slope,shelter,light,ambient,coverage,active,deposit,under,character};
}

// `f.ch` is the painted character dial, -1..1; 0 must draw exactly the
// material's ordinary look, so every term below vanishes at ch=0.
function pigment(k,f,atlas,p,out){
  const base=colors[k],g=atlas.grain[p],m=atlas.mid[p],{slope,shelter,x,y,h,low,ch}=f;
  const up=ch>0?ch:0,down=ch<0?-ch:0;
  // A finer copy of the atlas, for materials whose dial adds smaller detail.
  const fine=up?(Math.floor(y*9)&mask)*size+(Math.floor(x*9)&mask):p;
  let {wet}=f,r=base[0],b=base[2],v=base[1],t;
  let tone=1+(low-.5)*.12+(m-.5)*.07+(g-.5)*.07;
  switch(MATERIAL_IDS[k]){
    case 1: // Growth: trimmed lawn ... wild meadow with straw and seed heads
      tone=1+(tone-1)*(1-down*.6);
      t=clamp(.3+shelter*.65-slope*.2+ch*.12);
      r=mix(146,91,t);v=mix(139,115,t);b=mix(86,66,t);
      tone+=(atlas.tuft[p]-.2)*.16*(1+ch*.9);
      // Let dry shoulders and sheltered grass read at the landscape scale.
      const lush=clamp(.25+1.55*(shelter-.4)+wet*.36-slope*.77+(low-.5)*1.13+(m-.5)*.31);
      r=mix(r,mix(171,59,lush),.42);v=mix(v,mix(150,98,lush),.42);b=mix(b,mix(94,67,lush),.46);
      if(up){t=up*clamp((m-.5)*3.5)*.55;r=mix(r,176,t);v=mix(v,160,t);b=mix(b,94,t);tone+=(atlas.tuft[fine]-.2)*.22*up;}
      break;
    case 2: // Ripples: flat pan ... crisp ripples over broad dunes
      tone+=Math.sin(y*1.15+x*.18+h*.24+low*8)*.045*(1+ch);
      if(up)tone+=Math.sin(y*.13+x*.05+low*5)*.07*up;
      t=wet*.24;r=mix(r,145,t);v=mix(v,137,t);b=mix(b,100,t);break;
    case 3: // Fractures: polished slab ... shattered, jointed rock
      // Tilt the whole formation in world space. The same bed can surface
      // on opposite walls of a cut. Suppress fine seams on very steep faces.
      {
        const exposure=clamp(slope*3.4+.12-shelter*.27);
        const bed=h+.19*x-.095*y+2.2*(low-.5)+.42*(m-.5);
        const phase=bed/23, unit=phase-Math.floor(phase);
        const ledge=clamp(1-Math.abs(unit-.58)*10);
        const seam=clamp(1-Math.abs(unit-.47)*16);
        const thin=clamp(1-Math.abs(unit-.19)*22);
        const mineral=clamp(.5+.45*Math.sin(phase*2.38)+.36*(low-.5)+.22*(m-.5));
        const breakage=(1-.76*down)*(.42+.58*exposure);
        const stain=clamp((shelter-.32)*1.7+wet*.45+(m-.5)*.72-slope*.25);
        r=mix(95,178,mineral);v=mix(108,157,mineral);b=mix(112,125,mineral);
        r=mix(r,86,stain*.62);v=mix(v,101,stain*.62);b=mix(b,66,stain*.62);
        tone+=breakage*(.18*ledge-.27*seam-.16*thin*(1-slope)+.17*(m-.5))-.11*stain;
      }
      if(up){
        const joints=atlas.crack[p]**2*clamp(up*1.6),hairline=atlas.crack[fine]**3*clamp(up*2-.8);
        tone+=atlas.rubble[p]*up*.4-joints*.46-hairline*.3;
      }
      break;
    case 5: // Depth: thin dusting over rock ... deep, even drift
      t=clamp((.78+shelter*.38-slope*.3-clamp((h-150)/100)*.3+(low-.5)*.3-.5+ch*.32)*3);
      r=mix(133,r,t);v=mix(139,v,t);b=mix(131,b,t);
      t=shelter*.035;r=mix(r,159,t);v=mix(v,182,t);b=mix(b,188,t);
      tone+=(g-.5)*.02*(1+down*3);break;
    case 6: // Clods: fine tilth ... rough clodded earth
      const damp=clamp(wet*.62+shelter*.86+(low-.5)*.75);
      r=mix(162,87,damp);v=mix(119,74,damp);b=mix(73,55,damp);
      tone+=(g-.5)*.16*(1+ch*.8)-shelter*.065;
      if(g>.78-up*.14){t=.35*(1+ch*.5);r=mix(r,164,t);v=mix(v,139,t);b=mix(b,104,t);}
      if(up)tone+=atlas.rubble[p]*up*.4;
      break;
    case 7: // Drying: wet, smooth clay ... deep desiccation cracks
      t=clamp(wet*.4+down*.3);r=mix(r,123,t);v=mix(v,99,t);b=mix(b,77,t);
      tone+=(g-.5)*.015-atlas.crack[p]*clamp(1-wet*1.15+up*.4)*.27*(1+ch);
      if(up)tone-=atlas.crack[fine]**2*up*.16;
      break;
    case 8: // Busyness: the rubble draws its own stones (screePigment)
      screePigment(f,g,out);out[0]-=base[0];out[1]-=base[1];out[2]-=base[2];return;
    case 9: { // Wetness: firm, drying mud ... standing puddles
      wet=clamp(wet+ch*.45);
      r=mix(123,77,wet);v=mix(107,78,wet);b=mix(79,60,wet);
      tone+=Math.sin(y*1.04+x*.14+m*7)*.018;
      t=clamp(Math.sin(y*.78+x*.1+low*8))**(28-up*20)*wet*(1-slope)*.14*(1+up*2.2);
      r=mix(r,147,t);v=mix(v,164,t);b=mix(b,145,t);
      if(up){ // standing water collects in the low patches, with a pale rim
        const edge=.24+up*.16,pool=clamp((edge-m)*14)*up*(1-slope),rim=clamp(1-Math.abs(m-edge-.03)*36)*up*.3;
        r=mix(r,82,pool*.85);v=mix(v,88,pool*.85);b=mix(b,78,pool*.85);tone+=pool*.06+rim*.1;
      }
      break;
    }
    case 10: // Cover: patchy moss over soil ... thick cushion
      t=clamp((low*.45+m*.28+wet*.24+shelter*.20-slope*.27-.26+ch*.3)*3.2);
      r=mix(72,119,t);v=mix(70,144,t);b=mix(54,66,t);tone+=.14*(low-.5)-wet*.085;
      tone+=(atlas.tuft[p]-.16)*.33*(1+up*.6)+(g-.5)*.14;break;
    case 11: { // Heat: a dark crust with dull seams ... wide incandescent flows
      const fissure=clamp((atlas.crack[p]-.32+up*.22)*1.6*(1-down*.55))*(0.48+low*.52);
      const glow=fissure*fissure;
      const hot=up*up;
      r=mix(38+atlas.rubble[p]*42*(1-down*.6)+hot*70,253,glow);
      v=mix(32+atlas.rubble[p]*32*(1-down*.6)+hot*12,106+up*118,glow**1.25);
      b=mix(35+atlas.rubble[p]*29*(1-down*.6),22+up*40,glow);break;
    }
    case 12: { // Foliation: massive, even stone ... tight, bright veins
      const s=1+ch*.6;
      const fold=Math.sin(y*.38*s+x*.27*s+h*.19+Math.sin(x*.22*s+y*.15*s)*2.6+low*.9);
      const band=clamp(.5+fold*.65*(1+ch*.5));
      const vein=clamp((.11*(1+ch*.8)-Math.abs(fold-.45))*7.5);
      const strength=.76*(1+ch*.3);
      r=mix(mix(78,152,band),206,vein*strength);
      v=mix(mix(87,142,band),194,vein*strength);
      b=mix(mix(104,145,band),181,vein*strength);
      tone+=atlas.rubble[p]*.45;break;
    }
  }
  out[0]=r*tone-base[0];out[1]=v*tone-base[1];out[2]=b*tone-base[2];
}

function interpolate(values,a,b,c,d,wa,wb,wc,wd){
  return values[a]*wa+values[b]*wb+values[c]*wc+values[d]*wd;
}

// Draws one area of the ground (cells), `scale` pixels to a cell.
export function renderEarthen(s){
  const {n,heights,sea,baseColors,riverWater,water=true,view='terrain',oceanOpaque,area=whole(n),scale=1}=s;
  const {w:gw,h:gh}=dims(n),{x:ox,y:oy}=origin(n),width=(area.x1-area.x0)*scale,height=(area.y1-area.y0)*scale,data=new Uint8ClampedArray(width*height*4);
  const terrain=view==='terrain',ctx=terrain?context(s,area):null,atlas=terrain?pattern():null;
  const out=[0,0,0],f={x:0,y:0,h:0,low:0,slope:0,shelter:0,wet:0,ch:0,dep:0,under:0,grids:ctx?.deposit?screeGrids(n):null};
  Object.assign(rubble,{deposit:ctx?.deposit,x:ox,y:oy,w:gw,h:gh});
  for(let py=0;py<height;py++){
    const y=clamp((area.y0*scale+py+.5)/scale-.5,0,gh-1),iy=Math.floor(y),v=y-iy;
    for(let px=0;px<width;px++){
      const x=clamp((area.x0*scale+px+.5)/scale-.5,0,gw-1),ix=Math.floor(x),u=x-ix;
      const a=iy*gw+ix,b=ix+1<gw?a+1:a,c=iy+1<gh?a+gw:a,d=c+(b-a);
      const wa=(1-u)*(1-v),wb=u*(1-v),wc=(1-u)*v,wd=u*v;
      const a4=a*4,b4=b*4,c4=c*4,d4=d*4;
      let red=interpolate(baseColors,a4,b4,c4,d4,wa,wb,wc,wd);
      let green=interpolate(baseColors,a4+1,b4+1,c4+1,d4+1,wa,wb,wc,wd);
      let blue=interpolate(baseColors,a4+2,b4+2,c4+2,d4+2,wa,wb,wc,wd);
      const nearest=Math.round(y)*gw+Math.round(x);
      const underwater=water&&((oceanOpaque?oceanOpaque[nearest]:heights[nearest]<sea)||riverWater?.[nearest]>heights[nearest]+.01);
      if(terrain&&!underwater){
        // Ignore zero-weight neighbors to keep full-resolution single-cell draws cheap.
        let channels=ctx.active[a]|(wb?ctx.active[b]:0)|(wc?ctx.active[c]:0)|(wd?ctx.active[d]:0);
        if(channels){
          f.x=x+ox;f.y=y+oy;f.h=interpolate(heights,a,b,c,d,wa,wb,wc,wd);
          f.slope=interpolate(ctx.slope,a,b,c,d,wa,wb,wc,wd);
          f.wet=interpolate(ctx.wet,a,b,c,d,wa,wb,wc,wd);
          f.shelter=interpolate(ctx.shelter,a,b,c,d,wa,wb,wc,wd);
          f.ch=interpolate(ctx.character,a,b,c,d,wa,wb,wc,wd);
          f.dep=ctx.deposit?interpolate(ctx.deposit,a,b,c,d,wa,wb,wc,wd):0;f.under=ctx.under[nearest];
          const p=(Math.floor(f.y*4)&mask)*size+(Math.floor(f.x*4)&mask);
          f.low=atlas.mid[(Math.floor(f.y*.73)&mask)*size+(Math.floor(f.x*.73)&mask)];
          const light=interpolate(ctx.light,a,b,c,d,wa,wb,wc,wd);
          while(channels){
            const k=31-Math.clz32(channels&-channels);
            channels&=channels-1;
            const amount=interpolate(ctx.coverage,a*channelsPerCell+k,b*channelsPerCell+k,c*channelsPerCell+k,d*channelsPerCell+k,wa,wb,wc,wd)*light;
            pigment(k,f,atlas,p,out);
            red+=out[0]*amount;green+=out[1]*amount;blue+=out[2]*amount;
          }
        }
        const ambient=interpolate(ctx.ambient,a,b,c,d,wa,wb,wc,wd);
        red*=ambient;green*=ambient;blue*=ambient;
      }
      // Gentle sky fill in shadow, warm highlights. Neutral at unit light.
      if(s.groundLight){
        const l=interpolate(s.groundLight,a,b,c,d,wa,wb,wc,wd);
        const cool=Math.max(0,1-l),warm=Math.max(0,l-1);
        red+=warm*21-cool*5;green+=warm*6+cool*5;blue+=cool*32-warm*13;
      }
      const offset=(py*width+px)*4;
      data[offset]=red;data[offset+1]=green;data[offset+2]=blue;data[offset+3]=interpolate(baseColors,a4+3,b4+3,c4+3,d4+3,wa,wb,wc,wd);
    }
  }
  return {width,height,data};
}

// For tests: the Scree rubble deposit at a cell (0 = bare pocket, 1 = packed).
export {screeDeposit};
