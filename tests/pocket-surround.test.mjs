import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {createSurround,ringMesh,ringPoint,REACH}=await import('../app/lw/pocket-surround.mjs');
const {projectTerrain,pickAround}=await import('../app/lw/pocket-camera.mjs');
const N=256,L=N*N,SEA=62,OPEN=SEA-18;
function map(height,growth=()=>0){
  const ground=new Float32Array(L*4);
  for(let i=0;i<L;i++)ground.set([height(i%N,i>>8),.916,growth(i%N,i>>8),0],i*4);
  return ground;
}
const around=(ground)=>{const s=createSurround(N);s.update(ground,SEA);return s};
// Walk straight out from a point on the left edge.
const out=(s,y)=>Array.from({length:REACH},(_,d)=>s.height(-d,y));

test('beyond an all-water map there is only more open sea',()=>{
  const s=around(map(()=>OPEN));
  for(let y=-REACH;y<N+REACH-1;y+=5)for(let x=-REACH;x<N+REACH-1;x+=5)if(x<0||y<0||x>255||y>255)assert.ok(Math.abs(s.height(x,y)-OPEN)<.01,`${x},${y}: ${s.height(x,y)}`);
  assert.equal(s.wooded,false);
});
test('land that meets the edge carries on to a beach, shallows and open sea',()=>{
  const s=around(map(()=>71));
  for(const y of [20,90,128,200]){
    const h=out(s,y),shore=h.findIndex(v=>v<SEA);
    assert.equal(h[0],71);
    assert.ok(shore>=6&&shore<=40,`shore ${shore} cells out`);
    assert.ok(h.filter(v=>v>SEA&&v<SEA+4).length>=2,'beach');
    assert.ok(h.filter(v=>v<SEA&&v>SEA-9).length>=4,'shallows');
    for(let d=1;d<h.length;d++)assert.ok(Math.abs(h[d]-h[d-1])<4,`no cliff at ${d}: ${h[d-1]} to ${h[d]}`);
  }
});
test('the new coast wanders instead of following the square',()=>{
  const s=around(map(()=>71)),shores=[];
  for(let y=30;y<226;y+=4)shores.push(out(s,y).findIndex(v=>v<SEA));
  assert.ok(Math.max(...shores)-Math.min(...shores)>=6,`${Math.min(...shores)} to ${Math.max(...shores)}`);
});
test('a mountain cut by the edge falls away to the sea, never above its own height',()=>{
  const s=around(map((x,y)=>71+90*Math.exp(-((x-4)**2+(y-128)**2)/900)));
  const h=out(s,128);
  assert.ok(h[0]>150);assert.ok(h.every(v=>v<=h[0]+.01));
  assert.ok(h.some(v=>v<SEA));assert.ok(Math.max(...h.map((v,d)=>d?h[d-1]-v:0))<9);
});
test('it meets the map exactly, all the way round',()=>{
  const height=(x,y)=>62+14*Math.sin(x/17)+11*Math.cos(y/13),s=around(map(height));
  for(let t=0;t<255;t+=3)for(const [x,y] of [[t,0],[255,t],[t,255],[0,t]])if(!(x%2)&&!(y%2)||x===255||y===255){
    const px=x===255?x:x-x%2,py=y===255?y:y-y%2;
    assert.ok(Math.abs(s.height(px,py)-Math.fround(height(px,py)))<.001,`${px},${py}`);
  }
});
test('the outermost ring is always open sea, whatever is on the map',()=>{
  for(const h of [()=>190,()=>20,(x,y)=>x>y?150:30]){
    const s=around(map(h));
    for(let t=-REACH;t<N+REACH-1;t+=7)for(const [x,y] of [[t,-REACH],[t,N+REACH-1],[-REACH,t],[N+REACH-1,t]])assert.ok(Math.abs(s.height(x,y)-OPEN)<.01);
  }
});
// How far land reaches out from the left edge, at its farthest.
const farthest=s=>{let far=0;for(let y=30;y<226;y++){let d=0;while(d<REACH-1&&s.height(-d-1,y)>SEA)d++;far=Math.max(far,d)}return far};
test('a sliver of land left along the edge does not grow an island outside the map',()=>{
  for(const wide of [1,2,3]){
    const s=around(map(x=>x<wide?71:48));
    assert.ok(farthest(s)<=wide,`${wide} inside, ${farthest(s)} outside`);
    for(const y of [60,128,200])assert.ok(s.height(-20,y)<SEA-9,`deep water soon after, not a shelf: ${s.height(-20,y)}`);
  }
});
test('land runs on past the edge about as far as there is land behind it, at most',()=>{
  const reach=[4,8,16,60].map(wide=>farthest(around(map(x=>x<wide?71:48))));
  [4,8,16].forEach((wide,i)=>assert.ok(reach[i]<=wide+6,`${wide} inside, ${reach[i]} outside`));
  assert.ok(reach[3]>=18);for(let i=1;i<4;i++)assert.ok(reach[i]>reach[i-1],String(reach));
});
test('cutting the land away behind the edge changes the coast outside, though the edge itself is untouched',()=>{
  const ground=map(()=>71),s=createSurround(N);s.update(ground,SEA);
  for(let y=100;y<150;y++)for(let x=2;x<40;x++)ground[4*(y*N+x)]=48;
  assert.equal(s.update(ground,SEA),true);assert.ok(s.height(-7,125)<SEA);assert.ok(s.height(-3,50)>SEA);
});
test('woods at the edge thin out before the shore',()=>{
  const s=around(map(()=>71,(x,y)=>x<30&&y>100&&y<160?.6:0));
  assert.equal(s.wooded,true);
  assert.ok(s.growth(-2,130)>.25);
  for(let y=90;y<170;y+=3)for(let d=1;d<REACH;d++)if(s.height(-d,y)<SEA+1)assert.ok(s.growth(-d,y)<.05);
  assert.ok(s.growth(-2,40)<.02);
});
test('the map itself is only read',()=>{
  const ground=map((x,y)=>60+x/20),copy=ground.slice();around(ground);assert.deepEqual(ground,copy);
});
test('it reports a change only when something along the edge moved',()=>{
  const ground=map(()=>71),s=createSurround(N);
  assert.equal(s.update(ground,SEA),true);assert.equal(s.update(ground,SEA),false);
  ground[4*(128*N+128)]=90;assert.equal(s.update(ground,SEA),false,'the middle does not matter');
  ground[4*(128*N)]=80;assert.equal(s.update(ground,SEA),true);
  assert.equal(s.update(ground,SEA-3),true,'nor does it miss a new sea level');
});
test('the joining triangles cover the ring once and leave no gap along the map',()=>{
  const {indices,blocks}=ringMesh(N),whole=(N-1+2*REACH)**2-(N-1)**2;
  for(const step of [1,2]){
    let area=0;const edge=new Map();
    for(const block of blocks)for(let k=block[step];k<block[step]+block.count[step];k+=3){
      const [a,b,c]=[0,1,2].map(j=>ringPoint(indices[k+j],N));
      const size=Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))/2;
      assert.ok(size>0);area+=size;
      for(const [p,q] of [[a,b],[b,c],[c,a]]){const id=[p,q].map(v=>v.x+','+v.y).sort().join(' ');edge.set(id,(edge.get(id)||0)+1)}
    }
    assert.equal(area,whole);
    // Every line is shared by two triangles, except the outer rim and the map's own edge.
    let inner=0;
    for(const [id,uses] of edge)if(uses===1){
      const [[ax,ay],[bx,by]]=id.split(' ').map(v=>v.split(',').map(Number)),along=v=>ax===v&&bx===v||ay===v&&by===v;
      if(along(-REACH)||along(N-1+REACH))continue;
      assert.ok(along(0)||along(N-1),id);
      assert.equal(Math.hypot(ax-bx,ay-by),step/2,'meets every point of the map there');inner++;
    }else assert.equal(uses,2);
    assert.equal(inner,4*(N-1)*2/step);
  }
});
test('a touch on the coast or the sea around the map lands under the finger',()=>{
  const s=around(map(()=>71)),W=900,H=640;
  for(const camera of [{yaw:0,pitch:.88,zoom:1.1,panX:0,panY:0,size:N},{yaw:2.1,pitch:.5,zoom:2,panX:80,panY:-30,size:N},{yaw:.4,pitch:Math.PI/2,zoom:1,panX:0,panY:0,size:N}])
    for(const [x,y] of [[-5,40],[-30,128],[262,200],[100,-20],[90,290],[-140,60]]){
      const z=Math.max(SEA,s.height(x,y)),p=projectTerrain(x,y,z,W,H,camera),q=pickAround(p.x,p.y,W,H,camera,(u,v)=>Math.max(SEA,s.height(u,v)),s.top,SEA);
      // Ground in front may hide the point; what is found must still lie on this line of sight.
      const back=projectTerrain(q.x,q.y,Math.max(SEA,s.height(q.x,q.y)),W,H,camera);
      assert.ok(Math.hypot(back.x-p.x,back.y-p.y)<.6,`${x},${y} -> ${q.x},${q.y}`);
      if(camera.pitch>.8)assert.ok(Math.hypot(q.x-x,q.y-y)<.6,`${x},${y} -> ${q.x},${q.y}`);
    }
});
