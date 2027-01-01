// Labrynthian Sound. Session-only terrain, isolated from Studio storage.
const $=id=>document.getElementById(id),canvas=document.querySelector('canvas')
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false})
const {sin,cos,exp,abs,max,min,floor,hypot}=Math
const clamp=(n,a=0,b=1)=>min(b,max(a,n)),mix=(a,b,t)=>a+(b-a)*t
function smooth(a,b,v){let t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
let seed=43842
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const grain=Uint8Array.from({length:65536},()=>random()*256)
function noise(x,y){
 const i=floor(x),j=floor(y),u=smooth(0,1,x-i),v=smooth(0,1,y-j),a=(j&255)*256,b=((j+1)&255)*256,l=i&255,r=(i+1)&255
 return mix(mix(grain[a+l],grain[a+r],u),mix(grain[b+l],grain[b+r],u),v)/255-.5
}
const N=513,unit=320/(N-1),heights=new Float32Array(N*N)
const axis=z=>6*sin(z*.081)+3*sin(z*.14+1)
const islands=[[-40,30,29,45,1.22],[-56,4,24,31,1.25],[-28,12,14,23,1.1],
 [46,4,35,56,.85],[31,22,15,22,1.2],[61,32,14,16,.95],
 [-72,-44,31,47,1.2],[12,-69,27,43,1.18],[76,-42,22,32,1],
 [-67,71,15,17,.82],[52,63,10,14,.9],[-19,53,6,11,.88],[23,49,7,10,1.3]]
function terrain(x,z){
 const a=noise(x*.053,z*.053),b=noise(x*.121,z*.121),c=noise(.27*x,.27*z),d=noise(x*.64,z*.64)
 const rough=a*7+b*4+c*1.9+d*.72
 const u=x+rough,v=z+noise(z*.074,x*.074)*6+b*2
 let land=-8+rough*1.15+noise(.022*x,.022*z)*10
 for(const [i,j,r,h,k] of islands){
  const dist=hypot(u-i,(v-j)*k)/r
  if(dist>1.65)continue
  const cone=h*(1.03-dist)*.78-max(0,.24-dist)*h*1.37
  land=max(land,cone+rough*1.2+2.4*c+1.7*d)
 }
 const edge=smooth(16,32,abs(u)+.35*v)
 const cut=abs(x-axis(z)+rough*.65)
 const gorge=smooth(42,7,z)*(1-smooth(4,17,cut))*(38+16*smooth(12,-40,z))
 const radius=hypot(x,z+71),trench=smooth(46,22,radius+rough)
 const spiral=sin(radius*1.06+Math.atan2(z+71,x)+.12*rough)
 const shelf=land-11*smooth(61,90,abs(u))-16*smooth(-52,-100,v)
 let h=shelf-gorge*(1-smooth(-2,14,land))-9*smooth(34,0,z)*(1-edge)
 h=mix(h,-100+rough*.55+9*smooth(.1,1,spiral)*smooth(1,6,radius),trench)
 // A walkable headland descends to the original shelf.
 const headland=smooth(59,70,z)*smooth(141,116,z)*(1-smooth(15,32,abs(x+rough)))
 const ridge=(z-72)*.39+1.7*a+.68*b+.28*c+.12*d+.5*sin(z*.31)
 h=mix(h,ridge+smooth(2,13,abs(x))*(rough*.78+1.5),headland)
 return mix(h,-49+rough,smooth(115,155,max(abs(x),abs(z))))
}
for(let i=0;i<heights.length;i++)heights[i]=terrain(i%N*unit-160,floor(i/N)*unit-160)
const pristine=heights.slice()
function bed(x,z){
 let a=clamp((x+160)/unit,0,N-1.001),b=clamp((z+160)/unit,0,N-1.001)
 const i=floor(b)*N+floor(a),u=a%1,v=b%1
 return mix(mix(heights[i],heights[i+1],u),mix(heights[i+N],heights[i+N+1],u),v)
}
const vs=`#version 300 es
precision highp float;
uniform vec3 eye,front,right,up;
uniform float aspect;
uniform bool sky,plants;
uniform float time;
in vec3 pos;
in vec4 info;
out vec3 world;
out vec4 light;
void main(){
 light=info;
 if(sky){
  vec2 q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  world=eye+500.*(front+right*q.x*aspect*.6+up*q.y*.6);
  gl_Position=vec4(q,.99999,1.);
 }else{
  world=pos;
  if(plants)world.x+=info.w*sin(time*1.35+pos.x*.68+pos.z*.49);
  vec3 r=world-eye;
  float d=dot(r,front);
  gl_Position=vec4(dot(r,right)/(.6*aspect),dot(r,up)/.6,d*1.0002-.16,d);
 }
}`
const fs=`#version 300 es
precision highp float;
in vec3 world;
in vec4 light;
uniform vec3 eye,brush;
uniform sampler2D tex;
uniform float time;
uniform bool sky,plants;
out vec4 color;
float n(vec2 p){return texture(tex,p/256.).r;}
float fb(vec2 p){return .52*n(p)+.28*n(p*2.09)+.14*n(p*4.27)+.06*n(p*9.1);}
const vec3 sun=vec3(-.55,.71,-.44);
vec3 air(vec3 r){
 float y=max(r.y,0.);
 vec3 haze=mix(vec3(.99,.91,.75),vec3(.23,.57,.72),smoothstep(0.,.65,y));
 float cloud=fb(r.xz*3./(y+.09)+time*.012);
 return mix(haze,vec3(.99,.97,.91),smoothstep(.48,.74,cloud)*.78)+vec3(1.,.78,.48)*pow(max(dot(sun,r),0.),30.);
}
vec2 waves(vec2 p){
 vec2 q=p*vec2(.85,1.4);
 return vec2(fb(q+time*.36),fb(q.yx-time*.29+13.))-.5;
}
void main(){
 vec3 ray=normalize(world-eye);
 float dist=length(world-eye),dy=world.y-eye.y;
 float t=clamp(-eye.y/(abs(dy)<.00001?.00001:dy),0.,1.);
 vec2 surface=mix(eye.xz,world.xz,t);
 float submerged=1.-smoothstep(-.25,.25,eye.y);
 float waterD=dist*(dy>0.?t:1.-t);
 if(eye.y<=0.&&world.y<=0.)waterD=dist;
 if(eye.y>=0.&&world.y>=0.)waterD=0.;
 vec3 col=air(ray);
 float deep=max(0.,-eye.y),depth=max(0.,-world.y);
 vec3 mist=mix(vec3(.015,.36,.43),vec3(.008,.065,.145),smoothstep(0.,85.,deep));
 float overhead=smoothstep(-.4,.9,ray.y);
 mist*=.41+1.1*overhead;
 if(plants){
  col=light.rgb*(.72+.56*fb(world.xz*3.+world.y));
 }else if(!sky){
  vec3 normal=normalize(light.xyz);
  vec2 p=world.xz+vec2(.34,.69)*world.y;
  float m=fb(p*.48),grit=n(p*6.3),fleck=n(p*16.);
  float rock=1.-smoothstep(.50,.91,normal.y+.39*(m-.5));
  float strata=sin(world.y*3.+6.*fb(world.xz*.21));
  vec3 stone=mix(vec3(.21,.205,.18),vec3(.7,.62,.5),m+.1*strata);
  vec3 green=mix(vec3(.17,.29,.12),vec3(.67,.71,.31),fb(world.xz*.2)+.23*(m-.5));
  vec3 sand=vec3(.96,.84,.61)+.14*(m-.5);
  vec3 base=mix(sand,green,smoothstep(.48,3.2,world.y+m*1.6));
  base=mix(base,stone,rock);
  float path=abs(world.x-.46*sin(world.z*.28))+.48*(m-.5);
  float track=(1.-smoothstep(.55,1.38,path))*smoothstep(73.,80.,world.z)*(1.-smoothstep(108.,115.,world.z));
  base=mix(base,vec3(.57,.43,.26)*(.69+.45*m+.15*grit),track);
  base*=1.-.28*smoothstep(.44,.7,fb(world.xz*.33))*smoothstep(1.,4.,world.y);
  if(dist<25.)base*=1.+.21*(n(p*41.)-.5)*(1.-smoothstep(6.,25.,dist));
  base=mix(base,mix(vec3(.15,.38,.36),stone,m),smoothstep(3.,17.,depth)*smoothstep(.26,.64,m));
  float lit=max(0.,dot(normal,sun)+.48*(m-.5));
  col=base*(.54+.76*lit)*light.w*(.8+.4*m+.19*(grit-.5)+.1*(fleck-.5));
  if(depth>0.){
   vec2 uv=world.xz*.55+world.y*.23;
   float caustic=abs(n(uv+time*.22)+n(uv*1.14-time*.29)-1.);
   col+=vec3(.52,.84,.74)*pow(1.-caustic,17.)*.42*lit*exp(-depth*.064);
   col*=mix(vec3(1.),vec3(.29,.86,.98),1.-exp(-depth*.076));
   col*=.68+.32*exp(-depth*.028);
   float ring=sin(length(world.xz+vec2(0,71))*1.06+atan(world.z+71.,world.x));
   col+=vec3(.04,.55,.62)*smoothstep(.56,1.,ring)*smoothstep(84.,94.,depth)*(.46+.54*m);
  }
 }
 if(waterD>0.){
  vec3 extinction=mix(vec3(.145,.054,.044),vec3(.066,.031,.025),submerged);
  vec3 sea=mix(vec3(.006,.095,.16),vec3(.055,.56,.57),exp(-waterD*.056));
  vec3 haze=mix(sea,mist,submerged);
  col=mix(haze,col,exp(-waterD*extinction));
 }
 if((eye.y>=0.&&world.y<0.)||(eye.y<0.&&world.y>=0.)){
  vec2 wave=waves(surface);
  vec3 norm=normalize(vec3(wave.x*.46,1.,wave.y*.46));
  if(eye.y>=0.){
   vec3 reflected=reflect(ray,norm);
   float fresnel=.035+.88*pow(1.-clamp(dot(-ray,norm),0.,1.),4.);
   col=mix(col,air(reflected),fresnel);
   col+=vec3(1.,.93,.73)*pow(max(dot(reflected,sun),0.),160.)*.95;
   col+=.11*wave.y;
   float foam=(1.-smoothstep(.08,1.35,depth))*(.5+.5*sin(depth*7.+time*1.6+wave.x*9.));
   col=mix(col,vec3(.94,1.,.93),foam*.76);
  }else{
   float port=smoothstep(.57,.86,dot(ray,norm));
   vec3 ceiling=mix(vec3(.055,.38,.41),vec3(.79,.99,.92),port)+.48*wave.y;
   col=mix(mist,ceiling,exp(-waterD*.045));
  }
 }
 if(submerged>0.){
  vec2 uv=ray.xy/(1.7+abs(ray.z))+eye.xz*.002;
  float beam=fb(vec2((ray.x+.55)/(1.8-ray.y)*35.+time*.08,ray.y*1.2+ray.z));
  col+=vec3(.09,.29,.27)*smoothstep(.39,.76,beam)*submerged*(1.-exp(-waterD*.06))*exp(-deep*.031)*(.38+overhead);
  float s=n(uv*172.+vec2(.18,.48)*time);
  col+=smoothstep(.955,1.,s)*submerged*vec3(.37,.74,.7);
 }
 if(eye.y>0.)col=mix(col,air(ray),smoothstep(125.,360.,dist-waterD)*.84);
 if(!sky&&brush.z>0.){
  float r=length(world.xz-brush.xy)/brush.z;
  col=mix(col,vec3(1.,.89,.56),.12*(1.-smoothstep(.94,1.,r))+.85*(1.-smoothstep(.01,.05,abs(r-1.))));
 }
 color=vec4(col,1.);
}`
const vertices=new Float32Array(N*N*7),indices=new Uint32Array(6*(N-1)**2),U={}
function setup(){
 if(!gl)throw Error('This study needs WebGL 2. Enable hardware acceleration and reload.')
 const program=gl.createProgram()
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const s=gl.createShader(type)
  gl.shaderSource(s,src);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,grain)
 gl.generateMipmap(gl.TEXTURE_2D)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW)
 for(const [name,len,offset] of [['pos',3,0],['info',4,12]]){
  const loc=gl.getAttribLocation(program,name)
  gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,len,gl.FLOAT,false,28,offset)
 }
 let k=0
 for(let z=0;z<N-1;z++)for(let x=0;x<N-1;x++){
  const i=z*N+x
  indices[k++]=i;indices[k++]=i+N;indices[k++]=i+1
  indices[k++]=i+1;indices[k++]=i+N;indices[k++]=i+N+1
 }
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
 gl.enable(gl.DEPTH_TEST)
 for(const name of ['sky','plants','aspect','eye','up','front','right','brush','time'])U[name]=gl.getUniformLocation(program,name)
 refresh()
 initGrove(program)
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
// World-space foliage. Generate it only on entry and when terrain changes.
let grove,plantCount=0,changed=false
function grow(){
 const data=[]
 let state=7824
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 function point(x,y,z,c,l,w=0){data.push(x,y,z,c[0]*l,c[1]*l,c[2]*l,w)}
 function crown(x,y,z,r,h,c,wind,rough){
  const start=rand()*6.28,n=rough?13:7
  function edge(i){
   const angle=start+6.2831853*i/n
   const f=r*(1+rough*sin(5*angle)),l=.78-.19*cos(angle)-.14*sin(angle)
   point(x+cos(angle)*f,y+rough*r*sin(3*angle),z+sin(angle)*f,c,l,wind*.65)
  }
  for(let i=0;i<n;i++){edge(i);edge(i+1);point(x,y+h,z,c,1.35,wind)}
 }
 for(let i=0;i<960;i++){
  const x=(rand()-.5)*115,z=rand()*147-30,y=bed(x,z),h=3+rand()*6
  if(y<2.5||abs(x)<3.2||abs(bed(x+.6,z)-y)>.9||abs(bed(x,z+.6)-y)>.9)continue
  const g=rand(),c=[.08+g*.13,.21+g*.16,.135+g*.035]
  crown(x,y-.8,z,h*.042,h*.93,[.26,.18,.115],0,0)
  for(let j=0;j<6;j++){
   const r=h*(.23-j*.026)
   crown(x,y+h*(.21+j*.115),z,r,h*.33,c.map(v=>v*(.74+j*.09)),.04+j*.009,.24)
  }
 }
 for(let i=0;i<13500;i++){
  const x=(rand()-.5)*34,z=72+rand()*40,y=bed(x,z)
  if(y<.48||abs(x-.46*sin(z*.28))<.9+rand()*.82)continue
  const g=rand(),s=(.1+rand()*.42)*(.96+noise(x*.52,z*.52)),c=[.32+g*.32,.44+g*.25,.12+g*.14]
  for(let k=0;k<4;k++){
   const dx=(rand()-.5)*.36,dz=(rand()-.5)*.36
   point(x+dx-.04,y-.09,z+dz,c,.48)
   point(x+dx+.04,y-.09,z+dz+.05,c,.48)
   point(x+dx*1.7,y+s*rand()+.06,z+dz*1.7,c,1.36,.08)
  }
 }
 for(let i=0;i<1300;i++){
  const x=(rand()-.5)*51,z=rand()*75+34,y=bed(x,z),r=.06+rand()**3*.52
  if(abs(x)<1.4||y< -14)continue
  crown(x,y-r*.52,z,r,1.23*r,[.4,.36,.29],0,.18)
 }
 plantCount=data.length/7
 gl.bindBuffer(gl.ARRAY_BUFFER,grove)
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
 gl.bindBuffer(gl.ARRAY_BUFFER,groundBuffer)
 changed=false
}
let groundBuffer,plantVAO
function initGrove(program){
 groundBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING)
 plantVAO=gl.createVertexArray();gl.bindVertexArray(plantVAO)
 grove=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,grove)
 for(const [name,len,offset] of [['pos',3,0],['info',4,12]]){
  const loc=gl.getAttribLocation(program,name)
  gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,len,gl.FLOAT,false,28,offset)
 }
 gl.bindVertexArray(null);grow()
}

