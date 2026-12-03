import {listLibraryImages,saveLibraryImage} from './image-library.mjs';
const $ = id => document.getElementById(id);
const film = document.querySelector('video');
const filmTitle = $('film-title');
const filmChapters = [
  { start: 0, title: 'Raising a ridge' },
  { start: 4.35, title: 'Smoothing the ridge' },
  { start: 9.3, title: 'Painting a forest' },
  { start: 13.5, title: 'Cutting the shoreline' },
  { start: 17.3, title: 'Water finds the channel' },
  { start: 21.1, title: 'Painting exposed rock' },
  { start: 24.9, title: 'Exploring the terrain in 3D' },
  { start: 28.4, title: 'Viewing the map in Parchment' },
];
function syncFilmTitle() {
  const title = filmChapters.findLast(chapter => film.currentTime >= chapter.start).title;
  if (filmTitle.textContent !== title) filmTitle.textContent = title;
}
film.addEventListener('timeupdate', syncFilmTitle);
film.addEventListener('seeked', syncFilmTitle);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function motionLabel(){
  $('motion').textContent=film.paused?'Play':'Pause';
  $('motion').setAttribute('aria-label',$('motion').textContent+' terrain film');
}
function play(){film.play().catch(motionLabel)}
film.onplay=film.onpause=motionLabel;
$('motion').onclick=()=>film.paused?play():film.pause();
if(!reduced.matches)play();
reduced.addEventListener('change',()=>{if(reduced.matches)film.pause()});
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
