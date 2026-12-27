// A world's names are kept beside it, under its id.
export const namesKey=id=>'landwright:studio:names:'+id
// A name from a Pocket map. Studio works out from the ground what kind of place it is.
export const nameAt=({x,y,name})=>({name,mode:'point',path:[[x,y]],kind:'',radius:1})
export function initNames(bridge){
let revisionNumber=0
const panel=document.createElement('div'),left=document.getElementById('left-panel'),map=document.getElementById('map')
panel.id='names-panel';document.getElementById('tools').after(panel)
const root=panel.attachShadow({mode:'open'})
root.innerHTML=`<style>
*{box-sizing:border-box}header,section,footer{padding:20px 22px;border-bottom:1px solid #203e3826}header,.row,button,.bar{display:flex;align-items:center;gap:8px}header{font:26px Georgia;letter-spacing:-1px}header img{width:35px}h1{font:29px Georgia;margin:0 0 17px}small,label{font:600 10px system-ui;letter-spacing:1.65px;text-transform:uppercase;color:#607268}small{margin-left:auto}button,input,select{border:1px solid #c9cec2;border-radius:7px;color:inherit;background:#fffef9;font:inherit;padding:9px;min-width:0;cursor:pointer}input,select{width:100%;margin:6px 0 14px;height:41px}input{font:19px Georgia;cursor:text}button{justify-content:center;font-weight:500}button:hover,.item:hover{background:#e7e9dd}button:disabled{opacity:.38;cursor:default}button.active,#accept{background:#144f48;color:white}svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;flex:none}.row>*{flex:1}.guide{display:grid;grid-template-columns:30px 1fr;align-items:center;gap:9px 5px;font-size:13px;margin-top:6px}.guide svg{width:26px;height:22px;color:#90622f}#index{flex:1;min-height:160px;display:flex;flex-direction:column;padding-bottom:10px}#list{overflow:auto;margin:12px -8px 0}.item{background:none;width:100%;border:0;justify-content:start;text-align:left;font:16px Georgia;padding:10px 8px;overflow-wrap:anywhere}.item svg{color:#547666}.item span{font:12px system-ui;margin-left:auto;color:#627268}.item.active span,.item.active svg{color:inherit}footer{padding:12px 18px}footer{padding:8px 12px}footer button{font-size:13px}[hidden]{display:none!important}aside,aside.closed{width:100%;display:flex!important;position:static;height:auto;background:var(--panel);color:var(--fg);font:12px system-ui;box-shadow:none}
button,input,select,.item{background:var(--input);color:var(--fg);border-color:var(--line);font:12px system-ui;padding:7px}
.item{background:none;font:14px Georgia}.item span,.item svg,label,#readout{color:var(--secondary)}button:hover,.item:hover{background:var(--hover)}button.active,#accept{background:var(--accent);color:var(--accent-fg)}
#remove{color:var(--danger-fg);background:var(--danger-bg)}h1{font:21px Georgia;margin-bottom:12px}section,footer,#index{padding:12px;border-color:var(--line)}
.guide{font-size:11px}.guide svg{color:var(--accent)}input,select{height:34px;margin:4px 0 10px}#list{overflow:visible}#back{margin:10px 12px 0}#hint{position:static;max-width:none;margin:0 12px;padding:0;background:none;color:var(--secondary);font-size:11px}footer{padding:8px 12px}footer button{font-size:11px}
</style>
<aside>
<button id="back">Done</button>
<footer class="row">
<button id="undo">Undo</button>
<button id="redo">Redo</button>
<button id="eye">Hide</button>
</footer>
<section id="edit">
<h1>Place names</h1>
<label for="name">Name</label>
<input id="name" placeholder="Give a place a name…" maxlength="60" autocomplete="off">
<label for="kind">Feature</label>
<select id="kind">
<option value="">Detect from terrain</option>
</select>
<div id="guide" class="guide">
<svg viewBox="0 0 28 22">
<circle cx="13" cy="11" r="8"/>
<circle cx="13" cy="11" r="2" fill="currentColor"/>
</svg>
<div>
<b>Click</b> a landmark</div>
<svg viewBox="0 0 28 22">
<path d="M2 18Q5 4 13 10T26 3"/>
</svg>
<div>
<b>Trace</b> a ridge or river</div>
<svg viewBox="0 0 28 22">
<path stroke-dasharray="3 3" d="M23 6C13 -4 -7 15 8 19S31 9 20 7"/>
</svg>
<div>
<b>Circle</b> a lake or region</div>
</div>
<div id="details" hidden>
<label for="attach">Placement</label>
<select id="attach">
<option>Follow terrain</option>
<option>Fixed</option>
</select>
<label for="visibility">Visibility</label>
<select id="visibility">
<option value="auto">Automatic</option>
<option value="always">Always visible</option>
<option value="continent">Continental</option>
<option value="region">Regional</option>
<option value="local">Local</option>
<option value="custom">Custom zoom range</option>
</select>
<div id="range" class="row" hidden>
<label>From (%)<input type="number" min="40" max="1600" id="low" value="80">
</label>
<label>To (%)<input type="number" min="40" max="1600" id="high" value="200">
</label>
</div>
<output id="readout" aria-live="polite">
</output>
<div class="row">
<button id="cancel">Cancel</button>
<button id="accept">Apply</button>
</div>
<p id="explain">
</p>
<button id="remove">Delete name</button>
</div>
</section>
<section id="index">
<label id="count">Gazetteer</label>
<input id="search" type="search" aria-label="Search names" placeholder="Find a place…" style="height:32px;font:13px system-ui;margin:10px 0 0">
<div id="list">
</div>
</section>
<p style="padding:0 12px">Names save in this browser only. Map exports omit them.</p>
<div id="hint">
</div>
</aside>`
const $=id=>root.getElementById(id),side=root.querySelector('aside'),ctx=document.createElement('canvas').getContext('2d'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
svg.id='atlas-labels';map.after(svg)
const {sin,cos,hypot,abs,min,max,round:rd,exp}=Math,clamp=(n,a=0,b=1)=>max(a,min(b,n)),D=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]),mix=(a,b,t)=>a+(b-a)*t,lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
let W=256,H=256,Z,sea,forest,paper=false,zoom=1,cx=W/2,cy=H/2,s,w,h,items=[],draft=null,idx=-1,tool='Name',gesture,hide=false,undo=[],redo=[],space=false
const cell=(x,y)=>clamp(rd(y),0,H-1)*W+clamp(rd(x),0,W-1),height=p=>Z[cell(...p)],trees=p=>forest[cell(...p)],screen=([x,y])=>[(x-cx)*s+w/2,(y-cy)*s+h/2],world=([x,y])=>[(x-w/2)/s+cx,(y-h/2)/s+cy]
const icons={Peak:'M2 19L10 4L19 19ZM7 10L10 12L13 10',Landmark:'M12 22Q-2 6 12 3Q26 6 12 22ZM12 8v2',Ridge:'M1 18L8 6L12 13L16 8L23 18Z',River:'M2 19C8 0 16 24 22 4',Lake:'M2 10Q5 7 9 10T16 10T23 10M2 16Q5 13 9 16T16 16T23 16',Forest:'M12 2L5 12H8L3 18H21L16 12H19ZM12 19V22',Region:'M4 5L14 2L22 9L18 20L5 19Z',Valley:'M2 5L10 18H14L22 5'}
for(let k in icons)$('kind').add(new document.defaultView.Option(k,k))
function resample(path,steps=28){
let lens=[0];for(let i=1;i<path.length;i++)lens.push(lens[i-1]+D(path[i],path[i-1]))
let j=1;return Array.from({length:steps+1},(_,i)=>{let l=lens.at(-1)*i/steps;while(j<path.length-1&&lens[j]<l)j++;return lerp(path[j-1],path[j],(l-lens[j-1])/(lens[j]-lens[j-1]||1))})}
function smooth(p,r=3){return p.map((a,i)=>{let t=0,x=0,y=0;for(let j=max(0,i-r);j<=min(p.length-1,i+r);j++){let m=r+1-abs(i-j);x+=p[j][0]*m;y+=p[j][1]*m;t+=m}return [x/t,y/t]})}
function fit(o){
if(o.fixed&&o.geo)return o.geo
let p=o.path,k=o.kind,r=o.radius||25,mode=o.mode,a=p[0],line=[],m=a
if(mode==='point'){
let z=height(a),best=z
for(let x=-r;x<=r;x+=max(1,r/14))for(let y=-r;y<=r;y+=max(1,r/14)){let q=[a[0]+x,a[1]+y],v=height(q)-hypot(x,y)*.13;if(v>best){best=v;m=q}}
k=k||(z<=sea?'Lake':best>sea+58?'Peak':trees(a)>.6?'Forest':'Landmark')
if(k!=='Peak')m=a
}else if(mode==='loop'){
let x=p.map(q=>q[0]),y=p.map(q=>q[1]),l=min(...x),u=max(...x),t=min(...y),b=max(...y),pts=[]
for(let i=0;i<29;i++)for(let j=0;j<29;j++){
let q=[mix(l,u,i/28),mix(t,b,j/28)],inside=false
for(let h=0,g=p.length-1;h<p.length;g=h++){let A=p[h],B=p[g];if((A[1]>q[1])!=(B[1]>q[1])&&q[0]<(B[0]-A[0])*(q[1]-A[1])/(B[1]-A[1])+A[0])inside=!inside}
if(inside)pts.push(q)}
if(!pts.length)pts=[a]
let wet=pts.filter(q=>height(q)<=sea),green=pts.filter(q=>trees(q)>.52&&height(q)>sea)
k=k||(wet.length>pts.length*.36?'Lake':green.length>pts.length*.54?'Forest':'Region')
let group=k==='Lake'?wet:k==='Forest'?green:pts;if(!group.length)group=pts
m=[0,1].map(i=>group.reduce((s,q)=>s+q[i],0)/group.length)
let best=-Infinity,center=m
for(let q of group){let v= -D(q,center)/max(1,u-l)+(k==='Lake'?clamp((sea-height(q))/34)*.22:k==='Forest'?trees(q)*.09:0);if(v>best){best=v;m=q}}
let slope=clamp(group.reduce((s,q)=>s+(q[0]-m[0])*(q[1]-m[1]),0)/(group.reduce((s,q)=>s+(q[0]-m[0])**2,0)||1),-.38,.38)
line=[-1,0,1].map(v=>[m[0]+v*(u-l)*.39,m[1]+slope*v*(u-l)*.39+(v?5:0)])
}else{
let base=smooth(resample(p),2);if(base[0][0]>base.at(-1)[0])base.reverse()
let hits=0,total=0
let scans=base.map((q,i)=>{let A=base[max(0,i-1)],B=base[min(28,i+1)],d=D(A,B)||1,v=[(A[1]-B[1])/d,(B[0]-A[0])/d],row=[]
for(let j=-20;j<=20;j++){let pt=q.map((x,h)=>x+v[h]*j*r/20);row.push({pt,z:height(pt),j})}
if(row.some(x=>x.z<=sea))hits++;total+=height(q)-sea;return row})
k=k||(hits>=12?'River':total/29>45?'Ridge':'Valley')
line=scans.map(row=>{let best=-Infinity,q;for(let {pt,z,j} of row){let score=(k==='Ridge'?z:k==='River'||k==='Valley'?-z:k==='Forest'?trees(pt)*16:0)-j*j*.04;if(score>best){best=score;q=pt}}return q})
line=smooth(smooth(line,3),3);m=line[14]
}
return {k,m,line}}
function make(name,mode,path,kind='',radius=34){let o={name,mode,path,kind,radius};o.geo=fit(o);return o}
const NS='http://www.w3.org/2000/svg'
function el(tag,attrs,parent=svg){let e=document.createElementNS(NS,tag);for(let key in attrs)e.setAttribute(key,attrs[key]);parent.append(e);return e}
function visibility(o){
 const mode=o.visibility||'auto',k=o.geo.k
 let span=0
 if(o.mode!=='point'){
   let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
   for(let [x,y] of o.path){left=min(left,x);right=max(right,x);top=min(top,y);bottom=max(bottom,y)}
   span=(o.mode==='loop'?Math.sqrt((right-left)*(bottom-top)):hypot(right-left,bottom-top))/max(W,H)
 }
 const base={Region:54,Ridge:58,River:72,Lake:75,Forest:81,Valley:77,Peak:93,Landmark:99}[k]||90
 const auto=o.mode==='point'?max(90,base):rd(clamp(base*(.20/max(.025,span))**.44,46,245))
 let low=({always:40,continent:40,region:75,local:125,custom:o.low})[mode]||auto,high=mode==='custom'?o.high:1600
 let z=rd(zoom*100),alpha=+(z>=low&&z<=high)
 if(mode==='auto'&&low>40){
   let t=clamp((zoom*100-low*.84)/(.16*low));alpha=t*t*(3-2*t)
 }
 return {low,high,alpha,rank:(mode==='always'?10000:mode!=='auto'?1000:0)+alpha*300-low+span*50}
}
function report(){
 if(!draft)return
 let {low,high,alpha}=visibility(draft)
 $('readout').textContent=$('accept').disabled?'Enter a range from 40% to 1600%, lowest first.':(draft.visibility==='always'?'Priority at every zoom':draft.visibility==='custom'?low+'% – '+high+'%':'Fully visible from '+low+'%')+' · '+(!alpha?'Hidden after applying at this zoom':alpha<1?'Fading at this zoom':'Visible at this zoom')
}
function controls(){
 if(!draft)return
 $('visibility').value=draft.visibility||'auto'
 $('range').hidden=draft.visibility!=='custom'
 $('low').value=draft.low??80;$('high').value=draft.high??200
 $('accept').disabled=false
}
function changeVisibility(){
 if(!draft)return
 let lo=+$('low').value,hi=+$('high').value
 draft.visibility=$('visibility').value
 $('range').hidden=draft.visibility!=='custom'
 $('accept').disabled=!$('range').hidden&&!(Number.isInteger(lo)&&Number.isInteger(hi)&&lo>=40&&hi<=1600&&lo<=hi)
 if(!$('accept').disabled){draft.low=lo;draft.high=hi}
 draw()
}
$('visibility').onchange=$('low').oninput=$('high').oninput=changeVisibility
let fades=new WeakMap(),pending=0
function opacity(o,target){
 const now=performance.now()
 let a=fades.get(o)
 if(!a||matchMedia('(prefers-reduced-motion: reduce)').matches)a={v:target,end:target,start:target,time:now}
 if(a.end!==target){a.start=a.v;a.end=target;a.time=now}
 let t=clamp((now-a.time)/180)
 a.v=t===1?target:mix(a.start,target,t*(2-t));fades.set(o,a)
 if(a.v!==target&&!pending)pending=requestAnimationFrame(()=>{pending=0;draw()})
 return a.v
}
function draw(){

let t=bridge.info();w=map.clientWidth;h=map.clientHeight;s=t.scale;zoom=t.zoom;cx=(w/2-t.x)/s;cy=(h/2-t.y)/s;paper=t.view==='parchment';Z=t.z;forest=t.f;sea=t.sea;W=t.W;H=t.H
svg.replaceChildren();let boxes=[];report()
function label(o,i,active,info){
let {k,m,line}=o.geo,[x,y]=screen(m),water=k==='Lake'||k==='River',cap=['Ridge','Region','Forest'].includes(k),big=['Region','Ridge'].includes(k),point=o.mode==='point',size=(point?15:big?20:water?19:16)*clamp((w/950)**.25,.8,1.15)*zoom**.19
let alpha=active?1:opacity(o,info.alpha)
if(!active&&(hide||!alpha))return
let name=cap?o.name.toUpperCase():o.name,spacing=point?.2:big?3.5:cap?2:1,style=water?'italic':'normal',weight=cap?600:500
function measure(){ctx.font=style+' '+weight+' '+size+'px Georgia,serif';return ctx.measureText(name).width+spacing*name.length}
let width=measure(),pts=line.map(screen),len=pts.reduce((sum,q,j)=>j?sum+D(q,pts[j-1]):0,0)
if(len&&len<width+14){spacing*=.45;size=max(13,size*min(1,len/(width+14)));width=measure()}
let curved=len>=width+5,offset=k==='River'?-size*.86:point?-size*.85:size*.33
let sample=curved?resample(pts,50).filter((q,j)=>abs(j/50-.5)*len<=width/2+6):[[x-width/2,y],[x+width/2,y]]
let xs=sample.map(q=>q[0]),ys=sample.map(q=>q[1])
let box,ok=false
for(let shift of [0,-size*1.6,size*1.8,-size*3.1,size*3.3]){
box=[min(...xs)-6,min(...ys)+offset+shift-size-4,max(...xs)+6,max(...ys)+offset+shift+6]
if(!boxes.some(b=>b[2]>box[0]&&b[3]>box[1]&&b[0]<box[2]&&b[1]<box[3])){offset+=shift;ok=true;break}}
if(!ok&&!active){
 if(o.visibility!=='always')return
 offset-=size*4
 box=[min(...xs)-6,min(...ys)+offset-size-4,max(...xs)+6,max(...ys)+offset+6]
}
boxes.push(box)
let group=el('g',{'data-index':i,opacity:alpha,'pointer-events':alpha<.3?'none':'auto'}),dark=!paper&&(k==='Lake'&&height(m)<=sea-5||trees(m)>.78&&height(m)>sea+10&&height(m)<sea+60),ink=dark?'#fff8df':water?'#103f50':'#202f26',halo=dark?'#123e40':'#fff9df'
if(active)el('rect',{x:box[0],y:box[1],width:box[2]-box[0],height:box[3]-box[1],rx:5,stroke:'#fff7d7','stroke-dasharray':'4 3',fill:'#0a58492a'},group)
if(point&&!boxes.slice(0,-1).some(b=>x>b[0]-7&&x<b[2]+7&&y>b[1]-7&&y<b[3]+7))el('path',{d:k==='Peak'?'M-6 5L0 -6L6 5Z':'M-4 0a4 4 0 1 1 8 0a4 4 0 1 1 -8 0',transform:'translate('+x+' '+y+')',stroke:halo,'stroke-width':2,fill:ink},group)
if(curved)el('path',{id:'curve'+i,d:'M'+pts.join(' L'),fill:'none',stroke:'none'},group)
let txt=el('text',{'font-family':'Georgia,serif','font-weight':weight,'font-size':size,'font-style':style,'letter-spacing':spacing,'text-anchor':'middle','paint-order':'stroke',stroke:halo,'stroke-opacity':.73,'stroke-width':3.1,'stroke-linejoin':'round',fill:ink,...(curved?{dy:offset}:{x,y:y+offset})},group)
let target=curved?el('textPath',{href:'#curve'+i,startOffset:'50%'},txt):txt;target.textContent=name
}
if(draft)label(draft,-1,true)
items.map((o,i)=>({o,i,info:visibility(o)})).sort((a,b)=>b.info.rank-a.info.rank).forEach(({o,i,info})=>{if(i!==idx)label(o,i,false,info)})
if(gesture?.type==='draw')el('polyline',{points:gesture.path.map(screen).join(' '),stroke:'#fff6d3','stroke-width':2,'stroke-dasharray':'5 4',fill:'none'})
$('undo').disabled=!undo.length;$('redo').disabled=!redo.length
}
function hint(t){$('hint').textContent=t|| (draft?'Drag the lettering to reposition it':tool==='Name'?'Click, trace or circle a place':tool==='Pan'?'Drag to move · Scroll to zoom':'Brush the terrain · Release to refit names')}
$('search').oninput=list
function list(){
$('list').replaceChildren();$('count').textContent='Gazetteer  ·  '+items.length
items.forEach((o,i)=>{if(!(o.name+' '+o.geo.k).toLowerCase().includes($('search').value.toLowerCase()))return;let b=document.createElement('button'),k=o.geo.k;b.className='item'+(i===idx?' active':'');b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>';b.append(document.createTextNode(o.name));let span=document.createElement('span');span.textContent=k;b.append(span);b.onclick=()=>{bridge.center(...o.geo.m);edit(i)};$('list').append(b)})}
function refresh(){
controls();if(draft)changeVisibility()
$('guide').hidden=!!draft;$('details').hidden=!draft;$('remove').hidden=idx<0;$('accept').textContent=idx<0?'Place name':'Apply'
$('explain').textContent=draft?(draft.geo.k+' · '+(draft.fixed?'Position locked to the map.':'Refits after terrain edits.')):''
hint();list();draw()}

function edit(i){panel.scrollTop=0;hide=false;$('eye').textContent='Hide';idx=i;draft=structuredClone(items[i]);$('name').value=draft.name;$('kind').value=draft.kind;$('attach').selectedIndex=+!!draft.fixed;side.classList.remove('closed');refresh()}
function clear(){$('accept').disabled=false;$("search").value="";idx=-1;draft=null;$('name').value='';$('kind').value='';$('attach').selectedIndex=0;side.classList.add('closed');refresh()}
function snap(terrain){return {items:structuredClone(items),Z:terrain?Z.slice():null}}
function remember(terrain=false){undo.push(snap(terrain));if(undo.length>24)undo.shift();redo=[]}
function historyStep(from,to){if(!from.length)return;let a=from.pop();to.push(snap(!!a.Z));items=a.items;saveNames();clear()}
$('undo').onclick=()=>historyStep(undo,redo);$('redo').onclick=()=>historyStep(redo,undo)
$('accept').onclick=()=>{if(!draft||$('accept').disabled)return;if(!$('name').value.trim()){$('name').focus();hint('Enter a name first');return}remember();draft.name=$('name').value.trim();items[idx<0?items.length:idx]=draft;saveNames();clear()}
$('remove').onclick=()=>{if(idx>=0){remember();items.splice(idx,1);saveNames();clear()}}
$('cancel').onclick=clear
$('name').oninput=()=>{if(draft){draft.name=$('name').value.trim()||'New name';draw()}}
$('kind').onchange=()=>{if(draft){draft.kind=$('kind').value;draft.geo=fit({...draft,fixed:false});refresh()}}
$('attach').onchange=()=>{draft.fixed=!!$('attach').selectedIndex;draft.geo=fit(draft);refresh()}
function xy(e){let b=svg.getBoundingClientRect();return[e.clientX-b.x,e.clientY-b.y]}
svg.onwheel=e=>{e.preventDefault();bridge.wheel(e)}
svg.onpointerdown=e=>{
if(gesture)return
let q=xy(e),p=world(q),hit=e.target.closest('g'),type='draw'
if(space||e.shiftKey||e.button===1||tool==='Pan')type='pan'

else if(hit&&!$('name').value.trim()||hit&&draft){let i=+hit.dataset.index;if(i>=0)edit(i);type='move'}
else if(draft){if(innerWidth<=680)side.classList.remove('closed');hint('Apply or cancel this name first');return}
else if(p[0]<0||p[0]>=W||p[1]<0||p[1]>=H)return
svg.setPointerCapture(e.pointerId);gesture={type,q,p,last:p,path:[p],cx,cy,id:e.pointerId}
if(type==='move')gesture.orig=structuredClone(draft)

if(type==='draw'){hide=false;$('eye').textContent='Hide';preview()}
}
function preview(){let path=gesture.path,dist=D(path[0],path.at(-1))*s,extent=max(...path.map(q=>D(path[0],q)))*s,mode=extent<10?'point':extent>32&&dist<max(20,.29*extent)?'loop':'line'
draft=make($('name').value.trim()||'New name',mode,path,$('kind').value,clamp(25/s,1,30));hint(draft.geo.k+' · '+(mode==='point'?'Point':mode==='loop'?'Area':'Line'));draw()}
svg.onpointermove=e=>{
let g=gesture,q=xy(e),p=world(q)
if(!g){return}
if(g.id!==e.pointerId)return
if(g.type==='pan'){bridge.center(g.cx-(q[0]-g.q[0])/s,g.cy-(q[1]-g.q[1])/s)}

if(g.type==='draw'&&D(p,g.path.at(-1))*s>3){g.path.push(p);preview()}
if(g.type==='move'&&D(q,g.q)>2){let shift=a=>a.map((v,i)=>v+p[i]-g.p[i]);draft.path=g.orig.path.map(shift);draft.geo={...g.orig.geo,m:shift(g.orig.geo.m),line:g.orig.geo.line.map(shift)};draft.fixed=true;$('attach').selectedIndex=1;draw()}
}
svg.onpointercancel=()=>{gesture=null;clear()}
svg.onpointerup=e=>{let g=gesture;if(!g||g.id!==e.pointerId)return;gesture=null
if(g.type==='draw'){if(D(world(xy(e)),g.path.at(-1))*s>3){gesture=g;g.path.push(world(xy(e)));preview();gesture=null}panel.scrollTop=0;side.classList.remove('closed');refresh();if(!$('name').value)$('name').focus()}
if(g.type==='move'){refresh();side.classList.remove('closed')}
}

side.onkeydown=e=>{if(e.key==='Escape'){gesture=null;clear();return}if(e.key==='Enter'&&e.target===$('name')){if(draft)$('accept').click();else side.classList.add('closed');return}if(e.target.matches('input,select'))return;if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();space=true}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}}
side.onkeyup=e=>{if(e.code==='Space')space=false};
let lastSea;let key='',lastBed,revision=-1
function saveNames(){if(key)try{localStorage.setItem(key,JSON.stringify(items))}catch{bridge.warn('Names could not be saved locally')}}
function sync(){
 let t=bridge.info()
 if(!t.id)return
 let next=namesKey(t.id)
 if(key!==next){
  key=next;draft=null;idx=-1;undo=[];redo=[]
  let saved=null;try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  items=Array.isArray(saved)?saved:[]
  lastBed=null
 }
 if(lastSea!==t.sea||lastBed!==t.z||revision!==revisionNumber){
  W=t.W;H=t.H;forest=t.f;Z=t.z;sea=t.sea;lastSea=t.sea;lastBed=t.z;revision=revisionNumber
  items.forEach(o=>o.geo=fit(o));list()
 }
 draw()
}
const toggle=document.getElementById('naming')
const close=()=>{if(document.body.classList.contains('naming'))mode(false)}
function mode(on){if(on&&document.getElementById('map').hidden)document.getElementById('mode2d').click();
 document.body.classList.toggle('naming',on)
 toggle.setAttribute('aria-pressed',on);toggle.classList.toggle('selected',on);document.querySelectorAll('[data-tool]').forEach(b=>{let yes=!on&&b.dataset.tool===bridge.tool();b.classList.toggle('selected',yes);b.setAttribute('aria-pressed',yes)})
 if(on){panel.scrollTop=0;if(document.body.classList.contains('sidebar-collapsed'))document.getElementById('collapse-sidebar').click();left.scrollTop=0;sync();refresh()}
 else {gesture=null;clear();left.scrollTop=0}
}
toggle.onclick=()=>mode(true)
$('back').onclick=()=>mode(false)
$('eye').onclick=()=>{hide=!hide;$('eye').textContent=hide?'Show':'Hide';draw()}
side.addEventListener('keydown',e=>e.stopPropagation())
let raf=0
const schedule=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;sync()})}
return {close,schedule,changed(){revisionNumber++}}
}
