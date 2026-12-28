// The Share window: a picture of the map, and the ways to post it.
// No site takes a picture through a link. So the picture is copied and the site
// opened, and what is left to do is paste it. Saving it works everywhere.
const SITES=[
 {name:'Facebook',url:'https://www.facebook.com/'},
 {name:'Instagram',url:'https://www.instagram.com/',asksForFile:true},
 {name:'Reddit',url:'https://www.reddit.com/submit?type=IMAGE'},
 {name:'X (Twitter)',url:'https://x.com/intent/tweet'}
];

// X takes pictures up to 5 MB. A map full of detail is made only as much smaller as it needs.
const MOST=4.8e6;
async function picture(draw){
 // The window is on screen before the work on the picture begins.
 await new Promise(ready=>requestAnimationFrame(()=>setTimeout(ready,0)));
 for(let longest=2048;;){
  const canvas=await draw(longest),blob=await new Promise(give=>canvas.toBlob(give,'image/png'));
  if(!blob||blob.size<=MOST)return blob;
  longest=Math.floor(Math.max(canvas.width,canvas.height)*Math.sqrt(.94*MOST/blob.size));
 }
}

// `draw` gives a canvas with the map on it, its longest side as asked (or less),
// `fileName` is what to call it, `save` downloads it.
export function createShare(doc,{draw,fileName,save}){
 const win=doc.defaultView,browser=win.navigator,$=id=>doc.getElementById(id);
 const dialog=$('sharedialog'),image=$('share-picture'),buttons=()=>dialog.querySelectorAll('[data-share]');
 const keys=/Mac/.test(browser.platform)?'⌘V':'Ctrl+V',COPIED=`Picture copied. Paste it into your post (${keys}).`,SAVED='The picture is in your downloads. Add it to your post from there.';
 const HOW='Pick a site. Your picture is copied, and you paste it into your post.';
 let blob=null;
 const say=text=>{$('share-status').textContent=text};
 const asFile=()=>new File([blob],fileName(),{type:'image/png'});
 const keep=()=>save(blob,fileName());
 async function copy(){
  try{await browser.clipboard.write([new ClipboardItem({'image/png':blob})]);return true}catch{return false}
 }
 async function post(site){
  // Copying comes first: a page that is no longer in front may not copy.
  const copied=!site.asksForFile&&await copy();
  if(!copied)keep();
  const page=win.open(site.url,'_blank');
  if(page)page.opener=null;
  // The desktop app hands the site to the browser and gives no page back.
  const opened=page||win.location.protocol==='app:';
  say((copied?COPIED:SAVED)+(opened?'':` Your browser kept the site closed, so open ${site.name} yourself.`));
 }
 async function sendWithApp(){
  try{await browser.share({files:[asFile()]})}
  catch(error){if(error.name!=='AbortError')say('That did not work here. Save the picture and send it from there.')}
 }
 for(const site of SITES){
  const button=doc.createElement('button');
  button.type='button';button.dataset.share='';button.textContent=site.name;button.onclick=()=>post(site);
  $('share-sites').append(button);
 }
 $('share-copy').onclick=async()=>say(await copy()?COPIED:'Your browser does not let pictures be copied. Save it instead.');
 $('share-save').onclick=()=>{keep();say(SAVED)};
 $('share-apps').onclick=sendWithApp;
 dialog.addEventListener('close',()=>{URL.revokeObjectURL(image.src);image.removeAttribute('src');image.hidden=true;blob=null});
 return async function open(){
  say('');image.hidden=true;
  for(const button of buttons())button.disabled=true;
  $('share-apps').hidden=true;$('share-sites').hidden=false;
  dialog.showModal();
  const made=await picture(draw).catch(()=>null);
  if(!dialog.open)return;
  if(!made){say('The picture could not be made. Close this and try again.');return}
  blob=made;image.src=URL.createObjectURL(blob);image.hidden=false;
  // The share menu of a phone or tablet holds the apps themselves.
  const apps=!!browser.canShare?.({files:[asFile()]});
  const only=apps&&win.matchMedia('(pointer: coarse)').matches;
  $('share-apps').hidden=!apps;$('share-apps').textContent=only?'Choose an app':'Other apps';
  $('share-sites').hidden=only;
  say(only?'Your picture goes straight to the app you pick.':HOW);
  for(const button of buttons())button.disabled=false;
 };
}
