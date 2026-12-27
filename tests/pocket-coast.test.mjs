import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {coastStroke,LAND_RISE,SEA_DROP}=await import('../app/lw/pocket-coast.mjs');
const N=128,SEA=62,at=(x,y)=>y*N+x;
const flat=h=>new Float32Array(N*N).fill(h);
function draw(before,path,{r=12,remove=false}={}){
  const s=coastStroke(before,N,SEA,remove),out=before.slice();
  for(let i=0;i<path.length;i++)s.add(path[Math.max(0,i-1)],path[i],r);
  s.apply(out);return out;
}
const sea=flat(SEA-SEA_DROP),line=[{x:40,y:64},{x:88,y:64}];

test('drawn land has a level top, a beach and shallows that deepen away from it',()=>{
  const a=draw(sea,line);
  assert.equal(a[at(64,64)],SEA+LAND_RISE);
  const column=Array.from({length:60},(_,i)=>a[at(64,64-i)]);
  for(let i=1;i<60;i++)assert.ok(column[i]<=column[i-1]+1e-4,`no bump at ${i}`);
  const beach=column.filter(h=>h>SEA&&h<SEA+4).length,shallow=column.filter(h=>h<SEA&&h>SEA-8).length;
  assert.ok(beach>=2,`beach ${beach}`);assert.ok(shallow>=5,`shallows ${shallow}`);
  assert.equal(column[59],SEA-SEA_DROP,'open sea is untouched');
  for(let i=1;i<60;i++)assert.ok(column[i-1]-column[i]<3.5,'no cliff');
});
test('scribbling back and forth fills level ground, with no ridges between passes',()=>{
  const path=[];for(let y=40;y<=88;y+=12)path.push({x:36,y},{x:92,y});
  const a=draw(sea,path);
  for(let y=48;y<=80;y++)for(let x=48;x<=80;x++)assert.equal(a[at(x,y)],SEA+LAND_RISE);
});
test('land drawn onto a coast joins without a leftover beach or dip',()=>{
  const first=draw(sea,line),a=draw(first,[{x:40,y:80},{x:88,y:80}]);
  for(let y=60;y<=84;y++)assert.ok(a[at(64,y)]>SEA+LAND_RISE-.5,`row ${y}: ${a[at(64,y)]}`);
});
test('adding land never lowers hills or reefs',()=>{
  const before=sea.slice();before[at(64,64)]=120;before[at(64,30)]=60;
  const a=draw(before,line);
  for(let i=0;i<a.length;i++)assert.ok(a[i]>=before[i]);
});
test('removing land leaves a beach on what remains and open sea in the middle of a wide cut',()=>{
  const land=flat(SEA+LAND_RISE),path=[];for(let y=30;y<=98;y+=10)path.push({x:30,y},{x:98,y});
  const a=draw(land,path,{remove:true});
  assert.equal(a[at(64,64)],SEA-SEA_DROP);
  assert.equal(a[at(64,2)],SEA+LAND_RISE);
  const column=Array.from({length:64},(_,i)=>a[at(64,64-i)]);
  assert.ok(column.filter(h=>h>SEA&&h<SEA+4).length>=2);
  for(let i=1;i<64;i++)assert.ok(column[i]-column[i-1]<3.5&&column[i]>=column[i-1]-1e-4);
});
test('removing never fills a trench, and leaves water outside the brush alone',()=>{
  const before=flat(SEA+LAND_RISE);for(let y=0;y<N;y++)for(let x=60;x<68;x++)before[at(x,y)]=22;
  before[at(64,110)]=58;
  const a=draw(before,line,{remove:true});
  for(let i=0;i<a.length;i++)assert.ok(a[i]<=before[i]);
  assert.equal(a[at(64,64)],22);assert.equal(a[at(64,110)],58);
});
test('the smallest brush still makes dry land, and the map edge is safe',()=>{
  const a=draw(sea,[{x:30,y:30}],{r:2});assert.ok(a[at(30,30)]>SEA);
  const b=draw(sea,[{x:0,y:0},{x:127,y:127}]);assert.ok(b.every(Number.isFinite));
});
test('removing where there is only open sea counts as no change',()=>{
  const s=coastStroke(sea,N,SEA,true),out=sea.slice();s.add(line[0],line[1],12);
  assert.equal(s.apply(out),false);assert.deepEqual(out,sea);
});
// Where the ground meets the water between two cells, along each column of the map.
function shoreline(a,x0,x1,y0,y1){
  const line=[];
  for(let x=x0;x<=x1;x++)for(let y=y0;y<y1;y++){const u=a[at(x,y)]-SEA,v=a[at(x,y+1)]-SEA;if(u<=0&&v>0){line.push(y+u/(u-v));break}}
  return line;
}
test('the shoreline follows the stroke smoothly instead of stepping from cell to cell',()=>{
  for(const remove of [false,true]){
    const a=draw(remove?flat(SEA+LAND_RISE):sea,[{x:20,y:58},{x:108,y:76}],{r:20,remove}).map(h=>remove?2*SEA-h:h);
    const line=shoreline(a,36,92,20,70);assert.equal(line.length,57);
    // A step shows as a jump that the next column does not carry on.
    let kinks=0;for(let k=1;k<line.length-1;k++)if(Math.abs(line[k+1]-2*line[k]+line[k-1])>.55)kinks++;
    assert.ok(kinks<=2,`${kinks} steps along ${line.length} cells of ${remove?'cut':'drawn'} shore`);
    // It crosses between cells at every depth, not always halfway.
    const part=line.map(v=>v-Math.floor(v));
    assert.ok(part.filter(v=>v<.25||v>.75).length>line.length*.3,'the waterline can lie anywhere between two cells');
  }
});
// A long stroke is brought up to date a piece at a time, so it stays quick on a
// large map. That must not show.
test('a coast drawn piece by piece is the same as one worked out all at once',()=>{
  const path=[{x:20,y:30},{x:50,y:44},{x:96,y:40},{x:100,y:90},{x:30,y:96},{x:44,y:50},{x:70,y:70}];
  for(const remove of [false,true]){
    const before=remove?flat(SEA+LAND_RISE):sea,whole=draw(before,path,{r:9,remove}),s=coastStroke(before,N,SEA,remove),a=before.slice();
    path.forEach((p,i)=>{s.add(path[Math.max(0,i-1)],p,9);s.apply(a)});
    let worst=0;for(let i=0;i<a.length;i++)worst=Math.max(worst,Math.abs(a[i]-whole[i]));
    assert.ok(worst<1e-3,`${remove?'cut':'drawn'}: off by ${worst}`);
  }
});
test('each step only touches the ground near the brush, and says which',()=>{
  const n=512,before=new Float32Array(n*n).fill(SEA-SEA_DROP),s=coastStroke(before,n,SEA),a=before.slice();
  s.add({x:60,y:60},{x:60,y:60},12);s.apply(a);
  s.add({x:60,y:60},{x:440,y:440},12);s.apply(a);
  s.add({x:440,y:440},{x:442,y:440},12);assert.equal(s.apply(a),true);
  const {x0,y0,x1,y1}=s.written;
  assert.ok(x0>360&&y0>360&&x1<n&&y1<n,JSON.stringify(s.written));
});
test('a big brush makes bays to match, and a small one keeps to its outline',()=>{
  const n=512,before=new Float32Array(n*n).fill(SEA-SEA_DROP);
  const bays=r=>{
    const s=coastStroke(before,n,SEA),a=before.slice();s.add({x:256,y:256},{x:256,y:256},r);s.apply(a);
    const reach=[];
    for(let k=0;k<90;k++){let d=r*1.6;const c=Math.cos(k/90*2*Math.PI),t=Math.sin(k/90*2*Math.PI);while(d>0&&a[Math.round(256+t*d)*n+Math.round(256+c*d)]<=SEA)d-=.5;reach.push(d)}
    return (Math.max(...reach)-Math.min(...reach))/r;
  };
  assert.ok(bays(12)<.45,`small: ${bays(12)}`);
  assert.ok(bays(120)>.15&&bays(120)<.5,`big: ${bays(120)}`);
});