function refresh(lo=0,hi=N-1,left=0,right=N-1){
 changed=true
 for(let z=lo;z<=hi;z++)for(let x=left;x<=right;x++){
  const i=z*N+x,h=heights[i],a=i*7
  const dx=heights[i-(x?1:0)]-heights[i+(x<N-1?1:0)],dz=heights[i-(z?N:0)]-heights[i+(z<N-1?N:0)]
  let shade=0
  for(let d=1;d<=min(32,x,z);d++)shade=max(shade,(heights[i-d*N-d]-h)/(d*unit)-.94)
  vertices[a]=x*unit-160;vertices[a+1]=h;vertices[a+2]=z*unit-160
  vertices[a+3]=dx;vertices[a+4]=unit*2;vertices[a+5]=dz
  vertices[a+6]=1-.36*clamp(shade*.62)
 }
 gl.bufferSubData(gl.ARRAY_BUFFER,lo*N*28,vertices.subarray(lo*N*7,(hi+1)*N*7))
}
// Spline through the canyon, with a separate free-swimming offset.
const route=[[126,94,-.71],[80,20,-.33],[63,0,-.11],[48,-3.8,-.38],[25,-12,-.63],[8,-30,-.55],[-11,-43,-.47],[-28,-54,-.59],[-41,-65,-.83],[-55,-66,-.95],[-67,-75,-1.39]]
function sample(t,j){
 const p=clamp(t)*(route.length-1),k=floor(p),u=p-k
 const v=i=>route[clamp(i,0,route.length-1)][j]
 return v(k)+.5*u*(v(k+1)-v(k-1)+u*(2*v(k-1)-5*v(k)+4*v(k+1)-v(k+2)+u*(-v(k-1)+3*v(k)-3*v(k+1)+v(k+2))))
}
const keys=new Set(),offset=[0,0,0],undoStack=[]
let pos=0,goal=0,turn=0,tilt=0,eye,front,right,up,playing=false,editing=false,sign=1,drag=null,hover=null,lastStamp=null
// Explore follows the surface unless diving or flying. Keep the guided rail independent.
let exploring=false,flying=false,auto=false,journey='',stride=0,walkY=0
const held=new Set()
function forward(on){
 auto=on
 $('forward').textContent=on?'Ⅱ  Stop':'↑  Forward'
 $('forward').setAttribute('aria-pressed',on)
}
function startWalk(){
 play(false);goal=pos;keys.clear();held.clear();forward(false)
 exploring=true;flying=false;turn=0;tilt=-.25;stride=0
 eye=[0,bed(0,103)+1.65,103];walkY=eye[1]
 $('dock').hidden=true;$('walk').hidden=false
 $('home').title='Return to trailhead';$('home').setAttribute('aria-label',$('home').title)
 $('fly').setAttribute('aria-pressed',false)
 mode(false);walk(0)
}
function guided(){
 exploring=false;forward(false);keys.clear();held.clear()
 $('walk').hidden=true;$('dock').hidden=false
 $('home').title='Return to the islands';$('home').setAttribute('aria-label',$('home').title)
 travel(0,true);pos=0;camera()
}
function toggleFlight(){
 flying=!flying;$('fly').setAttribute('aria-pressed',flying)
 if(!flying)walkY=Math.max(.34,bed(eye[0],eye[2])+1.65)
}
function walk(dt){
 const down=key=>Number(keys.has('Key'+key)||held.has(key))
 const a=down('D')-down('A'),b=max(down('W'),Number(auto))-down('S'),vertical=down('E')-down('Q')
 tilt=clamp(tilt,-1.52,1.52)
 front=[sin(turn)*cos(tilt),sin(tilt),-cos(turn)*cos(tilt)]
 right=[cos(turn),0,sin(turn)]
 up=[-sin(turn)*sin(tilt),cos(tilt),cos(turn)*sin(tilt)]
 const [x,,z]=eye,h=bed(x,z),swim=!flying&&h< -1.31
 const diving=swim&&(walkY<.22||vertical<0)
 const free=flying||diving
 const along=b*(free?cos(tilt):1)
 const dx=along*sin(turn)+a*cos(turn),dz=-along*cos(turn)+a*sin(turn)
 let step=dt*(flying?15:swim?5.5:h<0?2.35:4.5)/max(1,hypot(a,b))
 if(!free&&step>0){
  const slope=(bed(x+dx*.35,z+dz*.35)-h)/.35
  step/=1+max(0,slope)*.9
 }
 const nx=clamp(x+dx*step,-145,145),nz=clamp(z+dz*step,-145,145)
 const ground=bed(nx,nz),floorY=ground+1.65
 if(free){
  walkY+=dt*(flying?15:6)*(vertical+b*sin(tilt))
  walkY=clamp(walkY,ground+(flying?1.65:1.05),flying?145:.34)
 }else{
  const target=max(.34,floorY)
  walkY=mix(walkY,target,1-exp(-dt*16))
 }
 if(!flying&&floorY>=.34)walkY=max(walkY,ground+1.36)
 const moving=hypot(nx-x,nz-z)
 stride+=moving*3.7
 const bob=reduced.matches?0:swim?.026*sin(timer*1.7):moving&&!flying?.034*sin(stride):0
 eye=[nx,walkY+bob,nz]
 const state=flying?'Flight':walkY<0?'Diving':ground< -1.31?'Swimming':ground<0?'Wading':'Walking'
 if(state!==journey){
  journey=state;$('state').textContent=state
  $('down').disabled=$('up').disabled=!flying&&ground>=-1.31
 }
}
$('forward').onclick=()=>forward(!auto)
$('fly').onclick=toggleFlight
$('guided').onclick=guided
$('explore').onclick=startWalk
for(const [id,key] of [['up','E'],['down','Q']]){
 const el=$(id)
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);held.add(key)}
 el.onlostpointercapture=el.onpointerup=el.onpointercancel=()=>held.delete(key)
 el.onclick=e=>{if(!e.detail){held.add(key);setTimeout(()=>held.delete(key),280)}}
}

