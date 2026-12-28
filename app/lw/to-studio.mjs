// Puts a copy of a Pocket map in the Worlds library, where Studio opens it. The copy is
// always a new world, so nothing changed in Studio since is ever written over.
import {activeWorlds,copyName,openLibrary,worldMeta} from 'lw/library.mjs'
import {nameAt,namesKey} from 'lw/place-names.mjs'
function numbered(name,taken){
 let next=name
 for(let n=2;taken.includes(next);n++)next=name+' '+n
 return next
}
// Gives the new world's id, or null where the browser can't keep it.
// `first` is for the island from the front page, which has no name yet.
export async function sendToStudio(world,labels,{idb,storage,first=false}){
 try{
  const library=await openLibrary(idb)
  if(!library.persistent)return null
  const taken=activeWorlds(await library.list()).map(w=>w.name)
  const name=first?numbered('First land',taken):taken.includes(world.name)?copyName(world.name,taken):world.name
  const project={...world,name},meta=worldMeta(project)
  await library.save(meta,project)
  // Studio opens the world named here, or the newest where there is no room to name one.
  // It keeps place names beside its worlds.
  try{
   storage.removeItem('landwright-current');storage.setItem('landwright-current',meta.id)
   if(labels.length)storage.setItem(namesKey(meta.id),JSON.stringify(labels.map(nameAt)))
  }catch{}
  return meta.id
 }catch{return null}
}
