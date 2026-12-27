// Puts a copy of a Pocket map in the Worlds library, where Studio opens it. The copy is
// always a new world, so nothing changed in Studio since is ever written over.
import {activeWorlds,copyName,openLibrary,worldMeta} from 'lw/library.mjs'
import {nameAt,namesKey} from 'lw/place-names.mjs'
// Gives the new world's id, or null where the browser can't keep it.
export async function sendToStudio(world,labels,{idb,storage}){
 try{
  const library=await openLibrary(idb)
  if(!library.persistent)return null
  const taken=activeWorlds(await library.list()).map(w=>w.name)
  const name=taken.includes(world.name)?copyName(world.name,taken):world.name
  const project={...world,name},meta=worldMeta(project)
  await library.save(meta,project)
  // Studio opens the world named here, and keeps place names beside its worlds.
  storage.setItem('landwright-current',meta.id)
  if(labels.length)storage.setItem(namesKey(meta.id),JSON.stringify(labels.map(nameAt)))
  return meta.id
 }catch{return null}
}
