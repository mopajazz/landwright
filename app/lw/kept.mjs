// What someone has kept in this browser from earlier visits, so the front page can offer
// a way back to it. Looking never stores anything.
import {DB_NAME,META_STORE,activeWorlds} from 'lw/library.mjs'
import {IMAGE_DB,IMAGE_STORE} from 'lw/image-library.mjs'
export function kept(name,store,idb){
 return new Promise(resolve=>{
  const none=()=>resolve([])
  try{
   const opening=idb.open(name)
   // It isn't there: call it off, or the browser would make an empty one.
   opening.onupgradeneeded=()=>opening.transaction.abort()
   opening.onerror=none
   opening.onsuccess=()=>{
    const db=opening.result,finish=all=>{db.close();resolve(all)}
    try{
     const all=db.transaction(store).objectStore(store).getAll()
     all.onsuccess=()=>finish(all.result);all.onerror=()=>finish([])
    }catch{finish([])}
   }
  }catch{none()}
 })
}
// Shows the links in `nav` that lead somewhere. Pocket says whether it has maps.
export async function waysBack(nav,hasMaps){
 const [maps,worlds,images]=nav.querySelectorAll('a')
 let idb,older=false
 try{idb=indexedDB}catch{}
 // The one world the first editor kept, before there was a library of them.
 try{older=!!localStorage.getItem('worldpainter-project')}catch{}
 maps.hidden=!hasMaps
 worlds.hidden=!older&&!activeWorlds(await kept(DB_NAME,META_STORE,idb)).length
 images.hidden=!(await kept(IMAGE_DB,IMAGE_STORE,idb)).length
}
