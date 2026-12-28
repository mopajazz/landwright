// The images page: pictures of maps and terrain that people keep in this browser.
import {listLibraryImages,saveLibraryImage} from 'lw/image-library.mjs';
const $ = id => document.getElementById(id);
const dialog=document.querySelector('dialog');
let fullURL,thumbURLs=[];
$('close').onclick=()=>dialog.close();
dialog.onclose=()=>{URL.revokeObjectURL(fullURL);$('full').removeAttribute('src')};
async function refresh(){
  const records=await listLibraryImages();
  const cards=document.createDocumentFragment();
  thumbURLs.forEach(url=>URL.revokeObjectURL(url));thumbURLs=[];
  for(const record of records){
    const btn=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');
    img.src=URL.createObjectURL(record.thumb);thumbURLs.push(img.src);
    img.alt='';img.loading='lazy';label.textContent=record.name;
    btn.append(img,label);btn.onclick=()=>{
      fullURL=URL.createObjectURL(record.blob);$('full').src=fullURL;$('full').alt=record.name;
      $('caption').textContent=record.name;dialog.showModal();
    };cards.append(btn);
  }
  $('cards').replaceChildren(cards);
  $('status').textContent=records.length?'':'Add a map, heightmap, or other terrain image from your device.';
}
function showLibrary(){refresh().catch(()=>{$('status').textContent='Browser storage is unavailable in this context.'})}
window.addEventListener('pageshow',showLibrary);
$('add').onclick=()=>$('files').click();
$('files').onchange=async()=>{
  const files=Array.from($('files').files);let failed=0;
  $('add').disabled=true;
  try{
    for(const file of files){
      try{await saveLibraryImage(file,file.name)}catch{failed++}
    }
    await refresh();
    if(failed)$('status').textContent=failed+' image(s) could not be saved.';
  }catch{$('status').textContent='Could not load saved images.'}
  finally{$('files').value='';$('add').disabled=false}
};
