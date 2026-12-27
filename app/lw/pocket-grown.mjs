// For a few days in December 2026 a Pocket map had no edge: it was a square of
// 769 points, kept in blocks in the browser's database. Maps are a set size
// again. This turns those maps into ordinary ones, so none of them is lost. The
// blocks themselves are left where they are.
const WIDE=769,BLOCK=64,ACROSS=12,CELLS=BLOCK*BLOCK,SEA=62,OPEN=44
const N=256,L=N*N,MIDDLE=256 // an earlier map lay this far in
const PAINT=1,COATS=2,MORE=4

function readBlock(bytes,act){
 const holds=bytes[0],view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const paint=1+2*CELLS,coats=paint+(holds&PAINT?3*CELLS:0),more=coats+(holds&COATS?5*CELLS:0),extra=new Map()
 if(holds>(PAINT|COATS|MORE)||bytes.length<more)throw Error('Damaged map')
 for(let o=more;o<bytes.length;){
  const k=view.getUint16(o,true),count=bytes[o+2];o+=3
  extra.set(k,Array.from({length:count},(_,c)=>view.getUint32(o+4*c,true)));o+=4*count
 }
 for(let k=0;k<CELLS;k++){
  const p=paint+3*k,c=coats+5*k
  act(k,view.getUint16(1+2*k,true)/100,holds&PAINT?bytes[p]|bytes[p+1]<<8|bytes[p+2]<<16:0,
   holds&COATS?bytes[c]:255,holds&COATS?view.getUint32(c+1,true):0,extra.get(k))
 }
}
const eachCell=(blocks,act)=>{
 for(const [b,bytes] of blocks){
  const x=b%ACROSS*BLOCK,y=(b/ACROSS|0)*BLOCK
  readBlock(bytes,(k,...cell)=>act(x+k%BLOCK,y+(k/BLOCK|0),...cell))
 }
}

// The old square if it holds all the land. Otherwise the canvas is laid over the
// middle of the land.
function corner(blocks){
 let x0=WIDE,y0=WIDE,x1=-1,y1=-1
 eachCell(blocks,(x,y,h)=>{if(h>SEA){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}})
 if(x1<0||x0>=MIDDLE&&y0>=MIDDLE&&x1<MIDDLE+N&&y1<MIDDLE+N)return {x:MIDDLE,y:MIDDLE}
 const over=(a,b)=>Math.max(0,Math.min(WIDE-N,Math.round((a+b+1-N)/2)))
 return {x:over(x0,x1),y:over(y0,y1)}
}
export function fromGrown({blocks,bare}){
 const at=corner(blocks),s={h:new Float32Array(L).fill(OPEN),p:new Float32Array(L),base:new Uint32Array(L),alpha:new Uint8Array(L).fill(255),extra:new Map(),bare}
 eachCell(blocks,(x,y,h,p,alpha,base,extra)=>{
  x-=at.x;y-=at.y
  if(x<0||y<0||x>=N||y>=N)return
  const i=y*N+x
  s.h[i]=h;s.p[i]=p;s.alpha[i]=alpha;s.base[i]=base
  if(extra)s.extra.set(i,extra)
 })
 return s
}

const done=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
// Reads a map's blocks from the database, or from the text store where the
// database was blocked. Returns null if there are none.
export function grownReader(database,storage){
 let opened
 const parts=()=>opened??=done(database.open('landwright-pocket',1)).then(db=>key=>done(db.transaction('ground').objectStore('ground').get(key)))
 const bytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
 return async id=>{
  const text=storage?.getItem('pocketWorld'+id+'/')
  if(text){const {blocks,bare}=JSON.parse(text);return {bare,blocks:new Map(blocks.map(b=>[b,bytes(storage.getItem('pocketWorld'+id+'/'+b))]))}}
  const get=await parts(),index=await get(''+id)
  return index?{bare:index.bare,blocks:new Map(await Promise.all(index.blocks.map(async b=>[b,await get(id+'/'+b)])))}:null
 }
}
// A map that can't be read or saved keeps its mark, and is tried again next time.
export async function bringBack(store,read,encode){
 for(const {id} of store.list().filter(m=>m.vault))try{
  const grown=await read(id)
  if(grown&&store.save(id,encode(fromGrown(grown))))store.settled(id)
 }catch{}
}
