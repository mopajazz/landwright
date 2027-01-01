// All measurements are relative to the width of one brush impression.
// A trace stores intent only. Rebuild contacts and links from the current bed.
export const kinds=['Cottage','Watchtower','Bridge','Ruins','Harbour'];
export const limit=500;
const {sin,cos,hypot,PI}=Math;
export const distance=(a,b)=>hypot(a.x-b.x,a.y-b.y);
export function readTraces(items,w,h){
 if(!Array.isArray(items)||items.length>limit)throw Error('Invalid Traces');
 return items.map(({kind,x,y,size,angle,seed})=>{
  if(!kinds.includes(kind)||![x,y,size,angle].every(Number.isFinite)||x<0||x>=w||y<0||y>=h||size<2||size>32||Math.abs(angle)>7||!Number.isSafeInteger(seed)||seed<0||seed>65535)throw Error('Invalid trace');
  return {kind,x,y,size,angle,seed};
 });
}
export function links(items){
 const edges=[],joined=new Set();
 items.forEach((a,i)=>{
  if(a.kind!=='Cottage')return;
  let best=null,d=Infinity;
  for(let j=0;j<i;j++){
   const b=items[j],gap=distance(a,b);
   if(b.kind==='Cottage'&&gap<(a.size+b.size)*1.42&&gap<d){best=b;d=gap}
  }
  if(best){edges.push([a,best]);joined.add(a);joined.add(best)}
 });
 return {edges,joined};
}
function local(m,u,v){
 return {x:m.x+m.size*(u*cos(m.angle)-v*sin(m.angle)),y:m.y+m.size*(v*cos(m.angle)+u*sin(m.angle))};
}
function polygon(c,points,color){
 c.beginPath();for(const p of points)c.lineTo(p.x,p.y);
 c.closePath();c.fillStyle=color;c.fill();c.strokeStyle=color;c.lineWidth=.36;c.stroke();
}
export function renderTraces(c,items,project,yaw=0,pitch=PI/2,ghost=null,erase=false,network=links(items)){
 c.save();c.lineJoin=c.lineCap='round';
 const point=(m,u,v,z=0,drape=false)=>{
  const p=local(m,u,v);return project(p.x,p.y,z*m.size,drape?p:m);
 };
 const scale=m=>{const a=project(m.x,m.y,0,m),b=project(m.x+cos(yaw)*m.size,m.y-sin(yaw)*m.size,0,m);return hypot(b.x-a.x,b.y-a.y)};
 function line(points,width,color){
  c.beginPath();for(const p of points)c.lineTo(p.x,p.y);c.strokeStyle=color;c.lineWidth=Math.max(.45,width);c.stroke();
 }
 function dot(p,r,color,f=1){
  c.beginPath();c.ellipse(p.x,p.y,r,r*f,0,0,2*PI);c.fillStyle=color;c.fill();
 }
 const {edges,joined}=network;
 for(const [a,b] of edges){
  const s=Math.min(scale(a),scale(b)),start=local(a,0,.5),end=local(b,0,.5),path=[];
  for(let i=0;i<=12;i++){
   const t=i/12,x=start.x+(end.x-start.x)*t,y=start.y+(end.y-start.y)*t+.095*a.size*sin(t*PI);
   path.push(project(x,y,.04,{x,y}));
  }
  line(path,s*.15,'#69553864');line(path,s*.112,'#c7ab7c');
 }
 function paint(m){
  const s=scale(m),p=(u,v,z=0)=>point(m,u,v,z),ground=(u,v)=>point(m,u,v,0,true);
  if(s<.5)return;
  const face=(a,color)=>polygon(c,a.map(q=>p(...q)),color);
  const rect=(x,y,w,h,z,color)=>face([[x-w,y-h,z],[x+w,y-h,z],[x+w,y+h,z],[x-w,y+h,z]],color);
  const dx=sin(yaw+m.angle),dy=cos(yaw+m.angle),sx=dx>=0?1:-1,sy=dy>=0?1:-1;
  const timber='#654333',dark='#422f2a',stone='#a4977a',leaf='#647a3f',light='#efe0b5',n=m.seed;
  function block(x,y,w,h,z,t,top,front=timber,side=dark){
   const a=x+sx*w,b=y+sy*h;
   face([[a,y-h,z],[a,y+h,z],[a,y+h,t],[a,y-h,t]],side);
   face([[x-w,b,z],[x+w,b,z],[x+w,b,t],[x-w,b,t]],front);
   rect(x,y,w,h,t,top);
  }
  function shrub(x,y,r){
   let q=ground(x,y);dot(q,s*r,'#344d32');dot({...q,x:q.x-s*r*.18,y:q.y-s*r*.29},s*r*.81,leaf);
   dot({...q,x:q.x-s*r*.36,y:q.y-s*r*.56},s*r*.46,'#a1ad52');
  }
  dot(ground(.085,.13),s*.49,'#28241747',.75*sin(pitch)+.06);
  if(m.kind==='Bridge'||m.kind==='Harbour'){
   const dock=m.kind==='Harbour';
   for(let i=-6;i<=6;i++)block(i*.082,0,.039,dock?.14:.18,.045,.11+(dock?0:.11*(1-(i/6)**2)),i%2?'#b88b5c':'#d1ad7c');
   if(dock)block(.46,0,.074,.43,.04,.12,'#c69867');
   for(let y of [-.16,.16]){
    for(let x of [-.48,0,.48])block(x,y,.028,.028,-.06,.27,'#edd5ad');
    if(!dock)line([p(-.48,y,.25),p(0,y,.34),p(.48,y,.25)],s*.036,timber);
   }
   return;
  }
  if(m.kind==='Ruins'){
   for(let i=0;i<8;i++){
    const h=.08+((n+i*17)%7)*.043;
    block(-.37+i*.103,-.23,.05,.075,0,h,'#cac1a3',stone,'#766d59');
    if(i!==3&&i!==4)block(-.37+i*.103,.25,.05,.07,0,h*.52,'#b5b195',stone);
   }
   for(let i=0;i<5;i++)block(-.35,-.2+i*.1,.068,.05,0,.32-i*.043,'#d6c9ac',stone);
   shrub(.32,.24,.12);shrub(-.18,-.1,.09);return;
  }
  const tower=m.kind==='Watchtower',w=tower?.22:.36,h=tower?.22:.25,t=tower?.84:.38;
  if(!tower){
   line([ground(0,.2),ground(0,.42),ground(0,.5),ground(.09,joined.has(m)?.51:.74)],s*.14,'#c7ae81');
   if(!joined.has(m)){
    shrub(-.51,-.09,.205);shrub(-.58,.025,.126);
    for(let i=0;i<4;i++)line([ground(-.67+.15*i,.49),ground(-.67+.15*i,.55)],s*.043,dark);
    line([ground(-.67,.51),ground(-.22,.51)],s*.029,timber);
   }
   for(let i=0;i<6;i++)dot(ground(.43,.29-i*.1),s*(.052+.013*sin(n+i)),stone);
  }
  block(0,0,w+.014,h+.014,-.035,.09,'#aba38a','#998973','#726953');
  block(0,0,w,h,.09,t,light,tower?stone:'#e5c998',tower?'#796e56':'#ab8969');
  if(!tower){
   for(let x of [-.226,.226]){
    const y=h*sy;
    const panel=(u,r,z,b,color)=>face([[u-r,y,z],[u+r,y,z],[u+r,y,b],[u-r,y,b]],color);
    panel(x,.085,.14,.303,'#374c3d');panel(x,.049,.15,.29,dark);panel(x,.035,.166,.28,'#ffce76');
    panel(x,.006,.16,.29,timber);panel(0,.065,.07,.304,timber);panel(0,.05,.075,.285,'#37574d');
   }
   face([[sx*w,-h,t],[sx*w,h,t],[sx*w,0,t+.23]],'#c9aa7e');
  }else{
   block(0,0,.28,.28,t-.15,t,'#bf965e',timber,dark);
  }
  const roof=['#ad5534','#904427','#64716d','#ac6240','#775044'][n%5],peak=t+(tower?.35:.24+.025*(n%3));
  const a=w+.062,b=h+.066;
  for(let k of [-sy,sy]){
   face([[-a,k*b,t],[a,k*b,t],[tower?0:a,0,peak],[tower?0:-a,0,peak]],k>0?roof:'#734031');
   if(!tower&&s>30)for(let i=1;i<6;i++)line([p(-a,k*b*i/6,peak-(peak-t)*i/6),p(a,k*b*i/6,peak-(peak-t)*i/6)],s*.009,'#4a272340');
  }
  if(tower)face([[sx*a,-b,t],[sx*a,b,t],[0,0,peak]],'#6e4335');
  else{
   line([p(-a,0,peak),p(a,0,peak)],s*.03,'#d28a56');
   block(.215,-.056,.045,.045,peak-.06,peak+.13,'#d4b597','#926950',dark);
   rect(.215,-.056,.031,.031,peak+.132,dark);
   for(let k of [-1,1])for(let i=0;i<3;i++){
    let u=k*(.16+.086*i);shrub(u,.32,.073);
    if(s>20)dot(ground(u,.30),s*.024,i%2?'#ffbb43':'#ffedc4');
   }
  }
 }
 const depth=m=>project(m.x,m.y,0,m).depth??m.y;
 for(const m of [...items].sort((a,b)=>depth(a)-depth(b)))paint(m);
 if(ghost){
  c.globalAlpha=.68;
  if(!erase)paint(ghost);
  c.globalAlpha=1;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,y])=>point(ghost,x*.55,y*.55,0,true));
  line(corners,3,'#15271ac0');line(corners,1.6,erase?'#ff8066':'#ffefbc');
 }
 c.restore();
}
