// The New world window of the front page: a name, a shape, what is being made, and how the
// ground starts. It only asks; first-land.mjs acts on the answer. The markup is in
// pocket.html, and the browser keeps what was chosen for the next time it opens.
export function createNewWorld(box,begin){
 const $=selector=>box.querySelector(selector),name=$('#newworld-name')
 const chosen=what=>$(`[name=${what}]:checked`)
 // Enter goes on to the next question. It must not choose a start: Land replaces the island.
 $('form').onsubmit=e=>{e.preventDefault();chosen('shape').focus()}
 for(const button of box.querySelectorAll('[data-start]'))button.onclick=()=>{
  if(!box.open)return // a second click, while the window fades
  box.close()
  begin({name:name.value.trim(),shape:chosen('shape').value,kind:chosen('kind').value,start:button.dataset.start})
 }
 $('#stay').onclick=()=>box.close()
 return ()=>{
  box.showModal();$('.sheet').scrollTop=0
  // On a touch screen the keyboard would cover half of it before it has been read.
  ;(matchMedia('(pointer: coarse)').matches?$('#newworld-title'):name).focus()
 }
}
