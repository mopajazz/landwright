// Keeps the ground of maps on this device, in blocks, so that a stroke only
// writes what it changed. That is the browser's database, or where it is
// blocked its much smaller text store.
//
// For each map: an index {blocks: [numbers], picture, bare} and one entry per block.
// The picture is for the list of maps; bare says that no woods grow by themselves.
const NAME='landwright-pocket',STORE='ground'
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})
const finished=tx=>new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(tx.error||Error('Not saved'))})
const merge=(index,changes)=>{
 const blocks=new Set(index?.blocks)
 for(const [b,data] of changes)data?blocks.add(b):blocks.delete(b)
 return [...blocks]
}

function database(db){
 const open=mode=>{const tx=db.transaction(STORE,mode);return [tx.objectStore(STORE),tx]}
 return {
  async read(id){
   const [store]=open('readonly'),index=await request(store.get(`${id}`))
   if(!index)return null
   const [parts]=open('readonly'),data=await Promise.all(index.blocks.map(b=>request(parts.get(`${id}/${b}`))))
   if(data.some(part=>!part))throw Error('Incomplete map')
   return {...index,blocks:new Map(index.blocks.map((b,k)=>[b,data[k]]))}
  },
  async picture(id){const [store]=open('readonly');return (await request(store.get(`${id}`)))?.picture??null},
  write(id,changes,about){
   const [store,tx]=open('readwrite'),done=finished(tx),index=store.get(`${id}`)
   index.onsuccess=()=>{
    for(const [b,data] of changes)data?store.put(data,`${id}/${b}`):store.delete(`${id}/${b}`)
    store.put({...about,blocks:merge(index.result,changes)},`${id}`)
   }
   return done
  },
  remove(id){
   const [store,tx]=open('readwrite'),done=finished(tx),index=store.get(`${id}`)
   index.onsuccess=()=>{for(const b of index.result?.blocks??[])store.delete(`${id}/${b}`);store.delete(`${id}`)}
   return done
  }
 }
}

const toText=bytes=>{let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(text)}
const toBytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
function text(storage){
 const keyFor=(id,b='')=>`pocketWorld${id}/${b}`
 const get=key=>{try{return storage.getItem(key)}catch{return null}}
 const drop=key=>{try{storage.removeItem(key)}catch{}}
 const index=id=>JSON.parse(get(keyFor(id))||'null')
 return {
  async read(id){
   const found=index(id)
   if(!found)return null
   return {...found,blocks:new Map(found.blocks.map(b=>{
    const data=get(keyFor(id,b))
    if(data===null)throw Error('Incomplete map')
    return [b,toBytes(data)]
   })),picture:toBytes(found.picture)}
  },
  async picture(id){const found=index(id);return found&&toBytes(found.picture)},
  async write(id,changes,about){
   const next=[...[...changes].map(([b,data])=>[keyFor(id,b),data&&toText(data)]),[keyFor(id),JSON.stringify({...about,blocks:merge(index(id),changes),picture:toText(about.picture)})]]
   const before=next.map(([key])=>[key,get(key)])
   try{for(const [key,value] of next)value===null?drop(key):storage.setItem(key,value)}
   catch(error){
    // Make room first, then put everything back the way it was.
    for(const [key] of next)drop(key)
    for(const [key,value] of before)if(value!==null)storage.setItem(key,value)
    throw error
   }
  },
  async remove(id){for(const b of index(id)?.blocks??[])drop(keyFor(id,b));drop(keyFor(id))}
 }
}

export async function openVault(idb,storage){
 try{
  const opening=idb.open(NAME,1)
  opening.onupgradeneeded=()=>opening.result.createObjectStore(STORE)
  return database(await request(opening))
 }catch{return text(storage)}
}
