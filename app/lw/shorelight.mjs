// Studio's water texture. The field still owns depth, sediment, velocity,
// visibility, drying and the 3D surface. No clock or additional simulation.
import {WET} from 'lw/water-field.mjs';
import {grow} from 'lw/windows.mjs';

export const shoreScale=(w,h)=>w*h<=256*256?2:1;
const unit=v=>Math.max(0,Math.min(1,v));
// Depth in eighths of a height unit. A wide jade shelf fades to deep blue.
// The short sandy interval at the bank fades faster than the shelf.
const palette=new Uint8ClampedArray(1025*3);
// Round trip through the water column, sampled at the same depths as colour.
const transmission=new Float32Array(1025);
for(let k=0;k<=1024;k++){
 const d=k/8,bank=Math.exp(-d/2.2),shelf=Math.exp(-d/15),deep=Math.exp(-d/45);
 transmission[k]=Math.exp(-d/19);
 palette[3*k]=21+37*shelf+103*bank;
 palette[3*k+1]=48+40*deep+60*shelf+40*bank;
 palette[3*k+2]=64+33*deep+43*shelf+12*bank;
}

// At the shoreline, estimate coverage a quarter cell towards each corner.
// Only wet cells are coloured. Never spill across a dry isthmus or path.
export function drawShore({bed,field,base,rgba,wet,sea,inland,w,box,scale,hillShade=true}){
 const {depth,speed,sediment}=field,h=bed.length/w,stride=w*scale;
 const area=grow(box,1,{w,h});
 const visible=i=>depth[i]>WET&&bed[i]+depth[i]>=base[i]&&(inland||bed[i]<sea);
 let any=false;
 for(let y=area.y0;y<area.y1;y++)for(let x=area.x0,i=y*w+x;x<area.x1;x++,i++){
  const d=depth[i],water=visible(i),o=(y*stride+x)*scale*4;
  const damp=wet?.[i]||0;
  if(!water&&!damp){
   // Transparent texels still contribute RGB during linear filtering in 3D.
   for(let v=0;v<scale;v++)for(let u=0;u<scale;u++){
    const j=o+4*(u+v*stride);
    rgba[j]=122;rgba[j+1]=157;rgba[j+2]=137;rgba[j+3]=0;
   }
   continue;
  }
  any=true;
  let r=22,g=30,b=26,alpha=damp*120;
  let west=0,east=0,north=0,south=0;
  if(water){
   const index=Math.min(1024,Math.round(d*8)),k=3*index,mud=sediment?Math.min(.5,sediment[i]/d*3):0;
   const current=unit((speed[i]-.35)*1.4)*unit(d*2);
   const left=x?i-1:i,right=x<w-1?i+1:i,up=y?i-w:i,down=y<h-1?i+w:i;
   west=visible(left)?0:1;east=visible(right)?0:1;
   north=visible(up)?0:1;south=visible(down)?0:1;
   // Surface tilt catches light only on moving water. A sloping bed
   // underneath a level lake must not create a false whitewater streak.
   const tilt=current?unit(((east||west?0:bed[right]+depth[right]-bed[left]-depth[left])+
     (north||south?0:bed[down]+depth[down]-bed[up]-depth[up]))*.35):0;
   const shade=1-mud;
   r=palette[k]*shade+122*mud+tilt*current*46;
   g=palette[k+1]*shade+98*mud+tilt*current*43;
   b=palette[k+2]*shade+66*mud+tilt*current*36;
   // Soundings. Continue the land's north-west light across the bed.
   // Stop the stencil at dry banks and hidden cells. Convex ridges pick
   // up light, while cuts get a small additional shadow. Foam goes last.
   if(hillShade && d<128){
    const z=bed[i];
    const l=west?0:bed[left]-z, rgt=east?0:bed[right]-z;
    const t=north?0:bed[up]-z, bot=south?0:bed[down]-z;
    const slope=rgt-l+bot-t, crest=-(l+rgt+t+bot);
    const relief=slope/(5+Math.abs(slope))+.42*crest/(3+Math.abs(crest));
    const light=relief*transmission[index]*(1-1.8*mud)*(1-.65*current);
    r+=light*(light>0?55:26);g+=light*74;b+=light*60;
   }
   alpha=255*unit(Math.sqrt((d-WET)/.1))*(.55+.45*unit(d/2));
   if(current){
    const fleck=(Math.imul(i+37,0x9e3779b1)>>>16)/65535;
    const foam=current*(.22+.78*unit((fleck+current*.52-.65)*3));
    r+=(235-r)*foam;g+=(246-g)*foam;b+=(242-b)*foam;
   }
  }
  for(let v=0;v<scale;v++)for(let u=0;u<scale;u++){
   const j=o+4*(u+v*stride);
   const edge=scale===1?(north+south+west+east)*.18:((u?east:west)+(v?south:north))*.5;
   const rim=edge*unit(1-d/8);
   rgba[j]=r+rim*38;rgba[j+1]=g+rim*32;rgba[j+2]=b+rim*26;
   rgba[j+3]=alpha*(1-.38*edge);
  }
 }
 return {any,area};
}
