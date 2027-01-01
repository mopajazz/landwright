import {canvasShape,dims} from 'lw/grid.mjs'
import {normalizeProject} from 'lw/editor.mjs'
import {MATERIAL_IDS,encodeProjectMaterials,loadProjectMaterials} from 'lw/material-paint.mjs'
import {encodeCharacter,decodeCharacter} from 'lw/material-character.mjs'
import {EARTHEN_MATERIALS} from 'lw/earthen.mjs'
const K=MATERIAL_IDS.length
const rgb=Object.fromEntries(EARTHEN_MATERIALS.map(m=>[m.id,m.color]))
function coats(i,p,base,alpha,extra){
 return [p[i]+alpha[i]*16777216,base[i],...(extra.get(i)||[])]
}
export function fromStudio(raw){
 const size={w:raw?.width??raw?.size,h:raw?.height??raw?.size}
 if(!Number.isInteger(size.w)||!Number.isInteger(size.h)||!canvasShape(size))
  throw Error('This map is a size only Studio can open.')
 const src=normalizeProject(raw)
 const weights=loadProjectMaterials(src.surfaceMaterials,size,src.version)
 const character=decodeCharacter(src.surfaceCharacter,size)
 return {src,raw,weights,character,...landscapeCoats(src,weights,character),h:Float32Array.from(src.heights)}
}
export function landscapeCoats(src,weights,character){
 const L=src.paint.length,p=new Float32Array(L),base=new Uint32Array(L),alpha=new Uint8Array(L).fill(255),extra=new Map()
 for(let i=0;i<L;i++){
  if(!src.paintAlpha[i])continue
  const parts=[]
  for(let k=0;k<K;k++){
   const w=weights[i*K+k]
   if(w)parts.push(w*16777216+256*MATERIAL_IDS[k]+character[i])
  }
  if(!parts.length&&rgb[src.paint[i]])parts.push(Math.round(src.paintAlpha[i]*255)*16777216+256*src.paint[i]+character[i])
  if(!parts.length)continue
  parts.sort((a,b)=>b-a)
  p[i]=parts[0]&65535;alpha[i]=parts[0]>>>24;base[i]=parts[1]||0
  if(parts.length>2)extra.set(i,parts.slice(2))
 }
 return {p,base,alpha,extra}
}
export function toStudio({name,bed,paint,base,alpha,extra,forest,source,size=256,sea=62,floor=20,ceiling=190}){
 const old=source?.src,{w:width,h:height}=dims(size),L=width*height
 // Keep routes, water sources, drawings, layer flags and untouched surface bytes.
 const out={...source?.raw,version:11,width,height,size:width,name,sea,floor,ceiling,
  heights:Array.from(bed,(h,i)=>source&&h===source.h[i]?old.heights[i]:h),
  paint:old?.paint.slice()??Array(L).fill(0),paintColors:old?.paintColors.slice()??Array(L*3).fill(0),
  paintAlpha:old?.paintAlpha.slice()??Array(L).fill(0),forest:old?.forest.slice()??Array(L).fill(0)}
 const weights=source?.weights.slice()??new Uint8Array(L*K)
 const character=source?.character.slice()??new Uint8Array(L).fill(128)
 for(let i=0;i<L;i++){
  if(source&&paint[i]===source.p[i]&&base[i]===source.base[i]&&alpha[i]===source.alpha[i]&&extra.get(i)===source.extra.get(i))continue
  const color=[0,0,0]
  let sum=0,id=0
  weights.fill(0,i*K,i*K+K)
  for(const coat of coats(i,paint,base,alpha,extra)){
   const m=(coat>>>8)&255,w=Math.min(255-sum,coat>>>24)
   if(!rgb[m]||!w)continue
   if(!id){id=m;character[i]=coat&255}
   weights[i*K+MATERIAL_IDS.indexOf(m)]+=w
   for(let j=0;j<3;j++)color[j]+=w*rgb[m][j]
   sum+=w
  }
  out.paint[i]=id;out.paintAlpha[i]=sum/255
  for(let j=0;j<3;j++)out.paintColors[3*i+j]=Math.round(color[j]/(sum||1))
  out.forest[i]=Math.max(0,Math.min(1,forest[i]))
 }
 out.surfaceMaterials=encodeProjectMaterials(weights,out.paint).surfaceMaterials
 out.surfaceCharacter=encodeCharacter(character)
 normalizeProject(out)
 return out
}