function camera(){
 const base=sample(pos,0),z=clamp(base+offset[2],-146,146),x=clamp(axis(base)*smooth(65,25,base)*smooth(-65,-37,base)+offset[0],-146,146)
 const y=max(min(145,sample(pos,1)+offset[1]),bed(x,z)+1.65)
 const yaw=turn+.34*exp(-((pos-.5)**2)/.003)+(axis(base-13)-axis(base))*.046*smooth(60,30,base)*smooth(-57,-32,base)
 const pitch=clamp(sample(pos,2)+tilt,-1.55,1.52)
 eye=[x,y,z]
 front=[sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)]
 right=[cos(yaw),0,sin(yaw)]
 up=[-sin(yaw)*sin(pitch),cos(pitch),cos(yaw)*sin(pitch)]
}
function pick(e){
 const u=(e.clientX-innerWidth*.5)*1.2/innerHeight,v=(innerHeight*.5-e.clientY)*1.2/innerHeight
 const ray=front.map((f,i)=>f+u*right[i]+v*up[i])
 let prev=0
 for(let t=.1;t<380;t+=.32){
  const x=eye[0]+ray[0]*t,z=eye[2]+ray[2]*t
  if(max(abs(x),abs(z))>=160)break
  if(eye[1]+ray[1]*t<=bed(x,z)){
   let a=prev,b=t
   for(let j=0;j<7;j++){
    const m=(a+b)/2
    if(eye[1]+ray[1]*m>bed(eye[0]+ray[0]*m,eye[2]+ray[2]*m))a=m
    else b=m
   }
   return [eye[0]+ray[0]*b,eye[2]+ray[2]*b]
  }
  prev=t
 }
 return null
}
function remember(){
 undoStack.push(heights.slice());if(undoStack.length>15)undoStack.shift()
 $('undo').disabled=false
}
function stamp([x,z],strength){
 const r=+$('size').value/2,ix=(x+160)/unit,iz=(z+160)/unit,s=r/unit+1
 const left=max(0,floor(ix-s)),top=max(0,floor(iz-s)),end=min(N-1,floor(ix+s)),bottom=min(N-1,floor(iz+s))
 for(let j=top;j<=bottom;j++)for(let i=left;i<=end;i++){
  const k=j*N+i,f=smooth(1,0,hypot(ix-i,iz-j)*unit/r)
  heights[k]=clamp(heights[k]+strength*sign*f,-110,130)
 }
 refresh(max(0,top-1),min(N-1,bottom+32),max(0,left-1),min(N-1,end+32))
}
function play(on){
 playing=on
 if(on&&pos>.999){turn=tilt=0;pos=goal=0}
 $('play').innerHTML='<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none">'+(on?'<path d="M5 4h5v16H5zM14 4h5v16h-5z"/>':'<path d="M6 3L21 12 6 21Z"/>')+'</svg>'
 $('play').title=on?'Pause dive':'Play dive'
 $('play').setAttribute('aria-label',$('play').title)
}
function mode(on){
 editing=on;hover=null;if(on)forward(false)
 $('options').hidden=!on;canvas.classList.toggle('edit',on)
 $('look').setAttribute('aria-pressed',!on);$('sculpt').setAttribute('aria-pressed',on)
 $('hint').textContent=on?'Hold to sculpt · Right-drag to look · Session only':matchMedia('(pointer: coarse)').matches?'Drag to look · Slide to dive · Tap the mountain to sculpt':'Drag to look  ·  Scroll to dive  ·  WASD to swim  ·  Q / E down and up'
 if(exploring&&!on)$('hint').textContent=matchMedia('(pointer: coarse)').matches?'Drag to look · Tap Forward to move':'WASD move · Drag to look · Q dive · E rise · F fly'
 if(on){play(false);goal=pos}
}
function travel(t,reset=false){
 play(false);goal=clamp(t);hover=null
 if(reset){offset.fill(0);turn=tilt=0;mode(false)}
}
const stops=[...document.querySelectorAll('nav button')]
stops.forEach((b,i)=>b.onclick=()=>travel(i/4,true))
$('look').onclick=()=>mode(false);$('sculpt').onclick=()=>mode(!editing)
$('home').onclick=()=>exploring?startWalk():travel(0,true)
$('raise').onclick=$('lower').onclick=e=>{
 sign=e.currentTarget.id==='raise'?1:-1
 $('raise').setAttribute('aria-pressed',sign>0);$('lower').setAttribute('aria-pressed',sign<0)
}
$('undo').onclick=()=>{if(undoStack.length){heights.set(undoStack.pop());refresh();$('undo').disabled=!undoStack.length}}
$('reset').onclick=()=>{remember();heights.set(pristine);refresh()}
$('size').oninput=()=>{$('sizeVal').textContent=$('size').value}
$('play').onclick=()=>{mode(false);offset.fill(0);goal=pos;play(!playing)}
$('progress').oninput=e=>{travel(+e.target.value/1000);offset.fill(0);pos=goal}
canvas.onwheel=e=>{e.preventDefault();if(exploring)return;travel(goal+clamp(e.deltaY*(e.deltaMode?15:1)*.00029,-.065,.065))}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,draw:editing&&e.button===0}
 if(drag.draw){hover=pick(e);lastStamp=hover;if(hover){remember();stamp(hover,.4)}else drag=null}
}
canvas.onpointermove=e=>{
 if(drag&&!drag.draw){
  turn-=(e.clientX-drag.x)*.005
  const pitch=exploring?0:sample(pos,2)
  tilt=clamp(tilt+(e.clientY-drag.y)*.005,-1.52-pitch,1.52-pitch)
  drag.x=e.clientX;drag.y=e.clientY
 }else if(editing)hover=pick(e)
}
canvas.onpointerleave=()=>{if(!drag)hover=null}
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{drag=lastStamp=null}
window.onblur=()=>{keys.clear();held.clear();forward(false);drag=null}
window.onkeyup=e=>keys.delete(e.code)
window.onkeydown=e=>{
 if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE'].includes(e.code)&&!e.metaKey&&!e.ctrlKey){if(exploring&&e.code==="KeyS")forward(false);keys.add(e.code);if(playing||goal!==pos)travel(pos);return}
 if(e.target.matches('input,button')&&e.key!=='Escape')return
 if(exploring){
  if(e.code==='KeyF'&&!e.repeat&&!e.metaKey&&!e.ctrlKey)toggleFlight()
  if(e.key==='Escape'){mode(false);forward(false)}
  if(e.key==='Home')startWalk()
  return
 }
 if(e.key===' '){e.preventDefault();$('play').click()}
 if(['ArrowDown','ArrowRight'].includes(e.key))travel(goal+.025)
 if(['ArrowUp','ArrowLeft'].includes(e.key))travel(goal-.025)
 if(e.key==='Escape')mode(false)
 if(e.key==='Home')travel(0,true)
}
let last=0,timer=0,quality=1,slow=0
function frame(now){
 const elapsed=(now-last)/1000,dt=min(.08,elapsed);last=now
 if(elapsed>.044&&elapsed<.3&&++slow>35&&quality>.68){quality*=.83;slow=0}
 if(elapsed<.031)slow=max(0,slow-1)
 const scale=min(devicePixelRatio,Math.sqrt(1700000/(innerWidth*innerHeight)))*quality
 const w=Math.round(innerWidth*scale),h=Math.round(innerHeight*scale)
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
 if(playing){goal=pos=min(1,pos+dt/54);if(pos===1)play(false)}
 else pos+=clamp(goal-pos,-dt*.18,dt*.18)
 if(exploring)walk(dt)
 else camera()
 if(!exploring&&keys.size){
  const axisKey=(a,b)=>Number(keys.has('Key'+a))-Number(keys.has('Key'+b))
  const step=dt*(eye[1]>4?22:8)
  for(let i=0;i<3;i++)offset[i]+=step*(front[i]*axisKey('W','S')+right[i]*axisKey('D','A')+(i===1?axisKey('E','Q'):0))
  camera()
  const base=sample(pos,0)
  offset[0]=eye[0]-axis(base)*smooth(65,25,base)*smooth(-65,-37,base)
  offset[1]=eye[1]-sample(pos,1)
  offset[2]=eye[2]-base
 }
 if(drag?.draw&&hover){
  const count=lastStamp?clamp(Math.ceil(hypot(hover[0]-lastStamp[0],hover[1]-lastStamp[1])/(.2*$('size').value)),1,8):1
  for(let j=1;j<=count;j++)stamp(hover.map((v,i)=>mix(lastStamp?.[i]??v,v,j/count)),dt*11/count)
  lastStamp=hover
 }
 timer+=dt
 gl.uniform1f(U.time,reduced.matches?0:timer)
 gl.uniform1f(U.aspect,w/h)
 for(const [k,v] of Object.entries({eye,front,right,up}))gl.uniform3fv(U[k],v)
 gl.uniform3fv(U.brush,editing&&hover?[...hover,+$('size').value/2]:[0,0,0])
 if(changed&&!drag)grow()
 gl.uniform1i(U.plants,0)
 gl.clear(gl.DEPTH_BUFFER_BIT)
 gl.uniform1i(U.sky,1);gl.drawArrays(gl.TRIANGLES,0,3)
 gl.uniform1i(U.sky,0);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0)
 if(eye[1]>-24){
  gl.bindVertexArray(plantVAO);gl.uniform1i(U.plants,1)
  gl.drawArrays(gl.TRIANGLES,0,plantCount);gl.bindVertexArray(null)
 }
 const pct=Math.round(pos*1000),alt=Math.round(abs(eye[1]))
 if($('progress').value!=pct)$('progress').value=pct
 $('rail').style.setProperty('--p',pct/10+'%')
 const datum=eye[1]<0?'Depth':'Above sea level'
 if($('datum').textContent!==datum)$('datum').textContent=datum
 if($('alt').dataset.val!=alt){$('alt').dataset.val=alt;$('alt').innerHTML=alt+' <span>blocks</span>'}
 stops.forEach((b,i)=>b.classList.toggle('active',i===Math.round(pos*4)))
 requestAnimationFrame(frame)
}
try{setup();startWalk();$('message').hidden=true;frame(performance.now())}
catch(e){$('message').hidden=false;$('message').textContent=e.message;throw e}
