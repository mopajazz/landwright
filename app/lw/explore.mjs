// Studio Explore is a read-only view. The modal owns its input and WebGL lifetime.
export function explore(scene){
 const {w,h,heights,sea,vertical,depth,forest,allowed,paintAlpha,paintColors,paint,painted}=scene
 const dialog=document.createElement('dialog')
 dialog.style.cssText='position:fixed;inset:0;margin:0;padding:0;border:0;max-width:none;max-height:none;width:100%;height:100%;background:#10201e;color:#fff;overflow:hidden;border-radius:0'
 dialog.setAttribute('aria-label','Explore '+scene.name)
 const host=document.createElement('div');dialog.append(host);const root=host.attachShadow({mode:'open'})
 root.innerHTML=markup
 document.body.append(dialog)
 dialog.showModal()
 const $=id=>root.getElementById(id),canvas=$('world'),map=$('overview')
 $('name').textContent=scene.name
 let raf,closed=false
 const controller=new AbortController(),signal=controller.signal
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false})
 function dispose(){
  if(closed)return
  closed=true;cancelAnimationFrame(raf);controller.abort()
  if(dialog.open)dialog.close()
  dialog.remove()
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
 }
 return new Promise((resolve,reject)=>{
 function close(){dispose();resolve()}
 dialog.oncancel=e=>{e.preventDefault();close()}
 $('exit').onclick=close
 canvas.onwebglcontextlost=close
 try{
 if(!gl)throw Error('WebGL 2 is required.')
 const {min,max,sin,cos,abs,hypot,floor,exp}=Math
 const clamp=(n,a=0,b=1)=>min(b,max(a,n)),mix=(a,b,t)=>a+(b-a)*t
 let seed=75431
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const grain=Uint8Array.from({length:65536},()=>rand()*256)
 const water=new Float32Array(w*h),shade=new Float32Array(w*h)
 const at=(x,z)=>clamp(Math.round(z),0,h-1)*w+clamp(Math.round(x),0,w-1)
 const green=i=>forest&&(!allowed||allowed[i])?forest[i]:0
 for(let i=0;i<w*h;i++){
  if(scene.showWater&&(scene.inland||heights[i]<sea)){
   const d=max(depth[i],scene.inland?scene.riverWater[i]-heights[i]:0)
   if(d>.025)water[i]=d
  }
 }
 // Match the diagonal used for each pair of terrain triangles.
 function sample(field,x,z){
  x=clamp(x,0,w-1.00001);z=clamp(z,0,h-1.00001)
  const i=floor(z)*w+floor(x),u=x%1,v=z%1
  return u+v<=1?field[i]*(1-u-v)+field[i+1]*u+field[i+w]*v:
   field[i+w+1]*(u+v-1)+field[i+1]*(1-v)+field[i+w]*(1-u)
 }
 const bed=(x,z)=>(sample(heights,x,z)-sea)*vertical
 const wet=(x,z)=>sample(water,x,z)*vertical
 const slope=i=>hypot(heights[i+1]-heights[i-1],heights[i+w]-heights[i-w])*vertical*.5
 const U={},batches=[],tiles=[]
 let eye,front,right,up,waterY,turn=0,pitch=-.19,fly=false,auto=false,clock=0,last=0
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const keys=new Set()
 function stop(){keys.clear();auto=false;$('go').textContent='Forward';$('go').setAttribute('aria-pressed','false')}
 function place(x,z){
  stop();fly=false;pitch=-.19
  x=clamp(x,.3,w-1.3);z=clamp(z,.3,h-1.3)
  eye=[x,bed(x,z)+max(1.55,wet(x,z)+.34),z]
  let best=-Infinity
  for(let i=0;i<24;i++){
   const a=i*Math.PI/12
   let score=0
   for(const d of [3,7,13,22,38]){
    const X=x+d*sin(a),Z=z-d*cos(a)
    if(X<0||Z<0||X>=w-1||Z>=h-1){score-=5;continue}
    score+=clamp((eye[1]-bed(X,Z))/d,-2,1)+min(1,wet(X,Z))*1.8
   }
   if(score>best){best=score;turn=a}
  }
 }
 function start(){
  let score=-Infinity,spot=scene.center
  for(let z=2;z<h-2;z++)for(let x=2;x<w-2;x++){
   const i=z*w+x
   if(water[i]>.05)continue
   const shore=water[at(x+9,z)]+water[at(x-9,z)]+water[at(x,z+9)]+water[at(x,z-9)]>0
   const s=(shore?3:0)+min(1,green(i))-.06*hypot(x-scene.center[0],z-scene.center[1])-slope(i)
   if(s>score){score=s;spot=[x,z]}
  }
  place(...spot)
 }
const vs=`#version 300 es
precision highp float;
uniform vec3 eye,front,right,up;
uniform float aspect;
uniform bool sky,plants;
uniform float time;
in vec3 pos;
in vec4 coat,placement;
in vec2 zone;
out vec4 pigment;
out vec2 land;
in vec4 info;
out vec3 world;
out vec4 light;
void main(){
 light=info; pigment=coat; land=zone;
 if(sky){
  vec2 q=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
  world=eye+500.*(front+right*q.x*aspect*.6+up*q.y*.6);
  gl_Position=vec4(q,.99999,1.);
 }else{
  world=pos;
  if(plants){
   float angle=dot(placement.xz,vec2(12.39,41.76));
   float c=cos(angle),s=sin(angle);
   world.xz=mat2(c,s,-s,c)*pos.xz;
   world=placement.xyz+world*placement.w;
   world.x+=placement.w*info.w*sin(time*1.35+world.x*.68+world.z*.49);
   light.rgb*=vec3(.91+.14*c,.92+.11*c,.91+.12*s);
   land.x=zone.x+placement.y-world.y;
  }
  vec3 r=world-eye;
  float d=dot(r,front);
  gl_Position=vec4(dot(r,right)/(.6*aspect),dot(r,up)/.6,d*1.0002-.16,d);
 }
}`
const fs=`#version 300 es
precision highp float;
in vec3 world;
in vec4 light;
uniform vec3 eye;
uniform float waterY;
in vec4 pigment;
in vec2 land;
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
 float eY=eye.y-waterY;
 float wY=sky?max(.01,world.y-waterY):-land.x;
 if(sky&&eY<0.)wY=world.y-waterY;
 if(!sky&&wY<0.&&eY>0.)eY=max(.01,eye.y-world.y+wY);
 float dist=length(world-eye),dy=wY-eY;
 float t=clamp(-eY/(abs(dy)<.00001?.00001:dy),0.,1.);
 vec2 surface=mix(eye.xz,world.xz,t);
 float submerged=1.-smoothstep(-.25,.25,eY);
 float waterD=dist*(dy>0.?t:1.-t);
 if(eY<=0.&&wY<=0.)waterD=dist;
 if(eY>=0.&&wY>=0.)waterD=0.;
 vec3 col=air(ray);
 float deep=max(0.,-eY),depth=max(0.,-wY);
 vec3 mist=mix(vec3(.015,.36,.43),vec3(.008,.065,.145),smoothstep(0.,26.,deep));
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
  vec3 base=mix(sand,green,smoothstep(.48,3.2,min(world.y,-land.x)+m*1.6));
  base=mix(base,stone,rock);
  float layers=sin(world.y*14.+m*5.+strata);
  base*=1.-rock*(.16*smoothstep(.74,.99,layers)+.21*smoothstep(.7,.95,grit));
  base=mix(base,pigment.rgb,pigment.a);
  float tide=1.-smoothstep(.0,.42,abs(land.x+.07*grit));
  base*=1.-.21*tide;
  float ripples=sin(world.x*7.+world.z*12.+m*6.);
  base*=1.+.075*ripples*smoothstep(.1,.7,depth)*(1.-rock);
  base*=1.-land.y*(.64-.24*m);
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
  }
 }
 if(waterD>0.){
  vec3 extinction=mix(vec3(.145,.054,.044),vec3(.066,.031,.025),submerged);
  vec3 sea=mix(vec3(.006,.095,.16),vec3(.055,.56,.57),exp(-waterD*.056));
  vec3 haze=mix(sea,mist,submerged);
  col=mix(haze,col,exp(-waterD*extinction));
 }
 if((eY>=0.&&wY<0.)||(eY<0.&&wY>=0.)){
  vec2 wave=waves(surface);
  vec3 norm=normalize(vec3(wave.x*.46,1.,wave.y*.46));
  if(eY>=0.){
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
 if(eY>0.)col=mix(col,air(ray),smoothstep(52.,210.,dist-waterD)*.84);
 color=vec4(col,1.);
}`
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
 for(const k of ['eye','front','right','up','aspect','time','waterY','sky','plants'])U[k]=gl.getUniformLocation(program,k)
 function buffer(data,layout,divisor=0){
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
  const stride=layout.reduce((a,[,n])=>a+n,0)*4
  let offset=0
  for(const [key,n] of layout){
   const loc=gl.getAttribLocation(program,key)
   gl.enableVertexAttribArray(loc)
   gl.vertexAttribPointer(loc,n,gl.FLOAT,false,stride,offset)
   gl.vertexAttribDivisor(loc,divisor)
   offset+=4*n
  }
 }
 // Shared meshes. Each patch stores only the anchors for its visible species.
 const forms=[]
 function form(range){
  const f={range,data:[],anchors:[]}
  forms.push(f)
  return f
 }
 const pine=form(90),rock=form(50),grass=form(22),kelp=form(38),fern=form(26)
 function point(f,a,r,y,t,c,l,wind=0){
  f.data.push(r*cos(a)-t*sin(a),y,r*sin(a)+t*cos(a),c[0]*l,c[1]*l,c[2]*l,wind)
 }
 const bark=[.31,.21,.13],needle=[.22,.39,.22]
 for(let j=0;j<6;j++){
  const a=j*Math.PI/3
  point(pine,a,.038,-.1,0,bark,.57)
  point(pine,a+Math.PI/3,.038,-.1,0,bark,.9)
  point(pine,a,0,.94,0,bark,1.2)
 }
 for(let j=0;j<8;j++)for(let k=0;k<7;k++){
  const a=k*.898+j*2.33,y=.25+j*.091,r=(.98-y)*(.23+.15*rand()),l=.65+j*.074+rand()*.27
  for(const side of [-1,1]){
   point(pine,a,0,y+.135,0,needle,l*1.29,.009)
   point(pine,a,r*.61,y-.045,r*.54*side,needle,l*.53,.012)
   point(pine,a,r,y-.064*rand(),0,needle,l,.019)
  }
 }
 for(let j=0;j<8;j++){
  const a=j*Math.PI/4,b=a+Math.PI/4,c=[.48,.45,.39]
  for(const [angle,y,r] of [[a,-.38,1],[b,-.38,1],[a,.46,.65],[a,.46,.65],[b,-.38,1],[b,.46,.65],[a,.46,.65],[b,.46,.65],[0,.66,.17]])
   point(rock,angle,r*(1+.18*sin(angle*3)),y,0,c,.79+y*.38+.19*cos(a))
 }
 for(const f of [grass,fern,kelp])for(let j=0;j<9;j++){
  const a=j*2.4,r=.12+rand()*.55,y=.36+rand()*.65
  const c=f===grass?[.52,.64,.22]:f===fern?[.26,.52,.19]:[.22,.49,.31]
  if(f===grass){
   for(const side of [-1,1])point(f,a,r,-.14,.072*side,c,.5)
   point(f,a,r*1.55,y,0,c,1.3,.21)
  }else for(let k=0;k<6;k++){
   const vertex=(u,side)=>point(f,a,f===kelp?r*(.2+.3*u):r*u,
    y*(f===kelp?u:sin(u*2.22)*.67)-.06,side*(f===kelp?.045:.14)*(1-u),c,.55+.78*u,.14*u)
   for(const side of [-1,1]){
    vertex(k/6,0);vertex((k+.8)/6,side);vertex((k+1)/6,0)
    if(f===kelp){vertex(k/6,0);vertex(k/6,side);vertex((k+.8)/6,side)}
   }
  }
 }
 const indices=new Uint32Array((w-1)*(h-1)*6)
 let cursor=0
 for(let Z=0;Z<h-1;Z+=16)for(let X=0;X<w-1;X+=16){
  const tile={x:X+8,z:Z+8,offset:cursor*4,groups:[]}
  let lo=Infinity,hi=-Infinity
  for(const f of forms)f.begin=f.anchors.length/5
  for(let z=Z;z<min(Z+16,h-1);z++)for(let x=X;x<min(X+16,w-1);x++){
   const i=z*w+x
   indices.set([i,i+w,i+1,i+1,i+w,i+w+1],cursor);cursor+=6
   for(const j of [i,i+1,i+w,i+w+1]){
    const y=(heights[j]-sea)*vertical
    lo=min(lo,y);hi=max(hi,y)
   }
   if(!x||!z)continue
   const u=x+rand(),v=z+rand(),y=bed(u,v),d=wet(u,v),g=green(i),s=slope(i)
   const put=(f,size)=>f.anchors.push(u,y,v,size,d||-100)
   if(d>.02){
    if(d>1.2&&s<.85&&rand()<.085+.08*sin(u*.53+sin(v)))put(kelp,min(d*.8,.7+rand()*2.7))
    else if(rand()<.12)put(rock,.1+rand()**3*.7)
   }else if(g>.02&&s<1.35&&rand()<g*.29){
    put(pine,2.6+rand()*4.5)
    for(let a=-1;a<=3;a++)for(let b=-1;b<=3;b++){
     const j=at(x+a,z+b)
     shade[j]=max(shade[j],exp(-.42*((a-1)**2+(b-1)**2)))
    }
   }else if(rand()<.045+min(.23,s*.14))put(rock,.08+rand()**3*.85)
   else if(y>.48&&s<.74&&(!painted||paintAlpha[i]<.2)){
    if(g>.1&&rand()<.42)put(fern,.45+rand()*.72)
    else if(rand()<.59)put(grass,.12+.33*rand())
   }
  }
  tile.count=cursor-tile.offset/4;tile.y=(lo+hi)/2+3;tile.radius=hypot(14,(hi-lo)/2+5)
  for(const f of forms){
   const count=f.anchors.length/5-f.begin
   if(count)tile.groups.push({f,count,first:f.begin})
  }
  tiles.push(tile)
 }
 for(const f of forms){
  f.vao=gl.createVertexArray();gl.bindVertexArray(f.vao)
  buffer(f.data,[['pos',3],['info',4]])
  buffer(f.anchors,[['placement',4],['zone',1]],1)
  f.buffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING)
  f.count=f.data.length/7
  f.anchors=null
 }
 gl.bindVertexArray(null)
 const vertices=new Float32Array(w*h*13)
 for(let z=0;z<h;z++)for(let x=0;x<w;x++){
  const i=z*w+x,y=bed(x,z),dx=(bed(x-1,z)-bed(x+1,z))*.5,dz=(bed(x,z-1)-bed(x,z+1))*.5
  const ao=clamp((bed(x-2,z)+bed(x+2,z)+bed(x,z-2)+bed(x,z+2)-4*y)*.052,0,.32)
  vertices.set([x,y,z,dx,1,dz,1-ao,paintColors[i*3]/255,paintColors[i*3+1]/255,paintColors[i*3+2]/255,
   painted?paintAlpha[i]:0,water[i]*vertical||-max(.06,y),shade[i]],13*i)
 }
 buffer(vertices,[['pos',3],['info',4],['coat',4],['zone',2]])
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
 const anchor=gl.getAttribLocation(program,'placement'),zone=gl.getAttribLocation(program,'zone')
 gl.enable(gl.DEPTH_TEST)
 function draw(){
  const aspect=canvas.width/canvas.height
  gl.viewport(0,0,canvas.width,canvas.height)
  gl.clear(gl.DEPTH_BUFFER_BIT)
  gl.uniform3fv(U.eye,eye);gl.uniform3fv(U.front,front);gl.uniform3fv(U.right,right);gl.uniform3fv(U.up,up)
  gl.uniform1f(U.time,reduced.matches?0:clock);gl.uniform1f(U.waterY,waterY);gl.uniform1f(U.aspect,aspect)
  gl.uniform1i(U.sky,1);gl.uniform1i(U.plants,0)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.uniform1i(U.sky,0)
  const visible=[]
  for(const t of tiles){
   const x=t.x-eye[0],y=t.y-eye[1],z=t.z-eye[2],r=t.radius
   const dot=v=>x*v[0]+y*v[1]+z*v[2],d=dot(front)
   if(d< -r||abs(dot(right))>d*aspect*.6+r*hypot(1,aspect*.6)||abs(dot(up))>d*.6+r*1.17)continue
   gl.drawElements(gl.TRIANGLES,t.count,gl.UNSIGNED_INT,t.offset)
   t.distance=hypot(x,y,z)-r;visible.push(t)
  }
  gl.uniform1i(U.plants,1)
  for(const t of visible)for(const {f,count,first} of t.groups){
   if(t.distance>f.range)continue
   gl.bindVertexArray(f.vao);gl.bindBuffer(gl.ARRAY_BUFFER,f.buffer)
   gl.vertexAttribPointer(anchor,4,gl.FLOAT,false,20,first*20)
   gl.vertexAttribPointer(zone,1,gl.FLOAT,false,20,first*20+16)
   gl.drawArraysInstanced(gl.TRIANGLES,0,f.count,count)
  }
  gl.bindVertexArray(null)
 }
 const chart=document.createElement('canvas')
 chart.width=map.width=w;chart.height=map.height=h
 const ctx=chart.getContext('2d'),mc=map.getContext('2d'),pixels=ctx.createImageData(w,h)
 for(let i=0;i<w*h;i++){
  const v=clamp(water[i]/28),t=green(i),l=clamp(.85+(heights[i]-sea)/140+((heights[i+1]??heights[i])-heights[i])*.06,.42,1.65)
  pixels.data.set(water[i]?[78-64*v,185-126*v,185-105*v,255]:[(170-115*t)*l,(174-78*t)*l,(111-43*t)*l,255],4*i)
 }
 ctx.putImageData(pixels,0,0)
 function marker(){
  mc.drawImage(chart,0,0);mc.save();mc.translate(eye[0],eye[2]);mc.rotate(turn)
  mc.scale(w/150,w/150);mc.beginPath();mc.moveTo(0,-9);mc.lineTo(6,7);mc.lineTo(0,4);mc.lineTo(-6,7);mc.closePath()
  mc.strokeStyle='#152421';mc.lineWidth=3;mc.stroke();mc.fillStyle='white';mc.fill();mc.restore()
 }
 map.onclick=e=>{
  const r=map.getBoundingClientRect()
  place((e.clientX-r.left)*w/r.width,(e.clientY-r.top)*h/r.height)
 }
 let drag
 canvas.onpointerdown=e=>{drag=e;canvas.setPointerCapture(e.pointerId)}
 canvas.onlostpointercapture=()=>{drag=null}
 canvas.onpointermove=e=>{
  if(drag?.pointerId!==e.pointerId)return
  turn+=(e.clientX-drag.clientX)*.005;pitch=clamp(pitch-(e.clientY-drag.clientY)*.005,-1.52,1.52);drag=e
 }
 $('fly').onclick=()=>{fly=!fly}
 $('go').onclick=()=>{
  auto=!auto;$('go').textContent=auto?'Stop':'Forward';$('go').setAttribute('aria-pressed',auto)
 }
 for(const b of root.querySelectorAll('[data-key]')){
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.key)}
  b.onlostpointercapture=()=>keys.delete(b.dataset.key)
  b.onclick=e=>{if(!e.detail){keys.add(b.dataset.key);setTimeout(()=>keys.delete(b.dataset.key),200)}}
 }
 for(const event of ['keydown','keyup'])window.addEventListener(event,e=>{
  e.stopPropagation()
  if(e.metaKey||e.ctrlKey||e.altKey)return
  if(!['KeyW','KeyA','KeyS','KeyD','KeyE','KeyQ','KeyF','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Escape'].includes(e.code))return
  e.preventDefault()
  if(event==='keyup'){keys.delete(e.code);return}
  if(e.code==='Escape')return close()
  if(e.code==='KeyF'&&!e.repeat)fly=!fly
  if(e.code==='KeyS')stop()
  keys.add(e.code)
 },{capture:true,signal})
 window.addEventListener('blur',stop,{signal})
 const held=k=>Number(keys.has(k))
 let state='',res=1,elapsed=0,frames=0
 function frame(time){
  if(closed)return
  const dt=min(.08,(time-(last||time))/1000)
  elapsed+=dt;frames++;clock+=dt;last=time
  if(elapsed>1.5){
   if(frames/elapsed<28)res=max(.55,res*.84)
   else if(frames/elapsed>54)res=min(1,res*1.05)
   elapsed=frames=0
  }
  const width=canvas.clientWidth,height=canvas.clientHeight,scale=min(devicePixelRatio,Math.sqrt(1350000/max(1,width*height)))*res
  if(canvas.width!==floor(width*scale)||canvas.height!==floor(height*scale)){
   canvas.width=max(1,floor(width*scale));canvas.height=max(1,floor(height*scale))
  }
  turn+=(held('ArrowRight')-held('ArrowLeft'))*dt*1.65
  pitch=clamp(pitch+(held('ArrowUp')-held('ArrowDown'))*dt*1.3,-1.52,1.52)
  front=[sin(turn)*cos(pitch),sin(pitch),-cos(turn)*cos(pitch)]
  right=[cos(turn),0,sin(turn)]
  up=[-sin(turn)*sin(pitch),cos(pitch),cos(turn)*sin(pitch)]
  const a=held('KeyD')-held('KeyA'),b=max(held('KeyW'),Number(auto))-held('KeyS'),lift=held('KeyE')-held('KeyQ')
  const [x,y,z]=eye,d=wet(x,z),floorY=bed(x,z)
  const dive=!fly&&d>1.22&&(lift<0||y<floorY+d+.22)
  const free=fly||dive,step=dt*(fly?22:d>1.22?5:d>.05?2.6:4.6)/max(1,hypot(a,b))
  const nx=clamp(x+step*(a*right[0]+b*(free?front[0]:sin(turn))),.1,w-1.1)
  const nz=clamp(z+step*(a*right[2]+b*(free?front[2]:-cos(turn))),.1,h-1.1)
  const ground=bed(nx,nz),depthHere=wet(nx,nz),surface=ground+depthHere
  const target=max(ground+1.55,surface+.34)
  waterY=depthHere>.01?surface:min(0,ground)
  const ny=fly?max(target,min(420,y+dt*17*(lift+b*front[1]))):
   dive&&depthHere>1.22?clamp(y+dt*5*(lift+b*front[1]),ground+.72,surface+.34):
   max(ground+1.32,surface+.26,mix(y,target,1-exp(-dt*14)))
  eye=[nx,ny,nz]
  const mode=fly?'Flying':ny<waterY?'Diving':depthHere>1.22?'Swimming':depthHere>.03?'Wading':'Walking'
  const label=mode+(mode==='Diving'?' · '+Math.round((waterY-ny)/vertical)+' blocks deep':'')
  if(label!==state){
   $('state').textContent=state=label
   $('fly').setAttribute('aria-pressed',fly);$('fly').textContent=fly?'Land':'Fly'
   $('up').disabled=$('down').disabled=!fly&&depthHere<=1.22
  }
  marker();draw()
  raf=requestAnimationFrame(frame)
 }
 start();frame(performance.now())
 }catch(e){dispose();reject(e)}
 })
}
const markup=`<style>
:host{font:15px system-ui;color:#f7f9ef}
#world{position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none}
#world:active{cursor:grabbing}
header,footer{position:absolute;display:flex;align-items:center;gap:10px;padding:8px;background:#14251ee6;border:1px solid #dceac450;border-radius:15px;box-shadow:0 4px 20px #0002}
header{top:18px;left:18px;padding-left:18px}
footer{bottom:22px;left:50%;transform:translateX(-50%);white-space:nowrap}
#name{max-width:35vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#state{color:#d3eaaa;font-weight:600;padding:0 9px}
#overview{position:absolute;right:18px;top:18px;width:min(22vw,162px);max-height:32vh;cursor:crosshair;border:2px solid #fff9;border-radius:12px}
button{background:#ffffff09;color:inherit;border:1px solid #b2c39999;border-radius:9px;font:inherit;padding:10px 14px;cursor:pointer;touch-action:none;user-select:none}
button:disabled{opacity:.4;cursor:default}
button:enabled:hover,button[aria-pressed=true]{background:#cde6a0;color:#17231c}
aside{position:absolute;bottom:98px;left:50%;transform:translateX(-50%);background:#11201ac9;border-radius:9px;padding:7px 14px;white-space:nowrap;font-size:13px}
@media(max-width:700px){aside{display:none}footer{gap:4px;flex-wrap:wrap;justify-content:center;width:max-content;max-width:91vw}button{padding:10px;font-size:14px}#name{max-width:24vw}#state{width:100%;text-align:center}}
</style>
<canvas id="world" aria-label="Explore terrain"></canvas>
<header><strong id="name"></strong><button id="exit">Back to Studio</button></header>
<canvas id="overview" title="Click to move here" aria-label="Choose a new location"></canvas>
<aside>Drag or use arrows to look · WASD to move · Click the map to travel · Esc to exit</aside>
<footer><span id="state"></span><button id="go" aria-pressed="false">Forward</button><button id="down" data-key="KeyQ">↓ Q</button><button id="up" data-key="KeyE">↑ E</button><button id="fly" title="Toggle flight (F)">Fly</button></footer>`
