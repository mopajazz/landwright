// The list of maps saved on this device: their names, and which one is open. The
// ground itself is kept in the vault. Maps from before that hold all of it as one
// text; they stay where they are until they are changed, and as a spare after.
// Storage is passed in, so a blocked or full browser store is handled here.
const LIST='pocketMaps',ACTIVE='pocketActive'
// Pocket used to have five fixed slots. Their keys are still read, never reused.
const OLD=['Twin Waters','Flat Land','All Water','Island','River Valley']
const FIRST_ID=6
const keyFor=id=>id?'pocketWorld'+id:'twinWatersMobile'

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
  // The whole of a map from before, as it was saved then, or null.
  data:id=>get(keyFor(id)),
  freshName(){
   const names=new Set(read().maps.map(m=>m.name))
   let n=names.size+1
   while(names.has('Map '+n))n++
   return 'Map '+n
  },
  add(name=this.freshName()){
   const state=read(),id=state.next
   state.next++;state.maps.push({id,name,vault:true})
   if(!set(LIST,JSON.stringify(state)))return null
   set(ACTIVE,id)
   return {id,name,key:keyFor(id),vault:true}
  },
  // From now on this map's ground is in the vault.
  moved(id){
   const state=read(),map=state.maps.find(m=>m.id===id)
   if(!map)return false
   map.vault=true
   return set(LIST,JSON.stringify(state))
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
