// Studio's trees in 3D: each one a picture of its crown that stands on the
// ground, faces the camera and is lit by the same sun. Needs WebGL 2; without it
// the crowns are drawn on the ground instead (see composeSurface in app.mjs).
import {FIR_FOOT} from 'lw/pocket-crowns.mjs';
import {SUN, TREE, FIR, SHRUB} from 'lw/pocket-forest.mjs';
import {LEAVES} from 'lw/studio-woods.mjs';
const vec = c => `vec3(${c.map(v => v.toFixed(3)).join()})`, leaf = kind => `mix(${LEAVES[kind].map(vec).join()},looks.z)`;
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 a_spot; // x, y, size, height of the root
layout(location=1) in uvec4 a_look; // picture (+128: mirrored), kind, tint, how deep in the wood
layout(location=2) in float a_day;
uniform vec2 u_size,u_pan,u_center,u_cells;
uniform vec4 u_view; // cos and sin of the turn, sin and cos of the tilt
uniform float u_scale,u_vscale,u_haze;
out vec2 at;
flat out vec4 looks;
flat out vec3 air; // light, haze, and a number of its own
flat out int kind;
void main(){
 kind=int(a_look.y);
 at=vec2(gl_VertexID&1,gl_VertexID>>1);
 if(kind==${FIR})at.x=mix(.12,.88,at.x);
 looks=vec4(float(a_look.x&127u),float(a_look.x>>7u),vec2(a_look.zw)/255.);
 // How far the picture stands above its root on screen, and how far its face is
 // in front of it. Looking down shortens a fir; a bush is a dome sunk in the ground.
 vec2 o=at-.5;
 float up=.47*u_view.w,front=.47*u_view.z;
 if(kind==${FIR}){
  float tall=max(.64,(.98*u_view.w+.28*u_view.z)/.857);
  o.y*=tall;up=${(FIR_FOOT - .5).toFixed(3)}*tall;front=max(.40*u_view.z,.30*u_view.w);
 }
 if(kind==${SHRUB}){
  o*=vec2(1.2,.95);
  if(o.y>0.)o.y*=u_view.z;
  up=.02*u_view.w;front=.45;
 }
 vec2 p=a_spot.xy-u_center,q=vec2(p.x*u_view.x-p.y*u_view.y,p.x*u_view.y+p.y*u_view.x);
 float z=(a_spot.w-62.)*u_vscale;
 vec2 screen=vec2(u_size.x*.5,u_size.y*.57)+u_pan+(vec2(q.x,q.y*u_view.z-z*u_view.w)+a_spot.z*vec2(o.x,o.y-up))*u_scale;
 gl_Position=vec4(screen.x/u_size.x*2.-1.,1.-screen.y/u_size.y*2.,-(q.y*u_view.w+z*u_view.z+a_spot.z*front)/1024.,1.);
 float far=smoothstep(-.48,.16,-q.y/max(u_cells.x,u_cells.y));
 air=vec3(a_day,far*(.04+.10*exp(-max(0.,a_spot.w-48.)/55.))*u_haze,fract(a_spot.x*7.13+a_spot.y*3.71));
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 at;
flat in vec4 looks;
flat in vec3 air;
flat in int kind;
uniform highp sampler2DArray u_crowns;
uniform vec3 u_sun; // towards the sun, as the camera sees it
uniform bool u_smooth;
out vec4 color;
float hash(vec2 p){vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
float n(vec2 p){vec2 c=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(c),hash(c+vec2(1,0)),f.x),mix(hash(c+vec2(0,1)),hash(c+vec2(1)),f.x),f.y);}
void main(){
 // Up close a crown gets the single leaves its picture has no room for.
 float near=1.-smoothstep(.30,1.,fwidth(at.y)*128.);
 vec3 bits=vec3(0.);
 if(near>0.){vec2 g=at*58.+air.z*90.;bits=near*(vec3(n(g),n(g+31.),n(at*131.+air.z*40.))-.5);}
 vec2 uv=at+bits.xy*(kind==${FIR}?.012:.030);
 vec4 crown=texture(u_crowns,vec3(looks.y>.5?1.-uv.x:uv.x,uv.y,looks.x));
 float alpha=smoothstep(.18,.72,crown.a+.7*bits.z*crown.a);
 if(alpha<(u_smooth?.01:.5))discard;
 vec3 shape=crown.rgb/max(.004,crown.a);
 vec2 face=shape.rg*2.-1.;
 if(looks.y>.5)face.x=-face.x;
 float lit=max(0.,(dot(vec3(face,sqrt(max(0.,1.-dot(face,face)))),u_sun)+.32)/1.32)*(1.+.7*bits.x+.95*bits.z);
 vec3 leaves=kind==${FIR}?${leaf(FIR)}:kind==${SHRUB}?${leaf(SHRUB)}:${leaf(TREE)};
 // Low branches stand in the shade of the wood around them.
 vec3 col=leaves*(.30+.85*shape.b)*(.50+1.25*lit)*(1.-smoothstep(.30,.95,at.y)*(.18+.26*looks.w))*(.24+.86*air.x*.92);
 col+=vec3(.018,.034,.036)*(1.-lit);
 color=vec4(mix(col,vec3(.47,.56,.56),air.y),u_smooth?alpha:1.);
}`;
export function createGPUWoods(gl) {
  if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader); gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  const place = Object.fromEntries(['size', 'pan', 'center', 'cells', 'view', 'scale', 'vscale', 'haze', 'crowns', 'sun', 'smooth'].map(name => [name, gl.getUniformLocation(program, 'u_' + name)]));
  const spots = gl.createBuffer(), state = gl.createVertexArray(), smooth = gl.getParameter(gl.SAMPLES) > 1;
  gl.bindVertexArray(state); gl.bindBuffer(gl.ARRAY_BUFFER, spots);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribIPointer(1, 4, gl.UNSIGNED_BYTE, 24, 16); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 24, 20);
  for (const k of [0, 1, 2]) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); }
  gl.bindVertexArray(null);
  let texture = null, count = 0;
  return {
    // The trees that stand on the map now, or null for none.
    set(trees, crowns) {
      count = trees?.count ?? 0;
      if (!count) return;
      gl.activeTexture(gl.TEXTURE4);
      if (!texture) {
        texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
        gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, crowns.side, crowns.side, crowns.count, 0, gl.RGBA, gl.UNSIGNED_BYTE, crowns.pixels);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, axis, gl.CLAMP_TO_EDGE);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindBuffer(gl.ARRAY_BUFFER, spots); gl.bufferData(gl.ARRAY_BUFFER, trees.data, gl.DYNAMIC_DRAW);
    },
    draw({w, h, camera, scale, vscale, n, rows, haze}) {
      if (!count) return;
      const c = Math.cos(camera.yaw), s = Math.sin(camera.yaw), sp = Math.sin(camera.pitch), cp = Math.cos(camera.pitch), long = Math.hypot(...SUN);
      const east = SUN[0] * c - SUN[1] * s, near = SUN[0] * s + SUN[1] * c;
      gl.useProgram(program);
      gl.uniform2f(place.size, w, h); gl.uniform2f(place.pan, camera.panX || 0, camera.panY || 0); gl.uniform2f(place.center, n / 2, rows / 2); gl.uniform2f(place.cells, n, rows);
      gl.uniform4f(place.view, c, s, sp, cp); gl.uniform1f(place.scale, scale); gl.uniform1f(place.vscale, vscale); gl.uniform1f(place.haze, haze);
      gl.uniform1i(place.crowns, 4); gl.uniform1i(place.smooth, smooth ? 1 : 0);
      gl.uniform3f(place.sun, east / long, (SUN[2] * cp - near * sp) / long, (near * cp + SUN[2] * sp) / long);
      gl.bindVertexArray(state);
      // Soft edges come from the samples of a dot. Where there is ground behind
      // a tree the picture stays solid.
      if (smooth) { gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ZERO, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      if (smooth) { gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.BLEND); }
      gl.bindVertexArray(null);
    }
  };
}
