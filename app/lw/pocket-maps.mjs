// The list of maps saved on this device, and what a new map looks like.
// Storage is passed in, so a blocked or full browser store is handled here.
import {dims} from './grid.mjs'
import {LAND_RISE,SEA_DROP} from './pocket-coast.mjs'
const LIST='pocketMaps',ACTIVE='pocketActive'
// Pocket used to have five fixed slots. Their keys are still read, never reused.
const OLD=['Twin Waters','Flat Land','All Water','Island','River Valley']
const FIRST_ID=6
const keyFor=id=>id?'pocketWorld'+id:'twinWatersMobile'

const SEA=62
export const LAND_HEIGHT=SEA+LAND_RISE,WATER_HEIGHT=SEA-SEA_DROP // what the Land tool draws and cuts to
export const startHeights=(kind,size,{w,h}=dims(size))=>new Float32Array(w*h).fill(kind==='land'?LAND_HEIGHT:WATER_HEIGHT)

export function mapStore(storage){
 const get=key=>{try{return storage.getItem(key)}catch{return null}}
 const set=(key,value)=>{try{storage.setItem(key,value);return true}catch{return false}}
 const drop=key=>{try{storage.removeItem(key)}catch{}}
 function read(){
  try{
   const saved=JSON.parse(get(LIST))
   if(Array.isArray(saved?.maps)&&Number.isInteger(saved.next))return saved
  }catch{}
  // No list yet, or a damaged one: list whatever maps are really there.
  const maps=[]
  let next=FIRST_ID
  OLD.forEach((name,id)=>{if(get(keyFor(id))!==null)maps.push({id,name})})
  for(let id=FIRST_ID;id<100;id++)if(get(keyFor(id))!==null){maps.push({id,name:'Map '+(maps.length+1)});next=id+1}
  return {next,maps}
 }
 const list=()=>read().maps.map(m=>({...m,key:keyFor(m.id)}))
 return {
  list,
  data:id=>get(keyFor(id)),
  save:(id,data)=>set(keyFor(id),data),
  // `Map 3`, or a name of its own with a number only when it is taken.
  freshName(own){
   const names=new Set(read().maps.map(m=>m.name))
   if(own){
    let n=1,name=own
    while(names.has(name))name=own+' '+ ++n
    return name
   }
   let n=names.size+1
   while(names.has('Map '+n))n++
   return 'Map '+n
  },
  add(data,name=this.freshName()){
   const state=read(),id=state.next
   if(!set(keyFor(id),data))return null
   state.next++;state.maps.push({id,name})
   if(!set(LIST,JSON.stringify(state))){drop(keyFor(id));return null}
   set(ACTIVE,id)
   return {id,name,key:keyFor(id)}
  },
  // The map's ground is no longer only in the blocks it was once kept in.
  settled(id){
   const state=read(),map=state.maps.find(m=>m.id===id)
   if(map){delete map.vault;set(LIST,JSON.stringify(state))}
  },
  remove(id){
   const state=read()
   state.maps=state.maps.filter(m=>m.id!==id)
   drop(keyFor(id))
   return set(LIST,JSON.stringify(state))
  },
  rename(id,name){
   const state=read(),map=state.maps.find(m=>m.id===id),clean=name.trim().slice(0,60)
   if(!map||!clean)return map?.name
   map.name=clean;set(LIST,JSON.stringify(state))
   return clean
  },
  open:id=>set(ACTIVE,id),
  active(){
   const maps=list(),id=get(ACTIVE)
   return maps.find(m=>String(m.id)===id)?.id??maps[0]?.id??null
  }
 }
}
