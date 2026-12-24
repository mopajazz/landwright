import {meshBlocks} from 'lw/terrain-mesh.mjs';
import {dims, origin} from 'lw/grid.mjs';
import {terrainDetailGLSL} from 'lw/terrain-detail.mjs';
import {sampleTerrain,terrainScale,verticalScale} from 'lw/terrain3d.mjs';
import {createLandmarkAtlas,ATLAS_TYPES} from 'lw/landmarks.mjs';
const vertex=`
attribute vec3 a_position;
attribute float a_height;
attribute vec2 a_uv;
attribute vec2 a_offset;
attribute float a_alpha;
uniform vec2 u_size;
uniform vec2 u_pan;
uniform vec2 u_angle;
uniform float u_scale;
uniform vec2 u_center;
uniform float u_vscale;
uniform float u_sprite;
varying vec2 v_uv;
varying float v_alpha;
varying float v_depth;
void main(){
 float c=cos(u_angle.x),s=sin(u_angle.x),sp=sin(u_angle.y),cp=cos(u_angle.y);
 vec2 p=a_position.xy-u_center;float rx=p.x*c-p.y*s,ry=p.x*s+p.y*c;
 float elevation=(a_position.z+a_height-62.0)*u_vscale;
 vec2 screen=vec2(u_size.x*.5+rx*u_scale,u_size.y*.57+(ry*sp-elevation*cp)*u_scale)+u_pan+a_offset*u_scale;
 float depth=ry*cp+elevation*sp+u_sprite*2.0;
 gl_Position=vec4(screen.x/u_size.x*2.0-1.0,1.0-screen.y/u_size.y*2.0,-depth/1024.0,1.0);
 v_uv=a_uv;v_alpha=a_alpha;v_depth=ry;
}`;
const fragment=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_texture;
uniform sampler2D u_ocean;
uniform sampler2D u_decals;
uniform float u_showDecals;
uniform float u_showOcean;
uniform float u_sprite;
uniform float u_span;
varying vec2 v_uv;
varying float v_alpha;
varying float v_depth;
${terrainDetailGLSL}
void main(){
 vec4 c=texture2D(u_texture,v_uv);
 float wet=0.0;
 if(u_showOcean>0.5){
  vec4 ocean=texture2D(u_ocean,v_uv);
  wet=ocean.a;
  c.rgb=mix(c.rgb,ocean.rgb,wet);
 }
 if(u_sprite<.5&&u_detailAmount>0.0){
  float variation=terrainDetail(v_uv,wet);
  c.rgb=variation<0.0?c.rgb*(1.0+variation):mix(c.rgb,vec3(1.0,.95,.82),variation);
  if(u_lighting>.5){
   float height=localHeight(v_uv);
   float depth=smoothstep(-.48,.16,-v_depth/u_span);
   float haze=depth*(.04+.10*exp(-max(0.0,height-48.0)/55.0));
   c.rgb=mix(c.rgb,vec3(.47,.56,.56),haze*u_detailAmount);
  }
 }
 if(u_showDecals>0.5){
  vec4 decal=texture2D(u_decals,v_uv);
  c.rgb=c.rgb*(1.0-decal.a)+decal.rgb;
 }
 c.a*=v_alpha;
 if(c.a<.005)discard;
 gl_FragColor=c;
}
`;
export function createGPUTerrain(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false});
 if(!gl)return null;
 function shader(type,source){let s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){let e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e);}return s;}
 const program=gl.createProgram(),vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const attrs=['position','uv','offset','alpha','height'].map(name=>gl.getAttribLocation(program,'a_'+name));
 const uniforms=Object.fromEntries(['size','pan','angle','scale','sprite','texture','center','ocean','showOcean','decals','showDecals','detail','cells','origin','span','detailAmount','lighting','vscale'].map(name=>[name,gl.getUniformLocation(program,'u_'+name)]));
 const terrain=gl.createBuffer(),elevations=gl.createBuffer(),indices=gl.createBuffer(),sprites=gl.createBuffer();
 const uintIndices=gl.getExtension('OES_element_index_uint');
 let n=0,gh=0,hills=0,from={x:0,y:0},meshKey='',indexType,surfaceSize=0,decalsSize=0,detailSize='';
 // The mesh in blocks. One that is level, like open sea, is drawn as a single sheet.
 let blocks=[];
 const level=(a,{x0,y0,x1,y1})=>{const z=a[y0*n+x0];for(let y=y0;y<=y1;y++)for(let i=y*n+x0,end=y*n+x1;i<=end;i++)if(Math.abs(a[i]-z)>.001)return false;return true;};
 // Neighbouring ranges go in one call.
 function drawBlocks(){
  let start=0,count=0;
  const flush=()=>{if(count)gl.drawElements(gl.TRIANGLES,count,indexType,start*(indexType===gl.UNSIGNED_INT?4:2));count=0;};
  const add=(from,size)=>{if(count&&start+count===from)count+=size;else{flush();start=from;count=size;}};
  for(const b of blocks)if(!b.flat)add(b.start,b.count);
  for(const b of blocks)if(b.flat)add(b.sheet,b.sheetCount);
  flush();
 }
 function mesh(size){({w:n,h:gh}=dims(size));meshKey=n+'x'+gh;
 const made=meshBlocks(n,gh);blocks=made.blocks;indexType=made.index instanceof Uint32Array?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;
 const vertices=new Float32Array(n*gh*8);
 for(let y=0;y<gh;y++)for(let x=0;x<n;x++){let i=(y*n+x)*8;vertices[i]=x;vertices[i+1]=y;vertices[i+3]=(x+.5)/n;vertices[i+4]=(y+.5)/gh;vertices[i+7]=1;}
 gl.bindBuffer(gl.ARRAY_BUFFER,terrain);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,made.index,gl.STATIC_DRAW);}
 function texture(){let t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;}
 const surface=texture(),ocean=texture(),decals=texture(),detail=texture(),atlas=texture(),sheet=createLandmarkAtlas();gl.bindTexture(gl.TEXTURE_2D,atlas);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
 let detailEnabled=false;
 let oceanSize='',showOcean=false,showDecals=false;
 let marks=[],spriteData=new Float32Array(0),lastYaw=NaN,lastPitch=NaN;
 function bind(buffer){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);for(let [i,[size,offset]] of [[3,0],[2,12],[2,20],[1,28]].entries()){gl.enableVertexAttribArray(attrs[i]);gl.vertexAttribPointer(attrs[i],size,gl.FLOAT,false,32,offset);}}
 return {
  supportsSize(size){const{w,h}=dims(size);return w*h<=65536||!!uintIndices;},
  update(heights,upload,newMarks,size=Math.round(Math.sqrt(heights.length))){
   const {w:sw,h:sh}=dims(size),resized=meshKey!==sw+'x'+sh;
   if(resized)mesh(size);
   hills=size.hills??Math.max(n,gh);from=origin(size);
   for(const block of blocks)block.flat=level(heights,block);
   gl.bindBuffer(gl.ARRAY_BUFFER,elevations);
   if(resized)gl.bufferData(gl.ARRAY_BUFFER,heights,gl.DYNAMIC_DRAW);
   else gl.bufferSubData(gl.ARRAY_BUFFER,0,heights);
   if(upload){
    const {image,x,y}=upload;
    gl.bindTexture(gl.TEXTURE_2D,surface);
    if(x!==undefined||surfaceSize===image.width+'x'+image.height)gl.texSubImage2D(gl.TEXTURE_2D,0,x??0,y??0,gl.RGBA,gl.UNSIGNED_BYTE,image);
    else{
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
     surfaceSize=image.width+'x'+image.height;
    }
   }
   marks=newMarks.map(m=>({m,z:sampleTerrain(m.x,m.y,heights,0,false,{w:n,h:gh}),depth:0}));spriteData=new Float32Array(marks.length*6*8);lastYaw=NaN;lastPitch=NaN;
  },
  updateDecals(image) {
   showDecals=!!image;
   if (!image) return;
   gl.activeTexture(gl.TEXTURE2);
   gl.bindTexture(gl.TEXTURE_2D,decals);
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   if(decalsSize===image.width+'x'+image.height)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,image);
   else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);decalsSize=image.width+'x'+image.height;}
   gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   gl.activeTexture(gl.TEXTURE0);
  },
  updateOcean(size, rgba) {
   showOcean = !!rgba;
   const {w, h} = dims(size), key = w + 'x' + h;
   gl.activeTexture(gl.TEXTURE1);
   gl.bindTexture(gl.TEXTURE_2D, ocean);
   if (key !== oceanSize) {
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    oceanSize = key;
   } else if (rgba) {
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
   }
   gl.activeTexture(gl.TEXTURE0);
  },
  updateDetail(size,pixels){
   detailEnabled=!!pixels;
   if(!pixels)return;
   gl.activeTexture(gl.TEXTURE3);
   gl.bindTexture(gl.TEXTURE_2D,detail);
   const {w,h}=dims(size),key=w+'x'+h;
   if(detailSize===key)gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);detailSize=key;}
   gl.activeTexture(gl.TEXTURE0);
  },
  // The sea's colour lies behind it all, so the edge of the ground does not show.
  draw(w,h,camera,shade,[r,g,b]=[0,0,0]){
   gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(r/255,g/255,b/255,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.depthMask(true);gl.useProgram(program);
   const scale=terrainScale(w,h,camera);
   gl.uniform1i(uniforms.detail,3);
   gl.uniform2f(uniforms.cells,n,gh);gl.uniform2f(uniforms.origin,from.x,from.y);gl.uniform1f(uniforms.span,hills);
   gl.uniform1f(uniforms.detailAmount,detailEnabled?Math.min(1,Math.max(0,(scale-2.8)/3)):0);
   gl.uniform1f(uniforms.lighting,shade?1:0);
   gl.uniform2f(uniforms.center,n/2,gh/2);gl.uniform1f(uniforms.vscale,verticalScale({w:n,h:gh,hills}));gl.uniform2f(uniforms.size,w,h);gl.uniform2f(uniforms.pan,camera.panX||0,camera.panY||0);gl.uniform2f(uniforms.angle,camera.yaw,camera.pitch);gl.uniform1f(uniforms.scale,terrainScale(w,h,camera));gl.uniform1i(uniforms.texture,0);gl.uniform1i(uniforms.ocean,1);gl.uniform1i(uniforms.decals,2);gl.uniform1f(uniforms.showDecals,showDecals?1:0);gl.uniform1f(uniforms.showOcean,showOcean?1:0);gl.uniform1f(uniforms.sprite,0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,surface);bind(terrain);gl.bindBuffer(gl.ARRAY_BUFFER,elevations);gl.enableVertexAttribArray(attrs[4]);gl.vertexAttribPointer(attrs[4],1,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);drawBlocks();
   if(marks.length){
    if(camera.yaw!==lastYaw||camera.pitch!==lastPitch){let c=Math.cos(camera.yaw),s=Math.sin(camera.yaw),cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch);for(let item of marks)item.depth=((item.m.x-n/2)*s+(item.m.y-gh/2)*c)*cp+(item.z-62)*verticalScale({w:n,h:gh,hills})*sp;marks.sort((a,b)=>a.depth-b.depth);let offset=0;for(let {m,z} of marks){let kind=ATLAS_TYPES.indexOf(m.type),half=m.size*32/44;for(let [x,y] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){spriteData.set([m.x,m.y,z+1,(kind+(x+1)/2)/ATLAS_TYPES.length,(y+1)/2,x*half,y*half,m.opacity??1],offset);offset+=8;}}gl.bindBuffer(gl.ARRAY_BUFFER,sprites);gl.bufferData(gl.ARRAY_BUFFER,spriteData,gl.DYNAMIC_DRAW);lastYaw=camera.yaw;lastPitch=camera.pitch;}
    gl.uniform1f(uniforms.sprite,1);gl.uniform1f(uniforms.showOcean,0);gl.uniform1f(uniforms.showDecals,0);gl.disableVertexAttribArray(attrs[4]);gl.bindTexture(gl.TEXTURE_2D,atlas);bind(sprites);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.drawArrays(gl.TRIANGLES,0,marks.length*6);gl.depthMask(true);
   }
  },
  get hasDecals(){return showDecals;},
  get triangleCount(){return blocks.reduce((sum,b)=>sum+((b.flat?b.sheetCount:b.count)/3),0);}
 };
}
