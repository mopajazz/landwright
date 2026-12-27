// Reads maps as Pocket used to save them: one text for the whole of a square
// map, 256 points wide. Nothing is saved this way any more.
const L=256*256
// What the materials of the very first maps are called now.
const FIRST=[0,4*256+240,3*256+128,384,256,320,447,511]
function unpack(s){
 const data=atob(s.cells)
 if(data.length!==5*L)throw Error('Incomplete world')
 const h=new Float32Array(L),p=new Float32Array(L),base=new Uint32Array(L),alpha=new Uint8Array(L).fill(255)
 for(let i=0,j=0;i<L;i++,j+=5){
  h[i]=(data.charCodeAt(j)+256*data.charCodeAt(j+1))/100
  p[i]=data.charCodeAt(j+2)+256*data.charCodeAt(j+3)+65536*data.charCodeAt(j+4)
 }
 const coats=atob(s.coats||'')
 if(coats.length%7)throw Error('Incomplete paint layers')
 for(let j=0;j<coats.length;j+=7){
  const i=coats.charCodeAt(j)+256*coats.charCodeAt(j+1)
  alpha[i]=coats.charCodeAt(j+2)
  base[i]=(coats.charCodeAt(j+3)|coats.charCodeAt(j+4)<<8|coats.charCodeAt(j+5)<<16|coats.charCodeAt(j+6)<<24)>>>0
 }
 return {h,p,base,alpha,extra:new Map(s.extra||[]),bare:s.bare}
}
// Returns the ground of map `id`, or null if this is no map. Bare maps are those
// where no woods grow by themselves.
export function readEarlier(text,id){
 try{
  const s=JSON.parse(text)
  if(s.v===3){const map=unpack(s);map.bare??=id===1||id===2;return map}
  if(s.h?.length!==L||s.p?.length!==L)return null
  return {
   h:Float32Array.from(s.h),p:Float32Array.from(s.v===2?s.p:s.p.map(v=>FIRST[v]||0)),
   base:new Uint32Array(L),alpha:new Uint8Array(L).fill(255),extra:new Map(),
   bare:s.bare??(id===1||id===2) // the old Flat Land and All Water
  }
 }catch{return null}
}
