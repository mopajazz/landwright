import test from 'node:test';
import assert from 'node:assert/strict';
import {openPocket} from './support/pocket.mjs';
const phone=await openPocket(),{$,w,doc,world,drawn,turn,settle,touch,start}=phone;

// What the phone would have done: pictures sent to an app, files saved, sites opened.
const sent=[],saved=[],opened=[];let files=new Map;
URL.createObjectURL=blob=>{const url='blob:'+files.size;files.set(url,blob);return url};
URL.revokeObjectURL=()=>{};
w.HTMLAnchorElement.prototype.click=function(){saved.push({name:this.download,blob:files.get(this.href)})};
function browser({shares=true}={}){
 for(const list of [sent,saved,opened,drawn])list.length=0;
 w.open=url=>{opened.push(url);return {}};
 const has=(name,value)=>Object.defineProperty(w.navigator,name,{configurable:true,value});
 has('canShare',shares?data=>data.files?.[0]?.type==='image/png':undefined);
 has('share',shares?async data=>{sent.push(data.files[0])}:undefined);
 has('clipboard',undefined);
}
const finish=async()=>{for(let i=0;i<4;i++){turn(50);await settle()}};
const share=async()=>{if($('sharedialog').open)$('sharedialog').close();$('share').click();await finish()};
start('Land','Sculpt','Raise');

test('Share stands in the header, by name for anyone who cannot see the picture on it',()=>{
 assert.ok($('share').closest('header'));assert.equal($('share').getAttribute('aria-label'),'Share');
});
test('it shows the picture, and one button that hands it to the phone',async()=>{
 browser();await share();
 assert.equal($('sharedialog').open,true);assert.equal($('share-picture').hidden,false);
 assert.equal($('share-apps').hidden,false);assert.equal($('share-apps').textContent,'Choose an app');assert.equal($('share-sites').hidden,true);
 $('share-apps').click();await finish();
 assert.equal(sent.length,1);assert.equal(sent[0].type,'image/png');assert.equal(sent[0].name,'New map-3d.png');
});
const zoom=way=>{for(let i=0;i<12;i++)world.onwheel({preventDefault(){},clientX:220,clientY:420,deltaY:way*200});turn(50)};
test('up close, the picture has the shape of the screen, and the screen is as sharp as before',async()=>{
 zoom(-1);const before=[world.width,world.height];browser();await share();
 const {from,wide,high}=drawn[0];
 assert.equal(from,world);assert.equal(high,2048);assert.ok(Math.abs(wide/high-390/844)<.002,wide+' by '+high);
 assert.deepEqual([world.width,world.height],before);
 $('sharedialog').close();$('home').onclick();turn(50);
});
test('with the whole map in view, the picture is the map and not the black around it',async()=>{
 const before=[world.width,world.height];browser();await share();
 const {wide,high}=drawn[0];
 assert.ok(wide/high>.85&&wide/high<1.3,wide+' by '+high+', on a screen of 390 by 844');assert.ok(Math.max(wide,high)>1500);
 assert.deepEqual([world.width,world.height],before);
});
test('the border is for drawing, so it is not in the picture; it is back on screen afterwards',async()=>{
 browser();const lit=calls=>calls.filter(([name,a,b])=>name==='uniform1f'&&a==='line'&&b>0).length;
 $('sharedialog').close();const calls=await phone.listen(share);
 const frames=[[]];
 for(const c of calls){if(c[0]==='viewport')frames.push([]);frames.at(-1).push(c)}
 assert.equal(frames.length,3,'the screen, the picture, the screen again');
 assert.equal(lit(frames[1]),0,'the picture');assert.ok(lit(frames[2])>0,'the screen again');
 $('sharedialog').close();
});
test('the flat views are saved as a map, under the name of the map',async()=>{
 touch('down',250,400);turn(300);touch('up',250,400);turn(50);await settle(); // drawing on it saves it
 const name=doc.title.split(' · ')[0];
 $('viewPicker').click();phone.press('2D',$('maps'));turn(50);
 browser();await share();$('share-save').click();
 assert.equal(saved[0].name,name+'-map.png');
 $('sharedialog').close();$('viewPicker').click();phone.press('3D',$('maps'));turn(50);
});
test('where the phone has no such menu, the sites are there instead',async()=>{
 browser({shares:false});await share();
 assert.equal($('share-apps').hidden,true);assert.equal($('share-sites').hidden,false);
 [...$('share-sites').children].find(b=>b.textContent==='Instagram').click();await finish();
 assert.equal(saved.length,1);assert.equal(opened.length,1);
});
test('a picture full of detail is made smaller until a site will take it',async()=>{
 browser();const made=[],real=w.HTMLCanvasElement.prototype.toBlob;
 w.HTMLCanvasElement.prototype.toBlob=function(give){made.push([this.width,this.height]);give({size:this.width*this.height*4,type:'image/png'})};
 try{await share()}finally{w.HTMLCanvasElement.prototype.toBlob=real}
 const bytes=4*made.at(-1)[0]*made.at(-1)[1];
 assert.ok(made.length===2&&bytes<5e6&&bytes>4e6,JSON.stringify(made));
});
test('Tab moves through the Share window; it does not hide the tools behind it',async()=>{
 browser();await share();
 let stopped=false;globalThis.onkeydown({key:'Tab',target:doc.body,preventDefault(){stopped=true}});
 assert.equal(stopped,false);assert.equal(doc.body.classList.contains('clean'),false);
 $('sharedialog').close();
});
test('nothing is shared while a finger is still drawing',async()=>{
 browser();touch('down',250,400);turn(50);$('share').click();await finish();
 assert.equal($('sharedialog').open,false);touch('up',250,400);turn(50);
});
