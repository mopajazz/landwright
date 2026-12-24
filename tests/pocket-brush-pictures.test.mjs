import test from 'node:test';
import assert from 'node:assert/strict';
import './support/app-modules.mjs';
const {BRUSHES}=await import('../app/lw/pocket-brushes.mjs');
const {brushPicture}=await import('../app/lw/pocket-brush-pictures.mjs');
const W=93,H=57,SNOW=[224,232,237],LAVA=[236,97,37];
const PAINTS={Grass:[152,171,86],Moss:[125,150,59],Forest:[66,119,84],Jungle:[18,130,93],Cove:[101,154,123],Snow:SNOW,Loam:[146,100,68],Scree:[165,153,131],Lava:LAVA};
const TOOLS=[{tool:'Raise'},{tool:'Lower'},{tool:'Flatten'},{tool:'Clear'},...Object.entries(PAINTS).map(([tool,color])=>({tool,color}))];
const draw=(kind,what,square=false)=>brushPicture(W,H,{kind,square,...what});
// How much of two pictures is clearly different, 0 to 1.
function apart(a,b){
  let n=0;
  for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>30)n++;
  return n/(W*H);
}

test('every brush has its own picture for every tool, with no gaps in it',()=>{
  for(const what of TOOLS){
    const pictures=BRUSHES.map(([kind])=>draw(kind,what));
    for(const p of pictures){assert.equal(p.length,4*W*H);for(let i=3;i<p.length;i+=4)assert.equal(p[i],255)}
    for(let i=0;i<4;i++)for(let j=0;j<i;j++)assert.ok(apart(pictures[i],pictures[j])>.04,`${what.tool}: ${BRUSHES[i][1]} looks like ${BRUSHES[j][1]} (${apart(pictures[i],pictures[j])})`);
  }
});
test('Square shows in the picture',()=>{
  for(const what of TOOLS)for(const [kind] of BRUSHES)assert.ok(apart(draw(kind,what),draw(kind,what,true))>.012,`${what.tool} ${kind}: ${apart(draw(kind,what),draw(kind,what,true))}`);
});
test('the picture shows the paint in hand',()=>{
  const middle=p=>{const i=4*(Math.floor(H/2)*W+Math.floor(W/2));return [p[i],p[i+1],p[i+2]]};
  const snow=middle(draw('sharp',{tool:'Snow',color:SNOW})),lava=middle(draw('sharp',{tool:'Lava',color:LAVA}));
  assert.ok(Math.min(...snow)>170,`snow is ${snow}`);assert.ok(lava[0]>lava[1]*1.8&&lava[0]>lava[2]*3,`lava is ${lava}`);
});
test('the brush is all in the picture: nothing it does is cut off at the sides or the top',()=>{
  // Compared with ground nobody touched, which Flatten shows as bumps, so not there.
  for(const [kind] of BRUSHES)for(const tool of ['Raise','Lower'])for(const square of [false,true]){
    const p=draw(kind,{tool},square),still=draw('scattered',{tool:'Nothing'});
    let touched=0;
    for(let x=0;x<W;x++)for(const y of [0,1]){const i=4*(y*W+x);if(Math.abs(p[i]-still[i])>40)touched++}
    for(let y=0;y<H*.5;y++)for(const x of [0,1,W-2,W-1]){const i=4*(y*W+x);if(Math.abs(p[i]-still[i])>40)touched++}
    assert.ok(touched<4,`${tool} ${kind} square ${square}: ${touched} at the edge`);
  }
});
